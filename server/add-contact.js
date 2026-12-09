const { applyCors, rateLimit, readJsonBody, sendError } = require("./_shared");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

module.exports = async function handler(req, res) {
  if (!applyCors(req, res, ["POST", "OPTIONS"])) return;

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(405).json({ error: "Method not allowed." });
  }

  if (!rateLimit(req, res, { name: "add-contact", limit: 10 })) return;

  let body;
  try {
    body = await readJsonBody(req, { maxBytes: 16 * 1024 });
  } catch (err) {
    return sendError(req, res, err, "Invalid JSON body.");
  }

  const rawEmail = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!rawEmail || rawEmail.length > 254 || !EMAIL_REGEX.test(rawEmail)) {
    return res.status(400).json({ error: "A valid email address is required." });
  }

  const cleanName =
    typeof body?.name === "string"
      ? body.name.replace(/[<>]/g, "").trim().slice(0, 100) || "Student"
      : "Student";

  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    return res.status(200).json({ success: true, message: "Contact service not configured (skipped)" });
  }

  try {
    const response = await fetch("https://api.brevo.com/v3/contacts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": apiKey,
      },
      body: JSON.stringify({
        email: rawEmail,
        attributes: {
          FIRSTNAME: cleanName,
        },
        listIds: [3],
        updateEnabled: false,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => null);
      if (response.status === 400 && errData?.code === "duplicate_parameter") {
        return res.status(200).json({ success: true, message: "Already subscribed" });
      }
      return res.status(response.status >= 500 ? 502 : 400).json({
        error: "Could not register contact right now.",
      });
    }

    return res.status(200).json({ success: true, message: "Added to Brevo" });
  } catch (error) {
    return sendError(req, res, error, "Server error");
  }
};
