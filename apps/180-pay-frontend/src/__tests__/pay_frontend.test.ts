import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isPlatformPaymentHost, getCoreApiUrl } from '../lib/api';

// 1. Domain matching: current and future payment domains must resolve cleanly
for (const host of [
  'pay.vaishora.com',
  'pay.180core.cloud',
  'pay.custombrand.io',
  '180pay.example.com',
  '180workspace-pay.pages.dev',
]) {
  assert.equal(isPlatformPaymentHost(host), true, `Expected ${host} to be a payment host`);
}

// 2. API gateway helper must always target api.180core.cloud in production
const apiUrl = getCoreApiUrl('/api/v1/checkout/sessions/hlo-312c609c');
assert.equal(
  apiUrl,
  'https://api.180core.cloud/api/v1/checkout/sessions/hlo-312c609c',
  'getCoreApiUrl must route to https://api.180core.cloud'
);

// 3. Strict separation: no auth/profile routes in apps/180-pay-frontend/src/app
const appDir = path.resolve(__dirname, '../app');
const forbiddenDirs = ['auth', '(dashboard)', 'verify', 'oauth', '.well-known', 'certs'];
for (const dir of forbiddenDirs) {
  assert.equal(
    fs.existsSync(path.join(appDir, dir)),
    false,
    `Forbidden auth/profile directory found in 180-pay-frontend: ${dir}`
  );
}

// 4. Required payment routes must exist
for (const dir of ['checkout', 'link', 'pay', 'portal', 'embed', 'thankyou']) {
  assert.equal(
    fs.existsSync(path.join(appDir, dir)),
    true,
    `Missing required payment route directory: ${dir}`
  );
}

// 5. Middleware & robots.txt separation checks
const middleware = fs.readFileSync(path.resolve(__dirname, '../../functions/_middleware.ts'), 'utf8');
assert(middleware.includes("X-Robots-Tag', 'noindex, nofollow'"), 'Middleware must set noindex header');
assert(middleware.includes("Content-Security-Policy', 'frame-ancestors *'"), 'Middleware must allow iframe embedding');
assert(middleware.includes("https://profile.180core.cloud"), 'Middleware must redirect auth/profile paths to profile.180core.cloud');

const robots = fs.readFileSync(path.resolve(__dirname, '../../public/robots.txt'), 'utf8');
assert(robots.includes('Disallow: /'), 'robots.txt must disallow indexing');

console.log('PASS: All 180-pay-frontend unit & separation tests passed.');
