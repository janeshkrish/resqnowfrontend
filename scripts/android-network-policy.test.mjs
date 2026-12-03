import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {checkAndroidNetworkPolicy} from './android-network-policy.mjs';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));

const STRICT_XML = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false">
    <trust-anchors><certificates src="system" /></trust-anchors>
  </base-config>
</network-security-config>`;
const GOOD_MANIFEST = '<manifest><application android:allowBackup="false" android:fullBackupContent="false" android:dataExtractionRules="@xml/data_extraction_rules" android:networkSecurityConfig="@xml/network_security_config"></application></manifest>';
const EXCLUDE_ALL = '<exclude domain="root" path="." /><exclude domain="file" path="." />';
const GOOD_RULES = `<data-extraction-rules><cloud-backup>${EXCLUDE_ALL}</cloud-backup><device-transfer>${EXCLUDE_ALL}</device-transfer></data-extraction-rules>`;
const GOOD_CAPACITOR = "const config = { server: { androidScheme: 'https' } };";

async function fixture(files, body) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'resqnow-netpolicy-'));
  try {
    const all = {
      'android/app/src/main/res/xml/network_security_config.xml': STRICT_XML,
      'android/app/src/main/AndroidManifest.xml': GOOD_MANIFEST,
      'capacitor.config.ts': GOOD_CAPACITOR,
      'android/app/src/main/res/xml/data_extraction_rules.xml': GOOD_RULES,
      ...files,
    };
    for (const [relative, content] of Object.entries(all)) {
      if (content === null) continue;
      const file = path.join(root, relative);
      await fs.mkdir(path.dirname(file), {recursive: true});
      await fs.writeFile(file, content);
    }
    await body(root);
  } finally {
    await fs.rm(root, {recursive: true, force: true});
  }
}

test('the repository release configuration is HTTPS-only with system CAs', async () => {
  assert.deepEqual(await checkAndroidNetworkPolicy({root: repoRoot}), []);
});

test('a strict configuration passes', () => fixture({}, async (root) => {
  assert.deepEqual(await checkAndroidNetworkPolicy({root}), []);
}));

test('global cleartext in base-config is rejected', () => fixture({
  'android/app/src/main/res/xml/network_security_config.xml': STRICT_XML.replace('"false"', '"true"'),
}, async (root) => {
  assert.match((await checkAndroidNetworkPolicy({root})).join('\n'), /must not permit cleartext/);
}));

test('cleartext for a single domain is also rejected in release resources', () => fixture({
  'android/app/src/main/res/xml/network_security_config.xml': STRICT_XML.replace('</network-security-config>',
    '<domain-config cleartextTrafficPermitted="true"><domain>10.0.2.2</domain></domain-config></network-security-config>'),
}, async (root) => {
  assert.match((await checkAndroidNetworkPolicy({root})).join('\n'), /must not permit cleartext/);
}));

test('user-installed CAs are rejected outside debug-overrides', () => fixture({
  'android/app/src/main/res/xml/network_security_config.xml': STRICT_XML.replace('<certificates src="system" />',
    '<certificates src="system" /><certificates src="user" />'),
}, async (root) => {
  assert.match((await checkAndroidNetworkPolicy({root})).join('\n'), /user-installed CAs/);
}));

test('user CAs inside debug-overrides are allowed (debuggable builds only)', () => fixture({
  'android/app/src/main/res/xml/network_security_config.xml': STRICT_XML.replace('</network-security-config>',
    '<debug-overrides><trust-anchors><certificates src="user" /></trust-anchors></debug-overrides></network-security-config>'),
}, async (root) => {
  assert.deepEqual(await checkAndroidNetworkPolicy({root}), []);
}));

test('a release source-set override is checked too', () => fixture({
  'android/app/src/release/res/xml/network_security_config.xml': STRICT_XML.replace('"false"', '"true"'),
}, async (root) => {
  assert.match((await checkAndroidNetworkPolicy({root})).join('\n'), /src\/release\/.*cleartext/);
}));

test('usesCleartextTraffic="true" in the main manifest is rejected', () => fixture({
  'android/app/src/main/AndroidManifest.xml': GOOD_MANIFEST.replace('<application', '<application android:usesCleartextTraffic="true"'),
}, async (root) => {
  assert.match((await checkAndroidNetworkPolicy({root})).join('\n'), /usesCleartextTraffic/);
}));

test('a manifest that drops the network security config is rejected', () => fixture({
  'android/app/src/main/AndroidManifest.xml': GOOD_MANIFEST.replace(' android:networkSecurityConfig="@xml/network_security_config"', ''),
}, async (root) => {
  assert.match((await checkAndroidNetworkPolicy({root})).join('\n'), /must reference @xml\/network_security_config/);
}));

// Checklist #22: backups and phone-to-phone transfers would copy the saved sign-in tokens.
test('backups switched on, or left out (Android then backs up), are rejected', async () => {
  for (const manifest of [
    GOOD_MANIFEST.replace('allowBackup="false"', 'allowBackup="true"'),
    GOOD_MANIFEST.replace(' android:allowBackup="false"', ''),
    GOOD_MANIFEST.replace(' android:allowBackup="false"', ' <!-- android:allowBackup="false" -->'),
  ]) {
    await fixture({'android/app/src/main/AndroidManifest.xml': manifest}, async (root) => {
      assert.match((await checkAndroidNetworkPolicy({root})).join('\n'), /allowBackup="false"/, manifest);
    });
  }
});

test('full backup content and the Android 12+ transfer rules must stay off', async () => {
  await fixture({'android/app/src/main/AndroidManifest.xml': GOOD_MANIFEST.replace('fullBackupContent="false"', 'fullBackupContent="@xml/backup_rules"')}, async (root) => {
    assert.match((await checkAndroidNetworkPolicy({root})).join('\n'), /fullBackupContent="false"/);
  });
  await fixture({'android/app/src/main/AndroidManifest.xml': GOOD_MANIFEST.replace(' android:dataExtractionRules="@xml/data_extraction_rules"', '')}, async (root) => {
    assert.match((await checkAndroidNetworkPolicy({root})).join('\n'), /data_extraction_rules/);
  });
  await fixture({'android/app/src/main/res/xml/data_extraction_rules.xml': null}, async (root) => {
    assert.match((await checkAndroidNetworkPolicy({root})).join('\n'), /data_extraction_rules\.xml: missing/);
  });
});

test('transfer rules that let anything through are rejected', async () => {
  for (const rules of [
    GOOD_RULES.replace('<device-transfer>', '<device-transfer><include domain="sharedpref" path="." />'),
    GOOD_RULES.replace(/<device-transfer>[\s\S]*<\/device-transfer>/, ''),
    GOOD_RULES.replace(/<cloud-backup>[\s\S]*<\/cloud-backup>/, '<cloud-backup><exclude domain="file" path="." /></cloud-backup>'),
  ]) {
    await fixture({'android/app/src/main/res/xml/data_extraction_rules.xml': rules}, async (root) => {
      assert.match((await checkAndroidNetworkPolicy({root})).join('\n'), /must exclude everything/, rules);
    });
  }
});

test('a missing main network security config is rejected', () => fixture({
  'android/app/src/main/res/xml/network_security_config.xml': null,
}, async (root) => {
  assert.match((await checkAndroidNetworkPolicy({root})).join('\n'), /missing/);
}));

test('Capacitor server.cleartext: true is rejected, but a commented example is not', async () => {
  await fixture({'capacitor.config.ts': "const c = { server: { cleartext: true } };"}, async (root) => {
    assert.match((await checkAndroidNetworkPolicy({root})).join('\n'), /server\.cleartext/);
  });
  await fixture({'capacitor.config.ts': "const c = { server: {} }; // cleartext: true for live reload"}, async (root) => {
    assert.deepEqual(await checkAndroidNetworkPolicy({root}), []);
  });
});
