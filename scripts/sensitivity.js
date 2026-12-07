/* ORCS 单因素敏感性（OAT）：哪些参数真正在推动读数
   用法：
     node scripts/sensitivity.js           重算并写 docs/data/sensitivity.csv
     node scripts/sensitivity.js --check   只比对，不写；CI 用
   口径：
     - 内核不复制，直接从 index.html 抽取（与 p1-consistency 相同切片），改参数后重算
     - 基准方案 B（推荐方案），基准回补 = calc(PRESETS.B, 0.95, 1.18, true).gain
     - 每个参数取 ±10%（EPI/CA/K/DREF 同），权重按「抬高一个、其余等比摊薄」保持合计 1.00
     - Δgain 取正负两侧绝对值的较大者（展示最坏方向），Δcost 同
   输出列：
     组,参数,对象,低值,高值,Δ回补年数,Δ回补%,Δ十年成本万元,Δ成本%,回补名次,成本名次,证据等级,优先级分
*/
const fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..');
const CANDIDATES = [path.join(ROOT, 'index.html'), path.join(__dirname, 'index.html')];
const FILE = CANDIDATES.find((f) => fs.existsSync(f));
if (!FILE) { console.error('找不到 index.html'); process.exit(2); }

const html = fs.readFileSync(FILE, 'utf8');
const body = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const start = body.lastIndexOf('var CA =');
const end = body.indexOf('/* ---------- DOM ---------- */');
let core = body.slice(start, end);

/* 在闭包内追加可变访问器：内核里的 CA/K/DREF/EPI/D_ZERO 都是闭包变量，
   外部无法直接赋值，只能在同一作用域里暴露 setter。 */
const patch = `
function __setGlobal(name, v){
  if (name === 'CA') CA = v;
  else if (name === 'K') K = v;
  else if (name === 'DREF') DREF = v;
  else if (name === 'EPI') EPI = v;
  else throw new Error('unknown global ' + name);
  D_ZERO = ORGANS.reduce(function(s, o){ return s + o.w * deficit(o); }, 0);
}
function __rebuildZero(){
  D_ZERO = ORGANS.reduce(function(s, o){ return s + o.w * deficit(o); }, 0);
  return D_ZERO;
}
function __wSum(){ return ORGANS.reduce(function(s, o){ return s + o.w; }, 0); }
`;
const exportsLine = '\nmodule.exports={calc,tcoOf,composite,ORGANS:ORGANS,MODS:MODS,PRESETS:{A:PRESET_A,B:PRESET_B,C:PRESET_C},K:K,CA:CA,DREF:DREF,EPI:EPI,__setGlobal:__setGlobal,__rebuildZero:__rebuildZero,__wSum:__wSum};';

const mod = { exports: {} };
new Function('module', core + patch + exportsLine)(mod);
const M = mod.exports;

/* 证据等级：与 docs/data/model-parameters.csv 的判定一致，脚本内固化便于算优先级 */
const EV = {
  K: 'C', CA: 'C', DREF: 'D', EPI: 'D',
  rec: 'B', imm: 'C', cost: 'B', dur: 'C',
  w: 'C', F: 'B'
};
const EVW = { A: 0.2, B: 0.4, C: 0.7, D: 1.0 };

const ADH = 0.95, KC = 1.18, EPI_ON = true;
const PLAN = M.PRESETS.B;
const snapW = M.ORGANS.map((o) => o.w);
const snapF = M.ORGANS.map((o) => o.F);
const snap = M.MODS.map((m) => ({ rec: m.rec, imm: m.imm, cost: m.cost, dur: m.dur }));
const base = M.calc(PLAN, ADH, KC, EPI_ON);
const G0 = base.gain, C0 = base.cost;

function reset() {
  M.ORGANS.forEach((o, i) => { o.w = snapW[i]; o.F = snapF[i]; });
  M.MODS.forEach((m, i) => { Object.assign(m, snap[i]); });
  M.__setGlobal('CA', 58); M.__setGlobal('K', 60);
  M.__setGlobal('DREF', 0.18); M.__setGlobal('EPI', 3.6);
}

