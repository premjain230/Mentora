/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    outputFileTracingIncludes: {
      "/api/tutor": [
        "./js/learning/curriculum-data.js",
        "./lib/learning/curriculum/catalog/**",
        "./lib/learning/curriculum/global-curriculum.json",
      ],
    },
  },
  async redirects() {
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'mentora.vercel.app' }],
        destination: 'https://www.learningallied.world/:path*',
        permanent: true,
      },
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'mentora-ai.vercel.app' }],
        destination: 'https://www.learningallied.world/:path*',
        permanent: true,
      },
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'mentora-lyart-nine.vercel.app' }],
        destination: 'https://www.learningallied.world/:path*',
        permanent: true,
      },
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'aquila-sand.vercel.app' }],
        destination: 'https://www.learningallied.world/:path*',
        permanent: true,
      },
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'aquila-ai.vercel.app' }],
        destination: 'https://www.learningallied.world/:path*',
        permanent: true,
      },
      // Permanent 308 redirects from legacy duplicate .html URLs to preferred canonical URLs
      {
        source: '/index.html',
        destination: '/',
        permanent: true,
      },
      {
        source: '/blog/how-to-make-a-jee-study-plan.html',
        destination: '/blog/how-to-make-a-jee-study-plan',
        permanent: true,
      },
      {
        source: '/learninghub',
        destination: '/learning-hub',
        permanent: true,
      },
      {
        source: '/:page(about|admin|arena|cbse-board|chat|chat-history|founder|home|jee-preparation|learning-hub|login|maharashtra-board|neet-preparation|onboarding|planner|planner-onboarding|privacy-policy|profile|quiz|review|settings|signup|study-session|subscription|terms-of-use|verify-email).html',
        destination: '/:page',
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/api/track',
        destination: '/api/growth?route=track',
      },
      {
        source: '/api/admin',
        destination: '/api/growth?route=admin',
      },
      {
        source: '/api/admin/:sub(settings|content|campaigns|analyst|experiments|research|feedback)',
        destination: '/api/growth?route=admin/:sub',
      },
      {
        source: '/api/admin/:sub(settings|content|campaigns|analyst|experiments|research|feedback)/:path*',
        destination: '/api/growth?route=admin/:sub/:path*',
      },
      {
        source: '/api/cron/growth',
        destination: '/api/growth?route=cron',
      },
      {
        source: '/api/recommendations',
        destination: '/api/learning-event?route=recommendations',
      },
      {
        source: '/api/arena',
        destination: '/api/learning-event?route=arena',
      },
      {
        source: '/api/quiz',
        destination: '/api/learning-event?route=quiz',
      },
      {
        source: '/api/chat/manage',
        destination: '/api/learning-event?route=chat-manage',
      },
      {
        source: '/api/learn-hub',
        destination: '/api/study-session?route=learn-hub',
      },
      {
        source: '/api/feedback',
        destination: '/api/growth?route=feedback',
      },
      {
        source: '/api/feedback/:path*',
        destination: '/api/growth?route=feedback/:path*',
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/sitemap.xml',
        headers: [
          { key: 'Content-Type', value: 'application/xml; charset=utf-8' },
          { key: 'Cache-Control', value: 'public, max-age=300, s-maxage=300, must-revalidate' },
          { key: 'Vary', value: 'Host' },
        ],
      },
      {
        source: '/robots.txt',
        headers: [
          { key: 'Content-Type', value: 'text/plain; charset=utf-8' },
          { key: 'Cache-Control', value: 'public, max-age=3600, s-maxage=3600, must-revalidate' },
          { key: 'Vary', value: 'Host' },
        ],
      },
      {
        source: '/admin',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains; preload' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=(), payment=()' },
          { key: 'Cache-Control', value: 'no-store' },
        ],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains; preload' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=(), payment=()' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' ${process.env.NODE_ENV === 'development' ? "'unsafe-eval' " : ''}https://cdn.jsdelivr.net https://apis.google.com https://www.gstatic.com https://va.vercel-scripts.com https://static.cloudflareinsights.com`,
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
              "font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net",
              "img-src 'self' data: blob: https:",
              "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://*.firebasestorage.app wss://*.firebaseio.com wss://generativelanguage.googleapis.com https://cdn.jsdelivr.net https://vitals.vercel-insights.com https://cloudflareinsights.com",
              "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
              "worker-src 'self' blob:",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'self'",
              "upgrade-insecure-requests",
            ].join('; '),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
