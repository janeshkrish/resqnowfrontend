import {test,expect} from '@playwright/test';import {openPortal,noSideScroll,shot} from './fixtures/adminPortal';
// Simulated-backend UI coverage only. Real persistence is in e2e-integration/.
const ready={collection:true,storage:'ready',download:{state:'ready',version:'1.4.9'}};
const summary=(days:number,over:Record<string,unknown>={})=>({state:'ready',days,setup:ready,totals:{installations:123,downloads:300,customers:80,technicians:40,unattributedDownloads:4},period:{installations:12,downloads:20,customers:8,technicians:3,active:12},perDay:[{date:'2026-10-27',installations:12}],versions:[{version:'<script>test</script>',build:5,installations:12}],...over});
const none={totals:{installations:0,downloads:0,customers:0,technicians:0,unattributedDownloads:0},period:{installations:0,downloads:0,customers:0,technicians:0,active:0},perDay:[],versions:[]};
test('app analytics filters, safe text and responsive layout',async({page},info)=>{
 let requestedDays='30';
 const {errors}=await openPortal(page,'/admin/app-installs',{extra:async({path,url,reply})=>{
  if(path==='/api/admin/portal/app-installs/summary'){requestedDays=url.searchParams.get('days')||'30';await reply(200,summary(Number(requestedDays)));return true;}
  if(path==='/api/admin/portal/app-installs'){await reply(200,{state:'ready',rows:[{id:'abcdef12-0000-4000-8000-000000000000',firstSeenDay:'2026-10-27',lastActiveAt:new Date(Date.now()-5*60_000).toISOString().replace('T',' ').replace('Z',''),version:'1.4.9',build:9,everLinked:true,customerLinks:1,technicianLinks:1}],total:1,page:1,limit:25});return true;}
 }});
 await expect(page.getByTestId('analytics-installations')).toContainText('123');await page.getByRole('radio',{name:'7 days'}).click();await expect.poll(()=>requestedDays).toBe('7');
 const row=page.getByRole('row',{name:/abcdef12/});await expect(row).toContainText('27 October 2026');await expect(row).toContainText('Customer, Technician');
 await expect(row,'the stored time is UTC: five minutes ago, not five and a half hours').toContainText('5 min ago');
 await expect(page.getByRole('region',{name:'Setup'}).or(page.getByTestId('setup-reports'))).toHaveCount(0);
 await shot(page,'app-installs',info.project.name);
 expect(await noSideScroll(page)).toBe(true);expect(errors).toEqual([]);
});
test('app analytics API failure is not presented as zero counts',async({page})=>{
 await openPortal(page,'/admin/app-installs',{extra:async({path,reply})=>{if(path.startsWith('/api/admin/portal/app-installs')){await reply(503,{error:'App analytics temporarily unavailable'});return true;}}});
 await expect(page.getByText('App analytics temporarily unavailable',{exact:true})).toBeVisible();await expect(page.getByTestId('analytics-installations')).toHaveCount(0);
});
test('nothing counted yet: the page says which step is missing instead of only showing zeros',async({page},info)=>{
 const {errors}=await openPortal(page,'/admin/app-installs',{extra:async({path,reply})=>{
  if(path==='/api/admin/portal/app-installs/summary'){await reply(200,summary(30,{...none,setup:{...ready,download:{state:'unavailable',reason:'no_release'}}}));return true;}
  if(path==='/api/admin/portal/app-installs'){await reply(200,{state:'ready',rows:[],total:0,page:1,limit:25});return true;}
 }});
 const step=(key:string)=>page.getByTestId(`setup-${key}`);
 for(const [key,ok,text] of [['collection','true','Counting is on'],['storage','true','The database is ready'],['download','false',"The website's app download does not work"],['reports','false','No phone has reported yet']] as const){await expect(step(key)).toHaveAttribute('data-ok',ok);await expect(step(key)).toContainText(text);}
 await expect(step('reports')).toContainText('1.4.8 and older were built without counting');
 await expect(page.getByTestId('analytics-installations')).toContainText('0');
 await expect(page.getByText('No phone was in use in this time')).toBeVisible();await expect(page.getByText('Phones appear here after they report.')).toBeVisible();
 await shot(page,'app-installs-none',info.project.name);
 expect(await noSideScroll(page)).toBe(true);expect(errors).toEqual([]);
});
test('switched off on the server: it says so and how to turn it on, with no numbers',async({page},info)=>{
 await openPortal(page,'/admin/app-installs',{extra:async({path,reply})=>{if(path.startsWith('/api/admin/portal/app-installs')){await reply(200,{state:'disabled',setup:{...ready,collection:false}});return true;}}});
 await expect(page.getByText('App analytics is disabled')).toBeVisible();await expect(page.getByTestId('setup-collection')).toContainText('remove APP_ANALYTICS_ENABLED or set it to true');
 await expect(page.getByTestId('analytics-installations')).toHaveCount(0);await shot(page,'app-installs-off',info.project.name);
});
test('while the database is being prepared nothing is claimed, and the numbers arrive by themselves',async({page})=>{
 let state='preparing';
 await openPortal(page,'/admin/app-installs',{extra:async({path,reply})=>{
  if(path==='/api/admin/portal/app-installs/summary'){await reply(200,state==='preparing'?{state,setup:{...ready,storage:'failed'}}:summary(30));return true;}
  if(path==='/api/admin/portal/app-installs'){await reply(200,{state:'ready',rows:[],total:0,page:1,limit:25});return true;}
 }});
 await expect(page.getByText('Counting cannot start yet')).toBeVisible();await expect(page.getByTestId('setup-storage')).toContainText('The database could not be prepared');await expect(page.getByTestId('analytics-installations')).toHaveCount(0);
 state='ready';await expect(page.getByTestId('analytics-installations')).toContainText('123',{timeout:15000});await expect(page.getByTestId('setup-storage')).toHaveCount(0);
});
test('a server from before this still works with the new page',async({page})=>{
 await openPortal(page,'/admin/app-installs',{extra:async({path,reply})=>{
  if(path==='/api/admin/portal/app-installs/summary'){await reply(200,{...summary(30),setup:undefined});return true;}
  if(path==='/api/admin/portal/app-installs'){await reply(200,{state:'ready',rows:[],total:0,page:1,limit:25});return true;}
 }});
 await expect(page.getByTestId('analytics-installations')).toContainText('123');await expect(page.getByTestId('setup-collection')).toHaveCount(0);
});
test('every icon in the menu is one the app ships, not its name written out',async({page})=>{
 await openPortal(page,'/admin/app-installs',{extra:async({path,reply})=>{if(path.startsWith('/api/admin/portal/app-installs')){await reply(200,{state:'disabled',setup:{...ready,collection:false}});return true;}}});
 await expect(page.getByText('App analytics is disabled')).toBeVisible();
 const broken=await page.evaluate(async()=>{await document.fonts.ready;return [...document.querySelectorAll('nav a .rq-symbol, .ai-steps .rq-symbol')].map(icon=>{const probe=document.createElement('span');probe.className='rq-symbol';probe.textContent=icon.textContent;probe.style.cssText='position:absolute;visibility:hidden;display:inline-block;width:auto;overflow:visible;white-space:nowrap;font-size:20px';document.body.append(probe);const wide=probe.getBoundingClientRect().width;probe.remove();return wide>24?icon.textContent:null;}).filter(Boolean);});
 expect(broken).toEqual([]);
 expect(await page.locator('nav a .rq-symbol').count()).toBeGreaterThan(10);
});
