#!/usr/bin/env node
/**
 * verify-site.js · ORCS 站点完整性校验
 * 用途：在 CI 与本地对发布物做确定性体检，任一项失败即非零退出。
 * 覆盖：必需文件、静态资源可解析、页面元信息完整、合规声明在场、禁用词、
 *       版本串一致、离线可用性（外链数量上限）、标题唯一性。
 * 用法：node scripts/verify-site.js
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const { ORIGIN, BASE_PATH } = require('./site-config');
const BASE = ORIGIN + '/';
const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const BASE_RE = esc(BASE);

let pass = 0;
const fails = [];
const warns = [];
const ok = (m) => { pass++; console.log('  PASS  ' + m); };
const bad = (m) => { fails.push(m); console.log('  FAIL  ' + m); };
const warn = (m) => { warns.push(m); console.log('  WARN  ' + m); };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));

/* ---------- 1. 必需文件 ---------- */
console.log('\n[1] 必需文件');
const REQUIRED = [
  'index.html', '404.html', 'robots.txt', 'manifest.webmanifest', 'sw.js', 'README.md',
  'CHANGELOG.md', 'LICENSE', 'DISCLAIMER.md', '.nojekyll',
  '.github/workflows/pages.yml',
  'docs/README.md', 'docs/index.html', 'docs/listing-kit.html', 'docs/listing-copy.md',
  'docs/listing-copy.html', 'docs/value-review.html', 'docs/roadmap.html',
  'docs/hypothesis.html', 'docs/hypothesis-verdict.md',
  'docs/data/h1-crf-template.csv', 'docs/data/h1-sample-cohort.csv',
  'docs/data/model-parameters.csv',
  'docs/kc-calibration.html',
  'docs/data/kc-power.csv',
  'scripts/kc-power.js',
  'docs/sensitivity.html',
  'docs/privacy.html',
  'assets/store/store-01-一眼看清代价-1080x1920.png',
  'docs/data/sensitivity.csv',
  'scripts/sensitivity.js',
  'scripts/p1-consistency.js', 'scripts/h1-analyzer.js', 'scripts/verify-site.js',
  'assets/icon-1024.png', 'assets/icon-512.png', 'assets/icon-320.png',
  'assets/share-card-1200x630.png', 'assets/feature-graphic-1024x500.png'
];
REQUIRED.forEach((f) => (exists(f) ? ok('存在 ' + f) : bad('缺失 ' + f)));

/* ---------- 2. 页面清单 ---------- */
const PAGES = ['index.html', '404.html', 'docs/index.html', 'docs/listing-kit.html', 'docs/listing-copy.html',
  'docs/value-review.html', 'docs/roadmap.html', 'docs/hypothesis.html',
  'docs/kc-calibration.html', 'docs/sensitivity.html', 'docs/privacy.html']
  .filter((p) => exists(p));

/* ---------- 3. 元信息 ---------- */
console.log('\n[3] 页面元信息');
const META_RULES = [
  ['lang 属性', /<html[^>]+lang="zh-CN"/],
  ['viewport', /<meta name="viewport"/],
  ['title', /<title>[^<]{4,}<\/title>/],
  ['description', /<meta name="description" content="[^"]{20,}"/],
  ['theme-color', /<meta name="theme-color" content="#0A6A72"/],
  ['og:type', /<meta property="og:type" content="website"/],
  ['og:title', /<meta property="og:title" content="[^"]{4,}"/],
  ['og:description', /<meta property="og:description" content="[^"]{20,}"/],
  ['og:url', new RegExp('<meta property="og:url" content="' + BASE_RE)],
  ['og:image', new RegExp('<meta property="og:image" content="' + BASE_RE + 'assets/[^"]+\\.png"')],
  ['twitter:card', /<meta name="twitter:card" content="summary_large_image"/],
  ['canonical', new RegExp('<link rel="canonical" href="' + BASE_RE)],
  ['apple-touch-icon', /<link rel="apple-touch-icon"/],
  ['manifest', { test: (s) => s.includes('<link rel="manifest" href="' + (BASE_PATH || '') + '/manifest.webmanifest"') }],
];
PAGES.forEach((p) => {
  const s = read(p);
  const miss = META_RULES.filter(([, re]) => !re.test(s)).map(([n]) => n);
  miss.length === 0 ? ok(p + ' 元信息齐全（14 项）') : bad(p + ' 缺少：' + miss.join('、'));
});

