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

function buildEmailLayout({
  eyebrow,
  title,
  preheader,
  bodyHtml,
  contextCardHtml,
  ctaLabel,
  ctaHref,
  secondaryLabel,
  secondaryHref,
  footerNote,
  unsubscribeUrl,
  manageUrl,
}) {
  const safeEyebrow = eyebrow ? escapeHtml(eyebrow) : "Learning Allied";
  const safeTitle = escapeHtml(title);
  const safePreheader = escapeHtml(preheader || title);
  const safeCtaLabel = ctaLabel ? escapeHtml(ctaLabel) : "";
  const safeCtaHref = ctaHref || APP_ORIGIN;
  const safeSecondaryLabel = secondaryLabel ? escapeHtml(secondaryLabel) : "";
  const safeSecondaryHref = secondaryHref || "";
  const safeFooter = escapeHtml(
    footerNote || "You received this email because of your Learning Allied account settings."
  );
  const safeManageUrl = manageUrl || `${APP_ORIGIN}/settings`;
  const safeUnsubUrl = unsubscribeUrl || "";

  // Zero-width spaces prevent email clients from pulling body text into preview text
  const preheaderSpacer = "&nbsp;&zwnj;".repeat(42);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>${safeTitle}</title>
  <style>
    @media only screen and (max-width: 600px) {
      .la-outer { padding: 16px 10px !important; }
      .la-head, .la-body, .la-foot { padding-left: 20px !important; padding-right: 20px !important; }
      .la-h1 { font-size: 20px !important; }
    }
    @media (prefers-color-scheme: dark) {
      .la-bg { background-color: #09090b !important; }
      .la-card { background-color: #111114 !important; border-color: #27272a !important; }
      .la-border-b { border-bottom-color: #27272a !important; }
      .la-border-t { border-top-color: #27272a !important; }
      .la-eyebrow { color: #a1a1aa !important; }
      .la-h1 { color: #fafafa !important; }
      .la-copy { color: #d4d4d8 !important; }
      .la-ctx { background-color: #18181b !important; border-color: #27272a !important; }
      .la-cta { background-color: #fafafa !important; color: #09090b !important; }
      .la-foot-txt { color: #71717a !important; }
      .la-link { color: #a1a1aa !important; }
    }
  </style>
</head>
<body class="la-bg" style="margin:0;padding:0;background-color:#f4f4f5;color:#18181b;font-family:-apple-system,BlinkMacSystemFont,'Inter','Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${safePreheader}${preheaderSpacer}</div>
  <table role="presentation" class="la-bg la-outer" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f4f5;padding:36px 16px;">
    <tr>
      <td align="center">
        <!--[if mso]><table role="presentation" width="560" cellspacing="0" cellpadding="0" border="0"><tr><td><![endif]-->
        <table role="presentation" class="la-card" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e4e4e7;border-radius:14px;overflow:hidden;">
          <tr>
            <td class="la-head la-border-b" style="padding:20px 28px;border-bottom:1px solid #f0f0f2;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="font-size:13px;font-weight:700;letter-spacing:-0.01em;color:#09090b;" class="la-h1">
                    Learning Allied
                  </td>
                  <td align="right" class="la-eyebrow" style="font-size:11px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#71717a;">
                    ${safeEyebrow}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="la-body" style="padding:28px;">
              <h1 class="la-h1" style="margin:0 0 14px;font-size:22px;line-height:1.25;font-weight:700;letter-spacing:-0.025em;color:#09090b;">${safeTitle}</h1>
              <div class="la-copy" style="font-size:14.5px;line-height:1.65;color:#3f3f46;">
                ${bodyHtml}
              </div>
              ${contextCardHtml || ""}
              ${
                safeCtaLabel
                  ? `<div style="margin-top:24px;">
                      <a href="${escapeHtml(safeCtaHref)}" class="la-cta" style="display:inline-block;padding:12px 22px;background-color:#09090b;color:#ffffff;text-decoration:none;font-size:13.5px;font-weight:600;letter-spacing:-0.01em;border-radius:8px;">
                        ${safeCtaLabel}
                      </a>
                      ${
                        safeSecondaryLabel && safeSecondaryHref
                          ? `<a href="${escapeHtml(safeSecondaryHref)}" class="la-link" style="display:inline-block;margin-left:16px;font-size:13px;font-weight:500;color:#52525b;text-decoration:underline;">${safeSecondaryLabel}</a>`
                          : ""
                      }
                    </div>`
                  : ""
              }
            </td>
          </tr>
          <tr>
            <td class="la-foot la-border-t la-foot-txt" style="padding:18px 28px;border-top:1px solid #f0f0f2;font-size:12px;line-height:1.55;color:#71717a;">
              ${safeFooter}<br/>
              <a href="${escapeHtml(safeManageUrl)}" class="la-link" style="color:#52525b;text-decoration:underline;">Manage preferences</a>${
                safeUnsubUrl
                  ? ` &middot; <a href="${escapeHtml(safeUnsubUrl)}" class="la-link" style="color:#52525b;text-decoration:underline;">Unsubscribe</a>`
                  : ""
              }
            </td>
          </tr>
        </table>
        <!--[if mso]></td></tr></table><![endif]-->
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

async function dispatchBrevoEmail({
  toEmail,
  toName,
  subject,
  htmlContent,
  textContent,
  idempotencyKey,
  eventType,
  recipientUid,
  unsubscribeUrl,
}) {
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
    const payload = {
      sender: { name: SENDER_NAME, email: SENDER_EMAIL },
      to: [{ email: cleanEmail, name: clipInline(toName || "Learner", 100) }],
      subject: clipInline(subject, 180),
      htmlContent,
      textContent: clipInline(textContent, 2400),
    };
    if (unsubscribeUrl) {
      payload.headers = {
        "List-Unsubscribe": `<${unsubscribeUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      };
    }

    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": apiKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      console.warn("[email] Brevo SMTP API returned", response.status, errText.slice(0, 200));
      return { sent: false, reason: `provider_http_${response.status}` };
    }

    const resData = await response.json().catch(() => null);
    return { sent: true, messageId: resData?.messageId || null };
  } catch (err) {
    console.warn("[email] Brevo dispatch error:", err?.message || err);
    return { sent: false, reason: "network_error" };
  }
}

/**
 * Queries Brevo sender domain authentication status (SPF, DKIM, DMARC)
 * for learningallied.world without exposing API credentials.
 */
async function checkBrevoDomainHealth(domain = "learningallied.world") {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    return { configured: false, domain, reason: "BREVO_API_KEY missing" };
  }
  try {
    const resp = await fetch("https://api.brevo.com/v3/senders/domains", {
      method: "GET",
      headers: { "api-key": apiKey, Accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
    });
    if (!resp.ok) {
      return { configured: true, domain, ok: false, status: resp.status };
    }
    const data = await resp.json().catch(() => ({}));
    const domains = Array.isArray(data?.domains) ? data.domains : [];
    const match = domains.find(
      (d) => String(d.domain_name || "").toLowerCase() === domain.toLowerCase()
    );
    if (!match) {
      return { configured: true, domain, found: false, verified: false };
    }
    return {
      configured: true,
      domain,
      found: true,
      verified: Boolean(match.authenticated || match.verified),
      dkim: match.dns_records?.dkim_record?.status ?? null,
      spf: match.dns_records?.spf_record?.status ?? null,
      dmarc: match.dns_records?.dmarc_record?.status ?? null,
    };
  } catch (err) {
    return { configured: true, domain, ok: false, error: err?.message || "network_error" };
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

async function sendWelcomeEmail({ uid, email, displayName, proActive = false }) {
  const safeName = clipInline(displayName || "there", 80);
  const subject = proActive
    ? "Welcome to Learning Allied — your Pro access is ready"
    : "Welcome to Learning Allied — meet your new workspace";
  const proNoteHtml = proActive
    ? `<div style="margin:0 0 14px;padding:12px 14px;border-radius:10px;border:1px solid #d4d4d8;background-color:#fafafa;">
         <div style="font-size:12px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#18181b;margin-bottom:4px;">Pro access active</div>
         <div style="font-size:13px;color:#3f3f46;line-height:1.5;">Your Learning Allied Pro entitlement has been activated on your account. You can inspect your current plan and monthly credit balance anytime in Settings &amp; Usage.</div>
       </div>`
    : "";
  const proNoteText = proActive
    ? "\n\nYour Learning Allied Pro access is active on your account. Check your current plan and credit balance anytime in Usage & Settings."
    : "";

  return dispatchBrevoEmail({
    toEmail: email,
    toName: safeName,
    subject,
    idempotencyKey: `welcome_${uid}`,
    eventType: "account_created",
    recipientUid: uid,
    textContent: `Hi ${safeName},\n\nAI shouldn't just give you answers. It should help you learn, think, organize, and get things done.\n\nInside Learning Allied, you have one unified space:\n- AI Chat for research, coding, explanations, and brainstorming\n- Jarvis mode for personal plans, unfinished tasks, and ongoing work\n- Skills Labs, Live Practice, Friends, and Shared Spaces when you want to build with others${proNoteText}\n\nOpen your workspace and try asking Jarvis: "What should I work on first?"\n${APP_ORIGIN}/chat?mode=jarvis`,
    htmlContent: buildEmailLayout({
      eyebrow: proActive ? "Welcome · Pro" : "Welcome",
      title: `Glad you're here, ${safeName}`,
      preheader: "AI shouldn't just give you answers. It should help you learn, think, organize, and get things done.",
      bodyHtml: `${proNoteHtml}
        <p style="margin:0 0 12px;font-size:14px;line-height:1.6;">AI shouldn&rsquo;t just give you answers. It should help you learn, think, organize, and get things done.</p>
        <p style="margin:0 0 12px;font-size:14px;line-height:1.6;">Your workspace is set up with one unified <strong>AI Chat</strong> experience: switch to <strong>Chat</strong> for research, writing, and coding &mdash; or switch to <strong>Jarvis</strong> when you want a personal assistant connected to your actual plans, tasks, and files.</p>
        <p style="margin:0;font-size:14px;line-height:1.6;">Tip: when a task genuinely needs multiple specialists, open the <strong>+</strong> menu in Jarvis and choose <strong>Create AI Agent Team</strong>.</p>`,
      ctaLabel: "Open AI Chat & Jarvis",
      ctaHref: `${APP_ORIGIN}/chat?mode=jarvis`,
      secondaryLabel: "Privacy Policy",
      secondaryHref: `${APP_ORIGIN}/privacy-policy`,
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
        <div class="la-ctx" style="margin-top:14px;padding:14px 16px;background-color:#fafafa;border:1px solid #e4e4e7;border-radius:10px;font-size:13.5px;">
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
  checkBrevoDomainHealth,
  sendWelcomeEmail,
  sendFriendRequestEmail,
  sendNewMessageEmail,
  sendStreakLostEmail,
  sendWorkspaceInviteEmail,
};
