/**
 * Learning Allied — Server-Side Transactional Email Service
 *
 * Uses Brevo Transactional Email API (v3/smtp/email) with BREVO_API_KEY.
 * Sender identity: Learning Allied Team <team@learningallied.world>
 * Enforces idempotency via Firestore `emailLogs/{key}` so duplicate
 * notifications are never dispatched.
 */

const { firestore, serverTs, clipInline } = require("./common");

const SENDER_EMAIL = "team@learningallied.world";
const SENDER_NAME = "Learning Allied Team";
const APP_ORIGIN = "https://www.learningallied.world";

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildEmailLayout({ title, preheader, bodyHtml, ctaLabel, ctaHref, footerNote }) {
  const safeTitle = escapeHtml(title);
  const safePreheader = escapeHtml(preheader || title);
  const safeCtaLabel = ctaLabel ? escapeHtml(ctaLabel) : "";
  const safeCtaHref = ctaHref || APP_ORIGIN;
  const safeFooter = escapeHtml(
    footerNote || "You received this email because of your Learning Allied account settings."
  );

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:0;background:#0a0a0a;color:#fafafa;font-family:-apple-system,BlinkMacSystemFont,'Inter','Segoe UI',Roboto,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${safePreheader}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0a0a0a;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#111111;border:1px solid #262626;border-radius:14px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px;border-bottom:1px solid #222222;">
              <div style="font-size:15px;font-weight:700;letter-spacing:-0.02em;color:#fafafa;">
                Learning Allied
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;font-weight:600;color:#fafafa;">${safeTitle}</h1>
              <div style="font-size:14.5px;line-height:1.6;color:#d4d4d8;">
                ${bodyHtml}
              </div>
              ${
                safeCtaLabel
                  ? `<div style="margin-top:24px;">
                      <a href="${safeCtaHref}" style="display:inline-block;padding:11px 20px;background:#fafafa;color:#0a0a0a;text-decoration:none;font-size:13.5px;font-weight:600;border-radius:8px;">
                        ${safeCtaLabel}
                      </a>
                    </div>`
                  : ""
              }
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;border-top:1px solid #222222;font-size:12px;line-height:1.5;color:#71717a;">
              ${safeFooter}<br/>
              <a href="${APP_ORIGIN}/settings" style="color:#a1a1aa;text-decoration:underline;">Manage notification preferences</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Claims an idempotency key in Firestore so an email event is sent at most once.
 */
async function claimIdempotencyKey(key, meta = {}) {
  if (!key) return true;
  const safeKey = String(key).replace(/[^A-Za-z0-9_:-]/g, "_").slice(0, 140);
  const ref = firestore().collection("emailLogs").doc(safeKey);
  try {
    await ref.create({
      key: safeKey,
      ...meta,
      createdAt: serverTs(),
    });
    return true;
  } catch (err) {
    // ALREADY_EXISTS (code 6) means this notification was already claimed
    if (err?.code === 6 || String(err?.message || "").includes("ALREADY_EXISTS")) {
      return false;
    }
    console.warn("[email] idempotency claim warning:", err?.message || err);
    return false;
  }
}

async function dispatchBrevoEmail({ toEmail, toName, subject, htmlContent, textContent, idempotencyKey, eventType, recipientUid }) {
  const cleanEmail = typeof toEmail === "string" ? toEmail.trim().toLowerCase() : "";
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    return { sent: false, reason: "invalid_recipient" };
  }

  if (idempotencyKey) {
    const claimed = await claimIdempotencyKey(idempotencyKey, {
      eventType: eventType || "transactional",
      recipientUid: recipientUid || null,
      toEmail: cleanEmail,
      subject: clipInline(subject, 160),
    });
    if (!claimed) {
      return { sent: false, reason: "duplicate_suppressed" };
    }
  }

  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    console.info("[email] BREVO_API_KEY not configured; logged event:", eventType, cleanEmail);
    return { sent: false, reason: "provider_not_configured" };
  }

  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": apiKey,
      },
      body: JSON.stringify({
        sender: { name: SENDER_NAME, email: SENDER_EMAIL },
        to: [{ email: cleanEmail, name: clipInline(toName || "Learner", 100) }],
        subject: clipInline(subject, 180),
        htmlContent,
        textContent: clipInline(textContent, 2000),
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      console.warn("[email] Brevo SMTP API returned", response.status, errText.slice(0, 200));
      return { sent: false, reason: `provider_http_${response.status}` };
    }

    return { sent: true };
  } catch (err) {
    console.warn("[email] Brevo dispatch error:", err?.message || err);
    return { sent: false, reason: "network_error" };
  }
}

