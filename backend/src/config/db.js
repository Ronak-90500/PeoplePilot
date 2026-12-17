import dns from 'node:dns';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { env } from './env.js';

let memoryServer = null;

const DB_NAME = 'ai-hr-copilot';

// Some home/ISP routers (and the macOS resolver in some setups) refuse the DNS SRV lookups that
// "mongodb+srv://" Atlas URIs need, which makes Node fail with "querySrv ECONNREFUSED".
// Using public DNS servers for those lookups avoids it.
function useReliableDnsForSrv(uri) {
  if (uri.startsWith('mongodb+srv://')) {
    dns.setServers(['8.8.8.8', '1.1.1.1', ...dns.getServers()]);
  }
}

function explainConnectionError(err) {
  const msg = String(err?.message || err);
  if (/querySrv|ENOTFOUND|EAI_AGAIN/i.test(msg)) {
    return 'Could not look up the Atlas cluster address (DNS). Check your internet connection, or use the standard "mongodb://" connection string from Atlas (Connect > Drivers) instead of "mongodb+srv://".';
  }
  if (/bad auth|Authentication failed/i.test(msg)) {
    return 'Atlas rejected the username/password in MONGODB_URI. Check the database user in Atlas > Database Access (special characters in the password must be URL-encoded).';
  }
  if (/whitelist|IP.*not allowed|Server selection timed out|ReplicaSetNoPrimary|ETIMEDOUT/i.test(msg)) {
    return 'Could not reach the Atlas cluster. Most likely your current IP address is not allowed: in Atlas go to Network Access > Add IP Address > "Add current IP address" (or 0.0.0.0/0 for development).';
  }
  return null;
}

/**
 * Connect to MongoDB. If MONGODB_URI is not set (and not production), start an
 * embedded MongoDB via mongodb-memory-server. Pass { ephemeral: true } for tests.
 */
export async function connectDB({ ephemeral = false } = {}) {
  let uri = env.mongoUri;
  if (!uri || ephemeral) {
    if (env.nodeEnv === 'production') throw new Error('MONGODB_URI is required in production');
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const opts = {};
    if (!ephemeral) {
      const dbPath = path.resolve(env.embeddedDbPath);
      fs.mkdirSync(dbPath, { recursive: true });
      opts.instance = { dbPath, storageEngine: 'wiredTiger', port: 27018 };
    }
    memoryServer = await MongoMemoryServer.create(opts);
    uri = memoryServer.getUri('ai-hr-copilot');
    if (!ephemeral) console.log(`[db] Using embedded MongoDB (data in ${opts.instance.dbPath})`);
  }
  useReliableDnsForSrv(uri);
  try {
    // dbName makes sure data goes into "ai-hr-copilot" even if the URI has no database path
    // (otherwise MongoDB silently uses a database called "test").
    await mongoose.connect(uri, { dbName: DB_NAME, serverSelectionTimeoutMS: 15000 });
  } catch (err) {
    const hint = explainConnectionError(err);
    if (hint) console.error(`[db] ${hint}`);
    throw err;
  }
  if (!ephemeral) console.log(`[db] MongoDB connected (database "${mongoose.connection.name}" on ${mongoose.connection.host})`);
  return mongoose.connection;
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
  memoryServer = null;
}
