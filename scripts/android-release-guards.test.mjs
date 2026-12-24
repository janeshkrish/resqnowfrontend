import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
const api=await import('./android-release-guards.mjs').catch(()=>({}));
async function fixture(body){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'resqnow-gradle-guard-'));
  try{await fs.mkdir(path.join(root,'android/app'),{recursive:true});await body(root);}
  finally{await fs.rm(root,{recursive:true,force:true});}
}
const rejection='Release requires checked version overrides and enabled packaged/native updater build flags';

test('every release producer keeps its updater and signing gates, and the valid case is a dry run',()=>fixture(async root=>{
  const calls=[];
  const result=await api.verifyAndroidReleaseGuards({root,env:{CI:'true',ANDROID_CHECKS_ONLY:'true',JAVA_HOME:root},run:async(_c,args,options)=>{
    calls.push({args,env:options.env});
    return graphResult(args,options.env);
  }});
  assert.equal(result.checked,15);
  const play=calls.filter(c=>c.args.includes('-PRESQNOW_PLAY_BUILD=true')),release=calls.filter(c=>!play.includes(c));
  assert.equal(release.length,11);assert.equal(play.length,4);
  assert.equal(release.filter(c=>c.env.VITE_APP_UPDATES_ENABLED==='false').length,5);
  assert.equal(release.filter(c=>!c.env.RESQNOW_ANDROID_KEYSTORE_PATH).length,5);
  assert.ok(play.every(c=>c.args.includes(':app:bundlePlay')));
  assert.ok(calls.some(c=>c.env.VITE_APP_UPDATES_ENABLED==='true'&&c.env.RESQNOW_ANDROID_KEYSTORE_PATH));
  assert.ok(calls.every(c=>c.args.includes('--dry-run')&&!c.args.some(a=>/MAPPLS/.test(a))));
}));

function graphResult(args,env){
  if(args.includes('-PRESQNOW_PLAY_BUILD=true')){
    if(args.includes('-PRESQNOW_APP_UPDATES_ENABLED=true'))return {code:1,output:'A Google Play build cannot contain the in-app updater'};
    if(env.VITE_APP_UPDATES_ENABLED!=='false')return {code:1,output:'Google Play builds require checked version overrides and the updater switched off'};
    if(!env.RESQNOW_ANDROID_KEYSTORE_PATH)return {code:1,output:'Google Play builds require the existing owner signing key through environment-only configuration'};
    return {code:0,output:'BUILD SUCCESSFUL'};
  }
  if(env.VITE_APP_UPDATES_ENABLED!=='true')return {code:1,output:'Release requires checked version overrides and enabled packaged/native updater build flags'};
  if(!env.RESQNOW_ANDROID_KEYSTORE_PATH)return {code:1,output:'Release requires the existing owner signing key through environment-only configuration'};
  return {code:0,output:'BUILD SUCCESSFUL'};
}
test('negative release checks exercise every direct producer without real signing or credential propagation',()=>fixture(async root=>{
  assert.equal(typeof api.verifyAndroidReleaseGuards,'function');
  const tasks=[];let fixtureKey;
  const result=await api.verifyAndroidReleaseGuards({root,env:{CI:'true',ANDROID_CHECKS_ONLY:'true',JAVA_HOME:root,GITHUB_TOKEN:'do-not-forward',RESQNOW_ANDROID_STORE_PASSWORD:'owner-do-not-forward'},run:async(command,args,options)=>{
    assert.ok(command.startsWith(root+path.sep));assert.ok(args.includes('--dry-run'));
    assert.equal(options.env.GITHUB_TOKEN,undefined);assert.notEqual(options.env.RESQNOW_ANDROID_STORE_PASSWORD,'owner-do-not-forward');
    if(options.env.RESQNOW_ANDROID_KEYSTORE_PATH){fixtureKey=options.env.RESQNOW_ANDROID_KEYSTORE_PATH;assert.ok((await fs.readFile(fixtureKey,'utf8')).startsWith('Not a keystore.'));}
    assert.ok(!JSON.stringify(args).includes('password'));
    if(options.env.VITE_APP_UPDATES_ENABLED==='false'&&!args.includes('-PRESQNOW_PLAY_BUILD=true'))tasks.push(args.find(arg=>arg.startsWith(':app:')));
    return graphResult(args,options.env);
  }});
  assert.deepEqual(tasks,[':app:assembleRelease',':app:bundleRelease',':app:packageRelease',':app:signReleaseBundle',':app:packageReleaseBundle']);
  assert.equal(result.checked,15);await assert.rejects(()=>fs.stat(fixtureKey));
}));
test('a successful graph or an unrelated failure never passes the release guard check and cleans its fixture',()=>fixture(async root=>{
  assert.equal(typeof api.verifyAndroidReleaseGuards,'function');
  for(const outcome of [{code:0,output:'BUILD SUCCESSFUL'},{code:1,output:'dependency download failed'}]){
    let fixtureKey;
    await assert.rejects(()=>api.verifyAndroidReleaseGuards({root,env:{CI:'true',ANDROID_CHECKS_ONLY:'true',JAVA_HOME:root},run:async(_c,_a,options)=>{fixtureKey=options.env.RESQNOW_ANDROID_KEYSTORE_PATH;return outcome;}}),/not verified/);
    await assert.rejects(()=>fs.stat(fixtureKey));
  }
}));
test('negative release checks refuse a non-verification context, private dotenv or real provider-file directory',()=>fixture(async root=>{
  assert.equal(typeof api.verifyAndroidReleaseGuards,'function');let commands=0;
  const run=async()=>{commands++;return {code:1,output:rejection};};
  await assert.rejects(()=>api.verifyAndroidReleaseGuards({root,env:{JAVA_HOME:root},run}));
  const env={CI:'true',ANDROID_CHECKS_ONLY:'true',JAVA_HOME:root};
  await fs.writeFile(path.join(root,'.env'),'private-fixture-do-not-load');
  await assert.rejects(()=>api.verifyAndroidReleaseGuards({root,env,run}));
  await fs.rm(path.join(root,'.env'));
  await fs.writeFile(path.join(root,'android/app/provider.a.conf'),'do-not-read-provider-fixture');
  await assert.rejects(()=>api.verifyAndroidReleaseGuards({root,env,run}));
  assert.equal(commands,0);
  assert.equal(await fs.readFile(path.join(root,'android/app/provider.a.conf'),'utf8'),'do-not-read-provider-fixture');
}));
