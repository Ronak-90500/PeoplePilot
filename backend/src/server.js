import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env, isDemoMode } from './config/env.js';
import { reembedStaleDocuments } from './services/policyIngestion.js';

async function main() {
  await connectDB();
  await reembedStaleDocuments();
  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[api] PeoplePilot API on http://localhost:${env.port}/api`);
    console.log(isDemoMode()
      ? '[ai] DEMO MODE: GEMINI_API_KEY not set. Using local embeddings + extractive answers.'
      : `[ai] Gemini enabled (model ${env.geminiModel}, embeddings ${env.geminiEmbeddingModel})`);
  });
  const shutdown = async () => {
    server.close();
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[fatal]', err);
  process.exit(1);
});
