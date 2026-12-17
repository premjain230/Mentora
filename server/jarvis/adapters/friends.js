/**
 * JARVIS Personal Context Engine — Friends Adapter
 *
 * Searches accepted friends, resolves similar names carefully (never assuming
 * two similar names refer to the same person), and retrieves permitted profiles.
 */

const { userRoot, firestore, isSafeId, clipInline } = require("../../workspace/common");
const {
  pairId,
  areFriends,
  isBlockedBetween,
  getFriendUids,
  projectUserSummary,
  buildPublicProfile,
  batchGetDocs,
} = require("../../workspace/social");

async function listFriends(uid) {
  const friendUids = await getFriendUids(uid);
  if (friendUids.length === 0) {
    return { friends: [], total: 0 };
  }
  const db = firestore();
  const [userSnaps, myBlockedSnap, revBlockSnaps] = await Promise.all([
    batchGetDocs(friendUids.map((fid) => userRoot(fid))),
    userRoot(uid).collection("blocked").limit(200).get().catch(() => ({ docs: [] })),
    batchGetDocs(friendUids.map((fid) => userRoot(fid).collection("blocked").doc(uid))),
  ]);

  const myBlocked = new Set((myBlockedSnap.docs || []).map((d) => d.id));
  const revBlocked = new Set(
    revBlockSnaps.filter((s) => s.exists).map((s) => s.ref.parent.parent.id)
  );

  const friends = [];
  for (const snap of userSnaps) {
    if (!snap.exists) continue;
    const fid = snap.id;
    if (myBlocked.has(fid) || revBlocked.has(fid)) continue;
    friends.push({
      ...projectUserSummary(fid, snap.data()),
      conversationId: pairId(uid, fid),
      href: `/messages?c=${encodeURIComponent(pairId(uid, fid))}`,
    });
  }

  friends.sort((a, b) => String(a.displayName).localeCompare(String(b.displayName)));
  return { friends, total: friends.length };
}

/**
 * Searches the authenticated user's accepted friends by name or @username.
 * Explicitly flags ambiguity when multiple plausible matches exist.
 */
async function searchFriends(uid, queryText = "") {
  const { friends } = await listFriends(uid);
  const raw = clipInline(queryText || "", 80);
  if (!raw) {
    return {
      matches: friends.slice(0, 15),
      total: friends.length,
      ambiguous: false,
      exactMatch: null,
    };
  }

  const qLower = raw.toLowerCase().replace(/^@+/, "");
  const tokens = qLower.split(/\s+/).filter(Boolean);

  const scored = [];
  for (const f of friends) {
    const nameLower = String(f.displayName || "").toLowerCase();
    const unameLower = String(f.username || "").toLowerCase();
    const firstName = nameLower.split(/\s+/)[0] || "";

    let score = 0;
    let matchType = "partial";

    if (unameLower && unameLower === qLower) {
      score = 120;
      matchType = "exact_username";
    } else if (nameLower === qLower) {
      score = 110;
      matchType = "exact_name";
    } else if (firstName && firstName === qLower) {
      score = 85;
      matchType = "first_name";
    } else if (nameLower.startsWith(qLower) || unameLower.startsWith(qLower)) {
      score = 70;
      matchType = "prefix";
    } else if (nameLower.includes(qLower) || unameLower.includes(qLower)) {
      score = 55;
      matchType = "substring";
    } else if (tokens.length > 0 && tokens.every((t) => nameLower.includes(t) || unameLower.includes(t))) {
      score = 45;
      matchType = "tokens";
    } else if (tokens.some((t) => t.length >= 2 && (nameLower.includes(t) || unameLower.includes(t)))) {
      score = 25;
      matchType = "partial_token";
    }

    if (score > 0) {
      scored.push({ ...f, matchScore: score, matchType });
    }
  }

  scored.sort((a, b) => b.matchScore - a.matchScore || String(a.displayName).localeCompare(String(b.displayName)));

  // Determine ambiguity:
  // If an exact @username or exact full displayName matches uniquely (and no other exact match), it's unambiguous.
  // If multiple friends match (e.g. "Aarav Kumar" and "Aarav Shah" for query "Aarav"), flag ambiguous = true!
  const topScore = scored[0]?.matchScore || 0;
  const topMatches = scored.filter((m) => m.matchScore >= Math.max(45, topScore - 15));
  const uniqueExact =
    scored.length >= 1 &&
    (scored[0].matchType === "exact_username" || scored[0].matchType === "exact_name") &&
    scored.filter((m) => m.matchType === scored[0].matchType).length === 1;

  const ambiguous = !uniqueExact && topMatches.length > 1;
  const exactMatch = uniqueExact ? scored[0] : scored.length === 1 ? scored[0] : null;

  return {
    matches: scored.slice(0, 10),
    total: scored.length,
    ambiguous,
    exactMatch,
    query: raw,
  };
}

async function getFriendDetails(uid, friendUid) {
  if (!isSafeId(friendUid)) {
    throw Object.assign(new Error("Invalid friend ID."), { statusCode: 400 });
  }
  if (friendUid !== uid) {
    const [friendsOk, blocked] = await Promise.all([
      areFriends(uid, friendUid),
      isBlockedBetween(uid, friendUid),
    ]);
    if (!friendsOk || blocked) {
      throw Object.assign(new Error("Access denied: user is not an accepted friend."), {
        statusCode: 403,
      });
    }
  }
  const result = await buildPublicProfile({ viewerUid: uid, targetUid: friendUid });
  if (result.error) {
    throw Object.assign(new Error(result.error), { statusCode: result.status || 404 });
  }
  return {
    friend: {
      ...result.profile,
      conversationId: friendUid !== uid ? pairId(uid, friendUid) : null,
      href: friendUid !== uid ? `/messages?c=${encodeURIComponent(pairId(uid, friendUid))}` : "/profile",
    },
  };
}

module.exports = {
  listFriends,
  searchFriends,
  getFriendDetails,
};
