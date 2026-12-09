import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Fix #27 (SEC-02): every place that picks the app's Node version says 22, so a laptop,
// CI and Vercel (which reads package.json engines) build with the same Node.

const read = (file) => readFile(new URL(`../${file}`, import.meta.url), 'utf8');
const MAJOR = '22';

test('.nvmrc and package.json engines pin Node 22', async () => {
  assert.equal((await read('.nvmrc')).trim(), MAJOR);
  assert.equal(JSON.parse(await read('package.json')).engines.node, `>=${MAJOR} <${Number(MAJOR) + 1}`);
});

test('every CI job sets up Node 22', async () => {
  const workflow = await read('.github/workflows/frontend-verify.yml');
  const versions = [...workflow.matchAll(/node-version:\s*['"]?([^'"\s]+)/g)].map((match) => match[1]);
  assert.ok(versions.length > 0, 'the workflow should set node-version');
  assert.deepEqual([...new Set(versions)], [MAJOR]);
});
