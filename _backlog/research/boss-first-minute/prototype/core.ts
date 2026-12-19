/** 离线原型试算与来源快照，只用于虚构场景。不是经营报价引擎或审批系统。 */
import {scenario} from './scenario.ts';
export type Input={version:'fictional';priceCents:number;vatBps:number;directCents:number;days:number;rateCents:number;warrantyYears:number;warrantyBps:number;avgFundedCents:number;financingBps:number;fundingDays:number;surchargeBps:number;advanceBps:number;floorBps:number;targetBps:number;maxWarrantyYears:number;targetAdvanceBps:number;suggestedFundedDays:number;receiptId:string};
type Editable='days'|'warrantyYears'|'advanceBps'|'fundingDays';type Source='quote'|'crm'|'mail'|'finance'|'contract';
export type Result={revenue:bigint;fixed:bigint;labor:bigint;warranty:bigint;finance:bigint;surcharge:bigint;total:bigint;profit:bigint;margin:bigint;floor:bigint;target:bigint};
export type Model=ReturnType<typeof createModel>;
export const FEE=2500000;
export const makeInput=():Input=>({...scenario,version:'fictional',maxWarrantyYears:2,targetAdvanceBps:3000,suggestedFundedDays:120,receiptId:'T-001'});
const round=(n:bigint,d:bigint)=>{const q=n/d,r=n%d;return q+(r*2n>=d?1n:0n);};
// All quote figures are cents and basis points; UI projections are a copy.
export const money=(n:bigint|null)=>{if(n===null)return '—';const cents=n%100n;return '¥'+String(n/100n).replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+String(cents<0n?-cents:cents).padStart(2,'0');};
export const pct=(n:bigint|null)=>{if(n===null)return '—';const s=(n<0n?-n:n).toString().padStart(3,'0');return (n<0n?'-':'')+s.slice(0,-2)+'.'+s.slice(-2)+'%';};
export function calc(x:Input):Result|null{
 if(!Number.isSafeInteger(x.priceCents)||!Number.isSafeInteger(x.vatBps)||!Number.isSafeInteger(x.directCents)||!Number.isSafeInteger(x.days)||!Number.isSafeInteger(x.rateCents)||!Number.isSafeInteger(x.warrantyYears)||!Number.isSafeInteger(x.warrantyBps)||!Number.isSafeInteger(x.avgFundedCents)||!Number.isSafeInteger(x.financingBps)||!Number.isSafeInteger(x.fundingDays)||!Number.isSafeInteger(x.surchargeBps)||!Number.isSafeInteger(x.advanceBps)||x.priceCents<0||x.vatBps<0||x.priceCents+x.vatBps<=0||x.floorBps>=10000||x.targetBps>=10000)return null;
 const p=BigInt(x.priceCents),v=BigInt(x.vatBps),d=BigInt(x.directCents),days=BigInt(x.days),rate=BigInt(x.rateCents),w=BigInt(x.warrantyYears),wb=BigInt(x.warrantyBps),f=BigInt(x.avgFundedCents),fb=BigInt(x.financingBps),fd=BigInt(x.fundingDays),sb=BigInt(x.surchargeBps);
 if([d,days,rate,w,wb,f,fb,fd,sb].some(n=>n<0n)||p>BigInt(Number.MAX_SAFE_INTEGER)||wb>10000n||fb>10000n||sb>10000n||fd>365n)return null;
 const net=(n:bigint)=>round(n*10000n,10000n+v);
 const revenue=net(p);if(revenue===0n)return null;
 const labor=days*rate,warranty=round(revenue*wb*w,10000n),finance=round(f*fb*fd,10000n*365n),surcharge=round((p-revenue)*sb,10000n);
 const total=d+labor+warranty+finance+surcharge,profit=revenue-total,margin=round(profit*10000n,revenue);
 if(profit>BigInt(Number.MAX_SAFE_INTEGER)||total-1n>BigInt(Number.MAX_SAFE_INTEGER))return null;
 const at=(bps:number)=>{const need=BigInt(bps);let lo=0n,hi=p+102400000n;while(lo<hi){const mid=(lo+hi)/2n,r=net(mid);const fixed=d+days*rate+round(r*wb*w,10000n)+round(f*fb*fd,10000n*365n)+round((mid-r)*sb,10000n);if(r>0n&&round((r-fixed)*10000n,r)>=need)hi=mid;else lo=mid+1n;}return lo;};
 return {revenue,fixed:d,labor,warranty,finance,surcharge,total,profit,margin,floor:at(x.floorBps),target:at(x.targetBps)};
}
export function createModel(initial:Input=makeInput()){
 initial={...initial,receiptId:initial.receiptId.trim(),directCents:Number(initial.directCents),days:Number(initial.days),warrantyYears:Number(initial.warrantyYears),fundingDays:Number(initial.fundingDays),advanceBps:Number(initial.advanceBps),financingBps:Number(initial.financingBps)};
 if(!calc(initial))throw Error('原型原稿未能试算');
 let saved=structuredClone(initial),draft=structuredClone(initial),version=0;
 let fee:null|{ticket:string,approved:boolean}|null=null;
 let route='brief',dialog=false,note='',draftText='',reply:null|{question:string,text:string}=null;
 const sources:{[k in Source]:boolean}={quote:true,crm:true,mail:true,finance:true,contract:false};
 const dirty=()=>version!==0||JSON.stringify(draft)!==JSON.stringify(saved);
 const pending=()=>!!fee&&!fee.approved;
 const prove=()=>{if(!sources.quote||!sources.crm||!pending())return null;const next={...draft,directCents:Number(draft.directCents)+FEE};return Number(draft.directCents)===Number(saved.directCents)&&Number(draft.warrantyYears)===Number(saved.warrantyYears)&&calc(next)?next:null;};
 const canEdit=(k:Editable)=>{return sources.quote?(!pending()&&draft[k]!==saved[k]):false;};
 const canSave=()=>sources.quote&&sources.crm&&!pending()&&dirty()&&calc(draft)!==null;
 const label=(x:Input)=>{const r=calc(x)!;return `已保存 ${money(BigInt(x.priceCents))} 含税；毛利率 ${pct(r.margin)}，模型底线 ${pct(BigInt(x.floorBps))}。设备与外采 ${money(BigInt(x.directCents))}；实施 ${x.days} 天；质保 ${x.warrantyYears} 年；垫资 ${x.fundingDays} 天；首付 ${pct(BigInt(x.advanceBps))}。参考阈值是质保 ${x.maxWarrantyYears} 年，首付 ${pct(BigInt(x.targetAdvanceBps))}与垫资 ${x.suggestedFundedDays} 天，不是合同。`;};
 const answer=(t:string)=>{
  if(!sources.quote||!sources.crm)return '原报价或 CRM 参照未读，暂不能据此算价或说明。';
  const r=calc(saved)!;let a='';
  if(/重读|多了|新材料/.test(t))a='仍是同一份 Q-014B，没有获准新增收入或施工成本。';
  else if(/另报|不失礼|原价|谈判|另谈/.test(t))a='原报价是既有运维、监测、告警与培训；新增配电改造的范围、施工费、工期与验收需另外核准。'+(sources.mail?'建议向客户确认边界，再就范围和报价另谈；不强承诺原价包新项。':'来信未采用，不引用客户请求。')+'这是内部准备，未发送。';
  else if(['成本','质保','付款','首付','底线','施工'].some(k=>t.includes(k)))a=label(saved);
  else a=`上次保存的试算毛利率 ${pct(r.margin)}，模型底线 ${pct(BigInt(saved.floorBps))}。仅适用于既有范围，不能当作新项毛利或成交承诺。`;
  if(t.includes('施工'))a+=' 新增施工范围尚缺清单，不能仅凭运输费或旧报价认定。';
  if(pending())a+=' 新运输费仍待核，尚未计入旧稿。';
  if(dirty())a+=' 这是上次保存的版本，不含未保存的草稿。';
  return a;
 };
 const model={
  input(){return structuredClone(draft);},canEdit,canSave,canApprove:()=>!!prove()&&Number(draft.directCents)===Number(initial.directCents),canAsk:()=>sources.quote&&sources.crm&&!dirty()&&!pending()&&!!draftText.trim(),
  view(){const p=prove(),last=sources.quote?calc(saved):null,current=sources.quote?calc(draft):null;
   return {page:route,snapshot:dialog,last,current,note,changes:dirty(),saved:{...saved},drafts:{...draft,text:draftText},sources:{...sources},included:sources.quote&&Number(saved.directCents)!==Number(initial.directCents),answer:reply?answer(reply.question):null,quarantine:pending(),approval:p,delivery:!dirty()&&sources.quote&&sources.crm&&last!==null};},
  go(next:string){route=next;dialog=false;reply=null;return next;},
  dialog(open:boolean){dialog=open;return open;},
  message(text:string){note=text;return text;},
  write(text:string){draftText=text;reply=null;return text;},
  edit(k:Editable,text:string){if(!sources.quote||pending())return false;
   if(!/^[1-9]\d{0,9}$/.test(text)||Number(text)>100000)return false;
   if(Number(text)===Number(draft[k]))return false;
   const next=structuredClone(draft);next[k]=Number(text);if(!calc(next))return false;
   draft=next;version++;reply=null;return true;},
  bind(){if(!canSave())return false;saved=structuredClone(draft);version=0;draftText='';reply=null;return true;},
  restore(){if(!sources.quote||!sources.crm)return false;draft={...initial,directCents:Number(initial.directCents)+(saved.directCents===initial.directCents?0:Number(saved.directCents)-Number(initial.directCents))};version++;draftText='';reply=null;return true;},
  receive(){if(!sources.quote||fee||Number(saved.directCents)!==Number(initial.directCents))return false;fee={ticket:initial.receiptId.trim(),approved:false};return true;},
  defer(){if(!pending())return false;fee=null;return true;},
  approve(){if(!fee||fee.ticket.trim()!==initial.receiptId.trim())return false;if(!model.canApprove())return false;const next=prove();if(!next)return false;draft=structuredClone(next);saved=structuredClone(next);fee.approved=true;version=0;reply=null;draftText='';return true;},
  source(k:Source,on:boolean){if(k==='contract'&&on)return false;sources[k]=on;draftText='';reply=null;if(!sources.quote)fee=null;return true;},
  submit(){if(!sources.quote||!sources.crm||dirty()||pending()||!draftText.trim()||!calc(draft))return false;const t=draftText;reply={question:t,text:''};reply.text=answer(t);draftText='';return true;},
 };
 return model;
}
