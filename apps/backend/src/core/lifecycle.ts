import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Config } from '../config/env.js';

export function startServer(server: Server, { host, port }: Pick<Config, 'host' | 'port'>): Promise<AddressInfo> {
  return new Promise((resolve, reject) => {
    function onError(error: Error): void {
      server.off('listening', onListening);
      reject(error);
    }
    function onListening(): void {
      server.off('error', onError);
      resolve(server.address() as AddressInfo);
    }
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

export function createShutdown(
  server: Server, timeoutMs: number, closeDependencies: () => Promise<void> = async () => {},
): () => Promise<void> {
  let shutdown: Promise<void> | undefined;
  return () => shutdown ??= new Promise<void>((resolve, reject) => {
    const deadline = setTimeout(() => server.closeAllConnections(), timeoutMs);
    deadline.unref();
    server.close((error) => {
      clearTimeout(deadline);
      if (error && (error as NodeJS.ErrnoException).code !== 'ERR_SERVER_NOT_RUNNING') reject(error);
      else resolve();
    });
  }).finally(closeDependencies);
}
