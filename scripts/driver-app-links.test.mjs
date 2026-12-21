import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const read = (path) => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8');

// Android opens a driver's link in the app without asking only when the site names the app and
// its signing key, and every host the app claims answers with that file itself, not a redirect.
test("a driver's link opens in the app: the site names the app and its release key", () => {
  const [entry, ...others] = JSON.parse(read('public/.well-known/assetlinks.json'));
  assert.equal(others.length, 0);
  assert.deepEqual(entry.relation, ['delegate_permission/common.handle_all_urls']);
  assert.equal(entry.target.namespace, 'android_app');
  assert.match(read('android/app/build.gradle'), new RegExp(`applicationId "${entry.target.package_name.replaceAll('.', '\\.')}"`));
  assert.ok(entry.target.sha256_cert_fingerprints.length >= 1);
  for (const key of entry.target.sha256_cert_fingerprints) assert.match(key, /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
});

test('the app claims only the www host, for driver links alone', () => {
  const verified = read('android/app/src/main/AndroidManifest.xml').split('<intent-filter').filter((part) => /^[^>]*autoVerify="true"/.test(part));
  assert.equal(verified.length, 1);
  const links = [...verified[0].split('</intent-filter>')[0].matchAll(/<data ([^>]+)\/>/g)].map((match) => match[1].trim());
  assert.deepEqual(links, ['android:scheme="https" android:host="www.resqnow.org" android:pathPrefix="/d/"']);
});