async function getRecipientInfo(uid) {
  const snap = await firestore().collection("users").doc(uid).get().catch(() => null);
  if (!snap || !snap.exists) return null;
  const data = snap.data() || {};
  return {
    uid,
    email: data.email || null,
    displayName: data.displayName || data.name || "Learner",
    emailPreferences: {
      friendRequests: data.emailPreferences?.friendRequests !== false,
      newMessages: data.emailPreferences?.newMessages !== false,
      streakLost: data.emailPreferences?.streakLost !== false,
      workspaceInvites: data.emailPreferences?.workspaceInvites !== false,
      productUpdates: data.emailPreferences?.productUpdates !== false,
    },
  };
}

async function sendWelcomeEmail({ uid, email, displayName }) {
  const safeName = clipInline(displayName || "there", 80);
  return dispatchBrevoEmail({
    toEmail: email,
    toName: safeName,
    subject: "Welcome to Learning Allied",
    idempotencyKey: `welcome_${uid}`,
    eventType: "account_created",
    recipientUid: uid,
    textContent: `Hi ${safeName}, welcome to Learning Allied! Your AI-powered learning and collaboration workspace is ready. Visit ${APP_ORIGIN}/home to get started.`,
    htmlContent: buildEmailLayout({
      title: `Welcome to Learning Allied, ${safeName}`,
      preheader: "Your AI-powered learning & collaboration workspace is ready.",
      bodyHtml: `<p style="margin:0 0 12px;">Your account is ready. You can now use Live Practice simulations, AI Research &amp; Planning, Skill Labs, and connect with friends in shared learning spaces.</p>
        <p style="margin:0;">Set up your public learning profile and username so friends can find and collaborate with you.</p>`,
      ctaLabel: "Open Your Workspace",
      ctaHref: `${APP_ORIGIN}/home`,
    }),
  });
}

async function sendFriendRequestEmail({ requestId, fromName, fromUsername, toUid }) {
  const recipient = await getRecipientInfo(toUid);
  if (!recipient?.email || !recipient.emailPreferences.friendRequests) {
    return { sent: false, reason: "opted_out_or_missing_email" };
  }
  const senderLabel = clipInline(fromName || "Someone", 80);
  const handle = fromUsername ? ` (@${clipInline(fromUsername, 40)})` : "";
  return dispatchBrevoEmail({
    toEmail: recipient.email,
    toName: recipient.displayName,
    subject: "You have a new friend request!",
    idempotencyKey: `friend_req_${requestId}`,
    eventType: "friend_request",
    recipientUid: toUid,
    textContent: `${senderLabel}${handle} sent you a friend request on Learning Allied. View request: ${APP_ORIGIN}/friends?tab=requests`,
    htmlContent: buildEmailLayout({
      title: "You have a new friend request!",
      preheader: `${senderLabel} sent you a friend request on Learning Allied.`,
      bodyHtml: `<p style="margin:0 0 12px;"><strong>${escapeHtml(senderLabel)}</strong>${escapeHtml(handle)} sent you a friend request on Learning Allied.</p>
        <p style="margin:0;">Accept the request to message each other, share Live Practice scores, and collaborate in shared learning spaces.</p>`,
      ctaLabel: "View Request",
      ctaHref: `${APP_ORIGIN}/friends?tab=requests`,
    }),
  });
}

/**
 * Throttled & batched new-message email: sends at most once per 15 minutes per
 * conversation+recipient so active chats never spam the user's inbox.
 */