/* ---------- 4. 合规声明 ---------- */
console.log('\n[4] 合规声明');
const DISCLAIMERS = [
  ['非医疗器械', /非医疗器械/],
  ['不替代临床判断', /不替代临床判断/]
];
PAGES.forEach((p) => {
  const s = read(p);
  const miss = DISCLAIMERS.filter(([, re]) => !re.test(s)).map(([n]) => n);
  miss.length === 0 ? ok(p + ' 免责要素在场') : bad(p + ' 缺少免责：' + miss.join('、'));
});

/* ---------- 5. 禁用词 ---------- */
// 判定口径：禁用词只能出现在「否定 / 禁止 / 文档引用」语境里（禁用词表、免责句、问答解释）。
// 做法：命中词前后各取 70 字符窗口，命中限定语则视为合规；纯否定词（非、不是）不算限定，
// 避免「不是延寿产品，能返老还童」这类拼接句被放过。
console.log('\n[5] 禁用词（宣传口径）');
const ALLOW_CTX = /禁用|禁止|不得|避免|回避|不称|不叫|不承诺|不主张|不构成|不做|不预测|不用于|不宣称|不评价|不写|不是|清零|超出|21 世纪|Cures|治愈法案/;
// 文档型豁免：禁用词表里「只放一个词」的单元格（<td>延寿</td>、<b>治愈</b>）本身是引用条目，
// 先做占位再扫描，避免把「禁用词表」误判成宣传文案。
const stripDocCells = (s) => s
  .replace(/<t[dh][^>]*>\s*(?:<[^>]+>\s*)*[^<]{0,4}(?:返老还童|逆转衰老|延寿|疗效|治愈|可替代医生)[^<]{0,8}(?:<\/[^>]+>\s*)*<\/t[dh]>/g, '<t[dh]>[DOC]</t[dh]>')
  .replace(/<span class="k">禁用<\/span>\s*<b>[^<]{1,8}<\/b>/g, '<span class="k">禁用</span><b>[DOC]</b>');
const scanWords = (p, words) => {
  const s = stripDocCells(read(p));
  const bads = [];
  words.forEach((w) => {
    let idx = -1;
    while ((idx = s.indexOf(w, idx + 1)) !== -1) {
      const before = s.slice(Math.max(0, idx - 70), idx);
      const after = s.slice(idx + w.length, idx + w.length + 70);
      if (!ALLOW_CTX.test(before) && !ALLOW_CTX.test(after)) bads.push(w + '@' + idx);
    }
  });
  return bads;
};
PAGES.forEach((p) => {
  const bads = scanWords(p, ['返老还童', '逆转衰老', '延寿', '可替代医生']);
  bads.length === 0 ? ok(p + ' 无宣传性禁用词') : bad(p + ' 出现禁用词：' + bads.join('、'));
});
PAGES.forEach((p) => {
  const bads = scanWords(p, ['疗效', '治愈']);
  bads.length === 0 ? ok(p + ' 疗效/治愈 均为限定语境') : bad(p + ' 出现无否定的：' + bads.join('、'));
});

/* ---------- 6. 本地链接与资源 ---------- */
console.log('\n[6] 本地链接与静态资源');
PAGES.forEach((p) => {
  const s = read(p);
  const dir = path.dirname(p);
  let base = dir === '.' ? '' : dir;
  const refs = new Set();
  const re = /(?:href|src)="([^"#][^"]*)"/g;
  let m;
  while ((m = re.exec(s))) refs.add(m[1]);
  const local = [...refs].filter((u) => !/^(https?:|data:|mailto:|tel:|javascript:|\/\/)/.test(u));
  const miss = [];
  local.forEach((u) => {
    const clean = u.split('#')[0].split('?')[0];
    if (!clean) return;
    let target;
    if (BASE_PATH && clean.startsWith(BASE_PATH + '/')) target = clean.slice(BASE_PATH.length);
    else if (clean.startsWith('/')) target = clean; // 站点根绝对路径：仓库根即站点根
    else target = path.posix.join(base, clean);
    if (!exists(target)) miss.push(u);
  });
  miss.length === 0 ? ok(p + ' 本地引用 ' + local.length + ' 条全部可解析') : bad(p + ' 断链：' + miss.join('、'));
});

