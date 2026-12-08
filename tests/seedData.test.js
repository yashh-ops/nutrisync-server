import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The seed data files are real content people will see, so they must pass the same rules the app enforces.
describe('seed data', () => {
  it('passes every nutrition, reference and content rule (no database needed)', () => {
    const script = fileURLToPath(new URL('../scripts/validateSeedData.js', import.meta.url));
    const output = execFileSync(process.execPath, [script], { encoding: 'utf8' });
    expect(output).toMatch(/Seed data OK/);
  });
});
