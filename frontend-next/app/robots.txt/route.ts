import { NextResponse } from "next/server";

export const dynamic = "force-static";

export async function GET() {
    return new NextResponse(
        `User-agent: *\nAllow: /\nSitemap: https://mmitps.com/sitemap.xml`,
        {
            status: 200,
            headers: { "Content-Type": "text/plain" },
        }
    );
}
