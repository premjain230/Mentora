/**
 * Learning Allied — Social Learning Ecosystem Backend
 *
 * Handles:
 * - Friends (send/accept/reject/cancel/remove)
 * - Exact username search & atomic username reservation
 * - Suggested Friends matching algorithm (interests, skills, goals, subjects, mutual friends)
 * - Public profile projection respecting privacy settings & blocks
 * - In-app notifications, user blocking, and safety reporting
 */

const {
  userRoot,
  firestore,
  serverTs,
  isSafeId,
  clip,
  clipInline,
  cleanStringArray,
  safeAvatarUrl,
  toIso,
  newId,
} = require("./common");
const { sendFriendRequestEmail } = require("./email");
const { getUserStreakState } = require("./streaks");

const USERNAME_RE = /^[a-z0-9_]{3,24}$/;
const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "support",
  "team",
  "learningallied",
  "learning_allied",
  "system",
  "moderator",
  "help",
  "settings",
  "profile",
  "friends",
  "messages",
  "collab",
  "null",
  "undefined",
]);

function normalizeUsername(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/^@+/, "");
}

function isValidUsername(username) {
  return USERNAME_RE.test(username) && !RESERVED_USERNAMES.has(username);
}

function pairId(uidA, uidB) {
  return uidA < uidB ? `${uidA}_${uidB}` : `${uidB}_${uidA}`;
}

async function isBlockedBetween(uidA, uidB) {
  if (!isSafeId(uidA) || !isSafeId(uidB) || uidA === uidB) return false;
  const db = firestore();
  const [aBlocksB, bBlocksA] = await Promise.all([
    db.collection("users").doc(uidA).collection("blocked").doc(uidB).get(),
    db.collection("users").doc(uidB).collection("blocked").doc(uidA).get(),
  ]);
  return aBlocksB.exists || bBlocksA.exists;
}

async function areFriends(uidA, uidB) {
  if (!isSafeId(uidA) || !isSafeId(uidB) || uidA === uidB) return false;
  const snap = await firestore().collection("friendships").doc(pairId(uidA, uidB)).get();
  return snap.exists;
}

async function getFriendUids(uid) {
  const snap = await firestore()
    .collection("friendships")
    .where("users", "array-contains", uid)
    .limit(500)
    .get();
  const out = [];
  for (const doc of snap.docs) {
    const users = doc.data()?.users || [];
    const other = users.find((u) => u !== uid);
    if (other) out.push(other);
  }
  return out;
}

async function getBlockedSet(uid) {
  const snap = await userRoot(uid).collection("blocked").limit(200).get();
  return new Set(snap.docs.map((d) => d.id));
}

async function createNotification(toUid, { type, title, body, href, actorUid, actorName }) {
  if (!isSafeId(toUid)) return null;
  const id = newId("notif");
  await userRoot(toUid)
    .collection("notifications")
    .doc(id)
    .set({
      id,
      type: clipInline(type, 40) || "info",
      title: clipInline(title, 140),
      body: clipInline(body, 280),
      href: clipInline(href, 200) || "/friends",
      actorUid: actorUid || null,
      actorName: clipInline(actorName, 80) || null,
      read: false,
      createdAt: serverTs(),
    });
  return id;
}

function defaultPrivacy(raw) {
  const p = raw && typeof raw === "object" ? raw : {};
  return {
    profileVisibility: ["public", "friends", "private"].includes(p.profileVisibility)
      ? p.profileVisibility
      : "public",
    showFriendsCount: p.showFriendsCount !== false,
    showHighestScore: p.showHighestScore !== false,
    showAchievements: p.showAchievements !== false,
    showActivity: p.showActivity !== false,
    allowFriendRequests: p.allowFriendRequests !== false,
  };
}

function projectUserSummary(uid, data) {
  const d = data || {};
  return {
    uid,
    username: d.username || null,
    displayName: d.displayName || d.name || "Learner",
    photoURL: safeAvatarUrl(d.photoURL) || null,
    headline: d.headline || "",
    occupationRole: d.occupationRole || d.role || "",
    learningInterests: Array.isArray(d.learningInterests) ? d.learningInterests : [],
    skills: Array.isArray(d.skills) ? d.skills : [],
    learningGoals: Array.isArray(d.learningGoals) ? d.learningGoals : [],
  };
}

/**
 * Computes verified Live Practice stats from actual completed crucibleSessions.
 */