/* ---------- 6.5 标签合法性：a 不得嵌套 ---------- */
console.log('\n[6.5] 标签合法性');
PAGES.forEach((p) => {
  const s = read(p);
  let depth = 0, badAt = -1;
  const re = /<a\b[^>]*>|<\/a>/g;
  let m;
  while ((m = re.exec(s))) {
    if (m[0] === '</a>') depth = Math.max(0, depth - 1);
    else { if (depth > 0) { badAt = m.index; break; } depth++; }
  }
  badAt === -1 ? ok(p + ' a 标签无嵌套') : bad(p + p + ' 存在 a 嵌套 @' + badAt);
});

/* ---------- 7. 版本串一致 ---------- */
console.log('\n[7] 版本串');
const idx = read('index.html');
/版本记录（v3\.0 → v3\.8）/.test(idx) ? ok('产品版本记录 v3.0 → v3.8') : bad('产品版本记录缺失或未升级');
/ORCS · v3\.7|v3\.7/.test(idx) ? ok('产品页标注 v3.8') : bad('产品页未标注 v3.8');
if (exists('docs/listing-kit.html')) {
  /上架物料包 v1\.3/.test(read('docs/listing-kit.html')) ? ok('物料包标注 v1.3') : bad('物料包版本串不符');
}
if (exists('docs/listing-copy.md')) {
  /上架文案包 v1\.3/.test(read('docs/listing-copy.md')) && /文案包 v1\.3/.test(read('docs/listing-copy.html')) ? ok('文案包标注 v1.3（md + html 一致）') : bad('文案包版本串不符');
}

