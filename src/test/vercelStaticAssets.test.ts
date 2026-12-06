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

describe('Vercel build input allowlist', () => {
  it('includes every script referenced by Vercel lifecycle hooks while excluding other scripts', () => {
    const root = process.cwd();
    const ignore = readFileSync(resolve(root, '.vercelignore'), 'utf8')
      .split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#'));
    const pkg: { scripts: Record<string, string> } = JSON.parse(
      readFileSync(resolve(root, 'package.json'), 'utf8'),
    );
    const blanket = ignore.lastIndexOf('scripts/*');
    expect(blanket).toBeGreaterThanOrEqual(0);
    const required = new Set<string>();
    for (const hook of ['prevercel-build', 'vercel-build', 'postvercel-build']) {
      expect(pkg.scripts[hook]).toBeTruthy();
      for (const match of pkg.scripts[hook].matchAll(/\bnode\s+(scripts\/[\w./-]+\.(?:cjs|mjs|js))\b/g)) {
        required.add(match[1]);
      }
    }
    expect(required).toContain('scripts/picomatch-redos-patch.cjs');
    expect(required).toContain('scripts/verify-frontend-build.mjs');
    const exceptions = ignore.filter(line => line.startsWith('!scripts/'));
    expect(exceptions.sort()).toEqual([...required].map(path => '!' + path).sort());
    for (const path of required) {
      expect(ignore.lastIndexOf('!' + path)).toBeGreaterThan(blanket);
      expect(readFileSync(resolve(root, path), 'utf8').length).toBeGreaterThan(0);
    }
  });
});
