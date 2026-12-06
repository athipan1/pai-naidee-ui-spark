import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

type Route = {
  src?: string;
  dest?: string;
  handle?: string;
  continue?: boolean;
  headers?: Record<string, string>;
};

const config: { routes: Route[] } = JSON.parse(readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8'));

describe('Vercel SPA routing', () => {
  it('serves real public assets before applying the SPA index fallback', () => {
    const filesystem = config.routes.findIndex(route => route.handle === 'filesystem');
    // A header-only match must continue; only the terminal rewrite is the SPA fallback.
    const catchAll = config.routes.findIndex(route => route.src === '/(.*)' && route.dest === '/index.html');
    expect(filesystem).toBeGreaterThan(0);
    expect(catchAll).toBeGreaterThan(filesystem);
    expect(config.routes[catchAll].continue).not.toBe(true);
    expect(catchAll).toBe(config.routes.length - 1);
    for (const route of config.routes.slice(0, filesystem).filter(route => route.src === '/(.*)')) {
      expect(route.continue).toBe(true);
      expect(route.dest).toBeUndefined();
    }
    const svg = readFileSync(resolve(process.cwd(), 'public/placeholder-attraction.svg'), 'utf8');
    expect(svg).toContain('<svg');
  });

  it('applies baseline security headers before routing without intercepting requests', () => {
    const headerRoute = config.routes[0];
    expect(headerRoute.src).toBe('/(.*)');
    expect(headerRoute.continue).toBe(true);
    expect(headerRoute.dest).toBeUndefined();
    expect(headerRoute.headers).toMatchObject({
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'SAMEORIGIN',
      'referrer-policy': 'strict-origin-when-cross-origin',
      'strict-transport-security': 'max-age=31536000',
      'permissions-policy': 'geolocation=(self), microphone=(self), camera=(self)',
      'content-security-policy': "base-uri 'self'; object-src 'none'; frame-ancestors 'self'",
    });
  });

  it('preserves API, static asset, service worker and itinerary routes', () => {
    const filesystem = config.routes.findIndex(route => route.handle === 'filesystem');
    const explicitRoutes = config.routes.slice(1, filesystem);
    expect(explicitRoutes).toEqual([
      { src: '/api/(.*)', dest: 'api/api-server.cjs' },
      { src: '/assets/(.*)', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, dest: '/assets/$1' },
      { src: '/sw.js', headers: { 'cache-control': 'public, max-age=0, must-revalidate' }, dest: '/sw.js' },
      { src: '/trips/kanchanaburi-2-days/?$', dest: '/trips/kanchanaburi-2-days.html' },
    ]);
  });
});

it('ships the Vercel build verification script without unignoring other scripts', () => {
  const patterns = readFileSync(resolve(process.cwd(), '.vercelignore'), 'utf8').split(/\r?\n/);
  const defaultIgnore = patterns.lastIndexOf('scripts/*');
  const allowedScript = patterns.lastIndexOf('!scripts/verify-frontend-build.mjs');
  expect(defaultIgnore).toBeGreaterThanOrEqual(0);
  expect(allowedScript).toBeGreaterThan(defaultIgnore);
});
