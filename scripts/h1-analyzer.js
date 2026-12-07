#!/usr/bin/env node
/**
 * H1-分析器.js — ORCS H1 假说检验命令行分析器（v1.4）
 * 与《H1假说检验与预注册方案》08 章同算法，供归档复核与批量运行。
 *
 * v1.4 变更：加入层间异质性闸（Q / I² / τ²）、DerSimonian–Laird 随机效应合并、
 * ≥2 系统亚组判定；全层合并前先看异质性，显著时不得用全层值写回。
 *
 * 用法：
 *   node H1-分析器.js 数据.csv
 *   node H1-分析器.js 数据.csv --json
 *   node H1-分析器.js 数据.csv --md 报告.md
 *   node H1-分析器.js --selftest
 *
 * 退出码：0 正常；1 自检失败；2 输入错误（缺列、例数不足、文件读不到）。
 * 依赖：无（Node ≥ 14）。
 */
'use strict';

const fs = require('fs');
const path = require('path');

/* ---------- 与页面共用的常量 ---------- */
const VERSION = 'v1.4';
const Z_A = 1.959964;
const Z_P = 0.841621;
const SEED = 20261127;      // bootstrap 种子
const BOOT = 2000;          // bootstrap 次数
const K_MARGIN = 1.05;      // 判决下界
const K_FLOOR = 1.10;       // 点估计闸
const Q_ALPHA = 0.05;       // 异质性显著阈
const I2_CUT = 0.5;         // I² 兜底阈

/* ORCS 模型 v3.6 常量（k_c 回写用） */
const ORG_B = 5.379, ORG_C = 8.898, G_EPI = 3.6;
const COST_B = 1236, COST_C = 2004, BA0 = 66.4;
const K_MIN = 0.85, K_MAX = 1.25;

/* ---------- 工具 ---------- */
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function normal(r){let u=0,v=0;while(!u)u=r();while(!v)v=r();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)}
function mean(a){return a.reduce((x,y)=>x+y,0)/a.length}
function sdv(a){if(a.length<2)return 0;const m=mean(a);return Math.sqrt(a.reduce((s,x)=>s+(x-m)*(x-m),0)/(a.length-1))}
function f2(x){return (Math.round(x*100)/100).toFixed(2)}
function fnv(str){let h=0x811c9dc5;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619);}return ('00000000'+(h>>>0).toString(16)).slice(-8)}
function stamp(d){const p=x=>('0'+x).slice(-2);return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes())}

/* ---------- 卡方尾概率（χ² 上尾，正则化不完全 Gamma） ---------- */
function lgamma(x){
  const c=[0.99999999999980993,676.5203681218851,-1259.1392167224028,771.32342877765313,
          -176.61502916214059,12.507343278686905,-0.13857109526572012,9.9843695780195716e-6,
          1.5056327351493116e-7];
  if(x<0.5) return Math.log(Math.PI/Math.sin(Math.PI*x))-lgamma(1-x);
  x-=1; let a=c[0]; const t=x+7.5;
  for(let i=1;i<9;i++) a+=c[i]/(x+i);
  return 0.5*Math.log(2*Math.PI)+(x+0.5)*Math.log(t)-t+Math.log(a);
}
function chi2sf(x, df){
  if(!(x>0)) return 1;
  const a=df/2, q=x/2;
  if(q < a+1){                       // 级数：下尾 P，取补
    let ap=a, sum=1/a, del=sum;
    for(let i=1;i<400;i++){ ap++; del*=q/ap; sum+=del; if(Math.abs(del)<Math.abs(sum)*1e-15) break; }
    return 1 - sum*Math.exp(-q + a*Math.log(q) - lgamma(a));
  }
  let b=q+1-a, c=1/1e-300, d=1/b, h=d;   // 连分式：直接算上尾 Q
  for(let i=1;i<400;i++){
    const an=-i*(i-a); b+=2; d=an*d+b;
    if(Math.abs(d)<1e-300) d=1e-300;
    c=b+an/c; if(Math.abs(c)<1e-300) c=1e-300;
    d=1/d; const del=d*c; h*=del;
    if(Math.abs(del-1)<1e-15) break;
  }
  return Math.exp(-q + a*Math.log(q) - lgamma(a)) * h;
}

