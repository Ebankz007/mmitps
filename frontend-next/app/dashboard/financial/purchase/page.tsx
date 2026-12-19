/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
"use client";

import { useEffect, useRef, useState } from "react";
import {
    ShoppingBag,
    Check,
    X,
    ArrowRight,
    Search,
    HelpCircle,
    ChevronDown,
    Loader2
} from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { useAuth } from "@/lib/auth-context";
import api from "@/lib/api";
import { toast } from "sonner";

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

interface Plan {
    _id: string;
    id?: string;
    name: string;
    code: string;
    price: number;
    currency: string;
    type: 'membership' | 'service';
    interval: 'month' | 'quarter' | 'year' | 'lifetime';
    allowedServices?: string[];
    description?: string;
}

export default function PurchasePage() {
    const { user, extendSession } = useAuth();
    const [plans, setPlans] = useState<Plan[]>([]);
    const [loading, setLoading] = useState(true);
    const [purchasing, setPurchasing] = useState<string | null>(null);
    const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
    const returnHandled = useRef(false);

    useEffect(() => {
        fetchPlans();
    }, []);

    useEffect(() => {
        if (returnHandled.current) return;
        returnHandled.current = true;
        const params = new URLSearchParams(window.location.search);
        const reference = params.get("payment_reference");
        const planCode = params.get("planCode");
        if (params.get("payment_status") === "success" && reference && planCode) {
            (async () => {
                try {
                    await api.post("/api/v1/subscriptions/subscribe", { planCode, paymentReference: reference });
                    toast.success("Payment confirmed — subscription activated.");
                    await extendSession();
                } catch (err: any) {
                    toast.error(err.response?.data?.message || "Payment received, but subscription activation is pending webhook verification.");
                } finally {
                    window.history.replaceState({}, "", window.location.pathname);
                }
            })();
        } else if (params.get("payment_status") === "cancelled") {
            toast.error("Subscription payment cancelled.");
            window.history.replaceState({}, "", window.location.pathname);
        }
    }, []);

    const fetchPlans = async () => {
        try {
            const res = await api.get("/api/v1/subscriptions/plans");
            if (res.data.success) {
                setPlans((res.data.data || []).map((p: any) => ({ ...p, _id: p._id || p.id })));
            }
        } catch (err) {
            console.error("Failed to fetch plans", err);
            toast.error("Failed to load available plans");
        } finally {
            setLoading(false);
        }
    };

    const handlePurchase = async (plan: Plan) => {
        const planId = (plan as any).id || plan._id;
        setPurchasing(planId);
        try {
            if (Number(plan.price) > 0) {
                const res = await api.post("/api/v1/subscriptions/checkout", {
                    planCode: plan.code,
                });
                const checkout = res.data?.data;
                if (checkout?.checkoutUrl) {
                    window.location.href = checkout.checkoutUrl;
                    return;
                }
                if (checkout?.reference) {
                    toast.info(`Checkout created (${checkout.reference}). Complete payment to activate your subscription.`);
                    return;
                }
                throw new Error("Payment provider did not return a checkout session.");
            }

            const res = await api.post("/api/v1/subscriptions/subscribe", {
                planCode: plan.code,
                billingCycle
            });

            if (res.data.success) {
                toast.success(`Successfully subscribed to ${plan.name}`);
                await extendSession(); // Refresh session to update user tier
            }
        } catch (err: any) {
            console.error("Purchase failed", err);
            toast.error(err.response?.data?.message || err.message || "Purchase failed. Please check your eligibility.");
        } finally {
            setPurchasing(null);
        }
    };

    const tierStyles = [
        { style: "border-[var(--color-border)] bg-[#0B0E14]", buttonStyle: "", textColor: "text-[var(--color-text-primary)]" },
        { style: "border-[#10b981]/50 bg-[#0B0E14] shadow-[0_0_30px_rgba(99,102,241,0.1)]", buttonStyle: "bg-gradient-to-r from-brand-500 to-brand-400", textColor: "text-[#10b981]" },
        { style: "border-[var(--color-border)] bg-[#0B0E14]", buttonStyle: "bg-gradient-to-r from-blue-600 to-brand-600", textColor: "text-brand-500" },
        { style: "border-[var(--color-border)] bg-[#0B0E14]", buttonStyle: "bg-gradient-to-r from-brand-500 to-rose-500", textColor: "text-brand-500" },
    ];
    const tiers = plans.map((plan, idx) => {
        const features = Array.isArray(plan.features)
            ? plan.features.map((f: any) => ({ text: String(f), included: true }))
            : plan.features && typeof plan.features === "object"
                ? Object.entries(plan.features).map(([k, v]: any) => ({ text: k, included: Boolean(v) }))
                : [{ text: `${plan.name} membership access`, included: true }];
        const currentName = (user?.tier || "").toLowerCase();
        return {
            name: plan.name.toUpperCase(),
            price: Number(plan.price) || 0,
            desc: plan.interval === "lifetime" ? "One-time payment" : `Billed ${plan.interval}`,
            popular: plans.length > 1 && idx === plans.length - 1,
            features,
            buttonText: Number(plan.price) === 0 ? "Current Plan" : "Subscribe Now",
            isCurrent: currentName === plan.name.toLowerCase() || currentName === String(plan.code || "").toLowerCase(),
            plan,
            ...tierStyles[idx % tierStyles.length],
        };
    });

    const faqs = [
        {
            q: "Can I cancel anytime?",
            a: "Yes, you can cancel your subscription at any time. You'll continue to have access until the end of your billing period."
        },
        {
            q: "Do you offer refunds?",
            a: "We offer a 7-day money-back guarantee for all paid plans. Contact support within 7 days of purchase for a full refund."
        },
        {
            q: "Can I switch plans?",
            a: "Yes, you can upgrade or downgrade your plan at any time. Changes will be prorated on your next billing cycle."
        }
    ];

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4">
                <Loader2 className="h-12 w-12 text-emerald-500 animate-spin" />
                <p className="text-gray-500 font-medium animate-pulse text-sm uppercase tracking-widest">Loading Strategic Plans...</p>
            </div>
        );
    }

    return (
        <div className="max-w-[1400px] mx-auto space-y-12 animate-in fade-in duration-700 pb-20">
            {/* Nav Breadcrumb */}
            <div className="flex items-center gap-2 text-[10px] font-bold text-gray-500 uppercase tracking-widest px-2">
                <ShoppingBag className="h-3 w-3 text-emerald-500" />
                <span>Financial</span>
                <span className="text-gray-700 mx-1">&gt;</span>
                <span className="text-emerald-400">Purchase</span>
            </div>

            {/* Header */}
            <div className="text-center space-y-4">
                <h1 className="text-4xl font-black tracking-tighter text-emerald-400 flex items-center justify-center gap-3">
                    Choose Your Plan
                </h1>
                <p className="text-gray-400 text-sm font-medium">Select the perfect plan for your trading journey</p>
            </div>

            {/* Billing Toggle */}
            <div className="flex items-center justify-center gap-4 py-4">
                <div className="bg-[#0B0E14] border border-[var(--color-border)] rounded-full p-1.5 flex items-center shadow-inner">
                    <button
                        onClick={() => setBillingCycle('monthly')}
                        className={cn(
                            "px-6 py-2 rounded-full text-xs font-bold transition-all",
                            billingCycle === 'monthly' ? "bg-emerald-500 text-[var(--color-text-primary)] shadow-lg shadow-emerald-500/20" : "text-gray-500 hover:text-[var(--color-text-primary)]"
                        )}
                    >
                        Monthly
                    </button>
                    <button
                        onClick={() => setBillingCycle('yearly')}
                        className={cn(
                            "px-6 py-2 rounded-full text-xs font-bold transition-all flex items-center gap-2",
                            billingCycle === 'yearly' ? "bg-emerald-500 text-[var(--color-text-primary)] shadow-lg shadow-emerald-500/20" : "text-gray-500 hover:text-[var(--color-text-primary)]"
                        )}
                    >
                        Yearly
                        <span className="text-[9px] font-black text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">Save 20%</span>
                    </button>
                </div>
            </div>

            {/* Tiers Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 px-2">
                {tiers.map((t) => (
                    <div
                        key={t.name}
                        className={cn(
                            "relative flex flex-col border rounded-lg p-8 transition-all duration-300 hover:-translate-y-2",
                            t.style
                        )}
                    >
                        {t.popular && (
                            <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-brand-600 text-[var(--color-text-primary)] text-[9px] font-black uppercase tracking-widest shadow-xl">
                                MOST POPULAR
                            </div>
                        )}

                        <div className="text-center mb-10">
                            <span className={cn("text-[10px] font-black uppercase tracking-[0.2em] mb-4 block", t.textColor)}>{t.name}</span>
                            <div className="text-5xl font-black text-[var(--color-text-primary)] tracking-tighter mb-1">
                                {t.price === 0 ? "Free" : `$${t.price.toLocaleString()}`}
                                {t.price > 0 && t.plan?.interval && t.plan.interval !== "lifetime" && <span className="text-xs text-gray-500 font-bold ml-1">/{t.plan.interval}</span>}
                            </div>
                            <p className="text-gray-500 text-[10px] font-bold uppercase tracking-widest">{t.desc}</p>
                        </div>

                        <div className="space-y-4 mb-10 flex-1">
                            {t.features.map((f, i) => (
                                <div key={i} className="flex items-center gap-3">
                                    {f.included ? (
                                        <Check className="h-4 w-4 text-emerald-500 shrink-0" />
                                    ) : (
                                        <X className="h-4 w-4 text-gray-800 shrink-0" />
                                    )}
                                    <span className={cn("text-xs font-medium", f.included ? "text-gray-300" : "text-gray-700")}>{f.text}</span>
                                </div>
                            ))}
                        </div>

                        <button
                            disabled={t.isCurrent || !t.plan}
                            onClick={() => {
                                if (t.plan) handlePurchase(t.plan);
                                else toast.error("Plan configuration not found on server");
                            }}
                            className={cn(
                                "w-full py-4 rounded-lg font-black uppercase tracking-widest text-[10px] transition-all",
                                t.isCurrent
                                    ? "bg-[var(--color-surface-2)] border border-[var(--color-border)] text-gray-500 cursor-default"
                                    : (t.buttonStyle || "bg-[var(--color-surface-2)] border border-[var(--color-border)] text-[var(--color-text-primary)] hover:bg-surface hover:text-black")
                            )}
                        >
                            {purchasing && t.plan && ((t.plan as any).id || t.plan._id) === purchasing ? (
                                <Loader2 className="h-4 w-4 animate-spin mx-auto" />
                            ) : (t.isCurrent ? "Current Plan" : t.buttonText)}
                        </button>
                    </div>
                ))}
            </div>

            {/* FAQ Section */}
            <div className="bg-[#0B0E14] border border-[var(--color-border)] rounded-lg p-8 md:p-12 shadow-2xl space-y-8">
                <div className="flex items-center gap-3">
                    <HelpCircle className="h-5 w-5 text-brand-400" />
                    <h2 className="text-[var(--color-text-primary)] font-black tracking-tight text-xl uppercase italic">Frequently Asked Questions</h2>
                </div>

                <div className="space-y-6">
                    {faqs.map((f, i) => (
                        <div key={i} className="space-y-2 border-b border-[var(--color-border)] pb-6 last:border-0 last:pb-0">
                            <h3 className="text-[var(--color-text-primary)] font-black text-sm">{f.q}</h3>
                            <p className="text-gray-500 text-xs leading-relaxed">{f.a}</p>
                        </div>
                    ))}
                </div>
            </div>

            {/* Footer Trust Banner */}
            <div className="flex flex-wrap items-center justify-center gap-12 opacity-30 grayscale pt-10">
                <div className="flex items-center gap-2">
                    <Check className="h-5 w-5" />
                    <span className="text-[10px] font-black uppercase tracking-widest">SSL Secure</span>
                </div>
                <div className="flex items-center gap-2">
                    <Check className="h-5 w-5" />
                    <span className="text-[10px] font-black uppercase tracking-widest">Instant Activation</span>
                </div>
                <div className="flex items-center gap-2">
                    <Check className="h-5 w-5" />
                    <span className="text-[10px] font-black uppercase tracking-widest">24/7 Monitoring</span>
                </div>
            </div>
        </div>
    );
}
