import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const temporaryDirectories: string[] = [];
const root = process.cwd();

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function inspectFixture(files: Record<string, string>) {
  const directory = mkdtempSync(join(tmpdir(), 'sgm-architecture-'));
  temporaryDirectories.push(directory);
  for (const [name, content] of Object.entries({
    'tsconfig.json': '{"compilerOptions":{"target":"ES2022","moduleResolution":"Node"}}',
    ...files,
  })) {
    const target = join(directory, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  return spawnSync(process.execPath, [
    resolve(root, 'node_modules/dependency-cruiser/bin/dependency-cruiser.mjs'),
    '--config', resolve(root, '.dependency-cruiser.cjs'), 'src',
  ], { cwd: directory, encoding: 'utf8', timeout: 20000 });
}

describe('Architecture checks reject forbidden dependencies', () => {
  it('rejects a domain import from a persistence adapter', () => {
    const result = inspectFixture({
      'src/modules/incidents/domain/rule.ts':
        "import { database } from '../adapters/postgres/database'; export const rule = database;",
      'src/modules/incidents/adapters/postgres/database.ts': 'export const database = 1;',
    });
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('domain-only-depends-on-domain');
  }, 20000);

  it('rejects access to another module through its private paths', () => {
    const result = inspectFixture({
      'src/modules/incidents/application/rule.ts':
        "import { secret } from '../../users/domain/secret'; export const rule = secret;",
      'src/modules/users/domain/secret.ts': 'export const secret = 1;',
    });
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('incidents-uses-public-module-interfaces');
  }, 20000);

  it('permits an application to use another module public interface', () => {
    const result = inspectFixture({
      'src/modules/incidents/application/rule.ts':
        "import { lookup } from '../../users'; export const rule = lookup;",
      'src/modules/users/index.ts': "export { lookup } from './domain/lookup';",
      'src/modules/users/domain/lookup.ts': 'export const lookup = 1;',
    });
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(0);
  }, 20000);
});
