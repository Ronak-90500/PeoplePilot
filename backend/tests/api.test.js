// End-to-end API tests against an ephemeral in-memory MongoDB.
// Run: npm test
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpUploads = fs.mkdtempSync(path.join(os.tmpdir(), 'hr-uploads-'));
process.env.UPLOAD_DIR = tmpUploads;
process.env.NODE_ENV = 'test';
process.env.GEMINI_API_KEY = ''; // empty (not deleted) so dotenv can't load the real key from .env

const { default: request } = await import('supertest');
const { createApp } = await import('../src/app.js');
const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { seed, DEMO_PASSWORD } = await import('../src/seed/seed.js');
const { writePolicyPdf } = await import('../src/seed/makePdf.js');
const { env } = await import('../src/config/env.js');
const { invalidateVectorCache } = await import('../src/services/ai/vectorStore.js');

const app = createApp();
const api = () => request(app);
let hrToken; let empToken; let empId;

const iso = (offset) => {
  const d = new Date();
  const u = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() + offset));
  return u.toISOString().slice(0, 10);
};
// A future date range inside one calendar year (uses early next year when this year is nearly over).
const futureRange = (startOffset, len) => {
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const room = Math.round((Date.UTC(now.getFullYear(), 11, 31) - today) / 86400000);
  if (startOffset + len <= room) return [iso(startOffset), iso(startOffset + len - 1)];
  const jan1 = Math.round((Date.UTC(now.getFullYear() + 1, 0, 1) - today) / 86400000);
  const s = jan1 + (startOffset % 60);
  return [iso(s), iso(s + len - 1)];
};
const login = async (email, password = DEMO_PASSWORD) => (await api().post('/api/auth/login').send({ email, password })).body.token;

before(async () => {
  await connectDB({ ephemeral: true });
  await seed({ quiet: true });
  hrToken = await login('hr@acme.com');
  empToken = await login('employee@acme.com');
  empId = (await api().get('/api/auth/me').set('Authorization', `Bearer ${empToken}`)).body.user._id;
});
after(async () => {
  await disconnectDB();
  fs.rmSync(tmpUploads, { recursive: true, force: true });
});

const hr = (r) => r.set('Authorization', `Bearer ${hrToken}`);
const emp = (r) => r.set('Authorization', `Bearer ${empToken}`);

describe('1. Authentication', () => {
  test('register creates an employee (never HR) and returns a token', async () => {
    const res = await api().post('/api/auth/register').send({ name: 'New Person', email: 'new@acme.com', password: 'Secret123', role: 'hr' });
    assert.equal(res.status, 201);
    assert.ok(res.body.token);
    assert.equal(res.body.user.role, 'employee');
    assert.equal(res.body.user.password, undefined, 'password hash must not be returned');
  });
  test('duplicate email is rejected', async () => {
    const res = await api().post('/api/auth/register').send({ name: 'Dup', email: 'new@acme.com', password: 'Secret123' });
    assert.equal(res.status, 409);
  });
  test('weak password and bad email are rejected', async () => {
    assert.equal((await api().post('/api/auth/register').send({ name: 'X Y', email: 'bad', password: 'Secret123' })).status, 400);
    assert.equal((await api().post('/api/auth/register').send({ name: 'X Y', email: 'a@b.com', password: 'short' })).status, 400);
  });
  test('login with wrong password fails; correct login works', async () => {
    assert.equal((await api().post('/api/auth/login').send({ email: 'hr@acme.com', password: 'wrongpass1' })).status, 401);
    assert.ok(await login('new@acme.com', 'Secret123'));
  });
  test('/auth/me requires a valid token', async () => {
    assert.equal((await api().get('/api/auth/me')).status, 401);
    assert.equal((await api().get('/api/auth/me').set('Authorization', 'Bearer garbage')).status, 401);
    const res = await hr(api().get('/api/auth/me'));
    assert.equal(res.status, 200);
    assert.equal(res.body.user.role, 'hr');
  });
  test('profile update and password change', async () => {
    const t = await login('new@acme.com', 'Secret123');
    const auth = (r) => r.set('Authorization', `Bearer ${t}`);
    assert.equal((await auth(api().put('/api/auth/me')).send({ name: 'Renamed Person' })).body.user.name, 'Renamed Person');
    assert.equal((await auth(api().put('/api/auth/password')).send({ currentPassword: 'nope', newPassword: 'Another123' })).status, 400);
    assert.equal((await auth(api().put('/api/auth/password')).send({ currentPassword: 'Secret123', newPassword: 'Another123' })).status, 200);
    assert.ok(await login('new@acme.com', 'Another123'));
  });
});

