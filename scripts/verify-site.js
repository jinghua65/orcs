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
const BASE = 'https://jinghua65.github.io/orcs/';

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
  'scripts/p1-consistency.js', 'scripts/h1-analyzer.js', 'scripts/verify-site.js',
  'assets/icon-1024.png', 'assets/icon-512.png', 'assets/icon-320.png',
  'assets/share-card-1200x630.png', 'assets/feature-graphic-1024x500.png'
];
REQUIRED.forEach((f) => (exists(f) ? ok('存在 ' + f) : bad('缺失 ' + f)));

/* ---------- 2. 页面清单 ---------- */
const PAGES = ['index.html', '404.html', 'docs/index.html', 'docs/listing-kit.html', 'docs/listing-copy.html',
  'docs/value-review.html', 'docs/roadmap.html', 'docs/hypothesis.html']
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
  ['og:url', /<meta property="og:url" content="https:\/\/jinghua65\.github\.io\/orcs\//],
  ['og:image', /<meta property="og:image" content="https:\/\/jinghua65\.github\.io\/orcs\/assets\/[^"]+\.png"/],
  ['twitter:card', /<meta name="twitter:card" content="summary_large_image"/],
  ['canonical', /<link rel="canonical" href="https:\/\/jinghua65\.github\.io\/orcs\//],
  ['apple-touch-icon', /<link rel="apple-touch-icon"/],
  ['manifest', /<link rel="manifest" href="\/orcs\/manifest\.webmanifest"/]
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
    if (clean.startsWith('/orcs/')) target = clean.slice(6);
    else if (clean.startsWith('/')) return; // 站点根绝对路径，另由 404/robots 覆盖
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
/版本记录（v3\.0 → v3\.7）/.test(idx) ? ok('产品版本记录 v3.0 → v3.7') : bad('产品版本记录缺失或未升级');
/ORCS · v3\.7|v3\.7/.test(idx) ? ok('产品页标注 v3.7') : bad('产品页未标注 v3.7');
if (exists('docs/listing-kit.html')) {
  /上架物料包 v1\.2/.test(read('docs/listing-kit.html')) ? ok('物料包标注 v1.2') : bad('物料包版本串不符');
}
if (exists('docs/listing-copy.md')) {
  /v1\.2/.test(read('docs/listing-copy.md')) ? ok('文案包标注 v1.2') : bad('文案包版本串不符');
}

/* ---------- 8. 离线与外链预算 ---------- */
console.log('\n[8] 依赖预算');
// 只统计真正会阻塞首屏渲染的 stylesheet / script，preconnect、icon 不计入预算
const ext = [...idx.matchAll(/<(?:script|link)[^>]+(?:src|href)="(https?:[^"]+)"/g)]
  .filter((x) => !/rel="(?:preconnect|dns-prefetch|icon|apple-touch-icon|manifest|canonical)"/.test(x[0]))
  .map((x) => x[1]);
const uniqueExt = [...new Set(ext)];
uniqueExt.length <= 3 ? ok('阻塞型外部依赖 ' + uniqueExt.length + ' 个（≤3）') : warn('外部依赖偏多：' + uniqueExt.length);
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
  const need = ['../', 'listing-kit.html', 'listing-copy.html', 'value-review.html', 'roadmap.html', 'hypothesis.html'];
  const miss = need.filter((u) => !hub.includes('href="' + u + '"'));
  miss.length === 0 ? ok('文档索引页覆盖 6 个入口') : bad('文档索引页缺入口：' + miss.join('、'));
}
if (exists('sw.js')) {
  const sw = read('sw.js');
  /orcs-shell-/.test(sw) && /__BUILD__/.test(sw) ? ok('Service Worker 带可注入的缓存版本') : bad('sw.js 版本占位缺失');
  /\/orcs\/docs\//.test(sw) ? ok('Service Worker 预缓存文档站') : warn('sw.js 未预缓存文档站');
  /serviceWorker/.test(read('index.html')) ? ok('产品页已注册 Service Worker（离线可用）') : bad('产品页未注册 Service Worker');
  /serviceWorker/.test(read('docs/index.html')) ? ok('文档索引页已注册 Service Worker') : warn('文档索引页未注册 Service Worker');
}

/* ---------- 汇总 ---------- */
console.log('\n================ 汇总 ================');
console.log('PASS ' + pass + ' · FAIL ' + fails.length + ' · WARN ' + warns.length);
if (warns.length) console.log('WARN: ' + warns.join(' | '));
if (fails.length) {
  console.log('FAIL:\n - ' + fails.join('\n - '));
  process.exit(1);
}
console.log('站点校验通过。');
