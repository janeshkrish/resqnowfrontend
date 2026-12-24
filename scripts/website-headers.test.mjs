import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Vercel sends these with every page and file. The first two keep our sign-in, payment and admin
// pages from being shown inside another website.
test('every page of the website is sent with the basic protection headers', () => {
  const { headers } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const everywhere = headers.find((rule) => rule.source === '/(.*)');
  assert.deepEqual(Object.fromEntries(everywhere.headers.map(({ key, value }) => [key, value])), {
    'Content-Security-Policy': "frame-ancestors 'self'",
    'X-Frame-Options': 'SAMEORIGIN',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
});
