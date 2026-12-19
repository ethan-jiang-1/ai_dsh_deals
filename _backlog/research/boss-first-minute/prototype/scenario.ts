// 同一项虚构报价，供界面与试算共用；单位是整数分、百分点一百倍。
export const scenario = {
  date: '2026-12-18', exportAt: '08:40', company: '衡远 (模拟)', client: '朗川能源 (虚构)',
  project: '东港储能站运维平台 · 一期', oppId: 'OP-014', contract: 'HT-2026-014', quote: 'Q-014B',
  priceCents: 6_800_000_00, vatBps: 900, directCents: 3_600_000_00, days: 92, rateCents: 1500_00,
  warrantyYears: 3, warrantyBps: 150, avgFundedCents: 3_000_000_00, financingBps: 600, fundingDays: 180,
  surchargeBps: 1200, advanceBps: 2000, defined: false, duration: 150,
  floorBps: 1200, targetBps: 1800, maxWarranty: 2, minAdvanceBps: 3000, alertFundedDays: 120,
};
export const EXPR = '按既有报价模型试算（不是新增范围的成交价）';
export const SAVED = '今天 08:47 · 在进入对话前确认';
export const OPINION = '这不是新报价，也不是已签约。新增范围、质保与付款节点未核准；这张试算只用于判断现在能不能按原价继续承诺。';
