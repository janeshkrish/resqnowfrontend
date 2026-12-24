import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {verifyPlayBundle} from './play-bundle.mjs';

const read = file => fs.readFile(fileURLToPath(new URL('../' + file, import.meta.url)), 'utf8');

test('Google Play only takes an app bundle', async () => {
  await assert.rejects(() => verifyPlayBundle({root: '.', bundle: 'app-release.apk'}), /app bundle/);
});

test('the Play build takes out what the updater needs and keeps the job ring audible', async () => {
  const manifest = await read('android/app/src/play/AndroidManifest.xml');
  for (const name of ['android.permission.REQUEST_INSTALL_PACKAGES', 'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK', '.updates.UpdateAlertReceiver', '.updates.UpdateFileProvider']) {
    const tag = manifest.split('<').find(part => part.includes(`android:name="${name}"`));
    assert.match(tag ?? '', /tools:node="remove"/, name);
  }
  // Android 17 mutes a "shortService" in the background.
  assert.match(manifest, /android:foregroundServiceType="specialUse"/);
  assert.match(manifest, /PROPERTY_SPECIAL_USE_FGS_SUBTYPE/);
  assert.doesNotMatch(await read('android/app/src/play/java/com/resqnow1/app/AppUpdaterPlugin.java'), /PackageInstaller|WorkManager/);
});

test('the website app still has its updater', async () => {
  const manifest = await read('android/app/src/main/AndroidManifest.xml');
  for (const name of ['REQUEST_INSTALL_PACKAGES', 'UpdateFileProvider', 'UpdateAlertReceiver', 'mediaPlayback']) assert.ok(manifest.includes(name), name);
});