async function getVerifiedCrucibleStats(uid, userData) {
  const cached = userData?.crucibleStats;
  if (cached && typeof cached.highestScore === "number" && typeof cached.completedCount === "number") {
    return {
      highestScore: cached.highestScore,
      completedCount: cached.completedCount,
      bestSessionId: cached.bestSessionId || null,
      bestCategoryLabel: cached.bestCategoryLabel || null,
    };
  }
  const snap = await userRoot(uid)
    .collection("crucibleSessions")
    .where("status", "==", "completed")
    .limit(100)
    .get()
    .catch(() => ({ docs: [] }));

  let highestScore = null;
  let bestSessionId = null;
  let bestCategoryLabel = null;
  let completedCount = 0;

  for (const doc of snap.docs) {
    const s = doc.data();
    const score = s?.feedback?.overallScore;
    if (typeof score === "number") {
      completedCount += 1;
      if (highestScore === null || score > highestScore) {
        highestScore = score;
        bestSessionId = doc.id;
        bestCategoryLabel = s.categoryLabel || s.category || "Live Practice";
      }
    }
  }

  const stats = {
    highestScore,
    completedCount,
    bestSessionId,
    bestCategoryLabel,
  };
  if (completedCount > 0) {
    await userRoot(uid).set({ crucibleStats: { ...stats, updatedAt: serverTs() } }, { merge: true }).catch(() => {});
  }
  return stats;
}

