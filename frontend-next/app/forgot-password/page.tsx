"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Mail, Lock } from "lucide-react";

export default function ForgotPasswordPage() {
    const [email, setEmail] = useState("");
    const [loading, setLoading] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setError(null);
        setLoading(true);
        try {
            // Same-origin rewrite: /api/v1/* → Express backend (see next.config.js)
            const res = await fetch("/api/v1/auth/forgot-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email }),
            });
            const result = await res.json();
            if (!res.ok) throw new Error(result.message || "Failed to send reset link");
            // Non-enumerating: we never reveal whether the email exists.
            setSent(true);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "Failed to send reset link");
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="min-h-screen flex items-center justify-center bg-surface px-4 py-12">
            <div className="w-full max-w-md bg-surface-2 border border-[var(--color-border)] p-8 rounded-lg shadow-2xl">
                <div className="mb-8 flex items-center gap-2">
                    <button
                        onClick={() => (window.location.href = "/login")}
                        className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] transition-colors"
                    >
                        <ArrowLeft size={14} /> Back to Sign In
                    </button>
                </div>

                <div className="mb-10 text-center">
                    <div className="w-12 h-12 bg-amber-500/10 rounded-lg flex items-center justify-center mx-auto mb-6">
                        <Lock className="text-amber-500" size={24} />
                    </div>
                    <h1 className="text-3xl font-black text-[var(--color-text-primary)] tracking-tight uppercase">
                        Forgot Password
                    </h1>
                    <p className="mt-2 text-[var(--color-text-secondary)] text-sm font-bold">
                        Enter your email and we&apos;ll send a secure link to reset your password.
                    </p>
                </div>

                {sent ? (
                    <div className="text-center py-6">
                        <div className="w-20 h-20 bg-green-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
                            <Mail className="text-green-500" size={32} />
                        </div>
                        <p className="text-[var(--color-text-secondary)] mb-8">
                            If an account exists for <strong className="text-[var(--color-text-primary)]">{email}</strong>, a password-reset link has been sent to your inbox.
                        </p>
                        <button
                            onClick={() => { setSent(false); setEmail(""); }}
                            className="text-amber-500 hover:text-amber-400 font-bold flex items-center justify-center gap-2 mx-auto"
                        >
                            <ArrowLeft size={16} /> Send another link
                        </button>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-5">
                        <div>
                            <label className="block text-[10px] font-black uppercase tracking-[2px] text-[var(--color-text-muted)] mb-2">
                                Email Address
                            </label>
                            <input
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="w-full px-4 py-3 bg-[var(--color-surface-2)] border border-[var(--color-border)] rounded-lg text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-amber-500/50 transition-colors"
                                placeholder="name@company.com"
                            />
                        </div>

                        {error && (
                            <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-500 text-sm rounded-lg">
                                {error}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-4 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed text-black font-bold rounded-lg transition-all flex items-center justify-center gap-2"
                        >
                            {loading ? "Sending link…" : <>Send Reset Link <Mail size={18} /></>}
                        </button>
                    </form>
                )}

                <p className="mt-10 text-center text-sm text-[var(--color-text-secondary)]">
                    Remember your password?{" "}
                    <Link href="/login" className="text-amber-500 hover:text-amber-400 font-bold underline underline-offset-4">
                        Sign in
                    </Link>
                </p>
            </div>
        </main>
    );
}
