import type { NextConfig } from 'next'

// The API owns all media (admin-uploaded hero images and the bundled destination
// photos). /media/* is rewritten to the API so the web app can keep using
// same-origin paths with next/image.
const API_ORIGIN = (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(
  /\/$/,
  '',
)

const nextConfig: NextConfig = {
  // Dev only: keep the Next.js badge out of the top-right corner, where the phone menu button sits.
  devIndicators: { position: 'bottom-left' },
  reactStrictMode: true,
  // Development: a phone on the same Wi-Fi may open the site by this PC's address.
  allowedDevOrigins: ['10.*.*.*', '192.168.*.*', '172.*.*.*'],
  transpilePackages: ['@safar/shared'],
  agentRules: false,
  experimental: { agentUpgrade: false },
  images: {
    // Admins can point a hero slide at an external https image as well as an uploaded one.
    remotePatterns: [{ protocol: 'https', hostname: '**' }],
    // Some dev networks resolve public image hosts to a private address (fake-DNS egress
    // proxies): Next's SSRF guard then rejects every remote photo with a 400, and even with
    // that lifted the optimizer's own upstream fetch dies on TLS to the intercepting proxy.
    // Serve remote photos unoptimized in development only; production keeps the optimizer
    // and its private-IP block.
    unoptimized: process.env.NODE_ENV !== 'production',
  },
  // The page that asked which door to take is gone; old links and bookmarks still ask for it.
  async redirects() {
    return [{ source: '/login', destination: '/login/traveller', permanent: false }]
  },
  async rewrites() {
    return [
      { source: '/media/:path*', destination: `${API_ORIGIN}/v1/media/:path*` },
      // The API for a page opened from another device, which cannot reach this PC's own localhost (lib/api.ts).
      { source: '/v1/:path*', destination: `${API_ORIGIN}/v1/:path*` },
    ]
  },
}

export default nextConfig