async function buildPublicProfile({ viewerUid, targetUid }) {
  const targetSnap = await userRoot(targetUid).get();
  if (!targetSnap.exists) return { error: "User not found.", status: 404 };

  const blocked = await isBlockedBetween(viewerUid, targetUid);
  if (blocked) {
    return { error: "This profile is unavailable.", status: 403 };
  }

  const data = targetSnap.data() || {};
  const privacy = defaultPrivacy(data.privacy);
  const isSelf = viewerUid === targetUid;
  const isFriend = isSelf ? false : await areFriends(viewerUid, targetUid);

  if (!isSelf) {
    if (privacy.profileVisibility === "private") {
      return {
        profile: {
          uid: targetUid,
          username: data.username || null,
          displayName: data.displayName || data.name || "Learner",
          photoURL: safeAvatarUrl(data.photoURL) || null,
          isPrivate: true,
          relationship: isFriend ? "friends" : "none",
          allowFriendRequests: privacy.allowFriendRequests,
        },
        status: 200,
      };
    }
    if (privacy.profileVisibility === "friends" && !isFriend) {
      // Check pending request status
      const db = firestore();
      const [outSnap, inSnap] = await Promise.all([
        db.collection("friendRequests").where("fromUid", "==", viewerUid).where("toUid", "==", targetUid).where("status", "==", "pending").limit(1).get(),
        db.collection("friendRequests").where("fromUid", "==", targetUid).where("toUid", "==", viewerUid).where("status", "==", "pending").limit(1).get(),
      ]);
      const relationship = !outSnap.empty ? "outgoing_request" : !inSnap.empty ? "incoming_request" : "none";
      return {
        profile: {
          uid: targetUid,
          username: data.username || null,
          displayName: data.displayName || data.name || "Learner",
          photoURL: safeAvatarUrl(data.photoURL) || null,
          headline: data.headline || "",
          isFriendsOnly: true,
          relationship,
          pendingRequestId: outSnap.docs[0]?.id || inSnap.docs[0]?.id || null,
          allowFriendRequests: privacy.allowFriendRequests,
        },
        status: 200,
      };
    }
  }

  // Determine relationship for viewer
  let relationship = isSelf ? "self" : isFriend ? "friends" : "none";
  let pendingRequestId = null;
  if (!isSelf && !isFriend) {
    const db = firestore();
    const [outSnap, inSnap] = await Promise.all([
      db.collection("friendRequests").where("fromUid", "==", viewerUid).where("toUid", "==", targetUid).where("status", "==", "pending").limit(1).get(),
      db.collection("friendRequests").where("fromUid", "==", targetUid).where("toUid", "==", viewerUid).where("status", "==", "pending").limit(1).get(),
    ]);
    if (!outSnap.empty) {
      relationship = "outgoing_request";
      pendingRequestId = outSnap.docs[0].id;
    } else if (!inSnap.empty) {
      relationship = "incoming_request";
      pendingRequestId = inSnap.docs[0].id;
    }
  }

  const [friendUids, crucibleStats, streakState, skillSnap, masteryCountSnap] = await Promise.all([
    privacy.showFriendsCount || isSelf ? getFriendUids(targetUid) : Promise.resolve([]),
    privacy.showHighestScore || isSelf ? getVerifiedCrucibleStats(targetUid, data) : Promise.resolve(null),
    privacy.showAchievements || isSelf ? getUserStreakState(targetUid, data.timezone, { skipLostEmail: true }) : Promise.resolve(null),
    privacy.showAchievements || isSelf ? userRoot(targetUid).collection("skillProgress").get().catch(() => ({ docs: [] })) : Promise.resolve({ docs: [] }),
    privacy.showAchievements || isSelf ? userRoot(targetUid).collection("mastery").count().get().catch(() => ({ data: () => ({ count: 0 }) })) : Promise.resolve({ data: () => ({ count: 0 }) }),
  ]);

  const completedLessonsCount = (skillSnap.docs || []).reduce(
    (sum, d) => sum + (Array.isArray(d.data()?.completedLessonIds) ? d.data().completedLessonIds.length : 0),
    0
  );

  // Real achievements derived strictly from verified records
  const achievements = [];
  if (privacy.showAchievements || isSelf) {
    if (crucibleStats?.completedCount > 0) {
      achievements.push({
        id: "live_practice_completed",
        title: "Live Practice Finisher",
        detail: `${crucibleStats.completedCount} verified simulation${crucibleStats.completedCount === 1 ? "" : "s"}`,
      });
    }
    if (crucibleStats?.highestScore >= 85) {
      achievements.push({
        id: "high_performer",
        title: "Top Live Practice Score",
        detail: `Scored ${crucibleStats.highestScore}/100 in ${crucibleStats.bestCategoryLabel || "Live Practice"}`,
      });
    }
    if ((streakState?.longestStreak || 0) >= 3) {
      achievements.push({
        id: "streak_builder",
        title: `${streakState.longestStreak}-Day Learning Streak`,
        detail: "Verified consecutive daily learning",
      });
    }
    if (completedLessonsCount >= 1) {
      achievements.push({
        id: "skill_learner",
        title: "Skill Lab Practitioner",
        detail: `${completedLessonsCount} interactive lesson${completedLessonsCount === 1 ? "" : "s"} completed`,
      });
    }
  }

  return {
    status: 200,
    profile: {
      uid: targetUid,
      username: data.username || null,
      displayName: data.displayName || data.name || "Learner",
      photoURL: safeAvatarUrl(data.photoURL) || null,
      headline: data.headline || "",
      occupationRole: data.occupationRole || data.role || "",
      primaryGoal: data.primaryGoal || data.goal || "",
      bio: data.bio || "",
      learningInterests: Array.isArray(data.learningInterests) ? data.learningInterests : [],
      skills: Array.isArray(data.skills) ? data.skills : [],
      learningGoals: Array.isArray(data.learningGoals) ? data.learningGoals : [],
      subjects: Array.isArray(data.subjects) ? data.subjects : [],
      friendsCount: privacy.showFriendsCount || isSelf ? friendUids.length : null,
      highestScore: privacy.showHighestScore || isSelf ? crucibleStats?.highestScore ?? null : null,
      bestCategoryLabel: privacy.showHighestScore || isSelf ? crucibleStats?.bestCategoryLabel ?? null : null,
      completedSimulationsCount: privacy.showHighestScore || isSelf ? crucibleStats?.completedCount ?? 0 : null,
      currentStreak: privacy.showAchievements || isSelf ? streakState?.currentStreak ?? 0 : null,
      longestStreak: privacy.showAchievements || isSelf ? streakState?.longestStreak ?? 0 : null,
      completedLessonsCount: privacy.showAchievements || isSelf ? completedLessonsCount : null,
      masteredConceptsCount: privacy.showAchievements || isSelf ? masteryCountSnap.data().count || 0 : null,
      achievements,
      relationship,
      pendingRequestId,
      allowFriendRequests: privacy.allowFriendRequests,
      createdAt: toIso(data.createdAt),
    },
  };
}

/**
 * Suggested Friends Matching Algorithm
 * Computes non-sensitive compatibility scores using shared learningInterests,
 * skills, learningGoals, subjects, and mutual friends.
 */
