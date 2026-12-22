import type { NextConfig } from "next";

// patch-security-fixes-3 (item 7 of the security review): protective headers on every storefront page.
//  - no other website may show the storefront inside a frame (stops "clickjacking": a hidden page tricking a click);
//  - the browser never guesses a file's type, and only sends the site name (not the full page address) to other websites;
//  - Content-Security-Policy: no plugins (object), no changing the page's base address, forms only post to this site or https sites.
//    (A strict rule for scripts needs every Next.js script to carry a one-time code: a bigger change, for later.)
//  - in production, browsers are told to use https only for a year (Strict-Transport-Security; ignored on http://localhost).
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), usb=(), payment=(self)" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self' https:" },
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
];

// patch-image-sizes: the shop's pictures (the API's /uploads/...) are resized by Next.js to the size each place shows them (a 96 px brand
// tile gets a ~5 KB WebP, not the whole photo) and kept for a year (an uploaded file never changes: new photo = new name).
// On a PC with the API on localhost Next.js may not fetch from a local address, so there the pictures are shown as they are, as before.
const apiBase = (() => { try { return new URL(process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000"); } catch { return new URL("http://localhost:4000"); } })();
const localApi = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$)/.test(apiBase.hostname);

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    unoptimized: localApi,
    remotePatterns: [{ protocol: apiBase.protocol === "http:" ? "http" : "https", hostname: apiBase.hostname, port: apiBase.port, pathname: "/uploads/**" }],
    formats: ["image/webp"],
    // patch-mark-refresh: the resized photos are kept at least ONE day (was a year), so a change to the Leap mark on photos reaches the website
    // within a day. Photos the server marks as unchanging (all but product photos with the mark) are still kept a year.
    minimumCacheTTL: 86400,
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