/* ---------- 分层合并（固定效应 + 随机效应） ---------- */
function metaPool(gs){
  const k = gs.length;
  if(k < 2) return null;
  const w = gs.map(g=>1/(g.se*g.se));
  const sw = w.reduce((a,b)=>a+b,0);
  const swk = gs.reduce((a,g,i)=>a+w[i]*g.m,0);
  const M = swk/sw, seF = Math.sqrt(1/sw);
  const Q = gs.reduce((a,g,i)=>a+w[i]*Math.pow(g.m-M,2),0);
  const df = k-1;
  const C = sw - w.reduce((a,x)=>a+x*x,0)/sw;          // Q 的期望尺度
  const tau2 = (Q>df && C>0) ? (Q-df)/C : 0;           // DerSimonian–Laird
  const I2 = Q>df ? (Q-df)/Q : 0;
  const p = chi2sf(Q, df);
  const ws = gs.map(g=>1/(g.se*g.se + tau2));
  const sW = ws.reduce((a,b)=>a+b,0);
  const reM = gs.reduce((a,g,i)=>a+ws[i]*g.m,0)/sW, reSE = Math.sqrt(1/sW);
  return {k, M, seF, loF:M-Z_A*seF, hiF:M+Z_A*seF, Q, df, p, I2, tau2,
          reM, reSE, loR:reM-Z_A*reSE, hiR:reM+Z_A*reSE};
}

/* ---------- 判决（四档，含异质性闸） ---------- */
function judge(A, S){
  if(A.hiR < 1.00 && A.reM < 0.95) return 'bad';                        // R0 反向
  if(A.loR > K_MARGIN && A.reM >= K_FLOOR) return 'ok';                 // R1 全层稳健
  const hetero = (A.p < Q_ALPHA) || (A.I2 > I2_CUT);
  if(S && hetero && S.loR > K_MARGIN && S.reM >= K_FLOOR) return 'ok2'; // R2 仅多系统
  if(!hetero && A.loF > K_MARGIN && A.M >= K_FLOOR) return 'ok';        // R3 同质合并
  return 'mid';                                                         // R4
}

/* ---------- CSV ---------- */
function parseCSV(text){
  text = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g,'\n').trim();
  if(!text) return null;
  const lines = text.split('\n').filter(l=>l.trim()!=='');
  const sep = (lines[0].split(';').length > lines[0].split(',').length) ? ';' : ',';
  const cut = (line)=>{
    const out=[]; let cur='', q=false;
    for(let i=0;i<line.length;i++){
      const ch=line[i];
      if(ch==='"'){ if(q && line[i+1]==='"'){cur+='"';i++;} else {q=!q;} }
      else if(ch===sep && !q){ out.push(cur); cur=''; }
      else cur+=ch;
    }
    out.push(cur);
    return out.map(s=>s.trim());
  };
  const head = cut(lines[0]).map(h=>h.toUpperCase());
  const need = ['SUM_G','G_OBS'];
  const missing = need.filter(k=>head.indexOf(k)<0);
  if(missing.length) return {error:'缺少必需列：'+missing.join('、')};
  const rows = lines.slice(1).map((l,idx)=>{
    const c=cut(l), o={_line:idx+2};
    head.forEach((h,i)=>{ o[h] = (c[i]===undefined?'':c[i]); });
    return o;
  });
  return {rows, head};
}

