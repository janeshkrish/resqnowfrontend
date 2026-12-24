import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {unzipSync} from 'fflate';
import {verifyNativeBuildMode} from './android-build-mode.mjs';
import {verifyThozhanApk} from './thozhan-artifacts.mjs';

// What Google Play refuses in an app that is not an app store: installing or updating apps by itself.
const FORBIDDEN = [
  'android.permission.REQUEST_INSTALL_PACKAGES',
  'com.resqnow1.app.updates.UpdateFileProvider',
  'com.resqnow1.app.updates.UpdateAlertReceiver',
  'Lcom/resqnow1/app/updates/UpdateInstaller;',
  'Lcom/resqnow1/app/updates/UpdateDownloadWorker;',
];
const MANIFEST = 'base/manifest/AndroidManifest.xml';

/** Check the finished Google Play bundle: this build's web files, the updater off, and none of its code inside. */
export async function verifyPlayBundle({root, bundle}) {
  if (!bundle.endsWith('.aab')) throw Error('Google Play takes an app bundle (.aab)');
  await verifyNativeBuildMode({root, apk: bundle, play: true});
  await verifyThozhanApk({root, apk: bundle});
  const files = unzipSync(await fs.readFile(bundle), {filter: ({name}) => name === MANIFEST || /^base\/dex\/.+\.dex$/.test(name)});
  if (!files[MANIFEST]) throw Error('The bundle has no Android manifest');
  for (const [name, bytes] of Object.entries(files)) {
    const code = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (const text of FORBIDDEN) if (code.includes(text)) throw Error(`The Google Play bundle still contains ${text} (${name})`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [bundle] = process.argv.slice(2);
  if (!bundle) { console.error('Usage: node scripts/play-bundle.mjs <app-play.aab>'); process.exitCode = 1; }
  else verifyPlayBundle({root: fileURLToPath(new URL('../', import.meta.url)), bundle})
    .then(() => console.log('Verified Google Play bundle: no updater inside'))
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}
