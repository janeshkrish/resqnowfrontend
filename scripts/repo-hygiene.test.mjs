import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Fix #31 (HYG-01): logs, backups and one-off scripts were committed, and ten npm scripts
// ran files that do not exist.

const root = fileURLToPath(new URL('../', import.meta.url));
const STRAY = /\.(?:bak|log|tsbuildinfo)$|^(?:build_output\.txt|devserver\..+)$/;

test('no log, backup or build-cache file is committed', () => {
  // Files deleted on disk but not yet committed as deleted do not count.
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
  assert.ok(tracked.includes('package.json'), 'git should list this repository');
  assert.deepEqual(tracked.filter((file) => STRAY.test(file) && existsSync(root + file)), []);
});

test('every npm script that runs a file with node names one that exists', () => {
  const { scripts } = JSON.parse(readFileSync(root + 'package.json', 'utf8'));
  const files = Object.entries(scripts).flatMap(([name, command]) =>
    [...command.matchAll(/\bnode\s+(?:--\S+\s+)*([^\s*]+\.[cm]?js)(?=\s|$)/g)].map((match) => ({ name, file: match[1] })));
  assert.ok(files.length > 0, 'some npm scripts should run a file');
  assert.deepEqual(files.filter(({ file }) => !existsSync(root + file)), []);
});

test('the README only names npm scripts that exist', () => {
  const { scripts } = JSON.parse(readFileSync(root + 'package.json', 'utf8'));
  const named = [...readFileSync(root + 'README.md', 'utf8').matchAll(/\bnpm run ([\w:-]+)/g)].map((match) => match[1]);
  assert.deepEqual([...new Set(named)].filter((name) => !(name in scripts)), []);
});
