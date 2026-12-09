const { applyCors, rateLimit, readJsonBody, sendError } = require("./_shared");
const { verifyIdToken, checkAndIncrementAiAction } = require("./_admin");
const { handler: learnHub } = require("./_learn-hub");
const { aiComplete } = require("./_ai");

// api/study-session is also the mount point for the AI Learning Hub.
//
// Vercel turns every non-underscore file in /api into its own serverless
// function, and the Hobby plan caps a deployment at 12. Rather than delete a
// real feature or merge code into an unrelated endpoint, the Learning Hub is
// mounted here on a route parameter:
//
//   /api/study-session                 -> the original AI study session (unchanged)
//   /api/study-session?route=learn-hub -> the Learning Hub lesson planner + reviewer
//
// vercel.json rewrites the friendly /api/learn-hub path onto the second form, so
// the public URL is unchanged. Both live behind the same authentication, and the
// Learning Hub keeps its own implementation in api/_learn-hub.js.
module.exports = async function handler(req, res) {
  let route = "";
  try {
    route = String(req.query?.route || new URL(req.url || "/", "http://x").searchParams.get("route") || "");
  } catch (_) {
    route = "";
  }
  if (route === "learn-hub") return learnHub(req, res);

  return studySession(req, res);
};

async function studySession(req, res) {
  if (!applyCors(req, res, ["POST", "OPTIONS"])) return;

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(405).json({ error: "Method not allowed." });
  }

  if (!rateLimit(req, res, { name: "study-session", limit: 10 })) return;

  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const decoded = await verifyIdToken(token);
  if (!decoded || !decoded.uid) {
    return res.status(401).json({ error: "Not authenticated. Please sign in and try again." });
  }

  if (typeof checkAndIncrementAiAction === "function" && (process.env.FIREBASE_SERVICE_ACCOUNT || process.env.FIREBASE_SERVICE_ACCOUNT_KEY || process.env.GOOGLE_ADMIN_SA)) {
    try {
      const gate = await checkAndIncrementAiAction(decoded.uid, decoded);
      if (!gate.allowed) {
        return res.status(gate.status || 429).json({ error: gate.error });
      }
    } catch (err) {
      console.error("[study-session] quota check failed:", err?.message || err);
      return res.status(503).json({ error: "Usage service temporarily unavailable. Please retry in a moment." });
    }
  }

  try {
    const body = await readJsonBody(req);
    const rawSubject = body?.subject;
    const rawTopic = body?.topic;
    const durationMinutes = body?.durationMinutes;
    const rawGoal = body?.goal;

    if (!rawSubject || typeof rawSubject !== "string" || !rawSubject.trim()) {
      return res.status(400).json({ error: "A subject is required." });
    }
    if (!rawTopic || typeof rawTopic !== "string" || !rawTopic.trim()) {
      return res.status(400).json({ error: "A topic is required." });
    }
    const subject = rawSubject.trim().slice(0, 80);
    const topic = rawTopic.trim().slice(0, 140);
    const goal = typeof rawGoal === "string" ? rawGoal.trim().slice(0, 300) : "";

    const minutes = Math.min(Math.max(parseInt(durationMinutes, 10) || 25, 5), 120);

    const curriculumNote = `Curriculum guard: Only use key points that are plausible for ${subject} → ${topic} within standard school or university-prep scope. Do not invent chapters beyond standard syllabus. Keep practice questions solvable within ${minutes} minutes. Use LaTeX ($...$) for mathematical expressions.`;
    const prompt = `Create an AI-guided study session for a ${subject} student.

Subject: ${subject}
Topic: ${topic}
Session length: ${minutes} minutes
${goal ? `Student's focus goal: ${goal}` : ""}
${curriculumNote}

Return a strict JSON object (no markdown, no code fences) shaped exactly like:
{
  "title": "short session title (max 80 chars)",
  "objectives": ["2-3 specific things to master this session (each max 120 chars)"],
  "keyPoints": ["5-7 crisp key concepts for this topic (each max 140 chars)"],
  "practiceQuestions": ["3 short practice questions to test understanding (each max 180 chars)"],
  "focusTips": ["2-3 ways to stay focused for this session (each max 120 chars)"]
}

Make it specific to the topic, exam-relevant, and achievable within ${minutes} minutes. Do not hallucinate curriculum beyond the topic.`;

    let plan;
    try {
      const parsed = await aiComplete({
        messages: [
          { role: "system", content: "You are an expert study coach. Always return valid JSON without markdown formatting." },
          { role: "user", content: prompt },
        ],
        json: true,
        temperature: 0.6,
        maxTokens: 1200,
      });
      plan = parsed && typeof parsed === "object" ? parsed : {};
    } catch (e) {
      console.error("Failed to generate study session from AI provider:", e.message);
      plan = {};
    }

    // Validate: ensure arrays are strings, capped, no hallucinated extra fields (P2-13)
    const cleanArr = (arr, maxLen, maxItems) => (Array.isArray(arr) ? arr : []).filter(v => typeof v === "string" && v.trim()).map(s => String(s).trim().slice(0, maxLen)).slice(0, maxItems);
    res.status(200).json({
      plan: {
        title: String(plan.title || `${subject} — ${topic}`).slice(0, 80),
        objectives: cleanArr(plan.objectives, 120, 3),
        keyPoints: cleanArr(plan.keyPoints, 140, 7),
        practiceQuestions: cleanArr(plan.practiceQuestions, 180, 3),
        focusTips: cleanArr(plan.focusTips, 120, 3),
        subject: String(subject).slice(0, 80),
        topic: String(topic).slice(0, 120),
        durationMinutes: minutes,
        generatedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    return sendError(req, res, err, "Could not create a study session right now.");
  }
};