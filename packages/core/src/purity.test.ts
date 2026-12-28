/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// ADR-0003: core is plain TypeScript shared by the Expo and web apps, so it may not
// import React, React Native, Expo or anything else. Library files import only each
// other; tests may also import vitest (and node built-ins, for this check).
const SRC = __dirname;

function importsOf(source: string): string[] {
  const pattern = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(?\s*['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\)/g;
  return [...source.matchAll(pattern)].map((m) => m[1] ?? m[2] ?? m[3]);
}

describe('packages/core', () => {
  const files = readdirSync(SRC).filter((f) => f.endsWith('.ts'));

  it.each(files)('%s imports nothing outside core', (file) => {
    const isTest = file.endsWith('.test.ts');
    const outside = importsOf(readFileSync(join(SRC, file), 'utf8')).filter(
      (spec) => !spec.startsWith('./') && !(isTest && (spec === 'vitest' || spec.startsWith('node:'))),
    );
    expect(outside).toEqual([]);
  });
});
