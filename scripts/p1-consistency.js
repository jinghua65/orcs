/* ORCS 一致性校验（P1）：从产物 HTML 中抽取模型内核重算，不复制参数。
   用法：node scripts/p1-consistency.js     退出码 0 = 全部通过；1 = 有断言失败 */
const fs = require('fs'), path = require('path');
const CANDIDATES = [
  path.join(__dirname, '..', 'index.html'),
  path.join(__dirname, 'index.html'),
  path.join(__dirname, '..', '器官替代与生理年龄补偿系统.html')
];
const FILE = CANDIDATES.find(f => fs.existsSync(f));
if (!FILE) { console.error('找不到产物 HTML：' + CANDIDATES.join(' | ')); process.exit(2); }
const html = fs.readFileSync(FILE, 'utf8');
const body = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const core = body.slice(body.lastIndexOf('var CA ='), body.indexOf('/* ---------- DOM ---------- */'));
const mod = { exports: {} };
new Function('module', core + '\nmodule.exports={calc,tcoOf,band,scores,composite,costScore,gainCalc,ORGANS,MODS,PRESETS:{A:PRESET_A,B:PRESET_B,C:PRESET_C},K};')(mod);
const M = mod.exports;

let fail = 0;
const ck = (name, cond, got) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + ' → ' + got); if (!cond) fail++; };

const tco = M.MODS.map(m => [m.code, M.tcoOf(m)]);
ck('六条路径十年成本', JSON.stringify(tco) === JSON.stringify([['M1',250],['M2',336],['M3',268],['M4',262],['M5',227],['M6',85]]), JSON.stringify(tco));

const A = M.calc(M.PRESETS.A, 0.95, 1.18, true), B = M.calc(M.PRESETS.B, 0.95, 1.18, true), C = M.calc(M.PRESETS.C, 0.95, 1.18, true);
ck('A 268 万 / 64.9 岁', A.cost === 268 && Math.abs(A.ba - 64.9) < 0.06, `${A.cost}/${A.ba.toFixed(1)}`);
ck('B 1,236 万 / 56.5 岁 / 风险 33', B.cost === 1236 && Math.abs(B.ba - 56.5) < 0.06 && B.risk === 33, `${B.cost}/${B.ba.toFixed(1)}/${B.risk}`);
ck('C 2,004 万 / 52.3 岁 / 风险 62', C.cost === 2004 && Math.abs(C.ba - 52.3) < 0.06 && C.risk === 62, `${C.cost}/${C.ba.toFixed(1)}/${C.risk}`);

const E = M.calc([], 0.95, 1.18, true);
ck('空方案退化为基线', E.gain === 0 && E.cost === 0 && E.ba === E.base, `${E.ba.toFixed(2)}`);

const b1 = M.band(B, M.PRESETS.B, 0.95, 1.18, true), b2 = M.band(B, M.PRESETS.B, 0.95, 1.18, true);
ck('区间有序且固定种子可复现', b1.p10 < b1.p50 && b1.p50 < b1.p90 && b1.p10 === b2.p10, `${b1.p10.toFixed(1)}/${b1.p50.toFixed(1)}/${b1.p90.toFixed(1)}`);

let bad = [];
M.ORGANS.forEach(o => M.MODS.forEach(m => { const sc = M.scores(o.id, m.id); if (sc.some(v => v < 0 || v > 100)) bad.push(o.id + '/' + m.id); }));
ck('72 组合评分均在 0–100', !bad.length, bad.join(',') || 'none');
ck('成本效率归一在 20–100', M.MODS.every(m => M.costScore(m) >= 20 && M.costScore(m) <= 100), M.MODS.map(m => m.code + ':' + M.costScore(m)).join(' '));

const C95 = M.calc(M.PRESETS.C, 0.95, 0.95, true);
ck('k_c 1.18→0.95 回补减少 1.8–2.3 年', C95.ba - C.ba > 1.8 && C95.ba - C.ba < 2.3, `BA ${C.ba.toFixed(1)}→${C95.ba.toFixed(1)}`);