/* ---------- 分析 ---------- */
function analyse(rows){
  const ok=[], dropped=[];
  rows.forEach((r,idx)=>{
    const id=(r.SUBJ_ID || ('行'+(idx+2)));
    const miss=(r.MISS||'').trim();
    const sg=parseFloat(r.SUM_G), go=parseFloat(r.G_OBS);
    if(miss && miss!=='0'){ dropped.push({id,why:'缺失标记'}); return; }
    if(!(sg>0)){ dropped.push({id,why:'Σg 无效'}); return; }
    if(!isFinite(go)){ dropped.push({id,why:'G_OBS 为空'}); return; }
    ok.push({ id, nOrg:(parseInt(r.N_ORG,10)||1), k:go/sg, w:sg*sg, I:(parseFloat(r.I_MEAN)||0) });
  });
  if(ok.length < 5) return {error:'有效例数不足 5 例（有效 '+ok.length+'、剔除 '+dropped.length+'），无法出判词'};

  const n=ok.length;

  /* 逐例加权（w=Σg²，敏感性口径，v1.3 主口径保留以便追溯） */
  let sw=0, swk=0;
  ok.forEach(d=>{ sw+=d.w; swk+=d.w*d.k; });
  const mW=swk/sw;
  let s2=0; ok.forEach(d=>{ s2+=d.w*Math.pow(d.k-mW,2); });
  s2=s2/(n-1);
  const seW=Math.sqrt(s2/sw), loW=mW-Z_A*seW, hiW=mW+Z_A*seW;

  const ks=ok.map(d=>d.k);
  const m1=mean(ks), sd1=sdv(ks), se1=sd1/Math.sqrt(n);
  const lo1=m1-Z_A*se1, hi1=m1+Z_A*se1;

  const r=mulberry32(SEED), bs=[];
  for(let b=0;b<BOOT;b++){
    let wsum=0, kv=0;
    for(let i=0;i<n;i++){ const p=ok[Math.floor(r()*n)]; wsum+=p.w; kv+=p.w*p.k; }
    bs.push(kv/wsum);
  }
  bs.sort((a,b)=>a-b);
  const blo=bs[Math.floor(0.025*BOOT)], bhi=bs[Math.floor(0.975*BOOT)-1];

  /* 分层估计（层内按同样的 w=Σg² 加权） */
  const groups=[
    {label:'1 系统',   f:d=>d.nOrg===1},
    {label:'2 系统',   f:d=>d.nOrg===2},
    {label:'3–6 系统', f:d=>d.nOrg>=3}
  ].map(g=>{
    const a=ok.filter(g.f);
    if(!a.length) return {label:g.label, n:0};
    let w=0,wk=0; a.forEach(d=>{w+=d.w;wk+=d.w*d.k;});
    const mm=wk/w;
    let ss=0; a.forEach(d=>ss+=d.w*Math.pow(d.k-mm,2));
    const sg2=ss/(a.length-1), se=Math.sqrt(sg2/w);
    return {label:g.label, n:a.length, m:mm, se, lo:mm-Z_A*se, hi:mm+Z_A*se};
  }).filter(g=>g.n>0);

  const A = metaPool(groups) || {M:mW, seF:seW, loF:loW, hiF:hiW, Q:0, df:0, p:1, I2:0, tau2:0,
                                 reM:mW, reSE:seW, loR:loW, hiR:hiW, k:1};
  const S = groups.length>1 ? metaPool(groups.slice(1)) : null;
  const verdict = judge(A, S);

  /* 负荷斜率（次要终点） */
  const xs=ok.map(d=>Math.max(0,d.I-45)/17);
  const xb=mean(xs);
  let cov=0,vx=0;
  for(let i=0;i<n;i++){ cov+=(xs[i]-xb)*(ks[i]-m1); vx+=(xs[i]-xb)*(xs[i]-xb); }
  const slope=vx?cov/vx:0;
  let sse=0;
  for(let i=0;i<n;i++){ const fit=m1+slope*(xs[i]-xb); sse+=Math.pow(ks[i]-fit,2); }
  const seB = (n>2 && vx) ? Math.sqrt(sse/(n-2)/vx) : 0;

  return {n, total:rows.length, dropped, mW, seW, loW, hiW, m1, lo1, hi1, blo, bhi,
          groups, A, S, hetero:(A.p<Q_ALPHA)||(A.I2>I2_CUT), verdict, slope, seB};
}

/* ---------- 回写 ---------- */
function writeback(verdict, A, S){
  const basis = verdict==='ok' ? A.reM : (verdict==='ok2' && S ? S.reM : (verdict==='bad' ? K_MIN : 1.00));
  const raw = Math.round(basis*100)/100;
  const kEff = Math.min(K_MAX, Math.max(K_MIN, raw));
  const clamped = Math.abs(kEff-raw) > 1e-9;
  const gB=ORG_B*kEff+G_EPI, gC=ORG_C*kEff+G_EPI;
  return {raw, kEff, clamped, scope:(verdict==='ok2'?'multi':(verdict==='ok'?'all':'none')),
    bG:gB, bBA:BA0-gB, bInc:COST_B/gB,
    cG:gC, cBA:BA0-gC, cInc:COST_C/gC};
}

/* ---------- 输出 ---------- */
const WORD = {ok:'协同成立', ok2:'分层成立（仅 ≥2 系统）', mid:'不足以判定', bad:'反向拖累'};
const ACTION = {
  ok: '默认 k_c 改为实测值，界面标注区间，重跑 A/B/C 与排序器。',
  ok2:'单系统不启用乘数（按 1.00 计），≥2 系统按该层实测值写回；界面须同时标注层别与区间，不得当作全层结论。',
  mid:'默认改 1.00、删除乘数项；「协同」不作卖点，B 回补按 1.00 重算。',
  bad:'改为负荷惩罚项，C 方案退出推荐；B 按 0.85 下限重算。'
};

