"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createUserWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  sendEmailVerification,
  updateProfile,
} from "firebase/auth";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { initFirebase } from "../../lib/firebase";
import { resolvePostAuthRoute } from "../../lib/auth-flow";
import { useAuth } from "../../components/AuthContext";
import { getStudyUrl, getWorkspaceUrl, isStudyHost } from "../../lib/workspace/host";

export default function SignupPage() {
  const router = useRouter();
  const { user: authUser, userData: authUserData, loading: authLoading } = useAuth();
  const [host, setHost] = useState("");
  const [step, setStep] = useState(1);

  useEffect(() => {
    setHost(window.location.host);
  }, []);

  useEffect(() => {
    if (authLoading || !authUser) return;
    let cancelled = false;
    let navTimer: number | undefined;
    (async () => {
      const target = await resolvePostAuthRoute(authUser, authUserData);
      if (cancelled) return;
      router.replace(target);
      navTimer = window.setTimeout(() => {
        if (window.location.pathname === "/signup") {
          window.location.replace(target);
        }
      }, 1200);
    })();
    return () => {
      cancelled = true;
      if (navTimer) window.clearTimeout(navTimer);
    };
  }, [authLoading, authUser, authUserData, router]);

  const studyHost = isStudyHost(host);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("");
  const [goal, setGoal] = useState("");
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim()) {
      setErrorMsg("Please enter your first name.");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setErrorMsg("Password must be at least 8 characters.");
      return;
    }
    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      setErrorMsg("Password must include at least one letter and one number.");
      return;
    }
    setErrorMsg("");
    setStep(2);
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!role) {
      setErrorMsg("Please select who you are.");
      return;
    }
    if (!goal) {
      setErrorMsg("Please select your main goal.");
      return;
    }
    if (!agreeTerms) {
      setErrorMsg("Please accept the terms and privacy policy to proceed.");
      return;
    }

    setLoading(true);
    setErrorMsg("");

    try {
      const { auth, db } = await initFirebase();
      if (!auth || !db) throw new Error("Firebase is not initialized.");

      const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
      let user = auth.currentUser;
      const normalizedEmail = email.trim().toLowerCase();

      // Avoid duplicate createUserWithEmailAndPassword if a previous attempt
      // created the Auth user and failed during Firestore profile creation.
      if (!user || (user.email || "").toLowerCase() !== normalizedEmail) {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        user = cred.user;
        await updateProfile(user, { displayName: fullName });
      }

      const isStudyChoice =
        studyHost ||
        role.startsWith("Student") ||
        goal.includes("Learning Allied Study");

      await setDoc(doc(db, "users", user.uid), {
        uid: user.uid,
        displayName: fullName || user.displayName || "Member",
        email: user.email,
        occupationRole: role || (studyHost ? "Student" : "Independent Learner"),
        primaryGoal: goal || "Learn & organize knowledge",
        goal: goal || "Learn & organize knowledge",
        defaultWorkspace: isStudyChoice ? "study" : "dashboard",
        plan: "free",
        createdAt: serverTimestamp(),
      }, { merge: true });

      try {
        await sendEmailVerification(user);
      } catch (err) {
        console.warn("Email verification send warning:", err);
      }

      router.replace("/verify-email");
    } catch (err: any) {
      console.error("Signup error:", err);
      let msg = "Could not create account. Please check your details.";
      if (err.code === "auth/email-already-in-use") {
        msg = "An account with this email already exists. Please log in.";
        setStep(1);
      } else if (err.code === "auth/weak-password") {
        msg = "Password should be at least 6 characters.";
        setStep(1);
      }
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignup = async () => {
    setGoogleLoading(true);
    setErrorMsg("");

    try {
      const { auth, db, googleProvider } = await initFirebase();
      if (!auth || !db) throw new Error("Firebase is not initialized.");

      let result;
      try {
        result = await signInWithPopup(auth, googleProvider);
      } catch (popupErr: any) {
        if (popupErr?.code === "auth/popup-blocked") {
          await signInWithRedirect(auth, googleProvider);
          return;
        }
        throw popupErr;
      }
      const user = result.user;

      if (user) {
        const isStudyFlow = studyHost;

        await setDoc(
          doc(db, "users", user.uid),
          {
            uid: user.uid,
            displayName: user.displayName || "Member",
            email: user.email,
            ...(studyHost ? { defaultWorkspace: "study" } : {}),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );

        if (!user.emailVerified) {
          router.replace("/verify-email");
        } else {
          router.replace(await resolvePostAuthRoute(user));
        }
      }
    } catch (err: any) {
      console.error("Google signup error:", err);
      if (
        err.code !== "auth/popup-closed-by-user" &&
        err.code !== "auth/cancelled-popup-request"
      ) {
        setErrorMsg("Google sign-in was not completed. Please try again.");
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  if (authUser && !authLoading) {
    return (
      <div
        className="ld-splash auth-gate-splash"
        role="status"
        aria-label="Redirecting to your workspace"
      >
        <div className="ld">
          <img
            src="/learningallied-white.svg"
            alt=""
            width={60}
            height={60}
            decoding="async"
          />
          <div className="ld-bar" />
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
        padding: "24px",
        background: "var(--bg-base, #000)",
      }}
    >
      <div style={{ marginBottom: 32 }}>
        <Link href="/" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none" }}>
          <img src="/learningallied-white.svg" alt="Learning Allied logo" className="logo-for-dark" width={38} height={38} style={{ width: 38, height: 38 }} />
          <img src="/learningallied-black.svg" alt="Learning Allied logo" className="logo-for-light" width={38} height={38} style={{ width: 38, height: 38 }} />
          <span style={{ fontSize: 20, fontWeight: 700, color: "var(--la-text, #fff)" }}>
            {studyHost ? "Learning Allied Study" : "Learning Allied"}
          </span>
        </Link>
      </div>

      <div
        className="auth-box"
        style={{
          width: "100%",
          maxWidth: 440,
          background: "var(--la-surface, #111113)",
          border: "1px solid var(--la-line, rgba(255,255,255,0.09))",
          borderRadius: 14,
          padding: "36px 32px",
          boxShadow: "0 20px 40px rgba(0,0,0,0.4)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: "var(--la-accent, #3b82f6)" }}>
            Step {step} of 2
          </span>
          <div style={{ display: "flex", gap: 4 }}>
            <span style={{ width: 24, height: 4, borderRadius: 2, background: "var(--la-accent, #3b82f6)" }} />
            <span style={{ width: 24, height: 4, borderRadius: 2, background: step === 2 ? "var(--la-accent, #3b82f6)" : "var(--la-line, rgba(255,255,255,0.16))" }} />
          </div>
        </div>

        {errorMsg && (
          <div
            id="authMsg"
            role="alert"
            style={{
              padding: "10px 14px",
              borderRadius: 10,
              fontSize: 13,
              marginBottom: 16,
              background: "rgba(239, 68, 68, 0.12)",
              border: "1px solid rgba(239, 68, 68, 0.3)",
              color: "#f87171",
            }}
          >
            {errorMsg}
          </div>
        )}

        {step === 1 ? (
          <form onSubmit={handleStep1Submit} noValidate>
            <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 8, color: "var(--la-text, #fff)" }}>
              {studyHost ? "Create your Study account" : "Create your account"}
            </h1>
            <p style={{ fontSize: 14, color: "var(--la-muted, #a1a1aa)", marginBottom: 24 }}>
              {studyHost
                ? "Set up your personal learning account for Learning Hub, Arena, Socratic AI Tutor, and spaced revision."
                : "Set up your AI workspace for research, planning, chat, and learning."}
            </p>

            <div className="auth-row-2">
              <div>
                <label style={{ display: "block", fontSize: 13, fontWeight: 500, marginBottom: 6, color: "var(--la-muted, #a1a1aa)" }}>
                  First name
                </label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Prem"
                  style={{
                    width: "100%",
                    padding: "12px",
                    borderRadius: 10,
                    border: "1px solid var(--la-line-strong, rgba(255,255,255,0.16))",
                    background: "var(--la-surface-2, #17171a)",
                    color: "var(--la-text, #fff)",
                    fontSize: 14,
                    outline: "none",
                  }}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 13, fontWeight: 500, marginBottom: 6, color: "var(--la-muted, #a1a1aa)" }}>
                  Last name
                </label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Jain"
                  style={{
                    width: "100%",
                    padding: "12px",
                    borderRadius: 10,
                    border: "1px solid var(--la-line-strong, rgba(255,255,255,0.16))",
                    background: "var(--la-surface-2, #17171a)",
                    color: "var(--la-text, #fff)",
                    fontSize: 14,
                    outline: "none",
                  }}
                />
              </div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: "block", fontSize: 13, fontWeight: 500, marginBottom: 6, color: "var(--la-muted, #a1a1aa)" }}>
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                style={{
                  width: "100%",
                  padding: "12px 14px",
                  borderRadius: 10,
                  border: "1px solid var(--la-line-strong, rgba(255,255,255,0.16))",
                  background: "var(--la-surface-2, #17171a)",
                  color: "var(--la-text, #fff)",
                  fontSize: 14,
                  outline: "none",
                }}
              />
            </div>

            <div style={{ marginBottom: 24 }}>
              <label style={{ display: "block", fontSize: 13, fontWeight: 500, marginBottom: 6, color: "var(--la-muted, #a1a1aa)" }}>
                Password (min 6 characters)
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                style={{
                  width: "100%",
                  padding: "12px 14px",
                  borderRadius: 10,
                  border: "1px solid var(--la-line-strong, rgba(255,255,255,0.16))",
                  background: "var(--la-surface-2, #17171a)",
                  color: "var(--la-text, #fff)",
                  fontSize: 14,
                  outline: "none",
                }}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{
                width: "100%",
                padding: "13px",
                borderRadius: 10,
                fontSize: 15,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Continue to Step 2 →
            </button>

            <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "16px 0", color: "var(--la-faint, #71717a)", fontSize: 13 }}>
              <div style={{ flex: 1, height: 1, background: "var(--la-line, rgba(255,255,255,0.09))" }} />
              <span>or</span>
              <div style={{ flex: 1, height: 1, background: "var(--la-line, rgba(255,255,255,0.09))" }} />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignup}
              disabled={googleLoading}
              className="btn btn-secondary"
              style={{
                width: "100%",
                padding: "12px",
                borderRadius: 10,
                fontSize: 14,
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                cursor: googleLoading ? "not-allowed" : "pointer",
              }}
            >
              <svg width={18} height={18} viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              <span>{googleLoading ? "Connecting…" : "Sign up with Google"}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleCreateAccount} noValidate>
            <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 8, color: "var(--la-text, #fff)" }}>
              {studyHost ? "Tell us what you are studying" : "Tell us how you work"}
            </h1>
            <p style={{ fontSize: 14, color: "var(--la-muted, #a1a1aa)", marginBottom: 24 }}>
              {studyHost
                ? "We'll tailor your Study Dashboard, Learning Hub, and curriculum recommendations."
                : "We'll tailor your Research, Planning, and Chat workspace defaults. You can change this anytime."}
            </p>

            <div style={{ marginBottom: 18 }}>
              <label style={{ display: "block", fontSize: 13, fontWeight: 500, marginBottom: 6, color: "var(--la-muted, #a1a1aa)" }}>
                What best describes you?
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                style={{
                  width: "100%",
                  padding: "12px",
                  borderRadius: 10,
                  border: "1px solid var(--la-line-strong, rgba(255,255,255,0.16))",
                  background: "var(--la-surface-2, #17171a)",
                  color: "var(--la-text, #fff)",
                  fontSize: 14,
                  outline: "none",
                }}
              >
                <option value="">Select an option</option>
                {studyHost ? (
                  <>
                    <option value="School / Board Student">School / Board Student</option>
                    <option value="Competitive Exam Aspirant">Competitive Exam Aspirant</option>
                    <option value="College / University Student">College / University Student</option>
                    <option value="Independent Learner">Independent Learner</option>
                    <option value="Educator / Mentor">Educator / Mentor</option>
                  </>
                ) : (
                  <>
                    <option value="Researcher / Scientist">Researcher / Scientist</option>
                    <option value="Professional / Knowledge Worker">Professional / Knowledge Worker</option>
                    <option value="Founder / Business Owner">Founder / Business Owner</option>
                    <option value="Student / Academic">Student / Academic</option>
                    <option value="Independent Learner">Independent Learner</option>
                    <option value="Creator / Writer">Creator / Writer</option>
                    <option value="Educator / Mentor">Educator / Mentor</option>
                    <option value="Other">Other</option>
                  </>
                )}
              </select>
            </div>

            <div style={{ marginBottom: 18 }}>
              <label style={{ display: "block", fontSize: 13, fontWeight: 500, marginBottom: 6, color: "var(--la-muted, #a1a1aa)" }}>
                My primary focus is…
              </label>
              <select
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                style={{
                  width: "100%",
                  padding: "12px",
                  borderRadius: 10,
                  border: "1px solid var(--la-line-strong, rgba(255,255,255,0.16))",
                  background: "var(--la-surface-2, #17171a)",
                  color: "var(--la-text, #fff)",
                  fontSize: 14,
                  outline: "none",
                }}
              >
                <option value="">Select an option</option>
                {studyHost ? (
                  <>
                    <option value="Master concepts step-by-step">Master concepts step-by-step</option>
                    <option value="Prepare for school or competitive exams">Prepare for school or competitive exams</option>
                    <option value="Build daily quiz & spaced review habits">Build daily quiz &amp; spaced review habits</option>
                    <option value="Diagnose and fix weak prerequisite topics">Diagnose and fix weak prerequisite topics</option>
                  </>
                ) : (
                  <>
                    <option value="Conduct deep research & synthesize sources">Conduct deep research &amp; synthesize sources</option>
                    <option value="Build structured roadmaps, schedules & strategies">Build structured roadmaps, schedules &amp; strategies</option>
                    <option value="Learn new subjects & explore ideas deeply">Learn new subjects &amp; explore ideas deeply</option>
                    <option value="Organize projects, notes & knowledge library">Organize projects, notes &amp; knowledge library</option>
                    <option value="Write, brainstorm & solve everyday problems">Write, brainstorm &amp; solve everyday problems</option>
                  </>
                )}
              </select>
            </div>

            <div style={{ marginBottom: 24 }}>
              <label style={{ display: "flex", alignItems: "flex-start", gap: 10, fontSize: 13, color: "var(--la-muted, #a1a1aa)", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={agreeTerms}
                  onChange={(e) => setAgreeTerms(e.target.checked)}
                  style={{ marginTop: 2 }}
                />
                <span>
                  I agree to the <Link href="/terms-of-use" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: "var(--la-text, #fff)", textDecoration: "underline" }}>Terms of Use</Link> and <Link href="/privacy-policy" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: "var(--la-text, #fff)", textDecoration: "underline" }}>Privacy Policy</Link>.
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary"
              style={{
                width: "100%",
                padding: "13px",
                borderRadius: 10,
                fontSize: 15,
                fontWeight: 700,
                marginBottom: 10,
                cursor: loading ? "not-allowed" : "pointer",
                opacity: loading ? 0.7 : 1,
              }}
            >
              {loading ? "Creating account…" : "Create account"}
            </button>

            <button
              type="button"
              onClick={() => setStep(1)}
              className="btn btn-secondary"
              style={{ width: "100%", padding: "12px", borderRadius: 10, fontSize: 14 }}
            >
              ← Back
            </button>
          </form>
        )}

        <p style={{ marginTop: 24, textAlign: "center", fontSize: 13.5, color: "var(--la-muted, #a1a1aa)" }}>
          Already have an account?{" "}
          <Link href="/login" style={{ color: "var(--la-accent, #3b82f6)", fontWeight: 600 }}>
            Log in
          </Link>
        </p>
        <p style={{ marginTop: 10, textAlign: "center", fontSize: 12.5, color: "var(--la-faint, #71717a)" }}>
          {studyHost ? (
            <>
              Want the Universal AI Workspace instead?{" "}
              <a href={getWorkspaceUrl("/signup", host)} style={{ color: "var(--la-muted, #a1a1aa)", textDecoration: "underline" }}>
                Go to learningallied.world ↗
              </a>
            </>
          ) : (
            <>
              Student looking for Study tools?{" "}
              <a href={getStudyUrl("/signup", host)} style={{ color: "var(--la-muted, #a1a1aa)", textDecoration: "underline" }}>
                Sign up on study.learningallied.world ↗
              </a>
            </>
          )}
        </p>
      </div>
    </div>
  );
}