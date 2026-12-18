"use client";

export const dynamic = 'force-dynamic';

import { useState, useEffect, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, ArrowLeft, CheckCircle2 } from "lucide-react";
import { Suspense } from "react";

export default function ResetPasswordPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [token, setToken] = useState<string>("");
    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [loading, setLoading] = useState(false);
    const [done, setDone] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        setToken(searchParams.get("token") || "");
    }, [searchParams]);

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setError(null);
        if (!token) {
            setError("Missing reset token. Please request a new link.");
            return;
        }
        if (password !== confirm) {
            setError("Passwords do not match.");
            return;
        }
        if (password.length < 8) {
            setError("Password must be at least 8 characters.");
            return;
        }

        setLoading(true);
        try {
            // Same-origin rewrite: /api/v1/* → Express backend (see next.config.js)
            const res = await fetch(`/api/v1/auth/reset-password/${encodeURIComponent(token)}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ password }),
            });
            const result = await res.json();
            if (!res.ok) throw new Error(result.message || "Reset failed");
            setDone(true);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "Reset failed");
        } finally {
            setLoading(false);
        }
    }

    if (done) {
        return (
            <Suspense fallback={<div>Loading…</div>}>
                <main className="min-h-screen flex items-center justify-center bg-surface px-4 py-12">
                    <div className="w-full max-w-md bg-surface-2 border border-[var(--color-border)] p-8 rounded-lg shadow-2xl text-center">
                        <div className="w-16 h-16 bg-green-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
                            <CheckCircle2 className="text-green-500" size={32} />
                        </div>
                        <h1 className="text-3xl font-black text-[var(--color-text-primary)] tracking-tight uppercase">
                            Password reset
                        </h1>
                        <p className="mt-2 text-[var(--color-text-secondary)] text-sm font-bold">
                            Your password has been reset successfully. You can sign in now.
                        </p>
                        <button
                            onClick={() => router.push("/login")}
                            className="mt-8 w-full py-4 bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-lg transition-all"
                        >
                            Sign in
                        </button>
                    </div>
                </main>
            </Suspense>
        );
    }

    return (
        <Suspense fallback={<div>Loading…</div>}>
            <main className="min-h-screen flex items-center justify-center bg-surface px-4 py-12">
                <div className="w-full max-w-md bg-surface-2 border border-[var(--color-border)] p-8 rounded-lg shadow-2xl">
                    <div className="mb-8 flex items-center gap-2">
                        <button
                            onClick={() => router.push("/login")}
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
                            Reset Password
                        </h1>
                        <p className="mt-2 text-[var(--color-text-secondary)] text-sm font-bold">
                            Enter your new password below.
                        </p>
                    </div>

                    {error && (
                        <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-500 text-sm rounded-lg">
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-5">
                        <div>
                            <label className="block text-[10px] font-black uppercase tracking-[2px] text-[var(--color-text-muted)] mb-2">
                                New Password
                            </label>
                            <input
                                type="password"
                                required
                                minLength={8}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full px-4 py-3 bg-[var(--color-surface-2)] border border-[var(--color-border)] rounded-lg text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-amber-500/50 transition-colors"
                                placeholder="••••••••"
                            />
                            <p className="mt-1 text-[10px] font-bold text-[var(--color-text-muted)] uppercase tracking-widest">
                                Minimum 8 characters
                            </p>
                        </div>

                        <div>
                            <label className="block text-[10px] font-black uppercase tracking-[2px] text-[var(--color-text-muted)] mb-2">
                                Confirm Password
                            </label>
                            <input
                                type="password"
                                required
                                minLength={8}
                                value={confirm}
                                onChange={(e) => setConfirm(e.target.value)}
                                className="w-full px-4 py-3 bg-[var(--color-surface-2)] border border-[var(--color-border)] rounded-lg text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-amber-500/50 transition-colors"
                                placeholder="••••••••"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={loading || !token}
                            className="w-full py-4 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed text-black font-bold rounded-lg transition-all flex items-center justify-center gap-2"
                        >
                            <span>{loading ? "Resetting…" : "Reset Password"} <Lock size={18} /></span>
                        </button>
                    </form>
                </div>
            </main>
        </Suspense>
    );
}
