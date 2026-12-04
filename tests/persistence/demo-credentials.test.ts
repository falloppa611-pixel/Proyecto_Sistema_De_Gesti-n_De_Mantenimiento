import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ScryptPasswordVerifier } from '../../src/modules/users/adapters/crypto/ScryptPasswordVerifier';
import { DEMO_PASSWORD, DEMO_PASSWORD_HASH } from '../helpers/demo-credential';

describe('Credenciales sintéticas de la migración', () => {
  it('verifica los siete hashes sembrados con sales diferentes', async () => {
    const sql = readFileSync('db/init/002_auth_sessions.sql', 'utf8');
    const hashes = [...sql.matchAll(/password_hash = '(scrypt\$[a-f0-9]{32}\$[a-f0-9]{128})'/g)].map((match) => match[1]);
    expect(hashes).toHaveLength(7);
    expect(new Set(hashes.map((hash) => hash.split('$')[1])).size).toBe(7);
    const verifier = new ScryptPasswordVerifier();
    expect(await Promise.all(hashes.map((hash) => verifier.verify(DEMO_PASSWORD, hash)))).toEqual(Array(7).fill(true));
  });

  it('rechaza contraseña equivocada y hashes ausentes o malformados', async () => {
    const verifier = new ScryptPasswordVerifier();
    expect(await verifier.verify('incorrecta', DEMO_PASSWORD_HASH)).toBe(false);
    expect(await verifier.verify(DEMO_PASSWORD, null)).toBe(false);
    expect(await verifier.verify(DEMO_PASSWORD, 'invalid')).toBe(false);
  });
});
