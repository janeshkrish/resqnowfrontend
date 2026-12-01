import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {validateProductionSettings} from './android-release.mjs';
import {nativePublicSettings} from './android-web-assets.mjs';

// 1.4.8 was released unable to report an install: the release list dropped the setting, and nothing noticed.
const settings={VITE_API_URL:'https://resqnowbackend-production-c392.up.railway.app',VITE_FRONTEND_ONLY:'false',VITE_APP_UPDATES_ENABLED:'true',VITE_NATIVE_BUILD:'true',VITE_NATIVE_WAKE_ENABLED:'true',VITE_FIREBASE_API_KEY:'AIzaSyApprovedPublicConfigKey12345678901',VITE_FIREBASE_AUTH_DOMAIN:'resqnow-prod.firebaseapp.com',VITE_FIREBASE_PROJECT_ID:'resqnow-prod',VITE_FIREBASE_MESSAGING_SENDER_ID:'123456789012',VITE_FIREBASE_APP_ID:'1:123456789012:web:abcdef123456',VITE_MAPPLS_MAP_SDK_KEY:'approved-public-map-key',VITE_RAZORPAY_KEY_ID:'rzp_live_1234567890'};

test('a released app counts installs unless that is switched off, and a typo stops the release',()=>{
  for(const value of [undefined,'','true'])assert.equal(validateProductionSettings({...settings,VITE_APP_ANALYTICS_ENABLED:value}).VITE_APP_ANALYTICS_ENABLED,'true');
  assert.equal(validateProductionSettings({...settings,VITE_APP_ANALYTICS_ENABLED:'false'}).VITE_APP_ANALYTICS_ENABLED,'false');
  for(const value of ['TRUE','1','yes','disabled'])assert.throws(()=>validateProductionSettings({...settings,VITE_APP_ANALYTICS_ENABLED:value}),/VITE_APP_ANALYTICS_ENABLED/);
});

test('an app built on this computer counts too, unless its own settings say otherwise',()=>{
  assert.equal(nativePublicSettings({root:'x',load:()=>({})}).VITE_APP_ANALYTICS_ENABLED,'true');
  assert.equal(nativePublicSettings({root:'x',load:()=>({VITE_APP_ANALYTICS_ENABLED:'false'})}).VITE_APP_ANALYTICS_ENABLED,'false');
});

test('the release job hands the setting to the build, and the app reads that same name',async()=>{
  const read=path=>readFile(new URL(path,import.meta.url),'utf8');
  const job=(await read('../.github/workflows/frontend-verify.yml')).split(/\r?\n {2}android-release:/)[1];
  assert.match(job,/VITE_APP_ANALYTICS_ENABLED: \$\{\{ vars\.VITE_APP_ANALYTICS_ENABLED \|\| 'true' \}\}/);
  for(const path of ['../src/components/AppAnalyticsBridge.tsx','../src/components/AppAnalyticsConsent.tsx'])assert.match(await read(path),/import\.meta\.env\.VITE_APP_ANALYTICS_ENABLED==='true'/);
});
