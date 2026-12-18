// Integration tests: AI rejection drafts and previous reasons. Gemini is mocked.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.GEMINI_API_KEY = '';
const { default: request } = await import('supertest');
const { createApp } = await import('../src/app.js');
const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { env } = await import('../src/config/env.js');
const { default: User } = await import('../src/models/User.js');
const { default: LeaveRequest } = await import('../src/models/LeaveRequest.js');
const { default: Activity } = await import('../src/models/Activity.js');
const { signToken } = await import('../src/middleware/auth.js');

const app = createApp();
let hr; let emp; let pending; let own; let rejected;
const draft = (user, body) => {
  const r = request(app).post('/api/ai/draft');
  if (user) r.set('Authorization', `Bearer ${signToken(user)}`);
  return r.send({ type: 'leave_rejection', ...body });
};
const reasons = (user, qs = '') => {
  const r = request(app).get(`/api/leaves/rejection-reasons${qs}`);
  return user ? r.set('Authorization', `Bearer ${signToken(user)}`) : r;
};
const withGemini = async (reply, fn) => {
  const real = globalThis.fetch; const calls = [];
  env.geminiApiKey = 'secret-test-key';
  globalThis.fetch = async (_url, opts) => { calls.push(JSON.parse(opts.body)); return reply(); };
  try { return await fn(calls); } finally { globalThis.fetch = real; env.geminiApiKey = ''; }
};
const says = (text) => () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));

before(async () => {
  await connectDB({ ephemeral: true });
  const mk = (name, role) => User.create({ name, role, email: `${role}@t.com`, password: 'Secret123', department: 'Sales' });
  hr = await mk('Hana', 'hr'); emp = await mk('Eli', 'employee');
  const lv = (o) => LeaveRequest.create({ employeeId: emp._id, leaveType: 'casual', startDate: '2027-03-01', endDate: '2027-03-02', days: 2, reason: 'private family matter', ...o });
  pending = await lv({}); own = await lv({ employeeId: hr._id });
  rejected = await lv({ status: 'rejected', rejectionReason: 'Low staffing', reviewedAt: '2026-01-01' });
  await lv({ status: 'rejected', rejectionReason: 'Low staffing', reviewedAt: '2026-01-02' });
  await lv({ status: 'rejected', rejectionReason: 'Newer sick reason', leaveType: 'sick', reviewedAt: '2026-02-01' });
});
after(disconnectDB);

test('access control', async () => {
  const body = { leaveId: pending.id };
  assert.equal((await draft(null, body)).status, 401);
  assert.equal((await draft(emp, body)).status, 403);
  assert.equal((await reasons(null)).status, 401);
  assert.equal((await reasons(emp)).status, 403);
});
test('validation and leave state', async () => {
  assert.equal((await draft(hr, {})).status, 400);
  assert.equal((await draft(hr, { leaveId: 'nope' })).status, 400);
  assert.equal((await draft(hr, { leaveId: pending.id, details: 'x'.repeat(1001) })).status, 400);
  assert.equal((await draft(hr, { leaveId: 'a'.repeat(24) })).status, 404);
  assert.equal((await draft(hr, { leaveId: rejected.id })).status, 409);
  assert.equal((await draft(hr, { leaveId: own.id })).status, 403);
});
test('demo draft works, is logged, and does not change the leave', async () => {
  const res = await draft(hr, { leaveId: pending.id });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.mode, 'demo');
  assert.equal((await LeaveRequest.findById(pending.id)).status, 'pending');
  const log = await Activity.findOne({ type: 'ai.draft' });
  assert.ok(log && !log.message.includes(res.body.draft.body));
});
test('Gemini draft uses DB data and HR notes', async () => {
  await withGemini(says('We cannot approve this. Please contact HR.'), async (calls) => {
    const res = await draft(hr, { leaveId: pending.id, details: 'release week' });
    assert.deepEqual(res.body, { draft: { body: 'We cannot approve this. Please contact HR.' }, mode: 'gemini' });
    const prompt = calls[0].contents[0].parts[0].text;
    assert.match(prompt, /Mar 1, 2027 to Mar 2, 2027/);
    assert.match(prompt, /release week/);
    assert.doesNotMatch(prompt, /private family matter/);
    assert.equal(calls[0].generationConfig.temperature, 0.4);
  });
});
test('provider errors are generic, also in production, and reveal no details', async () => {
  const fail = () => new Response(JSON.stringify({ error: { message: 'projects/123 suspended' } }), { status: 403 });
  env.nodeEnv = 'production';
  try {
    const res = await withGemini(fail, () => draft(hr, { leaveId: pending.id }));
    assert.equal(res.status, 502);
    assert.match(res.body.message, /could not write a draft/);
    assert.doesNotMatch(JSON.stringify(res.body), /projects|secret-test-key/);
  } finally { env.nodeEnv = 'test'; }
});
test('previous reasons are distinct, counted, and same-type first', async () => {
  const res = await reasons(hr, '?leaveType=casual');
  assert.deepEqual(res.body.items.map((i) => [i.reason, i.count]), [['Low staffing', 2], ['Newer sick reason', 1]]);
  assert.equal((await reasons(hr)).body.items[0].reason, 'Newer sick reason');
  assert.equal((await reasons(hr, '?leaveType=bad')).status, 400);
});
