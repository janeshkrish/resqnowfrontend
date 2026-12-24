import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import path from 'node:path';import os from 'node:os';import {zipSync} from 'fflate';
const api=await import('./android-build-mode.mjs').catch(()=>({}));
const enabled={schemaVersion:2,nativeBuild:true,updatesEnabled:true};
async function fixture(body){const root=await fs.mkdtemp(path.join(os.tmpdir(),'resqnow-build-mode-'));try{await fs.mkdir(path.join(root,'dist'),{recursive:true});await fs.mkdir(path.join(root,'android/app/src/main/assets/public'),{recursive:true});await body(root);}finally{await fs.rm(root,{recursive:true,force:true});}}
test('Vite emits an explicit mode artifact from the actual build settings and rejects typos',()=>{
  assert.equal(typeof api.createNativeBuildModePlugin,'function');let emitted;
  const plugin=api.createNativeBuildModePlugin({VITE_NATIVE_BUILD:'true',VITE_APP_UPDATES_ENABLED:'true'});
  plugin.generateBundle.call({emitFile:value=>emitted=value});assert.equal(emitted.fileName,'resqnow-build-mode.json');assert.deepEqual(JSON.parse(emitted.source),enabled);
  assert.throws(()=>api.createNativeBuildModePlugin({VITE_NATIVE_BUILD:'TRUE'}),/native_build/i);
});
test('synced artifacts with stale or missing mode cannot be released even if current process flags agree',()=>fixture(async root=>{
  assert.equal(typeof api.verifyNativeBuildMode,'function');
  const write=async value=>{for(const file of ['dist/resqnow-build-mode.json','android/app/src/main/assets/public/resqnow-build-mode.json'])await fs.writeFile(path.join(root,file),JSON.stringify(value));};
  await assert.rejects(()=>api.verifyNativeBuildMode({root}),/mode/i);
  // A marker from before the map change (with the old Mappls switch) is stale.
  await write({schemaVersion:1,nativeBuild:true,updatesEnabled:true,mapplsEnabled:false});await assert.rejects(()=>api.verifyNativeBuildMode({root}),/mode/i);
  await write(enabled);await api.verifyNativeBuildMode({root});
  await fs.writeFile(path.join(root,'android/app/src/main/assets/public/resqnow-build-mode.json'),JSON.stringify({...enabled,updatesEnabled:false}));await assert.rejects(()=>api.verifyNativeBuildMode({root}),/mode/i);
  for(const patch of [{updatesEnabled:false},{nativeBuild:false},{extra:true}]){await write({...enabled,...patch});await assert.rejects(()=>api.verifyNativeBuildMode({root}),/mode/i);}
}));
test('the final APK must retain the same verified updater mode marker',()=>fixture(async root=>{
  assert.equal(typeof api.verifyNativeBuildMode,'function');const value=JSON.stringify(enabled);
  for(const file of ['dist/resqnow-build-mode.json','android/app/src/main/assets/public/resqnow-build-mode.json'])await fs.writeFile(path.join(root,file),value);
  const apk=path.join(root,'candidate.apk');await fs.writeFile(apk,zipSync({'assets/public/resqnow-build-mode.json':Buffer.from(JSON.stringify({...enabled,updatesEnabled:false}))}));
  await assert.rejects(()=>api.verifyNativeBuildMode({root,apk}),/mode/i);
  await fs.writeFile(apk,zipSync({'assets/public/resqnow-build-mode.json':Buffer.from(value)}));await api.verifyNativeBuildMode({root,apk});
}));
test('the Google Play bundle must be built with the updater off, and the website app with it on',()=>fixture(async root=>{
  const play=JSON.stringify({...enabled,updatesEnabled:false});
  for(const file of ['dist/resqnow-build-mode.json','android/app/src/main/assets/public/resqnow-build-mode.json'])await fs.writeFile(path.join(root,file),play);
  await api.verifyNativeBuildMode({root,play:true});await assert.rejects(()=>api.verifyNativeBuildMode({root}),/mode/i);
  const bundle=path.join(root,'app-play.aab');
  await fs.writeFile(bundle,zipSync({'base/assets/public/resqnow-build-mode.json':Buffer.from(play)}));await api.verifyNativeBuildMode({root,apk:bundle,play:true});
  await fs.writeFile(bundle,zipSync({'assets/public/resqnow-build-mode.json':Buffer.from(play)}));await assert.rejects(()=>api.verifyNativeBuildMode({root,apk:bundle,play:true}),/mode/i);
  for(const file of ['dist/resqnow-build-mode.json','android/app/src/main/assets/public/resqnow-build-mode.json'])await fs.writeFile(path.join(root,file),JSON.stringify(enabled));
  await assert.rejects(()=>api.verifyNativeBuildMode({root,play:true}),/mode/i);
}));
