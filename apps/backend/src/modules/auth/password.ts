import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(argon2);
const parameters = { memory: 19 * 1024, passes: 2, parallelism: 1, tagLength: 32 };
const prefix = '$argon2id$v=19$m=19456,t=2,p=1$';
const dummySalt = randomBytes(16);

export function validPassword(password: unknown, minimumLength = 1): password is string {
  return typeof password === 'string' && password.isWellFormed() &&
    Array.from(password).length >= minimumLength && Buffer.byteLength(password) <= 1024;
}

function hash(password: string, nonce: Buffer): Promise<Buffer> {
  return derive('argon2id', { ...parameters, nonce, message: Buffer.from(password) });
}

export async function hashPassword(password: string): Promise<string> {
  if (!validPassword(password, 15)) throw new Error('Use a password with at least 15 characters and at most 1024 UTF-8 bytes');
  const salt = randomBytes(16);
  const value = await hash(password, salt);
  return prefix + salt.toString('base64url') + '$' + value.toString('base64url');
}

export async function verifyPassword(password: string, encoded?: string): Promise<boolean> {
  const [salt, key, extra] = encoded?.startsWith(prefix) ? encoded.slice(prefix.length).split('$') : [];
  const recognized = salt && key && extra === undefined &&
    /^[A-Za-z0-9_-]{22}$/.test(salt) && /^[A-Za-z0-9_-]{43}$/.test(key);
  const value = await hash(password, recognized ? Buffer.from(salt, 'base64url') : dummySalt);
  return Boolean(recognized && timingSafeEqual(value, Buffer.from(key, 'base64url')));
}

export function normalizeUsername(value: unknown): string | undefined {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{2,63}$/.test(value.trim())) return undefined;
  return value.trim().toLowerCase();
}