describe('2. Role permissions', () => {
  test('employee cannot reach HR-only endpoints', async () => {
    for (const [m, url] of [['get', '/api/employees'], ['get', '/api/leaves'], ['get', '/api/dashboard/hr'], ['post', '/api/employees'], ['delete', '/api/policies/000000000000000000000000']]) {
      const res = await emp(api()[m](url)).send({});
      assert.equal(res.status, 403, `${m} ${url} should be 403, got ${res.status}`);
    }
  });
  test('HR can reach HR-only endpoints', async () => {
    assert.equal((await hr(api().get('/api/employees'))).status, 200);
    assert.equal((await hr(api().get('/api/dashboard/hr'))).status, 200);
  });
  test('deactivated user is locked out immediately', async () => {
    const created = await hr(api().post('/api/employees')).send({ name: 'Temp User', email: 'temp@acme.com', department: 'Sales', password: 'Temp12345' });
    const t = await login('temp@acme.com', 'Temp12345');
    await hr(api().delete(`/api/employees/${created.body.user._id}`));
    assert.equal((await api().get('/api/auth/me').set('Authorization', `Bearer ${t}`)).status, 401);
    assert.equal((await api().post('/api/auth/login').send({ email: 'temp@acme.com', password: 'Temp12345' })).status, 403);
  });
});

describe('3-4. Leave management', () => {
  let leaveId;
  test('employee applies for leave', async () => {
    const [s, e] = futureRange(20, 2);
    const res = await emp(api().post('/api/leaves')).send({ leaveType: 'casual', startDate: s, endDate: e, reason: 'Family visit' });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.leave.status, 'pending');
    assert.equal(res.body.leave.days, 2);
    leaveId = res.body.leave._id;
  });
  test('invalid requests are rejected', async () => {
    const [s, e] = futureRange(40, 3);
    const cases = [
      [{ leaveType: 'casual', startDate: e, endDate: s, reason: 'Backwards dates' }, 400, 'end before start'],
      [{ leaveType: 'casual', startDate: iso(-3), endDate: iso(-2), reason: 'In the past' }, 400, 'past'],
      [{ leaveType: 'holiday', startDate: s, endDate: e, reason: 'Bad type here' }, 400, 'bad type'],
      [{ leaveType: 'casual', startDate: '2026-02-30', endDate: e, reason: 'Bad date' }, 400, 'invalid date'],
      [{ leaveType: 'casual', startDate: s, endDate: e, reason: '' }, 400, 'empty reason'],
      [{ leaveType: 'casual', startDate: futureRange(20, 2)[0], endDate: futureRange(20, 2)[1], reason: 'Overlapping request' }, 409, 'overlap'],
      [{ leaveType: 'sick', startDate: futureRange(50, 30)[0], endDate: futureRange(50, 30)[1], reason: 'Exceeds balance' }, 400, 'balance'],
    ];
    for (const [body, status, label] of cases) {
      const res = await emp(api().post('/api/leaves')).send(body);
      assert.equal(res.status, status, `${label}: ${JSON.stringify(res.body)}`);
    }
  });
  test('employee sees only their own leaves, with balances', async () => {
    const res = await emp(api().get('/api/leaves/my'));
    assert.equal(res.status, 200);
    assert.ok(res.body.leaves.length >= 1);
    assert.ok(res.body.leaves.every((l) => l.employeeId === empId));
    assert.equal(res.body.balances.length, 6);
    // Balances are for the current year; only check pending days if the test leave falls in it.
    if (futureRange(20, 2)[0].startsWith(String(new Date().getFullYear()))) {
      assert.ok(res.body.balances.find((b) => b.type === 'casual').pending >= 2);
    }
  });
  test('employee cannot approve leaves', async () => {
    assert.equal((await emp(api().patch(`/api/leaves/${leaveId}/status`)).send({ status: 'approved' })).status, 403);
  });
  test('HR lists and filters leave requests', async () => {
    const res = await hr(api().get('/api/leaves?status=pending'));
    assert.equal(res.status, 200);
    assert.ok(res.body.items.length >= 1);
    assert.ok(res.body.items.every((l) => l.status === 'pending'));
    assert.ok(res.body.items[0].employeeId.name, 'employee populated');
    const byName = await hr(api().get('/api/leaves?q=alex'));
    assert.ok(byName.body.items.every((l) => l.employeeId.name.includes('Alex')));
  });
  test('rejection requires a reason; HR can approve and reject', async () => {
    assert.equal((await hr(api().patch(`/api/leaves/${leaveId}/status`)).send({ status: 'rejected' })).status, 400);
    const ok = await hr(api().patch(`/api/leaves/${leaveId}/status`)).send({ status: 'approved' });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.leave.status, 'approved');
    assert.equal(ok.body.leave.reviewedBy.name, 'Priya Sharma');
    assert.equal((await hr(api().patch(`/api/leaves/${leaveId}/status`)).send({ status: 'rejected', rejectionReason: 'Too late' })).status, 409, 'cannot re-review');

    const [s, e] = futureRange(60, 1);
    const second = await emp(api().post('/api/leaves')).send({ leaveType: 'earned', startDate: s, endDate: e, reason: 'Another day off' });
    const rej = await hr(api().patch(`/api/leaves/${second.body.leave._id}/status`)).send({ status: 'rejected', rejectionReason: 'Project deadline' });
    assert.equal(rej.body.leave.status, 'rejected');
    assert.equal(rej.body.leave.rejectionReason, 'Project deadline');
  });
  test('employee can withdraw only their own pending leave', async () => {
    const [s, e] = futureRange(70, 1);
    const l = await emp(api().post('/api/leaves')).send({ leaveType: 'casual', startDate: s, endDate: e, reason: 'Withdraw me' });
    const other = await login('mei.lin@acme.com');
    assert.equal((await api().delete(`/api/leaves/${l.body.leave._id}`).set('Authorization', `Bearer ${other}`)).status, 404);
    assert.equal((await emp(api().delete(`/api/leaves/${l.body.leave._id}`))).status, 200);
  });
});

