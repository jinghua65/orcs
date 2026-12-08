/* ORCS 收录校验：sitemap 与页面声明必须互相对得上
   用法：node scripts/verify-seo.js        退出码 0 = 全部合格
   判据：
     1. sitemap.xml 是合法结构，每条 loc 都落到仓库里的真实文件
     2. 被列入 sitemap 的页面：robots 不为 noindex、canonical 自指、有描述与 og:image
     3. 未列入 sitemap 的页面必须 noindex —— 否则「悄悄可收录」的页面会绕过这里
     4. robots.txt 指向 sitemap，且没有 Disallow 掉被收录的路径
*/
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const { ORIGIN, BASE_PATH } = require('./site-config');
const BASE = ORIGIN;
const SITEMAP_URL = ORIGIN + '/sitemap.xml';
const p = (...xs) => path.join(ROOT, ...xs);

let fail = 0;
const ck = (name, cond, got) => {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (got ? ' → ' + got : ''));
  if (!cond) fail++;
};

const sitemapPath = p('sitemap.xml');
if (!fs.existsSync(sitemapPath)) {
  ck('sitemap.xml 存在', false);
  process.exit(1);
}
const xml = fs.readFileSync(sitemapPath, 'utf8');

console.log('[1] sitemap 结构');
ck('XML 声明', xml.trimStart().startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
ck('urlset 命名空间', /xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/.test(xml));
ck('声明 xhtml 命名空间（hreflang 需要）', /xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml"/.test(xml));

const blocks = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
const locs = blocks.map((b) => (b.match(/<loc>([^<]+)<\/loc>/) || [])[1]);
ck('URL 数为 4（中英产品页 + 两版隐私）', locs.length === 4, locs.length + ' 条');
ck('loc 无重复', new Set(locs).size === locs.length);
ck('全部为 https 绝对地址', locs.every((u) => u && u.startsWith(BASE + '/')));

const fileOf = (u) => {
  const rel = u.replace(BASE, '').replace(/^\//, '');
  return rel === '' ? p('index.html') : p(rel.endsWith('/') ? rel + 'index.html' : rel);
};

console.log('\n[2] 被收录页面');
locs.forEach((loc) => {
  const f = fileOf(loc);
  if (!fs.existsSync(f)) return ck('落盘 ' + loc, false);
  const html = fs.readFileSync(f, 'utf8');
  const short = loc.replace(BASE, '') || '/';
  const robots = (html.match(/<meta name="robots" content="([^"]+)"/) || [])[1] || '';
  ck(short + ' 允许收录', !/noindex/.test(robots), robots || '未声明');
  const canon = (html.match(/<link rel="canonical" href="([^"]+)"/) || [])[1] || '';
  ck(short + ' canonical 自指', canon === loc, canon.replace(BASE, '') || '缺失');
  const desc = (html.match(/<meta name="description" content="([^"]+)"/) || [])[1] || '';
  ck(short + ' 有描述（40–200 字符）', desc.length >= 40 && desc.length <= 200, desc.length + ' 字符');
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
  ck(short + ' 标题 ≤ 70 字符', title.length > 0 && title.length <= 70, title.length + ' 字符');
  const ogImg = (html.match(/<meta property="og:image" content="([^"]+)"/) || [])[1] || '';
  const wantCard = loc.includes('/en/') ? 'share-card-en-1200x630.png' : 'share-card-1200x630.png';
  ck(short + ' 分享卡与语言一致', ogImg.endsWith(wantCard), ogImg.split('/').pop() || '缺失');
  const cardFile = p('assets', wantCard);
  let cardOk = false;
  if (fs.existsSync(cardFile)) {
    const b = fs.readFileSync(cardFile);
    cardOk = b.length > 24 && b.readUInt32BE(0) === 0x89504e47 && b.readUInt32BE(16) === 1200 && b.readUInt32BE(20) === 630;
  }
  ck(short + ' 分享卡落盘且 1200×630', cardOk);
  // hreflang 互指：本页声明的 en/zh 对端，必须在对端页面也声明回来
  const alts = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)];
  const selfZh = alts.find((a) => a[1] === 'zh-CN');
  const selfEn = alts.find((a) => a[1] === 'en');
  ck(short + ' 声明 zh/en/x-default 三行', alts.length >= 3 && !!selfZh && !!selfEn);
  if (selfZh && selfEn) {
    const peer = new RegExp(`href="${loc}"`).test(fs.readFileSync(fileOf(selfZh[2]), 'utf8'));
    ck(short + ' hreflang 对端回指', peer);
  }
});

console.log('\n[3] 反向一致性（未收录的页面必须 noindex）');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
  if (['node_modules', '.git', '.github', 'assets'].includes(d.name)) return [];
  const full = path.join(dir, d.name);
  return d.isDirectory() ? walk(full) : full.endsWith('.html') ? [full] : [];
});
const allHtml = walk(ROOT);
const indexed = new Set(locs.map(fileOf));
let openPages = 0;
allHtml.forEach((f) => {
  const html = fs.readFileSync(f, 'utf8');
  const robots = (html.match(/<meta name="robots" content="([^"]+)"/) || [])[1] || '';
  if (!/noindex/.test(robots) && !indexed.has(f)) {
    openPages++;
    ck('未收录页面可被搜到：' + path.relative(ROOT, f), false);
  }
});
ck('无「未列入 sitemap 却可收录」的页面', openPages === 0, allHtml.length + ' 个 HTML 全部核对');

console.log('\n[4] robots.txt');
const robotsTxt = fs.readFileSync(p('robots.txt'), 'utf8');
ck('指向 sitemap', robotsTxt.split('\n').some((l) => l.trim() === 'Sitemap: ' + SITEMAP_URL));
ck('未 Disallow 首页', !/^Disallow: \/$/m.test(robotsTxt));
ck('未 Disallow en/', !/^Disallow: \/en\//m.test(robotsTxt));


console.log('\n[5] 结构化数据');
['index.html', 'en/index.html'].forEach((f) => {
  const html = fs.readFileSync(p(f), 'utf8');
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  if (!m) return ck(f + ' 含 JSON-LD', false);
  let obj = null;
  try { obj = JSON.parse(m[1]); } catch (e) { return ck(f + ' JSON-LD 可解析', false); }
  ck(f + ' JSON-LD 可解析', !!obj);
  ck(f + ' 声明 SoftwareApplication', obj && obj['@type'] === 'SoftwareApplication');
  ck(f + ' JSON-LD 带 url', !!obj.url && String(obj.url).startsWith(BASE));
  ck(f + ' JSON-LD 无医疗宣称', obj && !/cure|treat|clinical efficacy|proven/i.test(String(obj.description || '')));
});

console.log('\n' + (fail ? fail + ' 项不合格' : '收录校验：全部通过'));
process.exit(fail ? 1 : 0);
