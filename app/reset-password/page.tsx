"use client";
import { useEffect, useRef, useState } from "react";
import { useTurnstile } from "../components/turnstile";
import { ArrowLeft, ArrowRight, CircleCheck, LoaderCircle, MailCheck } from "lucide-react";
import SignInArt from "../components/sign-in-art";
import { EntryEmail, EntryPassword } from "../components/entry-fields";
import { getSceneClient, signOutScene } from "../../lib/auth/client";
import { openPasswordReset, requestPasswordReset, saveResetPassword, passwordResetNeedsMfa, PasswordResetMfaRequired } from "../../lib/auth/password-reset";
import { VerifyTwoFactor } from "../components/two-factor";

export default function ResetPasswordPage() {
  const [phase, setPhase] = useState<"loading" | "request" | "sent" | "verify" | "reset" | "done">("loading");
  const [email, setEmail] = useState(""), [password, setPassword] = useState(""), [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const started = useRef(false);
  const captcha = useTurnstile();
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute("data-theme");
    root.dataset.theme = "electric-yellow";
    return () => {
      if (previous) root.dataset.theme = previous;
      else root.removeAttribute("data-theme");
    };
  }, []);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    getSceneClient().then(async client => {
      const verified = await openPasswordReset(client, location.href, address => history.replaceState(null, "", address));
      setPhase(!verified ? "request" : await passwordResetNeedsMfa(client) ? "verify" : "reset");
    })
      .catch(() => { setError("This reset link could not be verified. Request another email and open it in this browser."); setPhase("request"); });
  }, []);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if ((phase === "request" && !captcha.ready) || busy || (phase !== "request" && phase !== "reset")) return;
    setBusy(true); setError("");
    try {
      const client = await getSceneClient();
      if (phase === "request") {
        await requestPasswordReset(client, email, location.origin, captcha.token);
        setPhase("sent");
      } else {
        await saveResetPassword(client, password, confirmation);
        setPassword(""); setConfirmation(""); setPhase("done");
        // The new password has saved even if the local sign-out cannot finish.
        await signOutScene().catch(() => {});
      }
    } catch (e) {
      if (e instanceof PasswordResetMfaRequired) { setPhase("verify"); setPassword(""); setConfirmation(""); }
      setError(e instanceof Error ? e.message : "Please try again.");
    }
    finally { if (phase === "request") captcha.reset(); setBusy(false); }
  }
  const heading = {
    loading: "Reset your password.",
    request: "Reset your password.",
    sent: "Check your email.",
    verify: "Confirm it’s you.",
    reset: "Choose a new password.",
    done: "Password updated.",
  }[phase];
  const complete = phase === "sent" || phase === "done";
  return (
    <main id="main" tabIndex={-1} data-theme="electric-yellow" className="account-page scene-entry entry-recovery">
      <SignInArt enabled={phase !== "loading"} />
      <section className="account-card">
        {phase === "sent" && <MailCheck className="entry-status-icon" aria-hidden="true" />}
        {phase === "done" && <CircleCheck className="entry-status-icon" aria-hidden="true" />}
        <h1>{heading}</h1>
        {phase === "loading" ? (
          <p role="status">Checking your reset link…</p>
        ) : phase === "verify" ? (
          <>
            <p className="account-intro">Verify your authenticator code to continue with the password reset.</p>
            <VerifyTwoFactor onVerified={() => { void (async () => {
              try {
                const client = await getSceneClient();
                if (await passwordResetNeedsMfa(client)) throw new PasswordResetMfaRequired();
                setError(""); setPhase("reset");
              } catch (e) { setError(e instanceof Error ? e.message : "Your code could not be checked. Try again."); }
            })(); }} />
          </>
        ) : complete ? (
          <p role="status" className="account-intro">
            {phase === "sent"
              ? "If an account exists for that email, you’ll receive a reset link. Open it in this browser. Check your junk folder if you can’t find it."
              : "You can now sign in with your new password."}
          </p>
        ) : (
          <>
            <p className="account-intro">
              {phase === "request" ? "Enter the email you use for Scene and we’ll send you a reset link."
                : "Use 12–128 characters. Your authenticator settings stay in place."}
            </p>
            <form className="account-form" onSubmit={submit}>
              {phase === "request" ? (
                <>
                  <EntryEmail label="Email" value={email} onChange={setEmail} />
                  <p className="fine-print form-privacy-note">Used for account recovery. <a href="/privacy">Privacy Policy</a></p>
                  {captcha.element}
                </>
              ) : (
                <>
                  <EntryPassword label="New password" value={password} onChange={setPassword} />
                  <EntryPassword label="Confirm password" value={confirmation} onChange={setConfirmation} confirm />
                </>
              )}
              <button className="button primary" disabled={busy || (phase === "request" && !captcha.ready)}>
                {busy && <LoaderCircle className="spin" size={18} aria-hidden="true" />}
                {busy ? "One moment…" : phase === "request" ? "Email me a reset link" : "Save new password"}
                <ArrowRight size={20} aria-hidden="true" />
              </button>
            </form>
          </>
        )}
        {error && <p className="error-notice" role="alert">{error}</p>}
        {complete ? (
          <a className="button primary" href="/">Back to sign in <ArrowRight size={20} aria-hidden="true" /></a>
        ) : (
          <p className="account-help">
            <a className="text-button" href="/"><ArrowLeft size={17} aria-hidden="true" /> Back to sign in</a>
          </p>
        )}
      </section>
    </main>
  );
}