describe('5-8. Policies, PDF extraction, RAG and chatbot', () => {
  let policyId;
  test('non-PDF and fake PDF uploads are rejected', async () => {
    const txt = path.join(tmpUploads, 'x.txt');
    fs.writeFileSync(txt, 'hello');
    assert.equal((await hr(api().post('/api/policies/upload')).field('title', 'Bad').attach('file', txt)).status, 400);
    const fake = path.join(tmpUploads, 'fake.pdf');
    fs.writeFileSync(fake, 'not really a pdf');
    const res = await hr(api().post('/api/policies/upload')).field('title', 'Fake PDF').attach('file', fake, { contentType: 'application/pdf' });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /not a valid PDF/);
  });
  test('employee cannot upload policies', async () => {
    const pdf = path.join(tmpUploads, 'emp.pdf');
    await writePolicyPdf({ title: 'X', sections: [['A', 'Body text here for testing.']] }, pdf);
    assert.equal((await emp(api().post('/api/policies/upload')).field('title', 'Nope').attach('file', pdf)).status, 403);
  });
  test('HR uploads a PDF: text is extracted, chunked and embedded', async () => {
    const pdf = path.join(tmpUploads, 'dress.pdf');
    await writePolicyPdf({
      title: 'Dress Code Policy',
      sections: [
        ['1. Dress Code', 'Employees must wear business casual attire from Monday to Thursday. Fridays are casual dress days and jeans are permitted.'],
        ['2. Client Meetings', 'Formal business attire is required when meeting clients on site.'],
      ],
    }, pdf);
    const res = await hr(api().post('/api/policies/upload')).field('title', 'Dress Code Policy').attach('file', pdf);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.policy.status, 'ready');
    assert.ok(res.body.policy.chunkCount >= 1);
    policyId = res.body.policy._id;
    const chunks = await hr(api().get(`/api/policies/${policyId}/chunks`));
    assert.match(chunks.body.chunks.map((c) => c.text).join(' '), /Fridays are casual dress days/);
  });
  test('both roles can list and download policies', async () => {
    const list = await emp(api().get('/api/policies'));
    assert.equal(list.body.items.length, 4);
    assert.equal(list.body.items[0].chunks, undefined, 'chunks/embeddings are not exposed in list');
    const file = await emp(api().get(`/api/policies/${policyId}/file`));
    assert.equal(file.status, 200);
    assert.equal(file.headers['content-type'], 'application/pdf');
  });
  test('chatbot answers from policies (demo mode) and stores history', async () => {
    const status = await hr(api().get('/api/chat/status'));
    assert.equal(status.body.mode, 'demo');
    const empStatus = await emp(api().get('/api/chat/status'));
    assert.equal(empStatus.body.mode, undefined, 'employees must not see AI provider details');
    assert.equal(empStatus.body.model, undefined);
    const res = await emp(api().post('/api/chat')).send({ message: 'Can I wear jeans on Friday?' });
    assert.equal(res.status, 201);
    assert.equal(res.body.message.answered, true);
    assert.match(res.body.message.answer, /jeans are permitted/);
    assert.equal(res.body.message.sources[0].title, 'Dress Code Policy');
    const sick = await emp(api().post('/api/chat')).send({ message: 'How do I apply for sick leave?' });
    assert.match(sick.body.message.answer, /10:00 AM/);
    const hist = await emp(api().get('/api/chat/history'));
    assert.equal(hist.body.items.length, 2);
    assert.equal(hist.body.items[0].question, 'Can I wear jeans on Friday?');
  });
  test('chatbot says when information is not available instead of inventing', async () => {
    const res = await emp(api().post('/api/chat')).send({ message: 'What is the stock option vesting schedule?' });
    assert.equal(res.body.message.answered, false);
    assert.match(res.body.message.answer, /couldn't find this information.*contact the HR team/s);
  });
  test('history is per user', async () => {
    const other = await login('mei.lin@acme.com');
    const hist = await api().get('/api/chat/history').set('Authorization', `Bearer ${other}`);
    assert.equal(hist.body.items.length, 0);
  });
  test('deleted policy is no longer retrieved', async () => {
    assert.equal((await hr(api().delete(`/api/policies/${policyId}`))).status, 200);
    const res = await emp(api().post('/api/chat')).send({ message: 'Can I wear jeans on Friday?' });
    assert.equal(res.body.message.answered, false);
  });
  test('Gemini mode: retrieved context is sent to Gemini and NOT_FOUND is honoured (mocked API)', async () => {
    const realFetch = globalThis.fetch;
    const calls = [];
    env.geminiApiKey = 'test-key';
    const fakeVec = (t) => { const v = new Array(768).fill(0); v[t.toLowerCase().includes('maternity') ? 0 : 1] = 1; return v; };
    globalThis.fetch = async (url, opts) => {
      const body = JSON.parse(opts.body);
      calls.push({ url, body, headers: opts.headers });
      if (url.includes(':batchEmbedContents')) {
        return new Response(JSON.stringify({ embeddings: body.requests.map((r) => ({ values: fakeVec(r.content.parts[0].text) })) }));
      }
      const prompt = body.contents.at(-1).parts[0].text;
      const text = prompt.includes('26 weeks') ? 'You get 26 weeks of paid maternity leave. (Source: Parental Leave Policy)' : '[NOT_FOUND]';
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));
    };
    try {
      const { reembedStaleDocuments } = await import('../src/services/policyIngestion.js');
      await reembedStaleDocuments();
      invalidateVectorCache();
      const res = await emp(api().post('/api/chat')).send({ message: 'What is the maternity leave policy?' });
      assert.equal(res.status, 201, JSON.stringify(res.body));
      assert.equal(res.body.message.mode, 'gemini');
      assert.match(res.body.message.answer, /26 weeks/);
      const gen = calls.find((c) => c.url.includes(':generateContent'));
      assert.ok(gen, 'generateContent was called');
      assert.equal(gen.headers['x-goog-api-key'], 'test-key', 'key sent in header');
      assert.ok(!gen.url.includes('test-key'), 'key not in URL');
      assert.match(gen.body.systemInstruction.parts[0].text, /ONLY using facts/);
      assert.match(gen.body.contents.at(-1).parts[0].text, /POLICY CONTEXT/);

      const nf = await emp(api().post('/api/chat')).send({ message: 'What is the annual bonus structure for engineers in the company?' });
      assert.equal(nf.body.message.answered, false);
      assert.match(nf.body.message.answer, /contact the HR team/);
    } finally {
      globalThis.fetch = realFetch;
      env.geminiApiKey = '';
      const { reembedStaleDocuments } = await import('../src/services/policyIngestion.js');
      await reembedStaleDocuments();
    }
  });
});

