import {test,expect} from '@playwright/test';
const api='http://127.0.0.1:5192';
test.beforeEach(async({request,context})=>{await context.route('**/*',route=>{const host=new URL(route.request().url()).hostname;return host==='127.0.0.1'||host==='localhost'?route.continue():route.abort();});expect((await request.post(api+'/__test/reset')).ok()).toBeTruthy();});
async function session(request:any){return (await request.get(api+'/__test/session')).json();}
async function totals(request:any,adminToken:string){const r=await request.get(api+'/api/admin/portal/app-installs/summary?days=30',{headers:{Authorization:`Bearer ${adminToken}`}});expect(r.status()).toBe(200);return r.json();}

test('offline withdrawal survives re-consent and collector restart, removing historical account links',async({page,context,request})=>{
 const auth=await session(request);await page.goto('/e2e-integration/collector.html');await page.getByRole('button',{name:'Allow app analytics',exact:true}).click();await page.getByRole('button',{name:'Sign in customer',exact:true}).click();
 await expect.poll(async()=>(await totals(request,auth.adminToken)).totals.customers).toBe(1);
 await context.setOffline(true);await page.getByRole('button',{name:'Withdraw consent',exact:true}).click();await page.getByRole('button',{name:'Sign out',exact:true}).click();await page.getByRole('button',{name:'Allow app analytics',exact:true}).click();await page.getByRole('button',{name:'Restart collector',exact:true}).click();await context.setOffline(false);
 await expect.poll(async()=>(await totals(request,auth.adminToken)).totals.customers).toBe(0);
 await expect.poll(async()=>(await totals(request,auth.adminToken)).period.active).toBe(1);
 expect((await totals(request,auth.adminToken)).totals.installations).toBe(1);
});
test('mobile-web APK action persists one real download session; HEAD and ranges do not inflate it',async({page,request})=>{
 // The existing download control belongs to the mobile customer layout, not the desktop marketing landing page.
 const auth=await session(request);await page.setViewportSize({width:390,height:844});await page.goto('/');
 const download=page.waitForEvent('download');await page.getByRole('button',{name:/^download$/i}).click();await download;
 await expect.poll(async()=>(await totals(request,auth.adminToken)).totals.downloads).toBe(1);
 const id=crypto.randomUUID(),url=api+'/api/public/android-app/download?download_id='+id;
 expect((await request.head(url)).status()).toBe(200);
 expect((await request.get(url,{headers:{Range:'bytes=0-9'}})).status()).toBe(206);
 await request.get(url,{headers:{Range:'bytes=10-19'}});
 await expect.poll(async()=>(await totals(request,auth.adminToken)).totals.downloads).toBe(2);
 expect((await request.get(api+'/__test/counts')).ok()).toBeTruthy();
});
test('real collector/API: retry/update/withdraw/re-consent do not create duplicate installations',async({page,request,context})=>{
 const auth=await session(request);await page.goto('/e2e-integration/collector.html');
 expect((await totals(request,auth.adminToken)).totals.installations).toBe(0);
 await context.setOffline(true);await page.getByRole('button',{name:'Allow app analytics',exact:true}).click();await context.setOffline(false);
 await expect.poll(async()=>(await totals(request,auth.adminToken)).totals.installations).toBe(1);
 await page.getByRole('button',{name:'Sign in customer',exact:true}).click();
 await expect.poll(async()=>(await totals(request,auth.adminToken)).totals.customers).toBe(1);
 await page.getByRole('button',{name:'Sign in technician',exact:true}).click();
 await expect.poll(async()=>(await totals(request,auth.adminToken)).totals.technicians).toBe(1);
 await page.getByRole('button',{name:'Restart collector'}).click();await page.getByRole('button',{name:'Report updated version'}).click();
 await expect.poll(async()=>(await totals(request,auth.adminToken)).versions[0]?.version).toBe('1.4');
 await page.getByRole('button',{name:'Withdraw consent'}).click();
 await expect.poll(async()=>(await totals(request,auth.adminToken)).period.active).toBe(0);
 expect((await totals(request,auth.adminToken)).totals.installations).toBe(1);
 await page.getByRole('button',{name:'Allow app analytics',exact:true}).click();
 await expect.poll(async()=>(await totals(request,auth.adminToken)).period.active).toBe(1);
 expect((await request.get(api+'/__test/counts').then(r=>r.json())).installations).toBe(1);
});
test('two simulated phones with one authenticated customer count as two installations and one account',async({page,context,request})=>{
 const auth=await session(request);await page.goto('/e2e-integration/collector.html');await page.getByRole('button',{name:'Allow app analytics',exact:true}).click();await page.getByRole('button',{name:'Sign in customer',exact:true}).click();
 const second=await context.newPage();await second.goto('/e2e-integration/collector.html');await second.getByRole('button',{name:'Allow app analytics',exact:true}).click();await second.getByRole('button',{name:'Sign in customer',exact:true}).click();
 await expect.poll(async()=>(await totals(request,auth.adminToken)).totals.installations).toBe(2);
 await expect.poll(async()=>(await totals(request,auth.adminToken)).totals.customers).toBe(1);
 await expect.poll(async()=>(await request.get(api+'/__test/counts').then(r=>r.json())).links).toBe(2);
 await second.close();
});
test('actual admin page shows persisted counts and filters; disabled means disabled, not zero',async({page,request})=>{
 await page.goto('/e2e-integration/collector.html');await page.getByRole('button',{name:'Allow app analytics',exact:true}).click();
 const auth=await session(request);await expect.poll(async()=>(await totals(request,auth.adminToken)).totals.installations).toBe(1);
 await page.getByRole('button',{name:'Open admin'}).click();await expect(page.getByTestId('analytics-installations')).toContainText('1');
 await page.getByRole('radio',{name:'7 days'}).click();await expect(page.getByRole('radio',{name:'7 days'})).toHaveAttribute('aria-checked','true');
 await page.screenshot({path:`output/playwright/analytics/admin-${test.info().project.name}.png`,fullPage:true});
 await request.post(api+'/__test/availability',{data:{enabled:false}});await page.reload();await expect(page.getByText('App analytics is disabled')).toBeVisible();await expect(page.getByTestId('analytics-installations')).toHaveCount(0);
});
test('admin auth, spoofed accounts, invalid proofs and analytics outage are isolated',async({request})=>{
 const auth=await session(request);expect((await request.get(api+'/api/admin/portal/app-installs/summary')).status()).toBe(401);
 expect((await request.get(api+'/api/admin/portal/app-installs/summary',{headers:{Authorization:`Bearer ${auth.customerToken}`}})).status()).toBe(403);
 const body={installationId:crypto.randomUUID(),installationSecret:'a'.repeat(64),consentRevision:1,consentPolicyVersion:'2026-10-27',appId:'com.resqnow1.app',versionName:'1.3',versionCode:4};
 expect((await request.post(api+'/api/app-analytics/installations/register',{data:body})).status()).toBe(201);
 expect((await request.post(api+'/api/app-analytics/installations/register',{data:{...body,installationSecret:'b'.repeat(64)}})).status()).toBe(403);
 expect((await request.post(api+'/api/app-analytics/accounts/customer/link',{headers:{Authorization:`Bearer ${auth.customerToken}`},data:{installationId:body.installationId,installationSecret:body.installationSecret,consentRevision:1,accountId:auth.technicianId}})).status()).toBe(400);
 await request.post(api+'/__test/availability',{data:{unavailable:true}});
 expect((await request.get(api+'/api/admin/portal/app-installs/summary',{headers:{Authorization:`Bearer ${auth.adminToken}`}})).status()).toBe(503);
 expect((await request.get(api+'/__test/business')).status()).toBe(200);
 expect((await request.get(api+'/api/public/android-app/download')).status()).toBe(200);
});
// The other tests drive a test page. This one opens the real app the way Android does: its own bridge, kept on the phone.
async function androidPhone(page:any,version='1.4.9',build=9){
 await page.addInitScript(({version,build}:{version:string;build:number})=>{
  const kept=()=>JSON.parse(localStorage.getItem('test_phone')||'null')??{installationId:crypto.randomUUID(),installationSecret:Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join(''),consentRevision:0,acknowledgedRevision:0,pendingWithdrawalRevision:0,consentPolicyVersion:'',consentGranted:false,consentDecided:false,everConsented:false};
  const save=(state:any)=>{localStorage.setItem('test_phone',JSON.stringify(state));return {...state,appId:'com.resqnow1.app',versionName:version,versionCode:build};};
  const methods:Record<string,(o:any)=>any>={
   getIdentity:()=>save(kept()),
   setConsent:o=>{const s=kept();if(s.consentDecided&&s.consentGranted===o.granted)return save(s);s.consentRevision+=1;s.consentGranted=o.granted;s.consentDecided=true;s.consentPolicyVersion=o.policyVersion;if(o.granted)s.everConsented=true;else if(s.everConsented)s.pendingWithdrawalRevision=s.consentRevision;return save(s);},
   acknowledge:o=>{const s=kept();if(o.withdrawal&&o.revision===s.pendingWithdrawalRevision)s.pendingWithdrawalRevision=0;s.acknowledgedRevision=Math.max(s.acknowledgedRevision,o.revision);save(s);},
  };
  Object.assign(window,{androidBridge:{postMessage(){}},Capacitor:{PluginHeaders:[{name:'AppInstallation',methods:Object.keys(methods).map(name=>({name,rtype:'promise'}))}],nativePromise:async(plugin:string,method:string,options:any)=>plugin==='AppInstallation'?methods[method](options):{},nativeCallback:()=>'1'}});
 },{version,build});
}
test('the real app on an Android phone: asks first, reports only after yes, and the admin page shows it',async({page,request})=>{
 const auth=await session(request),reports:string[]=[];
 page.on('request',r=>{if(r.url().includes('/api/app-analytics/'))reports.push(new URL(r.url()).pathname.split('/app-analytics')[1]);});
 await page.setViewportSize({width:390,height:844});await androidPhone(page);await page.goto('/');
 const prompt=page.getByRole('region',{name:'App analytics preference'});await expect(prompt).toBeVisible();
 await page.waitForTimeout(1500);expect(reports,'nothing is sent before the answer').toEqual([]);
 // The splash screen is over it at first: it must end up where a finger can reach it, and not be covered by anything.
 const allow=prompt.getByRole('button',{name:'Allow app analytics'});
 await expect.poll(()=>allow.evaluate((button:HTMLElement)=>{const box=button.getBoundingClientRect();return button.contains(document.elementFromPoint(box.left+box.width/2,box.top+box.height/2));}),{timeout:20000}).toBe(true);
 await page.screenshot({path:`output/playwright/analytics/prompt-${test.info().project.name}.png`});
 await prompt.getByRole('button',{name:'Allow app analytics'}).click();await expect(prompt).toHaveCount(0);
 await expect.poll(async()=>(await totals(request,auth.adminToken)).totals.installations).toBe(1);
 const before=await totals(request,auth.adminToken);expect(before.versions).toEqual([{version:'1.4.9',build:9,installations:1}]);
 expect(before.setup).toEqual({collection:true,storage:'ready',download:{state:'ready',version:null}});
 // Opened again tomorrow: the same phone, not asked again, not counted twice.
 await page.reload();await expect.poll(()=>reports.filter(path=>path.endsWith('/heartbeat')).length).toBeGreaterThan(0);
 await expect(prompt).toHaveCount(0);expect((await totals(request,auth.adminToken)).totals.installations).toBe(1);
 await page.evaluate(({token,id})=>{localStorage.setItem('resqnow_admin_token',token);localStorage.setItem('resqnow_admin_user',JSON.stringify({id,email:'synthetic-admin@example.test'}));},{token:auth.adminToken,id:auth.adminId});
 await page.setViewportSize({width:1366,height:860});await page.goto('/admin/app-installs');
 await expect(page.getByTestId('analytics-installations')).toContainText('1');await expect(page.getByTestId('analytics-active')).toContainText('1');
 await expect(page.getByRole('row',{name:/1\.4\.9 \(9\)/})).toContainText('Never signed in');await expect(page.getByTestId('setup-reports')).toHaveCount(0);
});
test('the real app on an Android phone: not now means nothing is sent, and it is not asked again',async({page,request})=>{
 const auth=await session(request),reports:string[]=[];
 page.on('request',r=>{if(r.url().includes('/api/app-analytics/'))reports.push(r.url());});
 await page.setViewportSize({width:390,height:844});await androidPhone(page);await page.goto('/');
 const prompt=page.getByRole('region',{name:'App analytics preference'});await prompt.getByRole('button',{name:'Not now'}).click();await expect(prompt).toHaveCount(0);
 await page.reload();await page.waitForTimeout(2500);await expect(prompt).toHaveCount(0);
 expect(reports).toEqual([]);expect((await totals(request,auth.adminToken)).totals.installations).toBe(0);
});
