/** 只读对照既有成本纯函数；六个假设样本，不是商业正确性或广泛差分证明。 */
import path from 'node:path';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';
import {createModel,makeInput} from '../core.ts';
globalThis.document={documentElement:{dataset:{}}} as unknown as Document;
const root=path.resolve(import.meta.dirname,'../../../../..');
const {computeQuoteCosts}=await import(pathToFileURL(path.join(root,'packages/dsh-deals-butler/src/engine/quote.ts')).href);
const base=makeInput();
for(const patch of [{},{warrantyYears:1},{days:95},{advanceBps:3000,fundingDays:90},{warrantyYears:1,days:95,advanceBps:3000,fundingDays:90},{directCents:362500000,warrantyYears:1}]){
 const a={...base,...patch};const r=createModel(a).view().current!;
 const c=computeQuoteCosts({quoteAmountCents:a.priceCents,vatRateBps:a.vatBps,directCostCents:a.directCents,personDaysHundredths:a.days*100,dayRateCents:a.rateCents,warrantyYears:a.warrantyYears,warrantyRateBps:a.warrantyBps,avgFundedCents:a.avgFundedCents,annualCapitalRateBps:a.financingBps,fundingDays:a.fundingDays,surchargeRateBps:a.surchargeBps});
 assert.equal(r.labor,BigInt(c.laborCostCents));assert.equal(r.warranty,BigInt(c.warrantyCostCents));assert.equal(r.finance,BigInt(c.financingCostCents));assert.equal(r.surcharge,BigInt(c.taxSurchargeCents));assert.equal(r.total,BigInt(c.totalCostCents));assert.equal(r.profit,BigInt(c.grossProfitCents));assert.equal(r.revenue,BigInt(c.revenueExVatCents));assert.equal(r.margin,BigInt(c.grossMarginBps));
 for(const [threshold,bps] of [[r.floor,a.floorBps],[r.target,a.targetBps]] as const){const check=(p:bigint)=>computeQuoteCosts({quoteAmountCents:Number(p),vatRateBps:a.vatBps,directCostCents:a.directCents,personDaysHundredths:a.days*100,dayRateCents:a.rateCents,warrantyYears:a.warrantyYears,warrantyRateBps:a.warrantyBps,avgFundedCents:a.avgFundedCents,annualCapitalRateBps:a.financingBps,fundingDays:a.fundingDays,surchargeRateBps:a.surchargeBps}).grossMarginBps;assert.ok(check(threshold)>=bps);assert.ok(check(threshold-1n)<bps);}
 console.log('same six inputs',JSON.stringify(patch),r.margin);
}
console.log('same cost fields and adjacent threshold checkpoints for 6 fictional samples');
