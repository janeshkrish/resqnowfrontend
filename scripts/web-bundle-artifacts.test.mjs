import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {build} from 'vite';
import {zipSync} from 'fflate';
const api=await import('./web-bundle-artifacts.mjs').catch(()=>({}));

async function fixture(t){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'resqnow-web-bundle-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const dist=path.join(root,'dist');await fs.mkdir(path.join(dist,'.vite'),{recursive:true});await fs.mkdir(path.join(dist,'assets'));
  await fs.writeFile(path.join(dist,'index.html'),'<script type="module" src="/assets/app.js"></script>');
  await fs.writeFile(path.join(dist,'assets/app.js'),'window.loadMap=()=>import("./map.js");');
  await fs.writeFile(path.join(dist,'assets/map.js'),'window.map={ready:true};');
  const manifest={'index.html':{isEntry:true,file:'assets/app.js',dynamicImports:['map']},map:{file:'assets/map.js'}};
  await fs.writeFile(path.join(dist,'.vite/manifest.json'),JSON.stringify(manifest));
  const assets=path.join(root,'android/app/src/main/assets');await fs.mkdir(assets,{recursive:true});await fs.cp(dist,path.join(assets,'public'),{recursive:true});
  const config={appId:'com.resqnow1.app',server:{androidScheme:'https'}};
  await fs.writeFile(path.join(assets,'capacitor.config.json'),JSON.stringify(config));
  return {root,dist,assets,manifest,config};
}
async function apkFiles(f){
  const files={'assets/capacitor.config.json':Buffer.from(JSON.stringify(f.config))};
  for(const name of ['index.html','assets/app.js','assets/map.js'])files['assets/public/'+name]=await fs.readFile(path.join(f.dist,name));
  return files;
}
test('web verification follows the entry graph and refuses orphan chunks',async t=>{
  const f=await fixture(t);assert.equal(typeof api.verifyWebDist,'function');
  const files=await api.verifyWebDist({dist:f.dist});assert.ok(files.has('assets/map.js'));
  delete f.manifest['index.html'].dynamicImports;await fs.writeFile(path.join(f.dist,'.vite/manifest.json'),JSON.stringify(f.manifest));
  await assert.rejects(()=>api.verifyWebDist({dist:f.dist}),/Web assets/);
});
test('web verification refuses stale index and manifest paths outside dist',async t=>{
  const f=await fixture(t);assert.equal(typeof api.verifyWebDist,'function');
  await fs.writeFile(path.join(f.dist,'index.html'),'<script type="module" src="/assets/old.js"></script>');
  await assert.rejects(()=>api.verifyWebDist({dist:f.dist}),/entry|index/i);
  await fs.writeFile(path.join(f.dist,'index.html'),'<script type="module" src="/assets/app.js"></script>');
  f.manifest.map.file='../outside.js';await fs.writeFile(path.join(f.dist,'.vite/manifest.json'),JSON.stringify(f.manifest));
  await assert.rejects(()=>api.verifyWebDist({dist:f.dist}),/path|outside/i);
});
test('web verification rejects emitted imports that disagree with the manifest',async t=>{
  const f=await fixture(t);
  await fs.writeFile(path.join(f.dist,'assets/app.js'),'window.loadMap=()=>import("./stale-map.js");');
  await fs.writeFile(path.join(f.dist,'assets/stale-map.js'),'window.map={ready:false};');
  await assert.rejects(()=>api.verifyWebDist({dist:f.dist}),/import|manifest|graph/i);
});
test('web verification skips imports whose path is only known while the app runs, and still checks the rest',async t=>{
  const f=await fixture(t);
  await fs.writeFile(path.join(f.dist,'assets/app.js'),'window.loadRoute=r=>import(r.module);window.loadMap=()=>import(`./map.js`);');
  const files=await api.verifyWebDist({dist:f.dist});assert.ok(files.has('assets/map.js'));
  await fs.writeFile(path.join(f.dist,'assets/app.js'),'window.loadRoute=r=>import(r.module);window.loadMap=()=>import("./stale-map.js");');
  await fs.writeFile(path.join(f.dist,'assets/stale-map.js'),'window.map={ready:false};');
  await assert.rejects(()=>api.verifyWebDist({dist:f.dist}),/import|manifest|graph/i);
});
test('synced Android assets must match the built web files and keep the local HTTPS origin',async t=>{
  const f=await fixture(t);assert.equal(typeof api.verifyNativeWebAssets,'function');
  await api.verifyNativeWebAssets({root:f.root});
  await fs.writeFile(path.join(f.assets,'public/assets/map.js'),'old bundle');
  await assert.rejects(()=>api.verifyNativeWebAssets({root:f.root}),/stale|changed|match/i);
  await fs.copyFile(path.join(f.dist,'assets/map.js'),path.join(f.assets,'public/assets/map.js'));
  for(const server of [{androidScheme:'http'},{androidScheme:'https',hostname:'www.resqnow.org'},{androidScheme:'https',url:'http://192.0.2.1:8080'}]){
    await fs.writeFile(path.join(f.assets,'capacitor.config.json'),JSON.stringify({...f.config,server}));
    await assert.rejects(()=>api.verifyNativeWebAssets({root:f.root}),/origin|localhost|server/i);
  }
});
test('the finished APK must contain the verified web files and correct native configuration',async t=>{
  const f=await fixture(t);assert.equal(typeof api.verifyWebApk,'function');
  const entries=await apkFiles(f),apk=path.join(f.root,'candidate.apk');
  const write=files=>fs.writeFile(apk,zipSync(files,{level:0}));
  await write(entries);await api.verifyWebApk({root:f.root,apk});
  await write({...entries,'assets/public/assets/map.js':Buffer.from('stale map bundle')});
  await assert.rejects(()=>api.verifyWebApk({root:f.root,apk}),/stale|changed|match/i);
  const absent={...entries};delete absent['assets/public/assets/map.js'];await write(absent);
  await assert.rejects(()=>api.verifyWebApk({root:f.root,apk}),/missing|changed|match/i);
  await write({...entries,'assets/capacitor.config.json':Buffer.from(JSON.stringify({appId:'com.resqnow1.app',server:{url:'https://other.example'}}))});
  await assert.rejects(()=>api.verifyWebApk({root:f.root,apk}),/origin|localhost|server/i);
});
test('web verification accepts an actual minified Vite output',async t=>{
  const f=await fixture(t);assert.equal(typeof api.verifyWebDist,'function');
  await fs.mkdir(path.join(f.root,'src'));
  await fs.writeFile(path.join(f.root,'index.html'),'<script type="module" src="/src/main.js"></script>');
  await fs.writeFile(path.join(f.root,'src/main.js'),'window.loadMap=()=>import("./map.js");');
  await fs.writeFile(path.join(f.root,'src/map.js'),'export const ready=true;');
  await build({root:f.root,configFile:false,envDir:false,publicDir:false,logLevel:'silent',build:{manifest:true}});
  await api.verifyWebDist({dist:f.dist});
});
