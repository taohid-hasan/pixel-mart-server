import { pingDB } from '../../config/db.js';
import { env } from '../../config/env.js';

/**
 * Collect API and database health status.
 * @returns {Promise<object>}
 */
export async function getHealthStatus() {
  let database = 'disconnected';

  if (env.mongoUri) {
    try {
      await pingDB();
      database = 'connected';
    } catch {
      database = 'disconnected';
    }
  }

  return {
    status: 'ok',
    database,
    environment: env.nodeEnv,
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  };
}
