import { loadConfig } from './config/env.js';
import { createShutdown, startServer } from './core/lifecycle.js';
import { writeLog } from './core/logger.js';
import { createHttpServer } from './http/server.js';

async function main(): Promise<void> {
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    writeLog({ event: 'server.config_invalid', message: (error as Error).message });
    process.exitCode = 1;
    return;
  }

  const server = createHttpServer(config);
  const address = await startServer(server, config);
  const shutdown = createShutdown(server, config.shutdownTimeoutMs);
  writeLog({ event: 'server.listening', host: address.address, port: address.port });

  async function stop(reason: string): Promise<void> {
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
