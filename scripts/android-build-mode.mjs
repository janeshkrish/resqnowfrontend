import fs from 'node:fs/promises';import path from 'node:path';import {fileURLToPath} from 'node:url';import {unzipSync} from 'fflate';
const NAME='resqnow-build-mode.json';
const fail=()=>{throw Error('Native build mode artifact is missing, stale or inconsistent');};
/** @returns {import('vite').Plugin} */
export function createNativeBuildModePlugin(env){
  const flag=(name,fallback)=>{const value=env[name]??fallback;if(!['true','false'].includes(value))throw Error('Invalid native build mode: '+name.toLowerCase());return value==='true';};
  const mode={schemaVersion:2,nativeBuild:flag('VITE_NATIVE_BUILD','false'),updatesEnabled:flag('VITE_APP_UPDATES_ENABLED','false')};
  return {name:'resqnow-native-build-mode',apply:'build',generateBundle(){this.emitFile({type:'asset',fileName:NAME,source:JSON.stringify(mode)+'\n'});}};
}
async function read(file){try{const s=await fs.lstat(file);if(!s.isFile()||s.size<1||s.size>4096)fail();return await fs.readFile(file);}catch{fail();}}
/** `play`: the Google Play build, where the updater must be off. `apk` may also be an app bundle (.aab). */
export async function verifyNativeBuildMode({root,apk,play=false}){
  const expected={schemaVersion:2,nativeBuild:true,updatesEnabled:!play};
  const bytes=await read(path.join(root,'dist',NAME));
  let mode;try{mode=JSON.parse(bytes);}catch{fail();}
  if(!mode||Object.keys(mode).length!==3||Object.keys(expected).some(key=>mode[key]!==expected[key]))fail();
  if(!(await read(path.join(root,'android/app/src/main/assets/public',NAME))).equals(bytes))fail();
  if(apk){
    let archive,found=0;const packed=(apk.endsWith('.aab')?'base/':'')+'assets/public/'+NAME;
    try{const s=await fs.lstat(apk);if(!s.isFile()||s.size<1||s.size>200*1024*1024)fail();archive=unzipSync(await fs.readFile(apk),{filter:({name,originalSize})=>{
      if(name!==packed)return false;if(++found!==1||originalSize<1||originalSize>4096)fail();return true;
    }});}catch{fail();}
    if(!archive[packed]||!Buffer.from(archive[packed]).equals(bytes))fail();
  }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const play=process.argv[2]==='--play';
  if(process.argv.length!==(play?3:2)){console.error('This check takes no arguments except --play');process.exitCode=1;}
  else verifyNativeBuildMode({root:fileURLToPath(new URL('../',import.meta.url)),play}).then(()=>console.log('Packaged native/updater mode verified.')).catch(error=>{console.error(error.message);process.exitCode=1;});
}