function memoText(res, meta, wb){
  const g = res.groups.map(x=>`${x.label} n=${x.n} k=${f2(x.m)}（${f2(x.lo)}–${f2(x.hi)}）`).join('；');
  const drops = res.dropped.slice(0,6).map(d=>`${d.id}(${d.why})`).join('、') + (res.dropped.length>6?' 等':'');
  const A=res.A, S=res.S;
  return [
    `# H1 判决摘要（ORCS H1 检验 ${VERSION} · 命令行）`,
    '',
    `- 生成时间：${stamp(meta.at)}`,
    `- 数据源：${meta.label}`,
    `- 数据指纹：${meta.fp}`,
    `- 有效 / 总行：${res.n} / ${res.total}；剔除 ${res.dropped.length} 行`,
    '',
    '## 分层',
    '',
    `| 层 | n | k_c | 95% CI |`,
    `| --- | --- | --- | --- |`,
    ...res.groups.map(x=>`| ${x.label} | ${x.n} | ${f2(x.m)} | ${f2(x.lo)}–${f2(x.hi)} |`),
    '',
    '## 合并与异质性',
    '',
    `| 口径 | k_c | 95% CI |`,
    `| --- | --- | --- |`,
    `| 固定效应合并（w=1/SE²） | ${f2(A.M)} | ${f2(A.loF)}–${f2(A.hiF)} |`,
    `| 随机效应（DL，决策口径） | ${f2(A.reM)} | ${f2(A.loR)}–${f2(A.hiR)} |`,
    ...(S?[`| ≥2 系统（随机效应） | ${f2(S.reM)} | ${f2(S.loR)}–${f2(S.hiR)} |`]:[]),
    `| 逐例加权（w=Σg²，敏感性） | ${f2(res.mW)} | ${f2(res.loW)}–${f2(res.hiW)} |`,
    `| 未加权逐例（敏感性） | ${f2(res.m1)} | ${f2(res.lo1)}–${f2(res.hi1)} |`,
    `| bootstrap（${BOOT} 次，种子 ${SEED}） | — | ${f2(res.blo)}–${f2(res.bhi)} |`,
    '',
    `异质性：Q = ${A.Q.toFixed(2)}（df ${A.df}，p = ${A.p.toFixed(3)}），I² = ${(A.I2*100).toFixed(1)}%，τ² = ${A.tau2.toFixed(4)}。${res.hetero?'层间差异显著，全层合并值不作写回依据。':'层间差异不显著，固定效应合并可用。'}`,
    ...(S?[`≥2 系统层：Q = ${S.Q.toFixed(2)}（df ${S.df}，p = ${S.p.toFixed(3)}），I² = ${(S.I2*100).toFixed(1)}%。`]:[]),
    '',
    `负荷斜率 β：${f2(res.slope)}（95% CI ${f2(res.slope-Z_A*res.seB)}–${f2(res.slope+Z_A*res.seB)}），次要终点，不参与判决。`,
    '',
    '## 判决',
    '',
    `**判词：${WORD[res.verdict]}**`,
    '',
    `动作：${ACTION[res.verdict]}`,
    '',
    `回写 k_c = ${f2(wb.kEff)}${wb.scope==='multi'?'（仅适用于 ≥2 系统；1 系统按 1.00）':''}${wb.clamped?'（原值 '+f2(wb.raw)+' 超出钳制 0.85–1.25，按边界写入）':''}`,
    '',
    `- B：回补 ${wb.bG.toFixed(1)} 年 / 生理年龄 ${wb.bBA.toFixed(1)} 岁 / 增量成本 ${Math.round(wb.bInc)} 万`,
    `- C：回补 ${wb.cG.toFixed(1)} 年 / 生理年龄 ${wb.cBA.toFixed(1)} 岁 / 增量成本 ${Math.round(wb.cInc)} 万`,
    '',
    `剔除明细：${drops}`,
    '',
    '## 口径',
    '',
    '完整病例快速核对；正式分析按 SAP（MI m=20 + 混合模型，ChiCTR 预注册）。',
    '示例参数，非临床决策依据；本摘要不构成医疗器械或监管结论。',
    ''
  ].join('\n');
}