/* 权重：抬高一个，其余等比摊薄，保持合计 1.00 */
function setWeight(i, target) {
  const others = 1 - target;
  const rest = M.ORGANS.reduce((s, o, j) => (j === i ? s : s + o.w), 0);
  M.ORGANS.forEach((o, j) => { if (j !== i) o.w = o.w / rest * others; });
  M.ORGANS[i].w = target;
}

const rows = [];
function probe(group, name, obj, lo, hi, apply) {
  reset();
  apply(lo);
  const a = M.calc(PLAN, ADH, KC, EPI_ON);
  reset();
  apply(hi);
  const b = M.calc(PLAN, ADH, KC, EPI_ON);
  reset();
  // 取单侧偏离里更大的那一侧（不是高低值之差）
  const dG = Math.abs(a.gain - G0) >= Math.abs(b.gain - G0) ? a.gain - G0 : b.gain - G0;
  const dC = Math.abs(a.cost - C0) >= Math.abs(b.cost - C0) ? a.cost - C0 : b.cost - C0;
  const abs = Math.max(Math.abs(a.gain - G0), Math.abs(b.gain - G0));
  rows.push({
    group, name, obj,
    lo: typeof lo === 'number' ? +lo.toFixed(3) : lo,
    hi: typeof hi === 'number' ? +hi.toFixed(3) : hi,
    dG: +Math.abs(dG).toFixed(2),
    rel: +(abs / G0 * 100).toFixed(2),
    dC: Math.round(Math.abs(dC)),
    ev: EV[name] || 'C',
    dir: dG >= 0 ? '+' : '−'
  });
}

/* 全局常量 */
probe('全局', 'K', '模型斜率 K', 54, 66, (v) => M.__setGlobal('K', v));
probe('全局', 'CA', '年龄锚点 CA', 52.2, 63.8, (v) => M.__setGlobal('CA', v));
probe('全局', 'DREF', '参比亏欠 D_REF', 0.162, 0.198, (v) => M.__setGlobal('DREF', v));
probe('全局', 'EPI', '重编程增益 EPI', 3.24, 3.96, (v) => M.__setGlobal('EPI', v));

/* 器官：权重与储备 */
M.ORGANS.forEach((o, i) => {
  const w0 = snapW[i];
  probe('器官权重', 'w', o.name, +(w0 * 0.9).toFixed(4), +(w0 * 1.1).toFixed(4), (v) => setWeight(i, v));
});
M.ORGANS.forEach((o, i) => {
  const f0 = snapF[i];
  probe('器官储备', 'F', o.name, Math.max(0, +(f0 * 0.9).toFixed(1)), Math.min(100, +(f0 * 1.1).toFixed(1)), (v) => { M.ORGANS[i].F = v; M.__rebuildZero(); });
});

/* 路径：恢复率 / 免疫负荷 / 单次成本 / 耐久 */
M.MODS.forEach((m, i) => {
  probe('路径恢复率', 'rec', m.name || m.id, +(snap[i].rec * 0.9).toFixed(3), Math.min(1, +(snap[i].rec * 1.1).toFixed(3)), (v) => { M.MODS[i].rec = v; });
});
M.MODS.forEach((m, i) => {
  probe('路径免疫负荷', 'imm', m.name || m.id, +(snap[i].imm * 0.9).toFixed(1), Math.min(100, +(snap[i].imm * 1.1).toFixed(1)), (v) => { M.MODS[i].imm = v; });
});
M.MODS.forEach((m, i) => {
  probe('路径单次成本', 'cost', m.name || m.id, +(snap[i].cost * 0.9).toFixed(1), +(snap[i].cost * 1.1).toFixed(1), (v) => { M.MODS[i].cost = v; });
});
M.MODS.forEach((m, i) => {
  probe('路径耐久', 'dur', m.name || m.id, +(snap[i].dur * 0.9).toFixed(1), +(snap[i].dur * 1.1).toFixed(1), (v) => { M.MODS[i].dur = v; });
});

reset();

