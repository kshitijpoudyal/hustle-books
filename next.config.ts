import type { NextConfig } from "next";
import { version } from "./package.json";

const isDev = process.env.NODE_ENV === "development";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseSocket = supabaseUrl.replace(/^http/, "ws");
// Hosts the visit counter on /login (components/layout/visit-counter.tsx)
const visitCounter = "https://admin.kshitijstudio.com";

// What pages may load and talk to. Anything new (an analytics script, an image
// host, an API) has to be added here or the browser blocks it. Next.js puts
// inline scripts in prerendered pages, hence 'unsafe-inline'.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${visitCounter}${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabaseUrl}`,
  "font-src 'self'",
  `connect-src 'self' ${supabaseUrl} ${supabaseSocket} ${visitCounter}`,
  // The goal confetti draws in a worker it creates from a blob
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "geolocation=(), microphone=(), payment=(), usb=()" },
];

const nextConfig: NextConfig = {
  reactCompiler: true,
  // Bumped automatically on every merge to main (.github/workflows/version-bump.yml)
  env: { NEXT_PUBLIC_APP_VERSION: version },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
