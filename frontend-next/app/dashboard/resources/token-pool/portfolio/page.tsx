"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { ChevronLeft, Wallet, TrendingUp, Activity } from "lucide-react";
import { tokenizationService } from "@/lib/api/tokenization";
import { toast } from "sonner";

export default function TokenizationPortfolioPage() {
    const [investments, setInvestments] = useState<any[]>([]);
    const [poolsById, setPoolsById] = useState<Record<string, any>>({});
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        (async () => {
            try {
                const [invRes, poolRes] = await Promise.all([
                    tokenizationService.getMyInvestments().catch(() => []),
                    tokenizationService.getActivePools().catch(() => []),
                ]);
                setInvestments(Array.isArray(invRes) ? invRes : []);
                const map: Record<string, any> = {};
                for (const p of Array.isArray(poolRes) ? poolRes : []) map[p.id || p._id] = p;
                setPoolsById(map);
            } catch {
                toast.error("Failed to load your token holdings");
            } finally {
                setLoading(false);
            }
        })();
    }, []);

    const totalInvested = investments.reduce((s, i) => s + (Number(i.amountInvested) || 0), 0);
    const totalDividends = investments.reduce((s, i) => s + (Number(i.dividendsEarned) || 0), 0);
    const totalTokens = investments.reduce((s, i) => s + (Number(i.tokensPurchased) || 0), 0);

    const stats = [
        { label: "Total Invested", val: `$${totalInvested.toLocaleString(undefined, { maximumFractionDigits: 2 })}`, icon: Wallet, color: "text-[#10b981]" },
        { label: "Dividends Earned", val: `$${totalDividends.toLocaleString(undefined, { maximumFractionDigits: 2 })}`, icon: TrendingUp, color: "text-green-500" },
        { label: "Tokens Held", val: totalTokens.toLocaleString(), icon: Activity, color: "text-brand-400" },
    ];

    return (
        <div className="space-y-6">
            <div className="flex items-center gap-4">
                <Link href="/dashboard/resources/token-pool/all" className="p-2 bg-[var(--color-surface-2)] hover:bg-[var(--color-surface-3)] text-gray-400 hover:text-[var(--color-text-primary)] rounded-lg transition-all border border-[var(--color-border)]">
                    <ChevronLeft className="h-4 w-4" />
                </Link>
                <h1 className="text-xl font-black text-[var(--color-text-primary)] uppercase tracking-widest">My Tokenized Holdings</h1>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {stats.map((stat, idx) => (
                    <div key={idx} className="bg-surface border border-[var(--color-border)] p-6 rounded-lg">
                        <stat.icon className={`h-6 w-6 mb-4 ${stat.color}`} />
                        <div className="text-[10px] font-black text-[var(--color-text-muted)] uppercase tracking-widest">{stat.label}</div>
                        <div className="text-2xl font-black text-[var(--color-text-primary)] mt-1">{stat.val}</div>
                    </div>
                ))}
            </div>

            <div className="bg-surface border border-[var(--color-border)] rounded-lg overflow-hidden">
                <div className="px-8 py-6 border-b border-[var(--color-border)] bg-white/[0.02]">
                    <h3 className="text-sm font-black text-[var(--color-text-primary)] uppercase tracking-widest">Active Stakes</h3>
                </div>
                {loading ? (
                    <div className="p-10 text-center text-sm text-[var(--color-text-muted)]">Loading your holdings...</div>
                ) : investments.length === 0 ? (
                    <div className="p-10 text-center text-sm text-[var(--color-text-secondary)]">
                        No token investments yet.{" "}
                        <Link href="/dashboard/resources/token-pool/all" className="text-amber-500 font-bold underline underline-offset-4">Browse pools</Link>
                    </div>
                ) : (
                    <div className="divide-y divide-white/5">
                        {investments.map((inv) => {
                            const pool = poolsById[inv.poolId];
                            const amount = Number(inv.amountInvested) || 0;
                            const tokens = Number(inv.tokensPurchased) || 0;
                            return (
                                <div key={inv.id || inv._id} className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                                    <div>
                                        <p className="font-black text-[var(--color-text-primary)] uppercase tracking-tight">{pool?.name || "Token Pool"}</p>
                                        <p className="text-xs text-[var(--color-text-muted)] mt-1">Status: {inv.status || "active"} · Invested {inv.investedAt ? new Date(inv.investedAt).toLocaleDateString() : ""}</p>
                                    </div>
                                    <div className="flex gap-8 text-sm">
                                        <div><p className="text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">Amount</p><p className="font-black">${amount.toLocaleString()}</p></div>
                                        <div><p className="text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">Tokens</p><p className="font-black">{tokens.toLocaleString()}</p></div>
                                        <div><p className="text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">Dividends</p><p className="font-black text-emerald-400">${(Number(inv.dividendsEarned) || 0).toLocaleString()}</p></div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
