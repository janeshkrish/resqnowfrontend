import {adminApi} from '@/pages/adminExtended/api/adminExtendedApi';
type Counts={installations:number;downloads:number;unattributedDownloads:number;customers:number;technicians:number};
/** What has to be in place for anything to be counted, as the server sees it right now. */
export type AnalyticsSetup={collection:boolean;storage:'ready'|'preparing'|'failed';download:{state:'ready'|'unavailable'|'unknown';version?:string|null;reason?:'no_release'|'no_file'}};
export type InstallSummary={state:'ready';setup?:AnalyticsSetup;days:number;totals:Counts;period:Counts&{active:number};perDay:{date:string;installations:number;downloads:number}[];versions:{version:string;build:number;installations:number}[];health?:{dropped:number;timeouts:number;circuitOpen:boolean}};
export type InstallList={state:'ready';rows:{id:string;firstSeenDay:string;lastActiveAt:string;version:string;build:number;everLinked:boolean;customerLinks:number;technicianLinks:number}[];total:number;page:number;limit:number};
export type Disabled={state:'disabled'|'preparing';setup?:AnalyticsSetup};
export const getAppInstallSummary=async({days}:{days:number}):Promise<InstallSummary|Disabled>=>(await adminApi.get('/portal/app-installs/summary',{params:{days}})).data;
export const listAppInstallations=async(params:{days:number;role:string;version:string;page:number;limit:number}):Promise<InstallList|Disabled>=>(await adminApi.get('/portal/app-installs',{params})).data;
