import Activity from '../models/Activity.js';

export async function logActivity(actor, type, message) {
  try {
    await Activity.create({ actor, type, message });
  } catch (err) {
    console.error('[activity] failed to log', err.message);
  }
}