async function computeSuggestedFriends(uid) {
  const db = firestore();
  const [meSnap, myFriends, myBlocked, outReqsSnap, inReqsSnap, candidatesSnap] = await Promise.all([
    userRoot(uid).get(),
    getFriendUids(uid),
    getBlockedSet(uid),
    db.collection("friendRequests").where("fromUid", "==", uid).where("status", "==", "pending").get(),
    db.collection("friendRequests").where("toUid", "==", uid).where("status", "==", "pending").get(),
    db.collection("users").limit(80).get(),
  ]);

  const me = meSnap.exists ? meSnap.data() : {};
  const myInterests = new Set((me.learningInterests || []).map((s) => String(s).toLowerCase()));
  const mySkills = new Set((me.skills || []).map((s) => String(s).toLowerCase()));
  const myGoals = new Set([
    ...(me.learningGoals || []).map((s) => String(s).toLowerCase()),
    ...(me.primaryGoal ? [String(me.primaryGoal).toLowerCase()] : []),
  ]);
  const mySubjects = new Set([
    ...(me.subjects || []).map((s) => String(s).toLowerCase()),
    ...(me.exam ? [String(me.exam).toLowerCase()] : []),
  ]);

  const excludeSet = new Set([
    uid,
    ...myFriends,
    ...myBlocked,
    ...outReqsSnap.docs.map((d) => d.data().toUid),
    ...inReqsSnap.docs.map((d) => d.data().fromUid),
  ]);

  const myFriendSet = new Set(myFriends);
  const scored = [];

  for (const doc of candidatesSnap.docs) {
    const cid = doc.id;
    if (excludeSet.has(cid)) continue;
    const c = doc.data() || {};
    if (!c.username && !c.displayName) continue;

    const privacy = defaultPrivacy(c.privacy);
    if (privacy.profileVisibility === "private" || !privacy.allowFriendRequests) continue;

    // Check if candidate blocked viewer
    const blockedByCandidate = await userRoot(cid).collection("blocked").doc(uid).get();
    if (blockedByCandidate.exists) continue;

    let score = 0;
    const reasons = [];

    const sharedInterests = (c.learningInterests || []).filter((i) =>
      myInterests.has(String(i).toLowerCase())
    );
    if (sharedInterests.length) {
      score += sharedInterests.length * 3;
      reasons.push(`Both interested in ${sharedInterests.slice(0, 2).join(" & ")}`);
    }

    const sharedSkills = (c.skills || []).filter((s) => mySkills.has(String(s).toLowerCase()));
    if (sharedSkills.length) {
      score += sharedSkills.length * 3;
      reasons.push(`Both learning ${sharedSkills.slice(0, 2).join(" & ")}`);
    }

    const cGoals = [
      ...(c.learningGoals || []),
      ...(c.primaryGoal ? [c.primaryGoal] : []),
    ];
    const sharedGoals = cGoals.filter((g) => myGoals.has(String(g).toLowerCase()));
    if (sharedGoals.length) {
      score += sharedGoals.length * 2;
      reasons.push("Similar learning goals");
    }

    const cSubjects = [...(c.subjects || []), ...(c.exam ? [c.exam] : [])];
    const sharedSubjects = cSubjects.filter((s) => mySubjects.has(String(s).toLowerCase()));
    if (sharedSubjects.length) {
      score += sharedSubjects.length * 2;
      reasons.push(`Exploring ${sharedSubjects[0]}`);
    }

    // Optional mutual friends check (sampled for top candidates)
    let mutualCount = 0;
    if (myFriendSet.size > 0) {
      const cFriends = await getFriendUids(cid);
      mutualCount = cFriends.filter((f) => myFriendSet.has(f)).length;
      if (mutualCount > 0) {
        score += mutualCount * 4;
        reasons.unshift(`${mutualCount} mutual friend${mutualCount === 1 ? "" : "s"}`);
      }
    }

    // Only suggest if there is a genuine signal or active learner profile with username
    if (score === 0 && !c.username) continue;
    const reasonText =
      reasons.length > 0
        ? reasons.slice(0, 2).join(" · ")
        : c.occupationRole
        ? `${c.occupationRole} on Learning Allied`
        : "Active learner on Learning Allied";

    scored.push({
      ...projectUserSummary(cid, c),
      score,
      mutualFriendsCount: mutualCount,
      reason: reasonText,
    });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 18);
}