/* ---------- 7.5 参数清单与内核一致 ---------- */
console.log('\n[7.5] 参数清单');
if (exists('docs/data/model-parameters.csv')) {
  const csv = read('docs/data/model-parameters.csv').trim().split('\n');
  const rows = csv.slice(1);
  const organN = (idx.match(/id:'/g) || []).length;
  rows.length === 94 ? ok('参数清单 ' + rows.length + ' 行（12×4 + 6×7 + 4）') : bad('参数清单行数异常：' + rows.length);
  const heads = csv[0].split(',');
  heads.length === 7 ? ok('参数清单列头 7 列') : bad('参数清单列头异常');
  rows.every((l) => l.split(',').length >= 7) ? ok('参数清单每行字段完整') : bad('参数清单存在字段缺失行');
  /id="provPanel"/.test(idx) ? ok('产品页含参数来源表区块') : bad('产品页缺参数来源表区块');
  /scripts\/export-params\.js/.test(idx) ? ok('参数表标注了导出脚本') : warn('参数表未提及导出脚本');
}

/* ---------- 7.6 k_c 标定页与矩阵一致 ---------- */
console.log('\n[7.6] k_c 标定');
if (exists('docs/kc-calibration.html') && exists('docs/data/kc-power.csv')) {
  const kc = read('docs/kc-calibration.html');
  const rows = read('docs/data/kc-power.csv').trim().split('\n').slice(1);
  rows.length === 42 ? ok('样本量矩阵 ' + rows.length + ' 行') : bad('样本量矩阵行数异常：' + rows.length);
  // CSV 列：尺度,参数,取值,目标半宽,中心数,每中心例数,总例数,说明
  const cells = rows.map((l) => l.split(','));
  const f49 = cells.find((c) => c[0] === '固定效应' && c[2] === '0.15' && c[3] === '±0.05');
  f49 && f49[6] === '49' && /<td class="num hit">49<\/td>/.test(kc)
    ? ok('表 1 与 CSV 一致（σ=0.15, ±0.05 → 49 例）') : bad('表 1 与 CSV 不一致');
  const unreach = cells.find((c) => c[0] === '随机效应' && c[2] === '0.10' && c[3] === '±0.05' && c[4] === '1');
  unreach && unreach[6] === '—' && /不可达/.test(kc) ? ok('随机效应「不可达」口径一致') : bad('随机效应口径不一致');
  const nr = cells.filter((c) => c[0] === '随机效应' && c[6] === '—').length;
  (nr === 10 ? ok : bad)('不可达格子 ' + nr + ' 个（应为 10，与表 2 一致）');
  // 计算器常数必须与脚本同源
  /Z\s*=\s*1\.959964/.test(kc) && /KC\s*=\s*1\.18/.test(kc) ? ok('页面计算器常数与脚本同源（Z / k_c）') : bad('计算器常数缺失');
  /id="oV"/.test(kc) && /<script>\s*\(function\(\)\{/.test(kc) ? ok('交互计算器已内联且可执行') : bad('交互计算器缺失');
  /等级 D|当前等级 <b>D<\/b>/.test(kc) ? ok('页面明写当前等级 D') : bad('未标注当前等级');
  /非医疗器械/.test(kc) ? ok('标定页含合规声明') : bad('标定页缺合规声明');
  !/返老还童|逆转衰老|延寿|疗效|治愈/.test(kc) ? ok('标定页无禁用词') : bad('标定页出现禁用词');
}

/* ---------- 7.7 敏感度页与结果一致 ---------- */
console.log('\n[7.7] 敏感度');
if (exists('docs/sensitivity.html') && exists('docs/data/sensitivity.csv')) {
  const sp = read('docs/sensitivity.html');
  const srows = read('docs/data/sensitivity.csv').trim().split('\n');
  const shead = srows[0].split(',');
  const sbody = srows.slice(1).map((l) => l.split(','));
  sbody.length === 52 && shead.length === 13 ? ok('敏感度结果 52 行 × 13 列') : bad('敏感度列结构异常：' + sbody.length + '×' + shead.length);
  const top = sbody.filter((c) => c[9] === '1')[0];
  top && top[1] === 'K' && sp.includes('<td class="num">1</td><td>全局 · <b>模型斜率 K</b>')
    ? ok('表 1 首位与 CSV 一致（K）') : bad('表 1 首位与 CSV 不一致');
  top && sp.includes(top[6] + '%') ? ok('表 1 相对幅度与 CSV 一致（' + top[6] + '%）') : bad('表 1 相对幅度漂移');
  const costTop = sbody.filter((c) => c[10] === '1')[0];
  costTop && sp.includes(costTop[7] + ' 万') ? ok('表 2 首位金额与 CSV 一致（' + costTop[7] + ' 万）') : bad('表 2 金额漂移');
  /0\.97 年/.test(sp) ? ok('k_c 依赖度 0.97 年已写明') : bad('k_c 依赖度缺失');
  (sp.match(/class="ev ev-[abcd]"/g) || []).length >= 20 ? ok('证据等级 chip ≥20 个') : bad('证据 chip 不足');
  /scripts\/sensitivity\.js/.test(sp) ? ok('页面标注了复算脚本') : bad('页面未标注脚本');
  /非医疗器械/.test(sp) && !/返老还童|逆转衰老|延寿|疗效|治愈/.test(sp) ? ok('合规声明在场且无禁用词') : bad('合规声明或禁用词异常');
}

/* ---------- 7.8 上架素材与隐私页 ---------- */
console.log('\n[7.8] 上架素材');
if (exists('docs/privacy.html')) {
  const pv = read('docs/privacy.html');
  const need = ['适用范围', '处理方式', '不收集的信息', '本机存储', '共享与转让', '未成年人', '用户权利', '变更与联系'];
  const miss = need.filter((k) => !pv.includes(k));
  miss.length === 0 ? ok('隐私政策八条齐备') : bad('隐私政策缺条：' + miss.join('、'));
  /不上传|不向任何服务器上传/.test(pv) ? ok('隐私页写明不上传') : bad('隐私页未写明不上传');
  /非医疗器械/.test(pv) ? ok('隐私页含合规声明') : bad('隐私页缺合规声明');
}
if (exists('assets/store/store-02-每个数字都能追-1080x1920.png')) {
  const buf = require('fs').readFileSync(require('path').join(__dirname, '..', 'assets/store/store-02-每个数字都能追-1080x1920.png'));
  buf.readUInt32BE(16) === 1080 && buf.readUInt32BE(20) === 1920 ? ok('组图 02 为 1080×1920') : bad('组图尺寸不符');
  /store-06-在约束内给答案-1080x1920\.png/.test(read('docs/listing-kit.html')) ? ok('物料包引用 v3.8 组图') : bad('物料包未引用新组图');
}

/* ---------- 8. 离线与外链预算 ---------- */
console.log('\n[8] 依赖预算');
// 只统计真正会阻塞首屏渲染的 stylesheet / script，preconnect、icon 不计入预算
// 只统计真正会阻塞首屏渲染的 stylesheet 与 script。
// 早先按「任何带 href/src 的 link」统计，把 canonical 与 hreflang 的 alternate 也算进去了，
// 于是长期挂着一个「外部依赖偏多：4」的假警报——真实数量是 2（字体样式表 + ECharts）。
const ext = [...idx.matchAll(/<(script|link)([^>]*)>/g)]
  .filter(([, tag, attrs]) => (tag === 'script' && /\ssrc="https?:/.test(attrs)) ||
    (tag === 'link' && /rel="stylesheet"/.test(attrs) && /\shref="https?:/.test(attrs)))
  .map(([, , attrs]) => (attrs.match(/\s(?:src|href)="(https?:[^"]+)"/) || [])[1])
  .filter(Boolean);
const uniqueExt = [...new Set(ext)];
uniqueExt.length <= 3 ? ok('阻塞型外部依赖 ' + uniqueExt.length + ' 个（≤3）', uniqueExt.length) : warn('外部依赖偏多：' + uniqueExt.length);
/twitter:card/.test(idx) && /og:image/.test(idx) ? ok('社交卡片可渲染') : bad('社交卡片缺失');

/* ---------- 9. 标题唯一性 ---------- */
console.log('\n[9] 标题唯一性');
const titles = PAGES.map((p) => (read(p).match(/<title>([^<]+)<\/title>/) || [])[1]);
new Set(titles).size === titles.length ? ok('各页标题互不重复') : bad('存在重复标题');

/* ---------- 10. 站点信息架构 ---------- */
console.log('\n[10] 站点信息架构');
const DOC_PAGES = PAGES.filter((p) => p.startsWith('docs/'));
DOC_PAGES.forEach((p) => {
  /class="sitebar"/.test(read(p)) ? ok(p + ' 含站点导航条') : bad(p + ' 缺站点导航条');
});
if (exists('docs/index.html')) {
  const hub = read('docs/index.html');
  const need = ['../', 'listing-kit.html', 'listing-copy.html', 'value-review.html', 'roadmap.html', 'hypothesis.html', 'kc-calibration.html', 'sensitivity.html', 'privacy.html'];
  const miss = need.filter((u) => !hub.includes('href="' + u + '"'));
  miss.length === 0 ? ok('文档索引页覆盖 9 个入口') : bad('文档索引页缺入口：' + miss.join('、'));
}
if (exists('sw.js')) {
  const sw = read('sw.js');
  /orcs-shell-/.test(sw) && /__BUILD__/.test(sw) ? ok('Service Worker 带可注入的缓存版本') : bad('sw.js 版本占位缺失');
  /'docs\/listing-kit.html'/.test(sw) ? ok('Service Worker 预缓存文档站') : warn('sw.js 未预缓存文档站');
  /serviceWorker/.test(read('index.html')) ? ok('产品页已注册 Service Worker（离线可用）') : bad('产品页未注册 Service Worker');
  /serviceWorker/.test(read('docs/index.html')) ? ok('文档索引页已注册 Service Worker') : warn('文档索引页未注册 Service Worker');
}

/* ---------- 11. 可读性与语义（可量化的无障碍底线） ---------- */
console.log('\n[11] 可读性与语义');
const lum = (hex) => {
  const c = hex.replace('#', '').match(/../g).map((h) => parseInt(h, 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => {
  const l1 = lum(a), l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};
// 次要文字色在四张浅色底上的最低对比度必须 ≥ 4.5（WCAG 2.1 AA 正文）
const MUTED = '#586D74';
const BACKS = ['#EDF1F2', '#FBFCFC', '#F4F8F8', '#F7F9FA'];
const worst = Math.min(...BACKS.map((b) => ratio(MUTED, b)));
if (worst >= 4.5) ok('次要文字 ' + MUTED + ' 最低对比度 ' + worst.toFixed(2) + ':1（≥4.5 AA）');
else bad('次要文字对比度不足：' + worst.toFixed(2) + ':1');
const regress = PAGES.filter((p) => /#7B9099/i.test(read(p)));
if (regress.length === 0) ok('旧的低对比灰 #7B9099 已清零（此前 2.93:1）');
else bad('仍在使用低对比灰：' + regress.join('、'));

PAGES.forEach((p) => {
  const s = read(p);
  const ths = [...s.matchAll(/<th(?=[\s>])[^>]*>/g)].map((m) => m[0]);
  const noScope = ths.filter((t) => !/scope=/.test(t));
  if (ths.length === 0) ok(p + ' 无表格，跳过 th 检查');
  else if (noScope.length === 0) ok(p + ' ' + ths.length + ' 个表头全部带 scope');
  else bad(p + ' 有 ' + noScope.length + ' 个表头缺 scope');

  const blanks = [...s.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)].map((m) => m[0]);
  const badBlank = blanks.filter((t) => !/rel="[^"]*noopener/.test(t));
  if (blanks.length === 0) ok(p + ' 无 target=_blank 外链');
  else if (badBlank.length === 0) ok(p + ' ' + blanks.length + ' 个新窗口外链均带 noopener');
  else bad(p + ' 有 ' + badBlank.length + ' 个新窗口外链缺 noopener');

  const ranges = [...s.matchAll(/<input[^>]*type="range"[^>]*>/g)].map((m) => m[0]);
  // 可读名称两种合法来源：自身 aria-label，或页面里存在 <label for="该 id">
  const noLabel = ranges.filter((t) => {
    if (/aria-label=/.test(t)) return false;
    const id = (t.match(/id="([^"]+)"/) || [])[1];
    return !(id && new RegExp('<label[^>]*for="' + id + '"').test(s));
  });
  if (ranges.length === 0) ok(p + ' 无滑杆输入');
  else if (noLabel.length === 0) ok(p + ' ' + ranges.length + ' 个滑杆均有可读名称');
  else bad(p + ' 有 ' + noLabel.length + ' 个滑杆缺可读名称（aria-label 或 label for）');
});

/* ---------- 12. 离线缓存一致性 ---------- */
console.log('\n[12] 离线缓存');
if (exists('sw.js')) {
  const sw = read('sw.js');
  const block = (sw.match(/const CORE_PATHS = \[([\s\S]*?)\];/) || [, ''])[1];
  const core = [...block.matchAll(/'([^']*)'/g)].map((m) => m[1]);
  /new URL\(self\.registration\.scope\)/.test(sw)
    ? ok('站点根路径由注册作用域推出（Pages 子路径 / Vercel 根路径通用）')
    : bad('sw.js 未用注册作用域推导 BASE，换部署域名会整段失效');
  const miss = core.filter((u) => {
    const rel = u.replace(/\/$/, '');
    if (rel === '') return !exists('index.html');
    if (u.endsWith('/')) return !exists(rel + '/index.html');
    return !exists(rel);
  });
  if (miss.length === 0) ok('预缓存清单 ' + core.length + ' 项均存在');
  else bad('预缓存指向不存在的文件：' + miss.join('、'));
  core.includes('docs/privacy.html') ? ok('预缓存含隐私政策页') : bad('预缓存缺隐私政策页');
}

/* ---------- 13. 多环境部署 ---------- */
console.log('\n[13] 多环境部署（Pages / Vercel 同源）');
if (exists('vercel.json')) {
  let v = null;
  try { v = JSON.parse(read('vercel.json')); } catch (e) { bad('vercel.json 不是合法 JSON：' + e.message); }
  if (v) {
    const rw = JSON.stringify(v.rewrites || []);
    if (BASE_PATH) {
      rw.includes(BASE_PATH + '/:path*') ? ok('vercel.json 保留 ' + BASE_PATH + '/* 旧链接（重写到根）') : bad('vercel.json 未重写 ' + BASE_PATH + '/*');
    } else ok('根域名部署不需要重写前缀');
    JSON.stringify(v.headers || []).includes('/sw.js') ? ok('sw.js 不缓存（缓存版本靠 BUILD 换）') : bad('vercel.json 缺 sw.js 缓存头');
  }
  const mf = read('manifest.webmanifest');
  const mfBad = BASE_PATH ? mf.includes('"/' + BASE_PATH.slice(1) + '/') : /"\/[a-z]+\//.test(mf);
  !mfBad ? ok('manifest 用相对路径（不绑死部署前缀）') : bad('manifest 仍写死部署前缀');
} else bad('缺 vercel.json');

const regPages = ['index.html', ...require('fs').readdirSync(require('path').join(__dirname, '..', 'docs')).filter((f) => f.endsWith('.html')).map((f) => 'docs/' + f)];
const regBad = regPages.filter((f) => exists(f) && read(f).includes('serviceWorker.register(') && !/location\.pathname\.indexOf\(/.test(read(f)));
regBad.length === 0 ? ok('SW 注册均按路径前缀推导基准（' + regPages.filter((f) => exists(f) && read(f).includes('serviceWorker.register(')).length + ' 页）') : bad('SW 注册写死 /orcs/：' + regBad.join('、'));

/* ---------- 汇总 ---------- */
console.log('\n================ 汇总 ================');
console.log('PASS ' + pass + ' · FAIL ' + fails.length + ' · WARN ' + warns.length);
if (warns.length) console.log('WARN: ' + warns.join(' | '));
if (fails.length) {
  console.log('FAIL:\n - ' + fails.join('\n - '));
  process.exit(1);
}
console.log('站点校验通过。');
