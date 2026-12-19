/** 单页视图只读公开视图模型。所有动作在同一次同步调用内提交。 */
import type {Model} from './core.ts';
export const NAV: readonly [string,string,string][] = [['brief','01','今天这一单'],['chat','02','接着问'],['figures','03','拆开算'],['sources','04','数据与连接']];
type Attr=Record<string,string|number|boolean|((event:Event)=>void)>;
export function mountWorkbench(root:HTMLElement,model:Model){
 root.className='app';
 const nav=document.createElement('aside');nav.className='side';nav.setAttribute('aria-label','原型导航');
 const navhead=document.createElement('div');navhead.className='brand';navhead.append('衡远 · 模拟');const tag=document.createElement('small');tag.textContent='第二版 · 纸面试算';tag.style.display='block';tag.style.color='#babcbc';tag.style.fontSize='12px';navhead.append(tag);nav.append(navhead);
 const navlist=document.createElement('div');navlist.className='nav';nav.append(navlist);
 const guards=document.createElement('div');guards.className='foot muted';guards.style.marginTop='auto';guards.style.fontSize='12px';guards.style.opacity='.90';guards.append('虚构业务，仅离线推演。','未连报价、CRM、财务、邮件或合同。','此处「撤回」只是切换模拟范围。');nav.append(guards);
 const main=document.createElement('main');main.id='main';main.className='stage';main.tabIndex=-1;
 const top=document.createElement('div');top.className='topline';top.style.top='0';top.style.position='sticky';top.style.zIndex='3';
 const clock=document.createElement('span');clock.className='eyebrow';const mode=document.createElement('strong');mode.style.marginLeft='auto';
 const view=document.createElement('div');view.style.maxWidth='1070px';view.style.margin='0 auto';
 const notice=document.createElement('p');notice.style.minHeight='44px';notice.style.margin='10px 0 0';notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');notice.setAttribute('aria-atomic','true');
 root.replaceChildren(nav,main);main.append(top,notice,view);
 // CSS only: labels remain readable as well as color; disabled actions must not silently act.
 const style=document.createElement('style');style.textContent='.brand{font-weight:750;letter-spacing:.045em}.app{min-height:100vh}.nav{margin-top:22px}.nav button{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border-color:transparent;background:transparent;color:var(--ink-inv);font-size:16px;padding:11px 10px}.nav button span{opacity:.72;font-size:12px}.nav button[aria-current=page]{background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.27);color:#fff}.nav button:hover{border-color:rgba(255,255,255,.33);background:rgba(255,255,255,.08)}.foot{margin-top:auto}.stage{background:var(--paper);color:var(--ink)}.actions .btn{margin-bottom:1px}.fields input,.prompt textarea{width:100%;display:block;min-height:43px;border:1px solid var(--line);border-radius:9px;background:var(--card);color:var(--ink)}.fields .field{min-width:0}.fields input,.prompt textarea{padding:9px 10px}.metrics strong{overflow-wrap:anywhere}.prompt textarea{resize:vertical}.snapshot{box-shadow:0 15px 55px #0003}.bubble p{white-space:pre-line}.hero h1{overflow-wrap:anywhere}@media(max-width:750px){.nav{display:flex;flex-direction:row;gap:5px;margin-top:8px}.nav button{width:auto;white-space:nowrap;padding:6px 8px;border-color:rgba(255,255,255,.1);font-size:13px}.nav button span{display:none}.foot{display:none}.brand{font-size:13px}.topline .row{flex-wrap:wrap}.card{overflow-wrap:anywhere}}';
 main.append(style);style.textContent+='.hero-card.lead{display:block}.hero-card.lead .quiet,.hero-card.lead .muted,.hero-card.lead .small,.hero-card.lead .metrics small{color:#c7d9cf}.hero-card.lead .num,.hero-card.lead .metrics strong{color:#fff3d8}.hero-card.lead .row{border-bottom:1px solid #476759;padding:8px 0;gap:16px}.hero-card.lead .metrics{margin:7px 0 4px}.side{position:sticky;top:0;align-self:start;min-height:100vh}#main>.topline{background:var(--paper)}.fields>h2,.fields>.actions{grid-column:1/-1}@media(max-width:750px){.side{position:static;min-height:0}}';
 const h=(tagName:string,attrs:Attr={},...kids:(string|Node)[])=>{
  const e=document.createElement(tagName);
  for(const [k,v] of Object.entries(attrs)){if(k.startsWith('on')&&typeof v==='function')e.addEventListener(k.slice(2),v);else if(v===false||v===undefined)e.removeAttribute(k);else if(v===true)e.setAttribute(k,'');else e.setAttribute(k,String(v));}
  for(const kid of kids)e.append(kid);return e;
 };
 const btn=(text:string,action:()=>void,disabled=false,primary=false)=>h('button',{class:'btn '+(primary?'primary':''),type:'button',disabled,onclick:action},text);
 const notify=(s:string)=>{model.message(s);paint();};
 const navTo=(page:string)=>{model.go(page);model.message('');paint();};
 const pinyin=(v:bigint|null)=>v===null?'—':(v<0n?'-':'')+String((v<0n?-v:v)/100n)+'.'+String((v<0n?-v:v)%100n).padStart(2,'0')+'%';
 const money=(v:bigint)=>{const s=v<0n?'-':'';return s+'¥'+String((v<0n?-v:v)/100n).replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+String((v<0n?-v:v)%100n).padStart(2,'0');};
 const line=(label:string,value:string)=>h('div',{class:'row between'},h('span',{class:'quiet'},label),h('b',{class:'num'},value));
 const fact=(v:bigint,label:string)=>h('div',{class:'metric'},h('strong',{class:'num'},money(v)),h('small',{class:'muted'},label));
 const hero=(eyebrow:string,title:string,subtitle:string,actions:Node[])=>h('header',{class:'hero'},h('div',{},h('p',{class:'eyebrow'},eyebrow),h('h1',{},title),h('p',{},subtitle)),h('div',{class:'actions'},...actions));
 const fetchDraft=(form:HTMLFormElement)=>{
  const changes:['days'|'warrantyYears'|'advanceBps'|'fundingDays',string][]=[];
  for(const name of ['days','warrantyYears','advanceBps','fundingDays'] as const){const entry=form.elements.namedItem(name) as HTMLInputElement|null;if(entry&&entry.value!==String(model.view().drafts[name]))changes.push([name,entry.value]);}
  if(!changes.length){notify('没有新条件：至少更改一项，再点重算草稿。');return;}
  let changed=0,error='';
  for(const [name,value] of changes){if(!model.edit(name,value))error='「'+name+'」须为不同的整数，1–100000；';else changed++;}
  if(changed)notify((error?error+'未写入无效项。':'')+'草稿已重算，尚未保存。请核对条件，再明确保存。');else notify(error+'原有草稿不变。');
 };
 let paint=()=>{};let lastPage="";
 paint=()=>{
  const v=model.view(),r=v.current,last=v.last,d=v.drafts,alreadyHome=root.contains(view);const pageChanged=lastPage!==v.page;lastPage=v.page;
  const pos=alreadyHome?(document.activeElement as HTMLElement|null):null;
  const focusId=pos?.id||null;const posY=window.scrollY;
  view.replaceChildren();navlist.replaceChildren();main.querySelector('#snapshot')?.remove();main.style.opacity='1';
  for(const [id,num,label] of NAV)navlist.append(h('button',{type:'button','data-nav':id,'aria-current':v.page===id?'page':false,onclick:()=>navTo(id)},h('span',{'aria-hidden':'true'},num),label));
  mode.textContent=v.changes?'待保存副本':v.sources.quote?'保存过的试算':'已切换资料范围';mode.className='small';
  clock.textContent='2026-12-18 · 虚构项目 08:40 · 东港储能站一期';
  top.replaceChildren(clock,mode,h('button',{id:'snapshot-open',type:'button',class:'btn',onclick:()=>{model.dialog(true);paint();(document.querySelector('#snapshot button') as HTMLElement|null)?.focus();}},'上次保存的试算'));
  notice.textContent=v.note||'本页只供讨论试算方式；未知施工成本不会当作零。';
  notice.style.color='var(--accent)';
  if(v.page==='brief'){
   const decision:(string|Node)[]=[];if(r){decision.push('既有范围试算毛利率 ',h('strong',{},pinyin(r.margin)),'。',r.margin>=BigInt(v.saved.floorBps)?'在模型底线之上。':'低于模型底线。','底线只代表这份试算。','新施工范围仍未确认，不直接承接。');}else{decision.push('原报价尚未采用，暂不能算价；可到数据与连接重读样本。');}
   if(v.quarantine)decision.push(' 运输费仍待核心核验，当前已保存试算未计入。');
   view.append(hero('正在看 · 既有报价 Q-014B','客户想多做一块，\n还按原价接吗？','朗川能源（虚构）想把新增配电改造放进一期，沿用原质保与付款节点。先核范围，再决定如何另报。',[btn('看依据',()=>navTo('evidence')),btn('拆开算、改一个假设 →',()=>navTo('figures'),false,true)]));
   const plaque=h('section',{class:'hero-card lead'},h('span',{class:'badge'},'建议 · 先核范围'),h('h2',{},'不先承诺原价包含新项'),h('p',{},...decision),h('p',{class:'muted'},'已保存部分的试算不是新项毛利；更不能把未知施工费用当作零。'));
   plaque.append(line('本次原稿税后报价 / 含税价',money(BigInt(v.saved.priceCents))),line('模型底线','12.00% · '+money(r?.floor??0n)),r?line('模型参考目标','18.00% · '+money(r.target)):'');
   if(r)plaque.append(h('div',{class:'metrics'},fact(r.revenue,'不含税收入'),fact(r.profit,'毛利额'),fact(r.total,'总成本')));
   view.append(plaque,h('div',{class:'cards'},h('article',{class:'card'},h('span',{class:'tag'},'先补这一项'),h('h2',{},'找谁补清单？'),h('p',{},'请销售确认新增配电施工内容和验收；请实施主管核人天、工期。此处只提内部清单，不派工、不对外发信。')),h('article',{class:'card'},h('span',{class:'tag'},'知道边界后再说'),h('h2',{},'不急着答应，也不直接拒单'),h('p',{},'对已齐证据的原稿可以试算。范围、工费和责任未核，就把话讲明白。'),btn('接着问 →',()=>navTo('chat')))));
  }else if(v.page==='figures'){
   view.append(hero('拆开算 · 假设组合','换一个假设，\n看底线怎么变','只改人天、质保、首付和垫资。固定系数是虚构原型样本，不是可直接采用的经营规则。',[btn('← 回本单',()=>navTo('brief'))]));
   const form=h('form',{class:'fields card',id:'figures-form',onsubmit:(e:Event)=>{e.preventDefault();fetchDraft(e.target as HTMLFormElement);}},h('h2',{},'草稿输入 · 尚未提交任何企业数据'));
   for(const [id,num,title,unit] of [['days','01','实施人天','天'],['warrantyYears','02','质保年数','年'],['advanceBps','03','首付','基点 / 100'],['fundingDays','04','垫资天数','天']] as const){
    const node=h('div',{class:'field'},h('label',{for:'f-'+id},h('span',{'aria-hidden':'true'},num+'  '),title),h('div',{class:'row'},h('input',{id:'f-'+id,name:id,type:'number',min:1,max:100000,step:1,inputmode:'numeric',value:d[id],disabled:!v.sources.quote||v.quarantine,autocomplete:'off',oninput:()=>{notice.textContent='输入已更改，还没重算；点「重算草稿」后再保存。';}}),h('span',{class:'small muted'},unit)));form.append(node);
   }
   const saveDraft=()=>{
    const shown:Record<string,unknown>=model.input();const stale=(['days','warrantyYears','advanceBps','fundingDays'] as const).filter(id=>{const el=(form as HTMLFormElement).elements.namedItem(id) as HTMLInputElement|null;return el!==null&&el.value!==String(shown[id]);});
    if(stale.length){notice.textContent='有输入还没重算：请先点「重算草稿」，确认当前试算后再保存。';return;}
    if(!model.bind()){notify('没有可以保存的新条件；请重读所需来源，避免把草稿与待核支出误当保存。');return;}notify('已保存为当前试算；前面各页以保存条件为准。');
   };
   const restoreDraft=()=>{if(!model.restore()){notify('需要重读原报价与 CRM，才能恢复计算。');return;}notify('已恢复模型原稿为未保存草稿。此前核准并保存的运费保留；待核费不自动入账。请核对再保存。');};
   const actions=h('div',{class:'actions'});
   actions.append(btn('重算草稿',()=>(form as HTMLFormElement).requestSubmit(),!v.sources.quote||v.quarantine,true),btn('保存这组假设',saveDraft,!model.canSave()),btn('恢复模型原稿',restoreDraft,!v.sources.quote||!v.sources.crm));
   form.append(actions);
   view.append(form);
   if(!v.sources.crm)view.append(h('p',{class:'muted small'},'CRM 当前未采用：可以改草稿，但保存、恢复和追问需要先回「数据与连接」重新读取 CRM。'));
   if(v.quarantine){
    const approve=btn('纳入这份草稿并保存',()=>{if(!model.approve()){notify('当前条件尚不满足，不能核准这笔费用；请重读原报价与 CRM 或更正场景。');return;}notify('已把核准的运输费计入并保存本稿；下次不重复入账，旧快照不追溯。');},!model.canApprove(),true);
    const decline=btn('暂不纳入，留在本次待核',()=>{if(model.defer())notify('本稿暂时不纳入；负责人仍需核验。这没有作废或证实原始票据。');});
    const actions=h('div',{class:'actions'});actions.append(approve,decline);
    view.append(h('section',{class:'insight card'},h('h2',{},'实施团队的模拟运输费 · 待核 ¥25,000.00'),h('p',{},'这是一张新的支出候选。核准会加入一次设备与外采成本；原件与未保存草稿不改。请核对金额、凭证与用途，再决定本稿是否纳入。'),actions));
   }
   if(r){
    const cards=h('section',{class:'card'});cards.append(h('h2',{},'当前试算逐项到分'+(v.changes?' · 未保存副本':' · 已确认保存')),h('p',{class:'quiet'},'当前试算毛利率 '+pinyin(r.margin)));
    const metrics=h('div',{class:'metrics'});metrics.append(fact(r.revenue,'不含税收入'),fact(r.total,'总成本'),fact(r.profit,'毛利额'));cards.append(metrics);
    cards.append(line('设备与外采',money(r.fixed)),line('实施人天 '+d.days+' × '+money(BigInt(v.drafts.rateCents)),money(r.labor)),line('质保 '+d.warrantyYears+'年 × '+pinyin(BigInt(v.drafts.warrantyBps)),money(r.warranty)),line('垫资成本假设 '+d.fundingDays+' 日',money(r.finance)),line('税费附加',money(r.surcharge)),line('模型底价 / 目标价',money(r.floor)+' / '+money(r.target)));
    const rules:string[]=[];if(Number(d.advanceBps)<Number(v.drafts.targetAdvanceBps))rules.push('首付 '+pinyin(BigInt(v.drafts.advanceBps))+' 低于模型参考 '+pinyin(BigInt(v.drafts.targetAdvanceBps)));if(Number(d.warrantyYears)>Number(v.drafts.maxWarrantyYears))rules.push('质保 '+d.warrantyYears+' 年高于模型参考 '+v.drafts.maxWarrantyYears+' 年');if(Number(d.fundingDays)>Number(v.drafts.suggestedFundedDays))rules.push('垫资 '+d.fundingDays+' 天超过模型参考 '+v.drafts.suggestedFundedDays+' 天');if(rules.length)cards.append(h('p',{class:'small'},'参考提醒（不是合同约定）：'+rules.join('；')+'。首付只作参考阈值，不直接改变试算毛利；垫资天数进入资金成本。'));
    cards.append(h('p',{class:'muted small'},'人天输入为整数天，质保以年计，垫资年化系数与日期仅此虚构场景。最终成交价是双方决定，非模型决定。'));view.append(cards);
   }else{view.append(h('section',{class:'card'},h('h2',{},'上游不齐，暂时不能算价'),h('p',{},'原稿或 CRM 未读取，不能借用旧报价成交。'),btn('回数据与连接 →',()=>navTo('sources'))));}
   view.append(h('section',{class:'card'},h('h2',{},'明确保存以后，再带出去'),btn('下载已保存试算 JSON',()=>{if(!v.delivery||!model.view().last||v.sources.quote!==true||v.sources.crm!==true){notify('只导出已保存且仍使用原报价与 CRM 的原稿；当前没有可下载快照。');return;}const blob=new Blob([JSON.stringify({_note:'虚构原型；保存下的条件，不含未保存草稿或任何企业原件',input:v.saved},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),anchor=h('a',{href:url,download:'donggang-prototype-saved.json'});document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),900);notify('已导出上次保存的模拟条件；不含当前未保存草稿。');},!v.delivery||!v.sources.quote||!v.sources.crm),h('p',{class:'muted small'},'导出的是一份参数样例，不是正式报价、发票、合同或发货通知。下拉前先核对快照。')));
  }else if(v.page==='chat'){
   view.append(hero('接着问 · 当前这一单','把这一单带到纸面，\n先想清楚怎么回','只按已保存条件，用本地规则库解释。不是实时经营助理，不代发、不签约。',[btn('← 回本单',()=>navTo('brief'))]));
   const chat=h('section',{class:'card'},h('h2',{},'从保存的条件出发'),h('p',{class:'muted'},v.changes?'有尚未保存的假设，旧回答不会冒充新条件。':v.quarantine?'新运输费待核，先决定，再问。':'回答采用 '+clock.textContent));
   if(v.answer)chat.append(h('div',{class:'bubble'},h('strong',{},'本地规则解释 · 非正式承诺'),h('p',{},v.answer)));else chat.append(h('p',{class:'muted'},v.sources.crm?'还没有提问。下面选一条或将问题写下来。':'当前未采用 CRM；可在数据与连接重读后再问。'));
   for(const q of ['怎样另报才不失礼？','成本、首付和质保要谈哪些？','这次重读多了什么？']){
    chat.append(btn(q,()=>{if(v.changes||v.quarantine||!v.sources.crm||!v.sources.quote){notify('这条问法不能替当前状态作答；请先重读原稿及 CRM，核对并保存新条件。');return;}model.write(q);notify('已填好，尚未提交；可以改写或确认。');},!v.sources.crm||!v.sources.quote||v.changes||v.quarantine));
   }
   const textarea=h('textarea',{id:'draft',name:'question',maxLength:500,rows:4,placeholder:'例如：新增配电改造能否沿用原质保？',disabled:!v.sources.quote||!v.sources.crm||v.changes||v.quarantine,oninput:(e:Event)=>{model.write((e.target as HTMLTextAreaElement).value);notice.textContent='提问草稿尚未提交；只有确认才生成回答。';},},d.text);
   chat.append(h('div',{class:'prompt'},h('label',{for:'draft'},'准备怎么问（不会外发）'),textarea,h('div',{class:'actions'},btn('确认追问',()=>{const value=(view.querySelector('#draft') as HTMLTextAreaElement).value;if(value!==model.view().drafts.text)model.write(value);if(!model.submit()){notify(!v.sources.crm?'CRM 未读取，暂不能从原稿说明；请重读后重新确认。':v.quarantine?'先到拆开算核准或暂不纳入；未决策不替人签字。':v.changes?'请先到拆开算保存条件，或恢复原稿，再用保存版本提问。':'先写好一个具体问题。');return;}notify('只做了本地规则解释；没有外发或写入企业系统。');},!v.sources.quote||!v.sources.crm||v.changes||v.quarantine),btn('清空草稿',()=>{model.write('');const field=view.querySelector('#draft') as HTMLTextAreaElement|null;if(field)field.value='';notify('只清空了本地问法，保留原稿与回答来源。');}))));
   view.append(chat);
  }else if(v.page==='evidence'){
   view.append(h('header',{class:'hero'},h('div',{},h('span',{class:'eyebrow'},'这单的底稿'),h('h1',{},'哪些有据，\n哪些还没核准'),h('p',{},'报价、来信与 CRM 分开。模拟请求不是双方变更承诺，模拟备注不等于审批。')),btn('← 回本单',()=>navTo('brief'))));
   view.append(h('div',{class:'split'},h('section',{class:'card'},h('span',{class:'eyebrow'},'Q-014B · 既有范围'),h('h2',{},'报价只覆盖一期原清单'),h('p',{},'原运维范围包括设备接入、远程监测、告警值守、培训。新增配电改造未列入，固定金额和原付款节点不代表覆盖施工与验收。'),h('hr'),h('p',{},'含税 ¥6,800,000.00；设备与外采 ¥3,600,000.00；原稿工时 92 人天 × ¥1,500.00；模拟运费 ¥25,000.00 另待核。'),h('p',{class:'small muted'},'此行只为原型号样本的读法，不作为新工程预算。')),h('section',{class:'card'},h('span',{class:'eyebrow'},'客户来信 · 草稿'),h('h2',{},'客户请求，不是已有合同'),h('p',{},v.sources.mail?'朗川能源（虚构）询问新增配电改造沿用既有质保与付款节点。可把请求核对成施工清单，再另议范围、工期和报价。':'来信当前未采用，不引用它的请求或把它写成客户同意。'),h('hr'),h('p',{},'CRM：跟进待核，不证明合同生效。合同：待签评审稿未核准。会计应收是独立往来账，不等于可用现金或可用报价垫资。'),h('p',{class:'small muted'},'以上均为工作坊合成资料；没有原件可当审批凭据。'))));
  }else if(v.page==='sources'){
   view.append(hero('数据与连接 · 模拟取值','边界先讲清楚，\n数字才有用','开关只决定本次演示是否采用一段虚构资料。不撤企业权限、不删原件、不会下载或覆盖真实合同。',[btn('← 回本单',()=>navTo('brief'))]));
   const source=h('section',{class:'card'},h('h2',{},'各归原系统'));
   for(const [k,title,body] of [['quote','原报价 Q-014B','本原型报价口径所需的固定样本。撤回后停算，历史快照不随之改写。'],['crm','销售 CRM · 阶段备注','用于订正新增质保等条件的中介判断，不能替代合同。'],['mail','客户来信（虚构）','来信是诉求，不是客户签署。撤下后不提原请求；重新读取也不恢复已清空草稿。'],['finance','会计应收 · 独立往来账',v.sources.finance?'模拟应收 ¥1,700,000.00：独立往来账，只作参考；不是本报价输入，不等于回款到账。':'会计应收未读取，不引用账额或回款结论。'],['contract','合同 · 未生效样本','只展示待签稿。合同签署状态各系统各归原主，原型不改签约。']] as const){
    const b=btn(k==='contract'?'未接入（未读取）':v.sources[k]?'撤回读取':'重新读取（模拟）',()=>{model.source(k,!v.sources[k]);notify('已切换本次资料来源。只调整本原型上下文；不撤销或授予企业权限。');});
    if(k==='contract')(b as HTMLButtonElement).disabled=true;
    source.append(h('div',{class:'connector'},h('div',{},h('h3',{},title),h('p',{class:'quiet'},body)),b));
   }
   source.append(h('p',{class:'small muted'},'这里的「垫资年化利率 / 天数」是本报价假设，不是会计应收，不代表回款到账。'),h('hr'),h('h3',{},'实施团队 · 新模拟支出凭证'),h('p',{},'待核运输费 ¥25,000.00。收件不改原稿；核准后只加一次。暂不纳入只是本稿决定，不是否决真实票据。'),btn('接收模拟运输费用',()=>{if(!model.receive()){notify('不能接受一次新支出。原报价未采用、同一候选已接收或保存已变更时需先处理。');return;}notify('已收到一张待核运输费；金额尚未计入原稿。请到拆开算做本稿决定。');},!v.sources.quote||model.view().quarantine||v.included));
   view.append(h('div',{class:'split'},source,h('section',{class:'card'},h('h2',{},'真实接入还要补什么'),h('p',{},'在场的是工作坊模型，不是真实权限或业务接入。正式接入须先确认来源、访问范围、字段、更新批次与审批人；报价、回款、毛利不是同一份证据。'),h('p',{},'真实接入应核对逐项可追溯输入、来源时点、修订记录及可撤权机制。此稿没有 MCP/OAuth、真实 CRM 同步、正式报价导出、财务记账或邮件发送。'),h('p',{class:'small muted'},'原型用切开关展示信息边界，不用演示开关充当公司权限审批。'))));
  }
  view.append(h('p',{class:'small muted foot'},'虚构工作坊原型 · 所有变化只存在当前页面内存，刷新即重置；不是企业系统、审批单或正式报价。'));
  if(v.snapshot)main.append(h('aside',{class:'card snapshot',id:'snapshot',role:'dialog','aria-label':'上次保存的试算快照'},h('span',{class:'eyebrow'},'历史记录 · 独立快照'),h('h2',{},'上次保存的试算'),h('p',{},'资产与假设只来自已保存的模拟输入。未保存副本'+(v.changes?'另有条件':'与上次相同')+'，并非审批单。'),line('含税价',money(BigInt(v.saved.priceCents))),line('毛利率',pinyin(last?.margin??null)),line('外采 / 垫资假设',money(last?.fixed??0n)+' / '+money(last?.finance??0n)),line('人天 / 质保',v.saved.days+' 天 / '+v.saved.warrantyYears+' 年'),line('首付 / 垫资',pinyin(BigInt(v.saved.advanceBps))+' / '+v.saved.fundingDays+' 天'),h('p',{class:'small muted'},v.sources.quote&&v.sources.crm?'用于原型留存对照，非可作为企业可执行报价。':'当前原稿或 CRM 未采用；此卡片只留存历史上下文。'),h('button',{id:'snapshot-close',type:'button',class:'btn',onclick:()=>{model.dialog(false);paint();document.getElementById('snapshot-open')?.focus();}},'返回当前试算')));
  if(focusId){const target=document.getElementById(focusId);if(target)target.focus({preventScroll:true});}
  if(alreadyHome&&document.activeElement===document.body)main.focus({preventScroll:true});
  if(alreadyHome)window.scrollTo(0,pageChanged?0:posY);
 };
 paint();
 return {destroy:()=>root.replaceChildren()};
}
