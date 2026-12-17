import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.NODE_ENV = 'test';
const { corsOrigin } = await import('../src/app.js');

const allowed = (list, origin) => new Promise((resolve) => corsOrigin(list)(origin, (_e, ok) => resolve(ok)));

test('CORS: exact origins, wildcards and look-alike domains', async () => {
  const list = 'http://localhost:5173, https://people-pilot-*.vercel.app, https://people-pilot.vercel.app/';
  assert.equal(await allowed(list, 'https://people-pilot-d8q8cfrbn-ronak-90500.vercel.app'), true);
  assert.equal(await allowed(list, 'https://people-pilot.vercel.app'), true, 'trailing slash in config is ignored');
  assert.equal(await allowed(list, 'http://localhost:5173'), true);
  assert.equal(await allowed(list, 'https://evil.com'), false);
  assert.equal(await allowed(list, 'https://people-pilot-x.vercel.app.evil.com'), false);
  assert.equal(await allowed(list, 'https://people-pilot-a.b.vercel.app'), false, 'wildcard does not cross dots');
});