async function sendNewMessageEmail({ conversationId, fromName, toUid, previewText }) {
  const recipient = await getRecipientInfo(toUid);
  if (!recipient?.email || !recipient.emailPreferences.newMessages) {
    return { sent: false, reason: "opted_out_or_missing_email" };
  }
  const bucket15m = Math.floor(Date.now() / (15 * 60 * 1000));
  const senderLabel = clipInline(fromName || "A friend", 80);
  const snippet = clipInline(previewText || "Sent you a message", 120);
  return dispatchBrevoEmail({
    toEmail: recipient.email,
    toName: recipient.displayName,
    subject: `New message from ${senderLabel} on Learning Allied`,
    idempotencyKey: `msg_${conversationId}_${toUid}_${bucket15m}`,
    eventType: "new_message",
    recipientUid: toUid,
    textContent: `${senderLabel} sent you a message on Learning Allied: "${snippet}". Open Messages: ${APP_ORIGIN}/messages?c=${conversationId}`,
    htmlContent: buildEmailLayout({
      title: `New message from ${senderLabel}`,
      preheader: snippet,
      bodyHtml: `<p style="margin:0 0 12px;"><strong>${escapeHtml(senderLabel)}</strong> sent you a message on Learning Allied:</p>
        <div style="padding:12px 14px;background:#18181b;border:1px solid #27272a;border-radius:8px;color:#e4e4e7;font-size:13.5px;">
          &ldquo;${escapeHtml(snippet)}&rdquo;
        </div>`,
      ctaLabel: "Reply in Messages",
      ctaHref: `${APP_ORIGIN}/messages?c=${encodeURIComponent(conversationId)}`,
    }),
  });
}

async function sendStreakLostEmail({ uid, brokenStreak, lastQualifyingDate }) {
  if (!brokenStreak || brokenStreak < 2 || !lastQualifyingDate) {
    return { sent: false, reason: "streak_too_short" };
  }
  const recipient = await getRecipientInfo(uid);
  if (!recipient?.email || !recipient.emailPreferences.streakLost) {
    return { sent: false, reason: "opted_out_or_missing_email" };
  }
  return dispatchBrevoEmail({
    toEmail: recipient.email,
    toName: recipient.displayName,
    subject: `Your ${brokenStreak}-day learning streak ended`,
    idempotencyKey: `streak_lost_${uid}_${lastQualifyingDate}`,
    eventType: "streak_lost",
    recipientUid: uid,
    textContent: `Your ${brokenStreak}-day learning streak on Learning Allied ended after ${lastQualifyingDate}. Complete a Live Practice session, Skill Lesson, or Quiz today to start a new streak: ${APP_ORIGIN}/home`,
    htmlContent: buildEmailLayout({
      title: `Your ${brokenStreak}-day streak ended`,
      preheader: "Start a fresh learning streak today on Learning Allied.",
      bodyHtml: `<p style="margin:0 0 12px;">Your <strong>${brokenStreak}-day</strong> learning streak ended because no qualifying learning activity was recorded yesterday (last active: ${escapeHtml(lastQualifyingDate)}).</p>
        <p style="margin:0;">Complete a Live Practice simulation, Skill Lesson, or Quiz today to start building a new streak.</p>`,
      ctaLabel: "Start a Fresh Streak",
      ctaHref: `${APP_ORIGIN}/home`,
    }),
  });
}

async function sendWorkspaceInviteEmail({ inviteId, workspaceId, workspaceName, inviterName, toUid }) {
  const recipient = await getRecipientInfo(toUid);
  if (!recipient?.email || !recipient.emailPreferences.workspaceInvites) {
    return { sent: false, reason: "opted_out_or_missing_email" };
  }
  const safeInviter = clipInline(inviterName || "A friend", 80);
  const safeWs = clipInline(workspaceName || "Shared Learning Space", 100);
  return dispatchBrevoEmail({
    toEmail: recipient.email,
    toName: recipient.displayName,
    subject: `${safeInviter} invited you to "${safeWs}"`,
    idempotencyKey: `ws_invite_${inviteId}`,
    eventType: "workspace_invite",
    recipientUid: toUid,
    textContent: `${safeInviter} invited you to collaborate in "${safeWs}" on Learning Allied. Accept or decline: ${APP_ORIGIN}/collab`,
    htmlContent: buildEmailLayout({
      title: `Invitation to "${safeWs}"`,
      preheader: `${safeInviter} invited you to a collaborative learning space.`,
      bodyHtml: `<p style="margin:0 0 12px;"><strong>${escapeHtml(safeInviter)}</strong> invited you to join the collaborative learning workspace <strong>${escapeHtml(safeWs)}</strong>.</p>
        <p style="margin:0;">Accept the invitation to share learning goals, resources, and a shared AI tutor with your group.</p>`,
      ctaLabel: "Review Invitation",
      ctaHref: `${APP_ORIGIN}/collab`,
    }),
  });
}

module.exports = {
  SENDER_EMAIL,
  SENDER_NAME,
  escapeHtml,
  buildEmailLayout,
  dispatchBrevoEmail,
  sendWelcomeEmail,
  sendFriendRequestEmail,
  sendNewMessageEmail,
  sendStreakLostEmail,
  sendWorkspaceInviteEmail,
};
