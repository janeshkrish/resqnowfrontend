import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {viewportRules} from './check-release-quality.mjs';

// The release check refuses any browser test skipped on phone or desktop unless it is listed in
// viewportRules with the exact same reason. It only finds out after the whole browser run, so check
// the source here: a renamed or new skip reason fails in seconds instead of after 40 minutes of CI.

const e2e=fileURLToPath(new URL('../e2e/',import.meta.url));

export function skipsIn(source){
  const skips=[];
  // test.skip(<condition>, "reason") or test.skip(<condition>, 'reason')
  for(const match of source.matchAll(/test\.skip\(([^;]*?),\s*(["'`])((?:(?!\2).)*)\2\s*\)/g))skips.push(match[3]);
  return skips;
}

test('finds the reason of each kind of skip',()=>{
  assert.deepEqual(skipsIn(`test.skip(!isMobile, "Phone only");\ntest.skip(({ isMobile }) => isMobile, 'desk only');\ntest.beforeEach(({ isMobile }) => test.skip(isMobile, "Side panel"));`),
    ['Phone only','desk only','Side panel']);
});

test('every phone or desktop skip in the browser tests is listed for the release check',()=>{
  const missing=[];
  let count=0;
  for(const file of fs.readdirSync(e2e).filter(name=>name.endsWith('.spec.ts'))){
    for(const reason of skipsIn(fs.readFileSync(path.join(e2e,file),'utf8'))){
      count++;
      if(!viewportRules.some(rule=>rule.file===file&&rule.reason===reason))missing.push(`${file}: "${reason}"`);
    }
  }
  assert.ok(count>0,'no skips found: the pattern no longer matches the tests');
  assert.deepEqual(missing,[],'add these to viewportRules in scripts/check-release-quality.mjs with the same reason');
});

test('every listed rule still matches a skip in its test file',()=>{
  const stale=viewportRules.filter(rule=>{
    const file=path.join(e2e,rule.file);
    return !fs.existsSync(file)||!skipsIn(fs.readFileSync(file,'utf8')).includes(rule.reason);
  }).map(rule=>`${rule.file}: "${rule.reason}"`);
  assert.deepEqual(stale,[]);
});
