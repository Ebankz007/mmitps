"use client";

import { useState, useEffect } from "react";
import { BarChart3 } from "lucide-react";
import { tokenizationService, TokenPool } from "@/lib/api/tokenization";

export default function TokenPoolAnalyticsPage() {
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

    const raised = pools.reduce((s, p) => s + (Number(p.tokensSold) || 0) * (Number(p.tokenPrice) || 0), 0);
    const supplyValue = pools.reduce((s, p) => s + (Number(p.totalTokenSupply) || 0) * (Number(p.tokenPrice) || 0), 0);
    const openPools = pools.filter((p) => p.status === "open").length;
    const avgProgress = pools.length
        ? pools.reduce((s, p) => {
            const supply = Number(p.totalTokenSupply) || 0;
            return s + (supply > 0 ? Math.min(100, ((Number(p.tokensSold) || 0) / supply) * 100) : 0);
        }, 0) / pools.length
        : 0;

    const stats = [
        { label: "Total Pools", value: String(pools.length) },
        { label: "Open Pools", value: String(openPools) },
        { label: "Raised (Sold × Price)", value: `$${raised.toLocaleString(undefined, { maximumFractionDigits: 0 })}` },
        { label: "Supply Value", value: `$${supplyValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}` },
        { label: "Avg Funding Progress", value: `${avgProgress.toFixed(1)}%` },
    ];

    return (
        <div className="space-y-8 pb-20">
            <div>
                <div className="flex items-center gap-2 mb-3 text-amber-500 text-[10px] font-black uppercase tracking-[0.3em]">
                    <BarChart3 size={14} /> Tokenization Analytics
                </div>
                <h1 className="text-4xl font-black uppercase tracking-tight text-[var(--color-text-primary)]">Pool Analytics</h1>
                <p className="text-sm text-[var(--color-text-secondary)] mt-2">Metrics calculated live from recorded pool supply, sales, and prices.</p>
            </div>

            {loading ? (
                <div className="py-20 text-center text-sm text-[var(--color-text-muted)]">Loading analytics...</div>
            ) : (
                <>
                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                        {stats.map((s) => (
                            <div key={s.label} className="p-5 rounded-lg bg-surface border border-[var(--color-border)] text-center">
                                <p className="text-[10px] uppercase tracking-widest text-[var(--color-text-muted)]">{s.label}</p>
                                <p className="text-2xl font-black text-[var(--color-text-primary)] mt-2">{s.value}</p>
                            </div>
                        ))}
                    </div>
                    <div className="rounded-lg border border-[var(--color-border)] overflow-hidden">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="bg-white/[0.03] text-left text-[10px] uppercase tracking-widest text-[var(--color-text-muted)]">
                                    <th className="p-4">Pool</th><th className="p-4">Status</th><th className="p-4">Price</th><th className="p-4">Sold / Supply</th><th className="p-4">Raised</th>
                                </tr>
                            </thead>
                            <tbody>
                                {pools.length === 0 ? (
                                    <tr><td colSpan={5} className="p-6 text-center text-[var(--color-text-secondary)]">No pool data available.</td></tr>
                                ) : pools.map((p) => (
                                    <tr key={(p as any).id || (p as any)._id} className="border-t border-[var(--color-border)]">
                                        <td className="p-4 font-bold text-[var(--color-text-primary)]">{p.name}</td>
                                        <td className="p-4 uppercase text-xs">{p.status}</td>
                                        <td className="p-4">${Number(p.tokenPrice || 0).toLocaleString()}</td>
                                        <td className="p-4">{Number(p.tokensSold || 0).toLocaleString()} / {Number(p.totalTokenSupply || 0).toLocaleString()}</td>
                                        <td className="p-4">${((Number(p.tokensSold) || 0) * (Number(p.tokenPrice) || 0)).toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </div>
    );
}
