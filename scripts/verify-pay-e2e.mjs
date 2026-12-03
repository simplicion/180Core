import assert from 'node:assert/strict';

const PAY_BASE = process.env.PAY_BASE_URL || 'https://pay.vaishora.com';
const PROFILE_BASE = process.env.PROFILE_BASE_URL || 'https://profile.180core.cloud';
const API_BASE = process.env.API_BASE_URL || 'https://api.180core.cloud';

async function check(name, fn) {
  try {
    await fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name} -> ${err.message}`);
    process.exitCode = 1;
  }
}

async function run() {
  await check('API /health returns 200 operational', async () => {
    const res = await fetch(`${API_BASE}/health`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.status, 'operational');
  });

  await check('API /api/v1/checkout/platform-domain returns pay.vaishora.com', async () => {
    const res = await fetch(`${API_BASE}/api/v1/checkout/platform-domain`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.paymentDomain, 'pay.vaishora.com');
    assert.equal(data.publicBase, 'https://pay.vaishora.com');
  });

  await check('API payment link session hlo-312c609c resolves with 200', async () => {
    const res = await fetch(`${API_BASE}/api/v1/checkout/sessions/hlo-312c609c`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
  });

  await check('Pay root (/) returns 200 with noindex header', async () => {
    const res = await fetch(`${PAY_BASE}/`);
    assert.equal(res.status, 200);
    const robots = res.headers.get('x-robots-tag') || '';
    assert(robots.toLowerCase().includes('noindex'), `Expected noindex header, got: ${robots}`);
  });

  await check('Pay /checkout/default returns 200 with frame-ancestors *', async () => {
    const res = await fetch(`${PAY_BASE}/checkout/default`);
    assert.equal(res.status, 200);
    const csp = res.headers.get('content-security-policy') || '';
    assert(csp.includes('frame-ancestors *'), `Expected frame-ancestors *, got: ${csp}`);
  });

  await check('Pay /link/hlo-312c609c returns 200 Payment Link page', async () => {
    const res = await fetch(`${PAY_BASE}/link/hlo-312c609c`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert(html.includes('180 Pay — Secure Checkout'), 'Missing 180 Pay title on Payment Link page');
    assert(!html.includes('<h1>404 - Page Not Found</h1>'), 'Returned 404 HTML instead of Payment Link page');
  });

  await check('Pay /thankyou returns 200', async () => {
    const res = await fetch(`${PAY_BASE}/thankyou`);
    assert.equal(res.status, 200);
  });

  await check('Pay /auth/login redirects (307) to profile.180core.cloud', async () => {
    const res = await fetch(`${PAY_BASE}/auth/login`, { redirect: 'manual' });
    assert.equal(res.status, 307);
    assert.equal(res.headers.get('location'), `${PROFILE_BASE}/auth/login`);
  });

  await check('Pay /wallet redirects (307) to profile.180core.cloud', async () => {
    const res = await fetch(`${PAY_BASE}/wallet`, { redirect: 'manual' });
    assert.equal(res.status, 307);
    assert.equal(res.headers.get('location'), `${PROFILE_BASE}/wallet`);
  });

  await check('Profile /link/hlo-312c609c redirects (307) to pay.vaishora.com', async () => {
    const res = await fetch(`${PROFILE_BASE}/link/hlo-312c609c`, { redirect: 'manual' });
    assert.equal(res.status, 307);
    assert.equal(res.headers.get('location'), `${PAY_BASE}/link/hlo-312c609c`);
  });

  await check('CDN SDK includes https://pay.vaishora.com', async () => {
    const res = await fetch(`${PAY_BASE}/sdk/v1/180-core-sdk.min.js`);
    assert.equal(res.status, 200);
    const text = await res.text();
    assert(text.includes('https://pay.vaishora.com'), 'SDK bundle missing https://pay.vaishora.com');
  });
}

run();
