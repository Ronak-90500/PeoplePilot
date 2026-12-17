/**
 * Create (or promote) an HR admin account without touching any other data.
 *
 *   npm run create-admin -- --name "Your Name" --email you@company.com --password "YourPass123"
 *
 * If the email already exists, the user is promoted to HR, reactivated, and the password is reset.
 * Works while the dev server is running (connects to its embedded MongoDB).
 */
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import User from '../models/User.js';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), [])
);
const { name, email, password } = args;

function fail(msg) {
  console.error(`\n✖ ${msg}\n\nUsage: npm run create-admin -- --name "Your Name" --email you@company.com --password "YourPass123"\n`);
  process.exit(1);
}

if (!email || !/^\S+@\S+\.\S+$/.test(email)) fail('A valid --email is required');
if (!password || password.length < 8 || !/\d/.test(password) || !/[A-Za-z]/.test(password)) {
  fail('--password must be at least 8 characters and contain a letter and a number');
}

async function connect() {
  if (!env.mongoUri) {
    // If the dev server is running, its embedded MongoDB is already up on port 27018: reuse it.
    try {
      await mongoose.connect('mongodb://127.0.0.1:27018/ai-hr-copilot', { serverSelectionTimeoutMS: 1500 });
      return;
    } catch {
      await mongoose.disconnect().catch(() => {});
    }
  }
  await connectDB();
}

try {
  await connect();
  const normalized = email.trim().toLowerCase();
  let user = await User.findOne({ email: normalized });
  if (user) {
    user.role = 'hr';
    user.isActive = true;
    user.password = password;
    if (name) user.name = name;
    await user.save();
    console.log(`\n✔ Existing user ${normalized} is now an HR admin (password reset).`);
  } else {
    if (!name || name.trim().length < 2) fail('--name is required for a new account');
    user = await User.create({ name: name.trim(), email: normalized, password, role: 'hr', department: 'Human Resources', designation: 'HR Admin' });
    console.log(`\n✔ HR admin created: ${normalized}`);
  }
  console.log('  Sign in at http://localhost:5173 with this email and password.\n');
} catch (err) {
  console.error('✖ Failed:', err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect().catch(() => {});
  await disconnectDB().catch(() => {});
}
