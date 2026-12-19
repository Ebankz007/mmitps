"use client";

import { useState, useEffect } from "react";
import { ShieldCheck } from "lucide-react";
import { tokenizationService, TokenPool } from "@/lib/api/tokenization";

export default function TokenPoolInsurancePage() {
    const [pools, setPools] = useState<TokenPool[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        (async () => {
            try {
                const data = await tokenizationService.getActivePools();
                setPools(Array.isArray(data) ? data : []);
            } catch {
                setPools([]);
            } finally {
                setLoading(false);
            }
        })();
    }, []);

    return (
        <div className="space-y-8 pb-20">
            <div>
                <div className="flex items-center gap-2 mb-3 text-amber-500 text-[10px] font-black uppercase tracking-[0.3em]">
                    <ShieldCheck size={14} /> Tokenization Insurance
                </div>
                <h1 className="text-4xl font-black uppercase tracking-tight text-[var(--color-text-primary)]">Pool Coverage</h1>
                <p className="text-sm text-[var(--color-text-secondary)] mt-2">
                    Funding status per pool, calculated from recorded token sales. No coverage amount is represented unless backed by pool records.
                </p>
            </div>

            {loading ? (
                <div className="py-20 text-center text-sm text-[var(--color-text-muted)]">Loading pool coverage...</div>
            ) : pools.length === 0 ? (
                <div className="p-8 rounded-lg border border-dashed border-[var(--color-border)] text-center text-[var(--color-text-secondary)]">No token pools are currently recorded.</div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {pools.map((pool) => {
                        const supply = Number(pool.totalTokenSupply) || 0;
                        const sold = Number(pool.tokensSold) || 0;
                        const raised = sold * (Number(pool.tokenPrice) || 0);
                        const progress = supply > 0 ? Math.min(100, (sold / supply) * 100) : 0;
                        return (
                            <div key={(pool as any).id || (pool as any)._id} className="p-6 rounded-lg bg-surface border border-[var(--color-border)] space-y-3">
                                <div className="flex items-start justify-between gap-3">
                                    <h3 className="font-black uppercase tracking-tight text-[var(--color-text-primary)]">{pool.name}</h3>
                                    <span className="px-2 py-1 rounded text-[9px] font-black uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">{pool.status}</span>
                                </div>
                                <div className="grid grid-cols-3 gap-3 text-center text-sm">
                                    <div><p className="text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">Raised</p><p className="font-black">${raised.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p></div>
                                    <div><p className="text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">Tokens Sold</p><p className="font-black">{sold.toLocaleString()}</p></div>
                                    <div><p className="text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]">Funded</p><p className="font-black">{progress.toFixed(1)}%</p></div>
                                </div>
                                <div className="h-2 rounded-full bg-[var(--color-surface-2)] overflow-hidden">
                                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${progress}%` }} />
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
