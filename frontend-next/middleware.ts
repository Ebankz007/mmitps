import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

// ─── Protected route config ───────────────────────────────────────────────────
const PUBLIC_PATHS = ["/login", "/register", "/forgot-password", "/reset-password", "/api/auth", "/api/v1/plans", "/api/v1/tiers", "/api/v1/cms", "/privacy", "/terms", "/contact", "/performance", "/events"];

// /dashboard/admin/* hosts legacy admin screens (tiers, modules, coupons);
// they must be role-gated in the frontend just like /admin, otherwise regular
// users land on pages whose APIs all return 403 and which hang on loading.
const ADMIN_PATHS = ["/admin", "/dashboard/admin"];

function isPublic(pathname: string): boolean {
    if (pathname === "/") return true;
    return PUBLIC_PATHS.some((p) => pathname.startsWith(p));
}

function isAdminPath(pathname: string): boolean {
    return ADMIN_PATHS.some((p) => pathname.startsWith(p));
}

// ─── Geo-Restriction Mappings ───────────────────────────────────────────────────
const MODULE_PATHS: Record<string, string[]> = {
    tokenization: ["/tokenization", "/dashboard/tokenization", "/pools"],
    copytrading: ["/copy-trading", "/dashboard/copy-trading"],
    crypto: ["/market", "/dashboard/market"],
    leverage: ["/trading", "/dashboard/trading"],
    mlm: ["/genealogy", "/dashboard/affiliate"],
    global: ["/dashboard"]
};

// ─── Middleware ──────────────────────────────────────────────────────────────
export default auth(async (req) => {
    const { pathname } = req.nextUrl;
    const isLoggedIn = !!req.auth;
    const userRole = (req.auth?.user as any)?.role;
    const kycCountry = (req.auth?.user as any)?.country;

    // 1. Redirect logged-in users away from auth pages (but allow landing page /)
    if (isLoggedIn && (pathname === "/login" || pathname === "/register")) {
        const redirectUrl = new URL(
            ["admin", "super_admin"].includes(userRole) ? "/admin" : "/dashboard",
            req.nextUrl.origin
        );
        return NextResponse.redirect(redirectUrl);
    }

    // 3. Always allow public paths (excluding root if already handled above)
    if (isPublic(pathname)) return NextResponse.next();

    // 3. No session → redirect to login
    if (!isLoggedIn) {
        const loginUrl = new URL("/login", req.nextUrl.origin);
        loginUrl.searchParams.set("redirect", pathname);
        return NextResponse.redirect(loginUrl);
    }

    // 4. Role-based protection for /admin
    if (isAdminPath(pathname)) {
        const adminRoles = ["admin", "super_admin"];
        if (!userRole || !adminRoles.includes(userRole)) {
            const dashboardUrl = new URL("/dashboard", req.nextUrl.origin);
            return NextResponse.redirect(dashboardUrl);
        }
    }

    // 5. Apply Geo-Restrictions (Skip for Admins)
    const isAdmin = ["admin", "super_admin"].includes(userRole);
    if (!isAdmin && pathname !== "/region-blocked" && !isPublic(pathname)) {
        try {
            // Fetch cached geo-config. This runs SERVER-SIDE in the middleware,
            // so it needs an absolute internal URL — NEXT_PUBLIC_API_URL is
            // deliberately EMPTY (browser calls same-origin), which would make
            // this a relative fetch and throw "Invalid URL" in the Node runtime.
            const res = await fetch(`${process.env.API_INTERNAL_URL || "http://127.0.0.1:5066"}/api/v1/system/geo-restrictions`, {
                next: { revalidate: 300 } // Cache for 5 minutes
            });
            if (res.ok) {
                const result = await res.json();
                const geoConfig = result.data?.value;

                if (geoConfig) {
                    const ipCountry = req.headers.get("x-vercel-ip-country") || "UNKNOWN";
                    const kycCountryCode = kycCountry ? kycCountry.toUpperCase() : "UNKNOWN";
                    const userCountries = [ipCountry, kycCountryCode];

                    for (const [modKey, paths] of Object.entries(MODULE_PATHS)) {
                        const config = geoConfig[modKey];
                        if (!config || !config.enabled) continue;

                        if (paths.some(p => pathname.startsWith(p))) {
                            const blocked = config.blockedCountries || [];
                            if (userCountries.some(c => blocked.includes(c))) {
                                return NextResponse.redirect(new URL("/region-blocked", req.nextUrl.origin));
                            }
                        }
                    }
                }
            }
        } catch (e) {
            console.error("Geo-blocking fetch error in middleware:", e);
        }
    }

    // 6. Dashboard access for all authorized roles
    // No explicit block here, so any logged-in user can access /dashboard

    // 6. Forward role in header for Server Components
    const response = NextResponse.next();
    if (userRole) {
        response.headers.set("x-user-role", userRole);
    }
    return response;
});

// ─── Matcher — protect PAGES, not APIs ───────────────────────────────────────
// /api is deliberately excluded: API authorization is enforced authoritatively
// by the Express backend (`protect` + `authorize` in backend/middleware/auth.js),
// which is the server Apache routes /api/v1/ to in production. Guarding APIs
// here too meant every endpoint had to be whitelisted twice, and any endpoint
// missing from PUBLIC_PATHS silently redirected anonymous visitors to /login
// (that is how /api/v1/site-content/page/landing broke for the landing page).
export const config = {
    matcher: [
        // robots.txt / sitemap.xml must reach crawlers unauthenticated — the
        // auth redirect below turned them into 307 -> /login (observed in prod)
        "/((?!_next/static|_next/image|favicon.ico|favicon[^/]*\\.png|apple-touch-icon\\.png|icons|images|fonts|api|robots\\.txt|sitemap\\.xml).*)",
    ],
};