describe('9. Employee management', () => {
  let id;
  test('HR creates an employee (temp password generated)', async () => {
    const res = await hr(api().post('/api/employees')).send({ name: 'Nora Diaz', email: 'nora@acme.com', department: 'Finance', designation: 'Accountant', joiningDate: '2026-01-05' });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.ok(res.body.temporaryPassword);
    assert.ok(await login('nora@acme.com', res.body.temporaryPassword));
    id = res.body.user._id;
  });
  test('search and department filter', async () => {
    const s = await hr(api().get('/api/employees?q=nora'));
    assert.equal(s.body.items.length, 1);
    const f = await hr(api().get('/api/employees?department=Engineering'));
    assert.ok(f.body.items.length >= 3);
    assert.ok(f.body.items.every((u) => u.department === 'Engineering'));
    assert.ok(f.body.departments.includes('Finance'));
  });
  test('edit employee', async () => {
    const res = await hr(api().put(`/api/employees/${id}`)).send({ designation: 'Senior Accountant', department: 'Finance' });
    assert.equal(res.body.user.designation, 'Senior Accountant');
    assert.equal((await hr(api().put(`/api/employees/${id}`)).send({ email: 'hr@acme.com' })).status, 409);
  });
  test('HR cannot demote or delete themselves', async () => {
    const me = (await hr(api().get('/api/auth/me'))).body.user._id;
    assert.equal((await hr(api().put(`/api/employees/${me}`)).send({ role: 'employee' })).status, 400);
    assert.equal((await hr(api().delete(`/api/employees/${me}`))).status, 400);
  });
  test('deactivate then permanently delete', async () => {
    const d = await hr(api().delete(`/api/employees/${id}`));
    assert.equal(d.body.user.isActive, false);
    assert.equal((await hr(api().delete(`/api/employees/${id}?permanent=true`))).status, 200);
    assert.equal((await hr(api().get(`/api/employees/${id}`))).status, 404);
  });
  test('invalid ids are handled', async () => {
    assert.equal((await hr(api().put('/api/employees/not-an-id')).send({ name: 'Xx' })).status, 400);
  });
});

