import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Todo sale del propio dominio: las APIs externas y el modelo se llaman desde el servidor.
// 'unsafe-inline' hace falta porque el armazón de la página es estático: un nonce por pedido
// obligaría a generar cada página de nuevo. En desarrollo, React usa eval y Turbopack un websocket.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // Lo mismo que frame-ancestors, para navegadores viejos: nadie puede mostrar la app dentro de otra página.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  // Sin estas dos opciones, `next dev` vuelve a crear AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  headers: async () => [{ source: "/(.*)", headers: securityHeaders }],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
