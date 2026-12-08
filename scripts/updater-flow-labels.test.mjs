import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The Android upgrade test presses buttons by their exact names. It only runs on an emulator after
// main is pushed, and a step only runs once every step before it passes, so a renamed button
// (Cancel download -> Stop download) stayed hidden for days. Check the names here, in seconds.

const read=file=>fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
const flow=read('scripts/android-updater-native-flow.mjs');
// Where the buttons live: the App updates screen and the test-only page around it.
const screens=['src/components/AppUpdatePanel.tsx','e2e-integration/updater-native/main.tsx'].map(read).join('\n');
// Where the messages it waits for can come from.
const messages=screens+['src/components/AppUpdateProvider.tsx','src/lib/appUpdates/controller.ts'].map(read).join('\n');

export const buttonsIn=source=>[...new Set([...source.matchAll(/button\('([^']+)'\)/g)].map(m=>m[1]))];
export const textsIn=source=>[...new Set([...source.matchAll(/(?:getByText\(|hasText:)'([^']+)'/g)].map(m=>m[1]))];
// A whole label: JSX text (>Update now<) or a string literal ('Check for updates').
const hasLabel=(source,name)=>[`>${name}<`,`'${name}'`,`"${name}"`].some(form=>source.includes(form));

test('finds the buttons and texts the upgrade test uses',()=>{
  const sample="await button('Update now').click();await button('Stop download').click();page.getByText('Finish your request first');filter({hasText:'Finish your current'})";
  assert.deepEqual(buttonsIn(sample),['Update now','Stop download']);
  assert.deepEqual(textsIn(sample),['Finish your request first','Finish your current']);
  assert.equal(hasLabel('<button>Stop download</button>','Stop download'),true);
  assert.equal(hasLabel('<button>Stop download now</button>','Stop download'),false);
});

test('every button the Android upgrade test presses exists with that exact name',()=>{
  const buttons=buttonsIn(flow);
  assert.ok(buttons.length>=10,'expected the upgrade test to press its buttons through button(...)');
  assert.deepEqual(buttons.filter(name=>!hasLabel(screens,name)),[]);
});

test('every message the Android upgrade test waits for can be shown',()=>{
  const texts=textsIn(flow);
  assert.ok(texts.length>=2);
  assert.deepEqual(texts.filter(text=>!messages.includes(text)),[]);
});
