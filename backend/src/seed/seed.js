/**
 * Seed the database with demo users, leave requests and policy PDFs.
 * Usage: npm run seed            (wipes and re-seeds)
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { connectDB, disconnectDB } from '../config/db.js';
import User from '../models/User.js';
import LeaveRequest from '../models/LeaveRequest.js';
import PolicyDocument from '../models/PolicyDocument.js';
import ChatMessage from '../models/ChatMessage.js';
import Activity from '../models/Activity.js';
import { SAMPLE_POLICIES } from './policies.js';
import { writePolicyPdf } from './makePdf.js';
import { processPolicyDocument } from '../services/policyIngestion.js';
import { uploadPath } from '../middleware/upload.js';
import { env } from '../config/env.js';

export const DEMO_PASSWORD = 'Password123';

const PEOPLE = [
  ['Priya Sharma', 'hr@acme.com', 'hr', 'Human Resources', 'HR Manager', '2021-03-15'],
  ['Daniel Okafor', 'daniel.hr@acme.com', 'hr', 'Human Resources', 'HR Business Partner', '2022-07-01'],
  ['Alex Johnson', 'employee@acme.com', 'employee', 'Engineering', 'Software Engineer', '2023-01-09'],
  ['Mei Lin', 'mei.lin@acme.com', 'employee', 'Engineering', 'Senior Frontend Engineer', '2020-11-02'],
  ['Rahul Verma', 'rahul.verma@acme.com', 'employee', 'Engineering', 'DevOps Engineer', '2024-02-19'],
  ['Sofia Garcia', 'sofia.garcia@acme.com', 'employee', 'Design', 'Product Designer', '2022-05-23'],
  ['James Wilson', 'james.wilson@acme.com', 'employee', 'Sales', 'Account Executive', '2023-08-14'],
  ['Aisha Khan', 'aisha.khan@acme.com', 'employee', 'Marketing', 'Marketing Specialist', '2024-06-03'],
  ['Tom Becker', 'tom.becker@acme.com', 'employee', 'Finance', 'Financial Analyst', '2021-09-27'],
  ['Elena Rossi', 'elena.rossi@acme.com', 'employee', 'Operations', 'Operations Lead', '2019-04-08'],
  ['Kenji Tanaka', 'kenji.tanaka@acme.com', 'employee', 'Support', 'Support Engineer', '2025-01-13'],
  ['Grace Mensah', 'grace.mensah@acme.com', 'employee', 'Sales', 'Sales Manager', '2020-02-17'],
];

const day = (offset) => {
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() + offset));
};

export async function seed({ quiet = false } = {}) {
  const log = (...a) => !quiet && console.log(...a);
  for (const old of await PolicyDocument.find().select('storedName')) fs.rmSync(uploadPath(old.storedName), { force: true });
  await Promise.all([User.deleteMany({}), LeaveRequest.deleteMany({}), PolicyDocument.deleteMany({}), ChatMessage.deleteMany({}), Activity.deleteMany({})]);

  const users = [];
  for (const [name, email, role, department, designation, joining] of PEOPLE) {
    users.push(await User.create({ name, email, role, department, designation, joiningDate: new Date(joining), password: DEMO_PASSWORD }));
  }
  log(`[seed] ${users.length} users (password for all: ${DEMO_PASSWORD})`);
  const [hr, , alex, mei, rahul, sofia, james, aisha, tom, elena] = users;

  // Keep all seeded leaves inside the current calendar year so balances stay valid.
  const year = new Date().getUTCFullYear();
  const clamp = (d) => (d.getUTCFullYear() !== year ? new Date(Date.UTC(year, d < new Date(Date.UTC(year, 0, 1)) ? 0 : 11, d < new Date(Date.UTC(year, 0, 1)) ? 1 : 31)) : d);
  const L = (emp, leaveType, s, e, status, reason, rejectionReason = '') => {
    const startDate = clamp(day(s));
    const endDate = clamp(day(e));
    return {
      employeeId: emp._id, leaveType, startDate, endDate, days: Math.round((endDate - startDate) / 86400000) + 1, reason, status,
      reviewedBy: status === 'pending' ? null : hr._id, reviewedAt: status === 'pending' ? null : day(s - 3), rejectionReason,
      createdAt: day(Math.min(s - 5, -1)),
    };
  };
  const leaves = [
    L(alex, 'casual', -40, -39, 'approved', 'Family function out of town'),
    L(alex, 'sick', -12, -12, 'approved', 'Fever and cold'),
    L(alex, 'earned', 5, 7, 'pending', 'Short vacation with family'),
    L(mei, 'earned', -60, -56, 'approved', 'Trip to visit parents'),
    L(mei, 'casual', 3, 3, 'pending', 'Personal errand at the bank'),
    L(rahul, 'sick', -20, -19, 'approved', 'Dental surgery recovery'),
    L(rahul, 'casual', -8, -6, 'rejected', 'Friend\'s wedding', 'Release week: team at minimum staffing. Please pick another date.'),
    L(sofia, 'earned', 2, 4, 'pending', 'Attending a design conference'),
    L(james, 'casual', -30, -30, 'approved', 'Moving apartments'),
    L(aisha, 'sick', 1, 2, 'pending', 'Scheduled minor procedure'),
    L(tom, 'unpaid', -90, -85, 'rejected', 'Extended travel', 'Paid earned leave balance is still available; please use that first.'),
    L(elena, 'earned', -15, -11, 'approved', 'Annual vacation'),
  ];
  await LeaveRequest.insertMany(leaves);
  log(`[seed] ${leaves.length} leave requests`);

  fs.mkdirSync(path.resolve(env.uploadDir), { recursive: true });
  for (const p of SAMPLE_POLICIES) {
    const storedName = `${crypto.randomUUID()}.pdf`;
    await writePolicyPdf(p, uploadPath(storedName));
    const doc = await PolicyDocument.create({
      title: p.title, description: p.description, fileName: p.fileName, storedName,
      fileSize: fs.statSync(uploadPath(storedName)).size, uploadedBy: hr._id,
    });
    const done = await processPolicyDocument(doc._id);
    log(`[seed] policy "${p.title}" -> ${done.status} (${done.chunkCount} chunks, ${done.embeddingModel})${done.error ? ` ${done.error}` : ''}`);
  }

  await Activity.insertMany([
    { actor: hr._id, type: 'policy.uploaded', message: `${hr.name} uploaded the company policy documents`, createdAt: day(-2) },
    { actor: hr._id, type: 'leave.approved', message: `${hr.name} approved Alex Johnson's Sick Leave`, createdAt: day(-12) },
    { actor: hr._id, type: 'leave.rejected', message: `${hr.name} rejected Rahul Verma's Casual Leave`, createdAt: day(-10) },
    { actor: alex._id, type: 'leave.created', message: 'Alex Johnson requested 3 day(s) of Earned Leave', createdAt: day(-1) },
    { actor: aisha._id, type: 'leave.created', message: 'Aisha Khan requested 2 day(s) of Sick Leave', createdAt: day(0) },
  ]);
  return users;
}

// Run directly: `node src/seed/seed.js`
if (import.meta.url === `file://${process.argv[1]}`) {
  connectDB()
    .then(() => seed())
    .then(async () => {
      console.log('[seed] done. Log in as hr@acme.com or employee@acme.com');
      await disconnectDB();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('[seed] failed', err);
      await disconnectDB();
      process.exit(1);
    });
}