async function handleSocialGet(req, res, decoded) {
  const uid = decoded.uid;
  const action = clipInline(req.query?.action || "overview", 40);
  const db = firestore();

  if (action === "overview") {
    const [friendUids, inReqsSnap, outReqsSnap, suggested, notifsSnap, blockedSnap] = await Promise.all([
      getFriendUids(uid),
      db.collection("friendRequests").where("toUid", "==", uid).where("status", "==", "pending").limit(50).get(),
      db.collection("friendRequests").where("fromUid", "==", uid).where("status", "==", "pending").limit(50).get(),
      computeSuggestedFriends(uid),
      userRoot(uid).collection("notifications").orderBy("createdAt", "desc").limit(30).get(),
      userRoot(uid).collection("blocked").limit(100).get(),
    ]);

    // Hydrate friend profiles in batches
    const allUserIds = Array.from(
      new Set([
        ...friendUids,
        ...inReqsSnap.docs.map((d) => d.data().fromUid),
        ...outReqsSnap.docs.map((d) => d.data().toUid),
      ])
    );

    const userMap = new Map();
    await Promise.all(
      allUserIds.map(async (id) => {
        const s = await userRoot(id).get().catch(() => null);
        if (s?.exists) userMap.set(id, projectUserSummary(id, s.data()));
      })
    );

    const friends = friendUids.map((fid) => userMap.get(fid)).filter(Boolean);
    const incomingRequests = inReqsSnap.docs.map((d) => {
      const r = d.data();
      return {
        id: d.id,
        fromUid: r.fromUid,
        fromUser: userMap.get(r.fromUid) || { uid: r.fromUid, displayName: "Learner" },
        createdAt: toIso(r.createdAt),
      };
    });
    const outgoingRequests = outReqsSnap.docs.map((d) => {
      const r = d.data();
      return {
        id: d.id,
        toUid: r.toUid,
        toUser: userMap.get(r.toUid) || { uid: r.toUid, displayName: "Learner" },
        createdAt: toIso(r.createdAt),
      };
    });

    const notifications = notifsSnap.docs.map((d) => {
      const n = d.data();
      return { ...n, id: d.id, createdAt: toIso(n.createdAt) };
    });

    return res.status(200).json({
      friends,
      incomingRequests,
      outgoingRequests,
      suggestedFriends: suggested,
      notifications,
      blockedUids: blockedSnap.docs.map((d) => d.id),
    });
  }

  if (action === "search_username") {
    const q = normalizeUsername(req.query?.username || "");
    if (!q || !USERNAME_RE.test(q)) {
      return res.status(400).json({ error: "Enter a valid username (3-24 characters: a-z, 0-9, _)." });
    }
    const unameSnap = await db.collection("usernames").doc(q).get();
    if (!unameSnap.exists) {
      return res.status(200).json({ user: null });
    }
    const targetUid = unameSnap.data().uid;
    if (targetUid === uid) {
      const result = await buildPublicProfile({ viewerUid: uid, targetUid });
      return res.status(200).json({ user: result.profile });
    }
    if (await isBlockedBetween(uid, targetUid)) {
      return res.status(200).json({ user: null });
    }
    const result = await buildPublicProfile({ viewerUid: uid, targetUid });
    if (result.status !== 200) return res.status(200).json({ user: null });
    return res.status(200).json({ user: result.profile });
  }

  if (action === "check_username") {
    const q = normalizeUsername(req.query?.username || "");
    if (!isValidUsername(q)) {
      return res.status(200).json({ available: false, reason: "Use 3–24 lowercase letters, numbers, or underscores." });
    }
    const snap = await db.collection("usernames").doc(q).get();
    const available = !snap.exists || snap.data().uid === uid;
    return res.status(200).json({ available, username: q });
  }

  if (action === "public_profile") {
    const targetUsername = normalizeUsername(req.query?.username || "");
    let targetUid = clipInline(req.query?.uid || "", 120);

    if (targetUsername) {
      const unameSnap = await db.collection("usernames").doc(targetUsername).get();
      if (!unameSnap.exists) return res.status(404).json({ error: "User not found." });
      targetUid = unameSnap.data().uid;
    }

    if (!isSafeId(targetUid)) {
      return res.status(400).json({ error: "Invalid user identifier." });
    }

    const result = await buildPublicProfile({ viewerUid: uid, targetUid });
    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.status(200).json({ profile: result.profile });
  }

  return res.status(400).json({ error: "Unknown social action." });
}

