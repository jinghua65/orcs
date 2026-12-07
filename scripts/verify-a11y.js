/* ORCS 无障碍静态校验：不装依赖，只看源码层面会真的挡住人的那些点
   用法：node scripts/verify-a11y.js        退出码 0 = 全部合格
   范围：结构语义（lang / h1 / viewport / img alt / 重复 id）、控件可命名、
        键盘可达（focus-visible、无 onclick 挂在 div 上）、对比度（读设计令牌算 WCAG）、
        读数播报区、减少动效支持。
*/
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const p = (...xs) => path.join(ROOT, ...xs);
let fail = 0;
const ck = (name, cond, got) => {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (got ? ' → ' + got : ''));
  if (!cond) fail++;
};

const pages = ['index.html', 'en/index.html', '404.html', 'docs/index.html', 'docs/privacy.html',
  'docs/listing-kit.html', 'docs/listing-copy.html', 'docs/value-review.html', 'docs/roadmap.html',
  'docs/hypothesis.html', 'docs/kc-calibration.html', 'docs/sensitivity.html',
  'en/docs/index.html', 'en/docs/privacy.html', 'en/docs/listing-copy.html'];

const strip = (html) => html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
const text = (s) => s.replace(/<[^>]+>/g, '').replace(/&[a-z]+;/gi, ' ').trim();

console.log('[1] 结构语义');
pages.forEach((f) => {
  if (!fs.existsSync(p(f))) return ck('缺失 ' + f, false);
  const h = fs.readFileSync(p(f), 'utf8');
  const body = strip(h);
  const lang = (h.match(/<html[^>]*\slang="([^"]+)"/) || [])[1];
  ck(f + ' 声明 lang', !!lang, lang || '缺失');
  const h1 = (body.match(/<h1[\s>]/g) || []).length;
  ck(f + ' 恰一个 h1', h1 === 1, h1 + ' 个');
  ck(f + ' 声明 viewport', /name="viewport"/.test(h));
  const imgs = body.match(/<img[^>]*>/g) || [];
  const noAlt = imgs.filter((i) => !/\salt=/.test(i) || /\salt=""/.test(i));
  ck(f + ' 图片都有 alt（' + imgs.length + ' 张）', noAlt.length === 0, noAlt.length ? noAlt.length + ' 张缺' : 'ok');
  const ids = (body.match(/\sid="([^"]+)"/g) || []).map((s) => s.slice(5, -1));
  const dup = ids.filter((v, i) => ids.indexOf(v) !== i);
  ck(f + ' id 不重复', dup.length === 0, dup.slice(0, 3).join(',') || 'ok');
});

console.log('\n[2] 控件可命名');
pages.forEach((f) => {
  const h = strip(fs.readFileSync(p(f), 'utf8'));
  const unnamedBtns = (h.match(/<button[^>]*>[\s\S]*?<\/button>/g) || []).filter((b) => {
    const open = b.slice(0, b.indexOf('>'));
    return text(b.replace(/<button[^>]*>/, '')) .length === 0 && !/aria-label=/.test(open);
  });
  ck(f + ' 按钮都有可读名称', unnamedBtns.length === 0, unnamedBtns.length ? unnamedBtns.length + ' 个无名' : 'ok');
  // 开关控件用的是「外层 label 包裹」，不算无标签；先把 label 块里的 input 挑出来
  const wrapped = new Set();
  (h.match(/<label[^>]*>[\s\S]*?<\/label>/g) || []).forEach((blk) => {
    (blk.match(/<input[^>]*>/g) || []).forEach((i) => wrapped.add(i));
  });
  const inputs = h.match(/<input[^>]*>/g) || [];
  const badInputs = inputs.filter((i) => {
    if (wrapped.has(i)) return false;
    if (/type="(hidden|file)"/.test(i)) return false;
    if (/aria-label=|aria-labelledby=/.test(i)) return false;
    const id = (i.match(/\sid="([^"]+)"/) || [])[1];
    return !(id && new RegExp('for="' + id + '"').test(h));
  });
  ck(f + ' 输入都有标签或 aria-label', badInputs.length === 0, badInputs.length ? badInputs.length + ' 个无标签' : 'ok');
});

console.log('\n[3] 键盘与安全');
const idx = fs.readFileSync(p('index.html'), 'utf8');
ck('存在 :focus-visible 焦点样式', /:focus-visible/.test(idx));
ck('没有把 onclick 挂在 div/span 上', !/<(div|span|li|td)[^>]*\sonclick=/.test(idx));
const blanks = (idx.match(/<a[^>]*target="_blank"[^>]*>/g) || []).filter((a) => !/rel="[^"]*noopener/.test(a));
ck('外链 target=_blank 带 noopener', blanks.length === 0, blanks.length + ' 条缺');
ck('支持 prefers-reduced-motion', /prefers-reduced-motion/.test(idx));

console.log('\n[4] 对比度（WCAG AA，正文 4.5:1）');
const tok = {};
(idx.match(/--([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})/g) || []).forEach((m) => {
  const [, k, v] = m.match(/--([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})/);
  tok[k] = v;
});
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.substr(i, 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100;
};
[['ink', 'bg'], ['ink-2', 'bg'], ['ink-3', 'bg'], ['accent', 'bg'], ['alert', 'bg'],
 ['ink-3', 'surface'], ['ink-2', 'surface']].forEach(([fg, bg]) => {
  const r = tok[fg] && tok[bg] ? ratio(tok[fg], tok[bg]) : 0;
  ck(`--${fg} on --${bg} ≥ 4.5`, r >= 4.5, r + ':1');
});

console.log('\n[5] 读数播报');
ck('存在隐藏播报区 #a11yLive', /id="a11yLive"[^>]*aria-live="polite"/.test(idx));
ck('播报区使用 .sr-only 而不 display:none', /\.sr-only\{[^}]*clip:rect/.test(idx));
ck('读数更新后调用 announceReadout', /announceReadout\(\);/.test(idx));
ck('首屏渲染不播报（a11yBooted 门控）', /a11yBooted = true/.test(idx));
const en = fs.readFileSync(p('en/index.html'), 'utf8');
ck('英文版同样带播报区', /id="a11yLive"/.test(en) && /announceReadout\(\)/.test(en));

console.log('\n[6] 服务降级');
const sw = fs.readFileSync(p('sw.js'), 'utf8');
ck('SW 导航兜底用 BASE 而不是写死 /orcs/', !/caches\.match\('\/orcs\/'\)/.test(sw) && /caches\.match\(BASE\)/.test(sw));

console.log('\n' + (fail ? fail + ' 项不合格' : '无障碍校验：全部通过'));
process.exit(fail ? 1 : 0);
