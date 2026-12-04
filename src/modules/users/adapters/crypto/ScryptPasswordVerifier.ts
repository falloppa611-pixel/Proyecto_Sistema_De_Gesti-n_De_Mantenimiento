import { scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { PasswordVerifier } from '../../domain/authentication';

const derive = promisify(scrypt);
// A missing account still performs a password derivation before rejecting the login.
const dummySalt = '3d294c02c019a5e8ec6bac3047a0edb7';

export class ScryptPasswordVerifier implements PasswordVerifier {
  async verify(password: string, storedHash: string | null): Promise<boolean> {
    const parts = storedHash?.split('$') ?? [];
    const validFormat = parts.length === 3 && parts[0] === 'scrypt' &&
      /^[a-f0-9]{32}$/.test(parts[1]) && /^[a-f0-9]{128}$/.test(parts[2]);
    const salt = validFormat ? parts[1] : dummySalt;
    const expected = validFormat ? Buffer.from(parts[2], 'hex') : Buffer.alloc(64);
    const actual = await derive(password, salt, 64) as Buffer;
    const matches = timingSafeEqual(actual, expected);
    return validFormat && matches;
  }
}