/* 两条名次分开算：改回补的能力、改钱的能力不是一回事 */
rows.forEach((r) => { r.relC = +(r.dC / C0 * 100).toFixed(2); });
const byG = rows.slice().sort((a, b) => b.rel - a.rel);
const byC = rows.slice().sort((a, b) => b.relC - a.relC);
byG.forEach((r, i) => { r.rankG = i + 1; });
byC.forEach((r, i) => { r.rankC = i + 1; });
/* 优先级：两条影响里更强的那个，乘证据不确定性（D 级最该先换） */
rows.forEach((r) => { r.pri = +(Math.max(r.rel, r.relC) * EVW[r.ev]).toFixed(2); r.rank = r.rankG; });
rows.sort((a, b) => a.rankG - b.rankG);

/* k_c 依赖度：把协同关掉（k_c=1），看有多少回补完全来自未标定参数 */
const pure = M.calc(PLAN, ADH, 1, EPI_ON);
const kcDep = +(base.gain - pure.gain).toFixed(2);

const header = '组,参数,对象,低值,高值,Δ回补年数,Δ回补%,Δ十年成本万元,Δ成本%,回补名次,成本名次,证据等级,优先级分';
const lines = rows.map((r) => [r.group, r.name, r.obj, r.lo, r.hi, r.dG, r.rel, r.dC, r.relC, r.rankG, r.rankC, r.ev, r.pri].join(','));
const csv = [header].concat(lines).join('\n') + '\n';
const OUT = path.join(ROOT, 'docs/data/sensitivity.csv');

if (process.argv.includes('--check')) {
  if (!fs.existsSync(OUT)) { console.error('缺少 docs/data/sensitivity.csv'); process.exit(1); }
  const old = fs.readFileSync(OUT, 'utf8');
  if (old === csv) { console.log('sensitivity.csv 一致（' + rows.length + ' 行）。'); process.exit(0); }
  console.error('sensitivity.csv 与重算结果不一致：请运行 node scripts/sensitivity.js 重新导出。');
  process.exit(1);
}

fs.writeFileSync(OUT, csv);

console.log('基准：B 方案回补 ' + G0.toFixed(2) + ' 年 · 十年成本 ' + C0 + ' 万 · 基线 ' + base.base.toFixed(2) + ' 岁');
console.log('k_c 依赖度：k_c=1 时回补 ' + pure.gain.toFixed(2) + ' 年，差 ' + kcDep + ' 年（' + (kcDep / G0 * 100).toFixed(0) + '% 的读数来自未标定参数）\n');
console.log('回补影响前 10 位（±10%，Δ回补年数 / 占基准）：');
rows.slice(0, 10).forEach((r) => {
  console.log('  ' + String(r.rankG).padStart(2) + '. ' + (r.group + '·' + r.obj).padEnd(22, ' ') +
    String(r.dG).padStart(5) + ' 年  ' + String(r.rel).padStart(5) + '%   证据 ' + r.ev + '   优先级 ' + r.pri);
});
const byCost = rows.slice().sort((a, b) => a.rankC - b.rankC).slice(0, 5);
console.log('\n成本影响前 5 位：');
byCost.forEach((r) => {
  console.log('  ' + String(r.rankC).padStart(2) + '. ' + (r.group + '·' + r.obj).padEnd(22, ' ') +
    String(r.dC).padStart(4) + ' 万  ' + String(r.relC).padStart(5) + '%   证据 ' + r.ev);
});
const byPri = rows.slice().sort((a, b) => b.pri - a.pri).slice(0, 5);
console.log('\n替换优先级前 5 位（影响 × 证据不确定性）：');
byPri.forEach((r, i) => { console.log('  ' + (i + 1) + '. ' + (r.group + '·' + r.obj).padEnd(22, ' ') + '优先级 ' + r.pri + '（证据 ' + r.ev + '）'); });
const byEv = {};
rows.slice(0, 10).forEach((r) => { byEv[r.ev] = (byEv[r.ev] || 0) + 1; });
console.log('\n前 10 的证据分布：' + JSON.stringify(byEv));
console.log('已写出 ' + rows.length + ' 行 → docs/data/sensitivity.csv');
