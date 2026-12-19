"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save } from "lucide-react";
import api from "@/lib/api";
import { toast } from "sonner";

export default function NewArticlePage() {
    const router = useRouter();
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        title: "",
        summary: "",
        content: "",
        thumbnail: "",
        category: "general",
        tags: "",
        publish: false,
    });

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.title.trim() || !form.content.trim()) {
            toast.error("Title and content are required.");
            return;
        }
        setSaving(true);
        try {
            const res = await api.post("/api/v1/news", {
                title: form.title,
                summary: form.summary,
                content: form.content,
                thumbnail: form.thumbnail || undefined,
                category: form.category,
                tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean),
            });
            const article = res.data?.data;
            const articleId = article?.id || article?._id;
            if (form.publish && articleId) {
                await api.put(`/api/v1/news/${articleId}`, { isPublished: true });
            }
            toast.success(form.publish ? "Article published successfully." : "Article saved as draft.");
            router.push("/admin/cms/news");
        } catch (err: any) {
            toast.error(err?.response?.data?.message || "Failed to create article.");
        } finally {
            setSaving(false);
        }
    };

    const inputCls = "w-full px-4 py-3 rounded-lg bg-[var(--color-surface-2)] border border-[var(--color-border)] text-sm text-[var(--color-text-primary)] focus:outline-none focus:border-pink-500/50";

    return (
        <div className="p-6 space-y-8 animate-in fade-in duration-500 pb-20 max-w-4xl mx-auto">
            <Link href="/admin/cms/news" className="inline-flex items-center gap-2 text-xs font-bold text-gray-400 hover:text-white uppercase tracking-widest">
                <ArrowLeft size={16} /> Back to News Articles
            </Link>
            <div>
                <h1 className="text-3xl font-black text-[var(--color-text-primary)] uppercase tracking-tight">New Article</h1>
                <p className="text-sm text-[var(--color-text-secondary)] mt-2">Create a platform news article. It can be saved as a draft or published immediately.</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 p-6 rounded-lg bg-surface border border-[var(--color-border)]">
                <div>
                    <label className="block text-[10px] font-black uppercase tracking-[2px] text-[var(--color-text-muted)] mb-2">Title *</label>
                    <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} placeholder="Article title" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-[10px] font-black uppercase tracking-[2px] text-[var(--color-text-muted)] mb-2">Category</label>
                        <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputCls}>
                            <option value="general">General</option>
                            <option value="forex">Forex</option>
                            <option value="crypto">Crypto</option>
                            <option value="stocks">Stocks</option>
                            <option value="economy">Economy</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-[10px] font-black uppercase tracking-[2px] text-[var(--color-text-muted)] mb-2">Tags (comma separated)</label>
                        <input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} className={inputCls} placeholder="forex, macro" />
                    </div>
                </div>
                <div>
                    <label className="block text-[10px] font-black uppercase tracking-[2px] text-[var(--color-text-muted)] mb-2">Summary</label>
                    <textarea value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} rows={3} className={inputCls} placeholder="Short article summary" />
                </div>
                <div>
                    <label className="block text-[10px] font-black uppercase tracking-[2px] text-[var(--color-text-muted)] mb-2">Thumbnail URL</label>
                    <input value={form.thumbnail} onChange={(e) => setForm({ ...form, thumbnail: e.target.value })} className={inputCls} placeholder="https://..." />
                </div>
                <div>
                    <label className="block text-[10px] font-black uppercase tracking-[2px] text-[var(--color-text-muted)] mb-2">Content *</label>
                    <textarea required value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} rows={12} className={inputCls} placeholder="Article body (HTML supported)" />
                </div>
                <label className="flex items-center gap-3 text-sm text-[var(--color-text-secondary)]">
                    <input type="checkbox" checked={form.publish} onChange={(e) => setForm({ ...form, publish: e.target.checked })} className="h-4 w-4" />
                    Publish immediately after saving
                </label>
                <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-pink-500 text-black font-black uppercase tracking-widest text-xs disabled:opacity-50">
                    <Save size={16} /> {saving ? "Saving..." : "Create Article"}
                </button>
            </form>
        </div>
    );
}
