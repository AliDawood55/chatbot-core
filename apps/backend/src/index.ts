import { loadConfig } from './config/env.js';
import { createShutdown, startServer } from './core/lifecycle.js';
import { writeLog } from './core/logger.js';
import { loadDatabaseConfig } from './database/config.js';
import { createDatabase } from './database/pool.js';
import type { Database } from './database/pool.js';
import { createHttpServer } from './http/server.js';
import { loadAuthConfig } from './modules/auth/cookies.js';
import { createAuthRoutes } from './modules/auth/routes.js';
import { createPublicRoutes } from './modules/auth/public-routes.js';
import { loadRecoveryMail } from './modules/auth/recovery-mail.js';
import { createSessionAccess } from './modules/auth/sessions.js';
import { createConversationRoutes } from './modules/conversations/routes.js';
import { createDatasetRoutes, loadDatasetWorker } from './modules/datasets/routes.js';
import { createDatasetConversation } from './modules/datasets/conversation.js';
import { createFeedbackRoutes } from './modules/feedback/routes.js';
import { createResponseStreamRoutes } from './realtime/responses.js';

async function main(): Promise<void> {
  let config;
  let database: Database | undefined;
  let auth;
  let recovery;
  let datasetWorker;
  let ollama;
  try {
    config = loadConfig();
    datasetWorker = loadDatasetWorker(process.env.DATASET_WORKER_URL);
    ollama = loadDatasetWorker(process.env.OLLAMA_URL);
    if (process.env.DB_RUNTIME_PASSWORD) {
      auth = loadAuthConfig(config);
      const options = loadDatabaseConfig('runtime');
      recovery = loadRecoveryMail(config.environment === 'production', options.password);
      database = createDatabase(options);
    }
  } catch (error) {
    writeLog({ event: 'server.config_invalid', message: (error as Error).message });
    process.exitCode = 1;
    return;
  }

  const access = database && auth ? createSessionAccess(database, auth) : undefined;
  const datasetConversation = database && auth && access ? createDatasetConversation(
    database, auth, access, datasetWorker, ollama, process.env.OLLAMA_MODEL || 'qwen2.5:3b',
  ) : undefined;
  const server = createHttpServer(config, database && auth && access ? {
    checkReadiness: database.checkConnectivity,
    additionalRoutes: [
      ...createAuthRoutes(database, auth, access, writeLog),
      ...createPublicRoutes(database, auth, writeLog, recovery),
      ...createDatasetRoutes(auth, datasetWorker, datasetConversation),
      ...(datasetConversation?.routes ?? []),
      ...createConversationRoutes(database, access),
      ...createFeedbackRoutes(database, access),
      ...createResponseStreamRoutes(database, access, writeLog),
    ],
  } : {});
  const shutdown = createShutdown(server, config.shutdownTimeoutMs, database?.close);
  const address = await startServer(server, config).catch(async (error: unknown) => {
    await database?.close();
    throw error;
  });
  writeLog({ event: 'server.listening', host: address.address, port: address.port });
  const runtimeDatabase = database;
  const poolTimer = runtimeDatabase && setInterval(() => {
    writeLog({ event: 'database.pool', ...runtimeDatabase.poolStats() });
  }, 60_000).unref();

  async function stop(reason: string): Promise<void> {
    clearInterval(poolTimer);
    writeLog({ event: 'server.stopping', reason });
    try {
      await shutdown();
      writeLog({ event: 'server.stopped' });
    } catch {
      writeLog({ event: 'server.shutdown_failed' });
      process.exitCode = 1;
    }
  }

  process.once('SIGINT', () => { void stop('SIGINT'); });
  process.once('SIGTERM', () => { void stop('SIGTERM'); });
  server.on('error', () => {
    process.exitCode = 1;
    void stop('server_error');
  });
}

void main().catch((error: unknown) => {
  const code = (error as NodeJS.ErrnoException).code;
  writeLog({ event: 'server.start_failed', code: code ?? 'UNKNOWN' });
  process.exitCode = 1;
});