const B70 = M.calc(M.PRESETS.B, 0.70, 1.18, true);
ck('依从性 95%→70% 回补下降', B.gain > B70.gain, `${B.gain.toFixed(1)}→${B70.gain.toFixed(1)}`);

const feas = M.MODS.filter(m => M.tcoOf(m) <= 300 && m.imm <= 45).map(m => m.code);
ck('默认约束（300 万 / 低风险）肾可行 4/6', feas.length === 4, feas.join(' '));

/* v3.4 新增：回补构成可加、敏感性双向对称、首年兑现系数、打印头字段 */
const gB = M.gainCalc(M.PRESETS.B, 0.95, 1.18, true, {});
ck('构成拆分合计等于模型增益', Math.abs(gB - B.gain) < 1e-9 && Math.abs(M.calc(M.PRESETS.A,0.95,1.18,true).gain - M.gainCalc(M.PRESETS.A,0.95,1.18,true,{})) < 1e-9, gB.toFixed(3));

const dUp = M.gainCalc(M.PRESETS.B, 0.95, 1.18, true, {da:0.050}) - gB;
const dDn = M.gainCalc(M.PRESETS.B, 0.95, 1.18, true, {da:-0.050}) - gB;
const sym = Math.abs(Math.abs(dUp) - Math.abs(dDn)) / Math.max(Math.abs(dUp), 1e-9);
ck('依从性 ±1σ 对称且方向正确', dUp > 0 && dDn < 0 && sym < 0.06, `${dUp.toFixed(2)} / ${dDn.toFixed(2)}`);

const rUp = M.gainCalc(M.PRESETS.B, 0.95, 1.18, true, {rd:8}) - gB;
const rDn = M.gainCalc(M.PRESETS.B, 0.95, 1.18, true, {rd:-8}) - gB;
ck('适配度 ±8 分对称', Math.abs(Math.abs(rUp) - Math.abs(rDn)) / Math.abs(rUp) < 0.06, `${rUp.toFixed(2)} / ${rDn.toFixed(2)}`);

const RAMP1 = 0.34;
ck('首年兑现 0.34×增益 ≈ 3.4 岁（B）', Math.abs(gB * RAMP1 - 3.4) < 0.15 && Math.abs(M.calc(M.PRESETS.A,0.95,1.18,true).gain*RAMP1 - 0.5) < 0.1, (gB*RAMP1).toFixed(1));

ck('打印头字段与口径已接入', html.includes('id="phParams"') && html.includes('id="phDate"') && /十年总成本/.test(html.slice(html.indexOf('function fillPrintHead'), html.indexOf('function fillPrintHead')+900)), 'phParams/phDate/十年总成本');

/* v3.8 平台层入口：元信息、CDN 兜底、隐私清除、导入导出、版本记录、无障碍 */
const platNeed = ['name="color-scheme"', 'name="theme-color"', 'name="robots"',
  'cdnjs.cloudflare.com/ajax/libs/echarts', 'id="sysChart"', 'id="sysStore"',
  'id="wipeBtn"', 'id="snapExport"', 'id="snapImportBtn"',
  '版本记录（v3.0 → v3.8）', "setAttribute('aria-current'", 'role="img"'];
const platMiss = platNeed.filter(k => !html.includes(k));
ck('平台层入口齐备（元信息/兜底/隐私/迁移/记录/无障碍）', !platMiss.length, platMiss.join(',') || platNeed.length + '/' + platNeed.length);

/* v3.5 用户层入口：导航、结论卡、术语表、方案适配、打印入口 */
const uiNeed = ['id="chnav"', 'id="vdNow"', 'id="vdCost"', 'id="vdRisk"', '术语速查', 'planfit', 'data-print'];
const uiMiss = uiNeed.filter(k => !html.includes(k));
ck('用户层入口齐备（导航/结论/术语/适配/打印）', !uiMiss.length, uiMiss.join(',') || '6/6');

console.log(fail ? `\n${fail} 项失败` : '\nP1 内部一致性：全部通过');
process.exit(fail ? 1 : 0);