function consoleText(res, meta, wb){
  const A=res.A, S=res.S;
  const lines=[];
  lines.push('H1 判决摘要  ' + stamp(meta.at));
  lines.push('数据源 ' + meta.label + ' · 指纹 ' + meta.fp);
  lines.push('有效 ' + res.n + '/' + res.total + ' · 剔除 ' + res.dropped.length);
  lines.push('分层 ' + res.groups.map(g=>g.label+' '+f2(g.m)+' ('+f2(g.lo)+'–'+f2(g.hi)+')').join(' / '));
  lines.push('合并 固定 ' + f2(A.M) + ' (' + f2(A.loF) + '–' + f2(A.hiF) + ')' +
             ' · 随机 ' + f2(A.reM) + ' (' + f2(A.loR) + '–' + f2(A.hiR) + ')' +
             ' · Q ' + A.Q.toFixed(2) + ' p=' + A.p.toFixed(3) + ' I²=' + (A.I2*100).toFixed(1) + '%');
  if(S) lines.push('≥2 系统 ' + f2(S.reM) + ' (' + f2(S.loR) + '–' + f2(S.hiR) + ')' +
                   ' · Q ' + S.Q.toFixed(2) + ' p=' + S.p.toFixed(3));
  lines.push('敏感性 逐例加权 ' + f2(res.mW) + ' (' + f2(res.loW) + '–' + f2(res.hiW) + ')' +
             ' · 未加权 ' + f2(res.m1) + ' (' + f2(res.lo1) + '–' + f2(res.hi1) + ')' +
             ' · bootstrap ' + f2(res.blo) + '–' + f2(res.bhi));
  lines.push('β ' + f2(res.slope) + ' (' + f2(res.slope-Z_A*res.seB) + '–' + f2(res.slope+Z_A*res.seB) + ')');
  lines.push('判词 ' + WORD[res.verdict]);
  lines.push('回写 k_c ' + f2(wb.kEff) + (wb.scope==='multi'?'（仅 ≥2 系统）':'') +
             ' → B ' + wb.bG.toFixed(1) + ' 年 / ' + wb.bBA.toFixed(1) + ' 岁 / ' + Math.round(wb.bInc) + ' 万' +
             ' · C ' + wb.cG.toFixed(1) + ' 年 / ' + wb.cBA.toFixed(1) + ' 岁 / ' + Math.round(wb.cInc) + ' 万');
  return lines.join('\n');
}

/* ---------- 自检 ---------- */
function selftest(){
  const here = __dirname;
  // 兼容三种存放位置：与原脚本同目录（历史产物）、仓库 docs/data/、当前工作目录
  const candidates = [
    path.join(here, 'H1-示例队列.csv'),
    path.join(here, '..', 'docs', 'data', 'h1-sample-cohort.csv'),
    path.join(process.cwd(), 'docs', 'data', 'h1-sample-cohort.csv'),
    path.join(process.cwd(), 'H1-示例队列.csv')
  ];
  const file = candidates.find((p) => fs.existsSync(p));
  if(!file){ console.error('自检需要示例队列 CSV，已查找：\n - ' + candidates.join('\n - ')); return 1; }
  const text = fs.readFileSync(file,'utf8');
  const parsed = parseCSV(text);
  if(parsed.error){ console.error('自检解析失败：'+parsed.error); return 1; }
  const res = analyse(parsed.rows);
  if(res.error){ console.error('自检失败：'+res.error); return 1; }
  const wb = writeback(res.verdict, res.A, res.S);
  const A = res.A, S = res.S;
  const checks = [
    ['有效例数', res.n, 116],
    ['剔除行数', res.dropped.length, 7],
    ['一系统', f2(res.groups[0].m), '1.06'],
    ['两系统', f2(res.groups[1].m), '1.19'],
    ['三至六', f2(res.groups[2].m), '1.30'],
    ['固定合并', f2(A.M), '1.20'],
    ['固定下界', f2(A.loF), '1.13'],
    ['异质 Q', A.Q.toFixed(2), '8.81'],
    ['异质 p', A.p.toFixed(3), '0.012'],
    ['I²', (A.I2*100).toFixed(1), '77.3'],
    ['随机合并', f2(A.reM), '1.19'],
    ['随机下界', f2(A.loR), '1.04'],
    ['亚组 ≥2', f2(S.reM), '1.25'],
    ['判词', WORD[res.verdict], '分层成立（仅 ≥2 系统）'],
    ['回写 k_c', f2(wb.kEff), '1.25']
  ];
  let bad=0;
  checks.forEach(([name, got, want])=>{
    const ok = String(got)===String(want);
    if(!ok) bad++;
    console.log((ok?'PASS':'FAIL') + '  ' + name + '  实测 ' + got + '  期望 ' + want);
  });
  console.log(bad? ('自检失败 ' + bad + ' 项') : ('自检通过 ' + checks.length + '/' + checks.length));
  return bad?1:0;
}