describe('10. Dashboard statistics come from the database', () => {
  test('HR dashboard numbers match DB counts', async () => {
    const { default: LeaveRequest } = await import('../src/models/LeaveRequest.js');
    const { default: User } = await import('../src/models/User.js');
    const res = await hr(api().get('/api/dashboard/hr'));
    assert.equal(res.status, 200);
    const s = res.body.stats;
    assert.equal(s.totalEmployees, await User.countDocuments({ isActive: true }));
    assert.equal(s.pending, await LeaveRequest.countDocuments({ status: 'pending' }));
    assert.equal(s.approved, await LeaveRequest.countDocuments({ status: 'approved' }));
    assert.equal(s.rejected, await LeaveRequest.countDocuments({ status: 'rejected' }));
    assert.equal(res.body.departments.reduce((a, d) => a + d.count, 0), s.totalEmployees);
    assert.equal(res.body.monthly.length, 6);
    assert.ok(res.body.activities.length > 0);
    assert.equal(res.body.recentEmployees.length, 5);
  });
  test('employee dashboard shows own stats and balances', async () => {
    const res = await emp(api().get('/api/dashboard/employee'));
    assert.equal(res.status, 200);
    assert.equal(res.body.balances.length, 6);
    assert.ok(res.body.stats.approved >= 1);
  });
});
