"use client";

import { signIn } from "next-auth/react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import LogoMark from "@/components/ui/LogoMark";

export default function LoginForm() {
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"email" | "otp">("email");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (step === "email") {
        // request OTP
        const res = await fetch("/api/auth/send-otp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });

        if (res.ok) {
          setStep("otp");
        } else {
          const err = await res.json();
          setError(err.error ?? "Failed to send OTP");
        }
      } else {
        // step === "otp"
        const result = await signIn("credentials", {
          email,
          otp,
          redirect: false,
        });

        if (result?.ok) {
          router.push("/admin");
          router.refresh();
        } else {
          setError("Invalid OTP or expired. Please try again.");
        }
      }
    } catch (err) {
      setError("An unexpected error occurred. Please try again.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const steps = ["Email", "Code"] as const;
  const current = step === "email" ? 0 : 1;

  return (
    <div className="page-head flex justify-center px-4 pb-20">
      <div className="w-full max-w-[460px]" data-enter="">
        <div className="contact-panel rounded-[32px] p-2.5">
          <form
            onSubmit={handleSubmit}
            className="bg-surface flex w-full flex-col gap-6 rounded-[24px] p-7 shadow-[0_30px_60px_-40px_rgba(10,11,31,0.4)] sm:p-9"
          >
            <div className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-3">
                <LogoMark className="h-8 w-8" />
                <span className="text-text-muted font-mono text-xs tracking-[0.08em] uppercase">
                  Portfolio admin
                </span>
              </span>
              <ol className="flex gap-1.5" aria-label="Sign-in steps">
                {steps.map((label, i) => (
                  <li
                    key={label}
                    aria-current={i === current ? "step" : undefined}
                    className={`h-[3px] w-8 rounded-full transition-colors duration-300 ${
                      i <= current ? "bg-primary" : "bg-line"
                    }`}
                  >
                    <span className="sr-only">{label}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div>
              <h1 className="text-[clamp(2rem,5vw,2.75rem)]">
                {step === "email" ? "Sign In" : "Verify"}
              </h1>
              <p className="text-text-secondary mt-2">
                {step === "email"
                  ? "Enter your email to receive a one-time code."
                  : `Enter the 6-digit code sent to ${email}.`}
              </p>
            </div>

            {error && (
              <div className="alert" role="alert">
                <AlertCircle
                  aria-hidden="true"
                  className="text-signal mt-0.5 h-4 w-4 flex-none"
                />
                <span className="min-w-0 break-words">{error}</span>
              </div>
            )}

            {step === "email" ? (
              <div className="flex flex-col gap-4">
                <div>
                  <label htmlFor="admin-email" className="field-label">
                    Email address
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@example.com"
                    required
                    disabled={loading}
                    className="glass-input"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="btn btn-primary w-full"
                >
                  {loading ? "Sending..." : "Request OTP"}
                  {loading ? (
                    <Loader2
                      aria-hidden="true"
                      className="btn-icon animate-spin"
                    />
                  ) : (
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  )}
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div>
                  <label htmlFor="admin-otp" className="field-label">
                    Verification code
                  </label>
                  <input
                    id="admin-otp"
                    type="text"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="Enter 6-digit code"
                    required
                    maxLength={6}
                    disabled={loading}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    className="glass-input text-center font-mono text-xl tracking-[0.5em] tabular-nums placeholder:font-sans placeholder:text-base placeholder:tracking-normal"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="btn btn-primary w-full"
                >
                  {loading ? "Verifying..." : "Verify & Login"}
                  {loading && (
                    <Loader2
                      aria-hidden="true"
                      className="btn-icon animate-spin"
                    />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep("email");
                    setError(null);
                  }}
                  className="text-text-secondary hover:text-text inline-flex min-h-11 items-center justify-center gap-1.5 text-sm font-medium transition-colors"
                >
                  <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                  Change email
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