async function handleSocialPost(req, res, decoded, body) {
  const uid = decoded.uid;
  const action = clipInline(body?.action, 40);
  const db = firestore();

  if (action === "send_request") {
    const toUid = clipInline(body?.toUid, 120);
    if (!isSafeId(toUid) || toUid === uid) {
      return res.status(400).json({ error: "Invalid recipient." });
    }
    if (await isBlockedBetween(uid, toUid)) {
      return res.status(403).json({ error: "Cannot send a friend request to this user." });
    }
    if (await areFriends(uid, toUid)) {
      return res.status(400).json({ error: "You are already friends." });
    }

    const [meSnap, targetSnap] = await Promise.all([userRoot(uid).get(), userRoot(toUid).get()]);
    if (!targetSnap.exists) return res.status(404).json({ error: "User not found." });
    const targetData = targetSnap.data() || {};
    const targetPrivacy = defaultPrivacy(targetData.privacy);
    if (!targetPrivacy.allowFriendRequests) {
      return res.status(403).json({ error: "This user is not accepting friend requests." });
    }

    // Check existing pending request in either direction
    const [existingOut, existingIn] = await Promise.all([
      db.collection("friendRequests").where("fromUid", "==", uid).where("toUid", "==", toUid).where("status", "==", "pending").limit(1).get(),
      db.collection("friendRequests").where("fromUid", "==", toUid).where("toUid", "==", uid).where("status", "==", "pending").limit(1).get(),
    ]);
    if (!existingOut.empty) {
      return res.status(200).json({ request: { id: existingOut.docs[0].id, status: "pending" } });
    }
    if (!existingIn.empty) {
      return res.status(400).json({ error: "This user already sent you a friend request. Check your Friend Requests tab." });
    }

    const reqId = newId("freq");
    const meData = meSnap.exists ? meSnap.data() : {};
    const fromName = meData.displayName || meData.name || "A learner";

    await db.collection("friendRequests").doc(reqId).set({
      id: reqId,
      fromUid: uid,
      toUid,
      status: "pending",
      createdAt: serverTs(),
      updatedAt: serverTs(),
    });

    await createNotification(toUid, {
      type: "friend_request",
      title: "New friend request",
      body: `${fromName} sent you a friend request.`,
      href: "/friends?tab=requests",
      actorUid: uid,
      actorName: fromName,
    });

    void sendFriendRequestEmail({
      requestId: reqId,
      fromName,
      fromUsername: meData.username || null,
      toUid,
    }).catch(() => {});

    return res.status(201).json({ request: { id: reqId, status: "pending" } });
  }

  if (action === "accept_request") {
    const requestId = clipInline(body?.requestId, 120);
    if (!isSafeId(requestId)) return res.status(400).json({ error: "Invalid request ID." });

    const reqRef = db.collection("friendRequests").doc(requestId);
    let fromUid = null;
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(reqRef);
      if (!snap.exists) throw Object.assign(new Error("Friend request not found."), { statusCode: 404 });
      const r = snap.data();
      if (r.toUid !== uid) throw Object.assign(new Error("Not authorized."), { statusCode: 403 });
      if (r.status !== "pending") throw Object.assign(new Error("Request is no longer pending."), { statusCode: 400 });
      fromUid = r.fromUid;
      const pId = pairId(uid, fromUid);
      tx.update(reqRef, { status: "accepted", updatedAt: serverTs() });
      tx.set(db.collection("friendships").doc(pId), {
        id: pId,
        users: [uid, fromUid].sort(),
        createdAt: serverTs(),
      });
    });

    const meSnap = await userRoot(uid).get();
    const meName = meSnap.data()?.displayName || "Your friend";
    await createNotification(fromUid, {
      type: "friend_accepted",
      title: "Friend request accepted",
      body: `${meName} accepted your friend request.`,
      href: "/friends",
      actorUid: uid,
      actorName: meName,
    });

    return res.status(200).json({ accepted: true, friendUid: fromUid });
  }

  if (action === "reject_request") {
    const requestId = clipInline(body?.requestId, 120);
    if (!isSafeId(requestId)) return res.status(400).json({ error: "Invalid request ID." });
    const reqRef = db.collection("friendRequests").doc(requestId);
    const snap = await reqRef.get();
    if (!snap.exists) return res.status(404).json({ error: "Friend request not found." });
    const r = snap.data();
    if (r.toUid !== uid || r.status !== "pending") {
      return res.status(403).json({ error: "Not authorized to reject this request." });
    }
    await reqRef.update({ status: "rejected", updatedAt: serverTs() });
    return res.status(200).json({ rejected: true });
  }

  if (action === "cancel_request") {
    const requestId = clipInline(body?.requestId, 120);
    if (!isSafeId(requestId)) return res.status(400).json({ error: "Invalid request ID." });
    const reqRef = db.collection("friendRequests").doc(requestId);
    const snap = await reqRef.get();
    if (!snap.exists) return res.status(404).json({ error: "Friend request not found." });
    const r = snap.data();
    if (r.fromUid !== uid || r.status !== "pending") {
      return res.status(403).json({ error: "Not authorized to cancel this request." });
    }
    await reqRef.update({ status: "cancelled", updatedAt: serverTs() });
    return res.status(200).json({ cancelled: true });
  }

  if (action === "remove_friend") {
    const friendUid = clipInline(body?.friendUid, 120);
    if (!isSafeId(friendUid)) return res.status(400).json({ error: "Invalid friend ID." });
    await db.collection("friendships").doc(pairId(uid, friendUid)).delete();
    return res.status(200).json({ removed: true });
  }

  if (action === "block_user") {
    const targetUid = clipInline(body?.targetUid, 120);
    if (!isSafeId(targetUid) || targetUid === uid) {
      return res.status(400).json({ error: "Invalid user." });
    }
    await Promise.all([
      userRoot(uid).collection("blocked").doc(targetUid).set({ uid: targetUid, createdAt: serverTs() }),
      db.collection("friendships").doc(pairId(uid, targetUid)).delete(),
    ]);
    // Cancel any pending requests between them
    const [r1, r2] = await Promise.all([
      db.collection("friendRequests").where("fromUid", "==", uid).where("toUid", "==", targetUid).where("status", "==", "pending").get(),
      db.collection("friendRequests").where("fromUid", "==", targetUid).where("toUid", "==", uid).where("status", "==", "pending").get(),
    ]);
    const batch = db.batch();
    [...r1.docs, ...r2.docs].forEach((d) => batch.update(d.ref, { status: "cancelled", updatedAt: serverTs() }));
    await batch.commit();
    return res.status(200).json({ blocked: true });
  }

  if (action === "unblock_user") {
    const targetUid = clipInline(body?.targetUid, 120);
    if (!isSafeId(targetUid)) return res.status(400).json({ error: "Invalid user." });
    await userRoot(uid).collection("blocked").doc(targetUid).delete();
    return res.status(200).json({ unblocked: true });
  }

  if (action === "report_user" || action === "report_message") {
    const targetUid = clipInline(body?.targetUid, 120);
    const reason = clipInline(body?.reason, 120);
    const details = clip(body?.details || "", 800);
    const messageId = clipInline(body?.messageId || "", 120);
    const conversationId = clipInline(body?.conversationId || "", 120);

    if (!isSafeId(targetUid) || !reason) {
      return res.status(400).json({ error: "Target user and reason are required." });
    }

    const reportId = newId("rep");
    await db.collection("reports").doc(reportId).set({
      id: reportId,
      type: action,
      reporterUid: uid,
      targetUid,
      messageId: messageId || null,
      conversationId: conversationId || null,
      reason,
      details,
      status: "open",
      createdAt: serverTs(),
    });
    return res.status(201).json({ reported: true, id: reportId });
  }

  if (action === "mark_notifications_read") {
    const snap = await userRoot(uid).collection("notifications").where("read", "==", false).limit(50).get();
    if (!snap.empty) {
      const batch = db.batch();
      snap.docs.forEach((d) => batch.update(d.ref, { read: true }));
      await batch.commit();
    }
    return res.status(200).json({ marked: snap.size });
  }

  return res.status(400).json({ error: "Unknown social action." });
}

module.exports = {
  normalizeUsername,
  isValidUsername,
  pairId,
  isBlockedBetween,
  areFriends,
  getFriendUids,
  createNotification,
  defaultPrivacy,
  projectUserSummary,
  getVerifiedCrucibleStats,
  handleSocialGet,
  handleSocialPost,
};
