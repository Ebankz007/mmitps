"use client";

import { useState, useEffect } from "react";
import { Coins, TrendingUp, Clock, ShieldCheck } from "lucide-react";
import { tokenizationService, TokenPool } from "@/lib/api/tokenization";
import { toast } from "sonner";

export default function TokenPoolAllPage() {
    const [pools, setPools] = useState<TokenPool[]>([]);
    const [loading, setLoading] = useState(true);

    const loadPools = async () => {
        try {
            const data = await tokenizationService.getActivePools();
            setPools(Array.isArray(data) ? data : []);
        } catch {
            setPools([]);
            toast.error("Failed to load token pools");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { loadPools(); }, []);

    const handleStake = async (pool: TokenPool) => {
        const poolId = (pool as any).id || (pool as any)._id;
        const raw = window.prompt(`Invest in ${pool.name} (USD). Token price: $${pool.tokenPrice}`);
        if (raw === null) return;
        const amount = parseFloat(raw);
        if (!(amount > 0)) { toast.error("Enter a valid amount"); return; }
        try {
            await tokenizationService.invest(poolId, amount);
            toast.success("Investment submitted successfully.");
            await loadPools();
        } catch (err: any) {
            toast.error(err?.response?.data?.message || "Investment failed");
        }
    };

    const totalRaised = pools.reduce((sum, p) => sum + (Number(p.tokensSold) || 0) * (Number(p.tokenPrice) || 0), 0);

    return (
        <div className="space-y-10 pb-20">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div>
                    <div className="flex items-center gap-2 mb-3 text-amber-500 text-[10px] font-black uppercase tracking-[0.3em]">
                        <Coins size={14} /> Tokenization Pool
                    </div>
                    <h1 className="text-4xl font-black uppercase tracking-tight text-[var(--color-text-primary)]">All Pools</h1>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-2">Live pools from the tokenization ledger.</p>
                </div>
                <div className="flex gap-4">
                    <div className="px-5 py-4 rounded-lg bg-[var(--color-surface-2)] border border-[var(--color-border)] text-center">
                        <p className="text-[10px] uppercase tracking-widest text-[var(--color-text-muted)]">Pools</p>
                        <p className="text-2xl font-black text-[var(--color-text-primary)]">{pools.length}</p>
                    </div>
                    <div className="px-5 py-4 rounded-lg bg-[var(--color-surface-2)] border border-[var(--color-border)] text-center">
                        <p className="text-[10px] uppercase tracking-widest text-[var(--color-text-muted)]">Raised</p>
                        <p className="text-2xl font-black text-amber-500">${totalRaised.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p>
                    </div>
                </div>
            </div>

            {loading ? (
                <div className="py-20 text-center text-sm text-[var(--color-text-muted)]">Loading pools...</div>
            ) : pools.length === 0 ? (
                <div className="py-20 text-center border border-dashed border-[var(--color-border)] rounded-lg text-[var(--color-text-secondary)]">No active token pools available.</div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {pools.map((pool) => {
                        const poolId = (pool as any).id || (pool as any)._id;
                        const supply = Number(pool.totalTokenSupply) || 0;
                        const sold = Number(pool.tokensSold) || 0;
                        const progress = supply > 0 ? Math.min(100, (sold / supply) * 100) : 0;
                        return (
                            <div key={poolId} className="p-6 rounded-lg bg-surface border border-[var(--color-border)] space-y-4">
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <h3 className="font-black text-[var(--color-text-primary)] uppercase tracking-tight">{pool.name}</h3>
                                        <p className="text-[10px] uppercase tracking-widest text-[var(--color-text-muted)] mt-1">{pool.assetType}</p>
                                    </div>
                                    <span className="px-2 py-1 rounded text-[9px] font-black uppercase bg-amber-500/10 text-amber-500 border border-amber-500/20">{pool.status}</span>
                                </div>
                                {pool.description && <p className="text-sm text-[var(--color-text-secondary)] line-clamp-3">{pool.description}</p>}
                                <div className="grid grid-cols-2 gap-3 text-sm">
                                    <div className="p-3 rounded bg-white/[0.02] border border-[var(--color-border)]">
                                        <p className="text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">Token Price</p>
                                        <p className="font-black text-amber-500">${Number(pool.tokenPrice || 0).toLocaleString()}</p>
                                    </div>
                                    <div className="p-3 rounded bg-white/[0.02] border border-[var(--color-border)]">
                                        <p className="text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">Expected Return</p>
                                        <p className="font-black text-emerald-400 flex items-center gap-1"><TrendingUp size={14} />{pool.expectedReturn || "—"}</p>
                                    </div>
                                </div>
                                <div>
                                    <div className="flex justify-between text-[10px] uppercase tracking-widest text-[var(--color-text-secondary)] mb-2">
                                        <span>Funding progress</span><span>{progress.toFixed(1)}%</span>
                                    </div>
                                    <div className="h-2 rounded-full bg-[var(--color-surface-2)] overflow-hidden">
                                        <div className="h-full bg-amber-500 rounded-full" style={{ width: `${progress}%` }} />
                                    </div>
                                    <p className="text-[11px] text-[var(--color-text-muted)] mt-2 flex items-center gap-1"><Clock size={12} />{pool.duration || "Duration not specified"}</p>
                                </div>
                                <button
                                    onClick={() => handleStake(pool)}
                                    disabled={pool.status !== "open"}
                                    className="w-full py-3 rounded-lg bg-amber-500 text-black font-black uppercase tracking-widest text-xs disabled:opacity-40 disabled:cursor-not-allowed hover:bg-amber-400 transition-colors flex items-center justify-center gap-2"
                                >
                                    <ShieldCheck size={16} /> {pool.status === "open" ? "Stake Now" : "Not Open"}
                                </button>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
