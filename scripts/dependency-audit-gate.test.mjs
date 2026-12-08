import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// npm audit finds nothing at all now, so CI stops on moderate advisories too: a new one blocks the
// merge instead of piling up unseen. Three tools still ask for old, flagged helpers, so package.json
// overrides give them fixed ones; these checks keep the overrides and the lock file in step.

const read=file=>fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
const pkg=JSON.parse(read('package.json'));
const lock=JSON.parse(read('package-lock.json')).packages;
const atLeast=(version,min)=>{const a=version.split('.').map(Number),b=min.split('.').map(Number);for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]>b[i];}return true;};
// The copy a package really loads: its own nested one, else the shared top-level one.
const resolved=(owner,name)=>(lock[`node_modules/${owner}/node_modules/${name}`]??lock[`node_modules/${name}`])?.version;

test('the frontend workflow refuses moderate, high and critical advisories',()=>{
  const workflow=read('.github/workflows/frontend-verify.yml');
  assert.match(workflow,/^\s*run: npm audit --audit-level=moderate\s*$/m);
  assert.doesNotMatch(workflow,/--audit-level=(high|critical)/);
});

test('the build tools load the fixed helpers, not the flagged ones',()=>{
  // workbox-build 7.4.1 (the service worker) still asks for glob 11; it only calls globSync, which glob 14 keeps.
  assert.equal(pkg.overrides['workbox-build']?.glob,'^14.0.8');
  assert.ok(atLeast(resolved('workbox-build','glob'),'14.0.6'),'workbox-build glob '+resolved('workbox-build','glob'));
  // @capacitor/cli's rimraf 6.1.3 pulls glob 13.
  assert.equal(pkg.overrides['@capacitor/cli']?.rimraf,'^6.1.4');
  assert.ok(atLeast(resolved('rimraf','glob'),'14.0.6'),'rimraf glob '+resolved('rimraf','glob'));
  // @tailwindcss/typography pins postcss-selector-parser 6.0.10.
  assert.equal(pkg.overrides['@tailwindcss/typography']?.['postcss-selector-parser'],'^6.1.5');
  assert.ok(atLeast(resolved('@tailwindcss/typography','postcss-selector-parser'),'6.1.5'));
});
