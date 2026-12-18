import { NextResponse } from "next/server";

export const dynamic = "force-static";

export async function GET() {
    const base = "https://mmitps.com";
    const routes = [
        "/", "/login", "/register", "/forgot-password",
        "/dashboard", "/dashboard/financial", "/dashboard/resources",
        "/admin", "/admin/plans", "/admin/users",
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${routes.map((r) => `  <url><loc>${base}${r}</loc></url>`).join("\n")}
</urlset>`;
    return new NextResponse(xml, {
        status: 200,
        headers: { "Content-Type": "application/xml" },
    });
}