/* ---------- 入口 ---------- */
function main(argv){
  const args = argv.slice(2);
  if(args.includes('--help') || args.includes('-h') || args.length===0){
    console.log([
      `H1-分析器（ORCS 假说检验 ${VERSION}）`,
      '',
      '用法：',
      '  node H1-分析器.js <数据.csv> [--json] [--md 报告.md]',
      '  node H1-分析器.js --selftest',
      '',
      '必需列：SUBJ_ID、N_ORG、SUM_G、G_OBS；可选 I_MEAN（负荷衰减）、MISS。',
      '判决规则（四档）：',
      '  1) 随机效应 CI 下界 > 1.05 且点 ≥ 1.10 → 协同成立',
      '  2) 异质性显著（Q p<0.05 或 I²>50%），且 ≥2 系统层随机效应满足上述两道闸 → 分层成立（仅 ≥2 系统）',
      '  3) 异质性不显著，固定效应合并满足两道闸 → 协同成立',
      '  4) 上界 < 1.00 且点 < 0.95 → 反向拖累；其余 → 不足以判定',
      '退出码：0 正常 / 1 自检失败 / 2 输入错误。'
    ].join('\n'));
    return 0;
  }
  if(args.includes('--selftest')) return selftest();

  const file = args.find(a=>!a.startsWith('--'));
  if(!file){ console.error('缺少数据文件路径'); return 2; }
  if(!fs.existsSync(file)){ console.error('读不到文件：'+file); return 2; }
  const text = fs.readFileSync(file,'utf8');
  const parsed = parseCSV(text);
  if(parsed.error){ console.error(parsed.error); return 2; }
  const res = analyse(parsed.rows);
  if(res.error){ console.error(res.error); return 2; }

  const at=new Date();
  const meta={label:path.basename(file), fp:fnv(text.replace(/^\uFEFF/,'').replace(/\s+$/,'')), at};
  const wb=writeback(res.verdict,res.A,res.S);

  if(args.includes('--json')){
    const out={
      app:'ORCS-H1', version:VERSION, generatedAt:at.toISOString(), source:meta.label, fingerprint:meta.fp,
      n:res.n, total:res.total, dropped:res.dropped,
      verdict:res.verdict, verdictText:WORD[res.verdict], scope:wb.scope,
      subgroups:res.groups,
      fixed:{k:res.A.M, lo:res.A.loF, hi:res.A.hiF, se:res.A.seF},
      random:{k:res.A.reM, lo:res.A.loR, hi:res.A.hiR, se:res.A.reSE},
      heterogeneity:{Q:res.A.Q, df:res.A.df, p:res.A.p, I2:res.A.I2, tau2:res.A.tau2, significant:res.hetero},
      multiSubgroup:res.S?{k:res.S.reM, lo:res.S.loR, hi:res.S.hiR, Q:res.S.Q, p:res.S.p, n:res.S.k}:null,
      sensitivity:{subjectWeighted:{k:res.mW, lo:res.loW, hi:res.hiW},
                   unweighted:{k:res.m1, lo:res.lo1, hi:res.hi1},
                   bootstrap:{lo:res.blo, hi:res.bhi, reps:BOOT, seed:SEED}},
      beta:{slope:res.slope, se:res.seB},
      writeback:wb
    };
    console.log(JSON.stringify(out,null,2));
  } else {
    console.log(consoleText(res,meta,wb));
  }

  const mdIdx=args.indexOf('--md');
  if(mdIdx>=0 && args[mdIdx+1]){
    const out=path.resolve(args[mdIdx+1]);
    fs.writeFileSync(out, memoText(res,meta,wb), 'utf8');
    if(!args.includes('--json')) console.log('已写出：'+out);
  }
  return 0;
}

process.exitCode = main(process.argv);
