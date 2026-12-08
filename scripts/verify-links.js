#!/usr/bin/env node
/**
 * 内部链接完整性。
 *
 * 存在的理由：全站 235 处内部引用，此前没有任何门禁在管。
 * verify-site 只管外部依赖数量，verify-seo 只管被收录的四页，断一条文档内链没人会发现——
 * 读者在物料包里点「价值评审」，会掉进 404。
 *
 * 双部署前缀规则：
 *   同一个仓库同时挂在 GitHub Pages 的 /orcs/ 子路径与 Vercel 的根路径。
 *   所以 /orcs/xxx 这类绝对路径是"合法写法"：Pages 天然带前缀，
 *   Vercel 由 vercel.json 的 rewrite 把 /orcs/* 映射回 /*。校验时去掉前缀再落盘。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const { ORIGIN, BASE_PATH } = require('./site-config');
const PREFIX = '/';
let pass = 0;
const fails = [];

const ok = (m) => { pass++; console.log('  PASS ' + m); };
const bad = (m) => { fails.push(m); console.log('  FAIL ' + m); };

function pages(dir = ROOT, out = []) {
  for (const f of fs.readdirSync(dir)) {
    if (f === '.git' || f === 'node_modules') continue;
    const p = path.join(dir, f);
    const st = fs.statSync(p);
    if (st.isDirectory()) pages(p, out);
    else if (f.endsWith('.html')) out.push(p);
  }
  return out;
}

const exists = (t) => fs.existsSync(t) || fs.existsSync(path.join(t, 'index.html'));

const list = pages();
let total = 0;
const broken = [];

for (const pg of list) {
  const rel = path.relative(ROOT, pg).split(path.sep).join('/');
  const html = fs.readFileSync(pg, 'utf8');
  const re = /(?:href|src)="([^"]+)"/g;
  let m;
  while ((m = re.exec(html))) {
    const raw = m[1].trim();
    if (!raw || /^(https?:|mailto:|tel:|data:|javascript:|#)/i.test(raw)) continue;
    const url = raw.split('#')[0].split('?')[0];
    if (!url) continue;
    total++;

    let target;
    if (url.startsWith(PREFIX)) target = path.join(ROOT, url.slice(PREFIX.length));
    else if (url === '/orcs' || url === '/') target = path.join(ROOT, 'index.html');
    else if (url.startsWith('/')) target = path.join(ROOT, url);      // 真·绝对路径：只对 Vercel 根部署成立
    else target = path.resolve(path.dirname(pg), url);

    if (!exists(target)) broken.push(`${rel} → ${raw}`);
  }
}

broken.length === 0
  ? ok(`内部引用 ${total} 处全部可落盘`)
  : bad(`${broken.length} 处断链：\n    - ${broken.slice(0, 12).join('\n    - ')}`);


// 根域名部署后仍留着 /orcs/ 前缀的引用，线上必然 404；这里静态拦下
if (!BASE_PATH) {
  const stale = new Set();
  for (const pg of list) {
    const html = fs.readFileSync(pg, 'utf8');
    if (html.includes('="/orcs/')) stale.add(path.relative(ROOT, pg));
  }
  stale.size === 0
    ? ok('根域名部署无残留 /orcs/ 前缀引用')
    : bad('仍有旧前缀引用：' + [...stale].join('、'));
}

// sitemap / robots 里点名的页面，必须真的存在
const sm = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((x) => x[1]);
const smBad = locs.filter((u) => {
  const rel = u.startsWith(ORIGIN) ? u.slice(ORIGIN.length) : u.replace(/^https?:\/\/[^/]+/, '');
  const t = path.join(ROOT, rel.startsWith(PREFIX) ? rel.slice(PREFIX.length) || 'index.html' : rel);
  return !exists(t);
});
smBad.length === 0
  ? ok(`sitemap 的 ${locs.length} 条 URL 全部可落盘`)
  : bad(`sitemap 有不可落盘 URL：${smBad.join(', ')}`);

// 反向：页面里出现 /orcs/ 前缀时，必须确实存在去前缀后的文件（防止前缀写错成 /orc/ 之类）
const prefixTypos = [];
for (const pg of list) {
  const html = fs.readFileSync(pg, 'utf8');
  for (const m of html.matchAll(/(?:href|src)="(\/orc[^"]*)"/g)) {
    if (!m[1].startsWith(PREFIX) && m[1] !== '/orcs') prefixTypos.push(`${path.relative(ROOT, pg)} → ${m[1]}`);
  }
}
prefixTypos.length === 0 ? ok('部署前缀无拼错（/orc 之类的半截前缀）') : bad('前缀疑似拼错：' + prefixTypos.join(', '));

console.log(`\n================ 链接校验 ================\nPASS ${pass} · FAIL ${fails.length}`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
console.log('链接校验通过。');
