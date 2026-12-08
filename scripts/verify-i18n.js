#!/usr/bin/env node
/**
 * verify-i18n.js —— 英文版门禁
 *
 * 只看四件事：
 *  1) 还有没有中文漏在界面上（正文、属性、JS 字面量），注释不算；
 *  2) 结构是否与中文页同构（section 数、id 集合、关键读数）；
 *  3) 路径是否正确（en/ 下不能出现 docs/ 与 /orcs/assets/ 这种从根算的地址）；
 *  4) 语言互链（hreflang、切换按钮）是否成立。
 */
const fs = require('fs');
const path = require('path');
const { ORIGIN, BASE_PATH } = require('./site-config');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const CJK = /[\u4e00-\u9fff]/;

let pass = 0;
const fails = [];
const ok = (m) => {
  pass++;
  console.log('  PASS ' + m);
};
const bad = (m) => {
  fails.push(m);
  console.log('  FAIL ' + m);
};

console.log('[1] 英文页存在且有译文');
if (!fs.existsSync(path.join(ROOT, 'en/index.html'))) {
  bad('en/index.html 不存在（先跑 node scripts/build-en.js）');
  process.exit(1);
}
const zh = read('index.html');
const en = read('en/index.html');
ok(`en/index.html ${(en.length / 1024).toFixed(0)} KB`);

console.log('\n[2] 界面残留中文');
const noScript = (s) => s.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<script>[\s\S]*?<\/script>/g, '');
const vis = [...noScript(en).matchAll(/>([^<>]+)</g)]
  .map((m) => m[1].trim())
  .filter((t) => CJK.test(t) && t !== '中文');
vis.length === 0 ? ok('正文无残留中文（「中文」语言切换除外）') : bad('正文仍有中文：' + vis.slice(0, 5).join(' / '));

const lits = [...en.matchAll(/'([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g)].map((m) => m[1]);
lits.length === 0 ? ok('JS 字面量无残留中文') : bad('JS 字面量仍有中文：' + lits.slice(0, 5).join(' / '));

const attrCJK = [...noScript(en).matchAll(/\b(title|aria-label|placeholder|alt|content)="([^"]*[\u4e00-\u9fff][^"]*)"/g)].map((m) => m[2]);
attrCJK.length === 0 ? ok('属性值无残留中文') : bad('属性仍有中文：' + attrCJK.slice(0, 5).join(' / '));


// 全角标点最容易漏：它不在汉字区间里，gate 只数汉字会放过「，」这种孤立节点
const punct = [...noScript(en).matchAll(/>([\u3000-\u303f\uff00-\uffef]+)</g)].map((m) => m[1]);
punct.length === 0 ? ok('无孤立全角标点节点') : bad('仍有全角标点：' + punct.slice(0, 5).join('|'));
// 中英边界缺空格：闭合行内标签后直接接字母，读起来会粘成一词
const glue = [...noScript(en).matchAll(/<\/(b|strong|em|i|span|a|code)>([A-Za-z0-9¥])/g)].length;
glue === 0 ? ok('行内标签边界无粘字') : bad(`有 ${glue} 处标签后缺空格`);

console.log('\n[3] 结构与读数同构');
const sec = (s) => (s.match(/<section\b/g) || []).length;
sec(zh) === sec(en) ? ok(`section 数一致（${sec(zh)}）`) : bad(`section 数不一致：zh ${sec(zh)} / en ${sec(en)}`);
const ids = (s) => [...s.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]).sort().join(',');
ids(zh) === ids(en) ? ok('id 集合一致') : bad('id 集合不一致（en 与 zh 的锚点会对不上）');

// 只放「页面上直接写死的数」；A/C 预设的读数（64.9 / 52.3 / 2,004）由脚本算出，不在 HTML 里
const KEY = ['66.4', '56.5', '9.9', '1,236', '268', '0.62', '0.92', '173,727', '31,853', '668,160'];
const miss = KEY.filter((k) => !en.includes(k));
miss.length === 0 ? ok(`关键读数全部在场（${KEY.length} 个）`) : bad('英文页缺读数：' + miss.join('、'));

console.log('\n[4] 路径与互链');
// 相对链接只要在 en/ 下解析得到文件就算对（en/docs/ 是英文文档层，../docs/ 是中文技术文档）
const rel = [...new Set([...en.matchAll(/(?:href|src)="([^"#][^"]*)"/g)].map((m) => m[1]))]
  .filter((u) => !/^(https?:|data:|mailto:|tel:|javascript:|\/\/|\/)/.test(u));
const deadRel = rel.filter((u) => {
  const t = path.posix.normalize(path.posix.join('en', u.split('#')[0].split('?')[0]));
  return !fs.existsSync(path.join(ROOT, t)) && !fs.existsSync(path.join(ROOT, t, 'index.html'));
});
deadRel.length === 0 ? ok(`en/ 下相对链接 ${rel.length} 条全部可解析`) : bad('en/ 断链：' + deadRel.slice(0, 5).join('、'));
!(BASE_PATH && noScript(en).includes('"/' + BASE_PATH.slice(1) + '/')) ? ok('无部署前缀绝对资源路径') : bad('仍有部署前缀绝对路径，根部署会断');
/<html lang="en">/.test(en) ? ok('en 页 lang="en"') : bad('en 页 lang 不是 en');
/hreflang="zh-CN"/.test(en) && /hreflang="en"/.test(en) ? ok('en 页有 zh-CN / en 互链') : bad('en 页缺 hreflang 互链');
/hreflang="en"/.test(zh) && /hreflang="x-default"/.test(zh) ? ok('zh 页有 en / x-default 互链') : bad('zh 页缺 hreflang');
en.includes('canonical" href="' + ORIGIN + '/en/') ? ok('en 页 canonical 指向 /en/') : bad('en 页 canonical 不是 /en/');
/href="en\/"/.test(zh) ? ok('中文页有 EN 切换入口') : bad('中文页缺 EN 入口');
/href="\.\.\/" hreflang="zh-CN"/.test(en) ? ok('英文页有中文切换入口') : bad('英文页缺中文入口');

console.log('\n[5] 可重建（防止手改英文页）');
try {
  execFileSync(process.execPath, [path.join(__dirname, 'build-en.js'), '--check'], { stdio: 'pipe' });
  ok('build-en --check 通过');
} catch (e) {
  bad('build-en --check 失败：' + String(e.stderr || e.message).split('\n')[0]);
}


console.log('\n[6] 英文文档层（hub / 隐私 / PWA 清单）');
const exists = (q) => fs.existsSync(path.join(ROOT, q));
['en/docs/index.html', 'en/docs/privacy.html', 'en/manifest.webmanifest'].forEach((f) =>
  exists(f) ? ok('存在 ' + f) : bad('缺失 ' + f)
);
if (exists('en/docs/privacy.html')) {
  const pv = read('en/docs/privacy.html');
  const zhPv = read('docs/privacy.html');
  /<html lang="en">/.test(pv) ? ok('隐私页 lang="en"') : bad('隐私页 lang 不是 en');
  pv.includes('canonical" href="' + ORIGIN + '/en/docs/privacy.html')
    ? ok('隐私页 canonical 指向 /en/docs/') : bad('隐私页 canonical 不对');
  /hreflang="zh-CN"/.test(pv) && /hreflang="en"/.test(pv) ? ok('隐私页 hreflang 成对') : bad('隐私页缺 hreflang');
  const h2 = (pv.match(/<h2>/g) || []).length;
  const zhH2 = (zhPv.match(/<h2>/g) || []).length;
  h2 === zhH2 ? ok(`隐私条款数一致（${h2} 条）`) : bad(`隐私条款数不一致：zh ${zhH2} / en ${h2}`);
  const claims = ['not a medical device', 'localStorage', 'github.com/jinghua65/orcs/issues', '2026-12-07'];
  const missC = claims.filter((c) => !pv.includes(c));
  missC.length === 0 ? ok('隐私页关键承诺齐全') : bad('隐私页缺：' + missC.join('、'));
  const visPv = [...noScript(pv).matchAll(/>([^<>]+)</g)].map((m) => m[1].trim()).filter((t) => CJK.test(t) && t !== '中文');
  visPv.length === 0 ? ok('隐私页无残留中文') : bad('隐私页仍有中文：' + visPv.slice(0, 3).join(' / '));
}
if (exists('en/docs/index.html')) {
  const hub = read('en/docs/index.html');
  const visHub = [...noScript(hub).matchAll(/>([^<>]+)</g)].map((m) => m[1].trim()).filter((t) => CJK.test(t) && t !== '中文');
  visHub.length === 0 ? ok('文档索引无残留中文') : bad('文档索引仍有中文：' + visHub.slice(0, 3).join(' / '));
  const links = [...new Set([...hub.matchAll(/href="\.\.\/\.\.\/(docs\/[^"#]+)"/g)].map((m) => m[1]))];
  const dead = links.filter((u) => !exists(u) && !exists(u.replace(/\/$/, '/index.html')));
  dead.length === 0 ? ok(`文档索引 ${links.length} 条中文文档链接全部可解析`) : bad('文档索引断链：' + dead.join('、'));
  links.length >= 8 ? ok('英文索引覆盖 8 份以上中文文档') : bad('英文索引文档数偏少：' + links.length);
}
if (exists('en/manifest.webmanifest')) {
  try {
    const mf = JSON.parse(read('en/manifest.webmanifest'));
    mf.lang === 'en' ? ok('英文清单 lang="en"') : bad('英文清单 lang 不是 en');
    /ORCS/.test(mf.name || '') && /Simulator/.test(mf.name || '') ? ok('英文清单名称已本地化') : bad('英文清单名称未本地化');
    const badIcons = (mf.icons || []).filter((i) => !exists(path.posix.join('en', i.src)));
    badIcons.length === 0 ? ok('英文清单图标路径可解析') : bad('英文清单图标缺失：' + badIcons.map((i) => i.src).join('、'));
  } catch (e) {
    bad('英文清单不是合法 JSON');
  }
}
/rel="manifest" href="manifest\.webmanifest"/.test(en) ? ok('英文页指向自己的 PWA 清单') : bad('英文页未指向 en/manifest.webmanifest');
/href="docs\/index\.html"/.test(en) ? ok('英文页文档入口指向英文索引') : bad('英文页文档入口未指向 en/docs/');
const zhDocsLinks = [...en.matchAll(/href="\.\.\/docs\/[a-z0-9-]+\.html"/g)].length;
const tagged = [...en.matchAll(/href="\.\.\/docs\/[a-z0-9-]+\.html" hreflang="zh-CN"/g)].length;
zhDocsLinks > 0 && zhDocsLinks === tagged ? ok(`中文技术文档链接已标注语言（${tagged} 条）`) : bad(`中文文档链接标注不全：${tagged}/${zhDocsLinks}`);
if (exists('en/docs/listing-copy.html')) {
  const lc = read('en/docs/listing-copy.html');
  /<html lang="en">/.test(lc) ? ok('英文上架文案页 lang="en"') : bad('英文上架文案页 lang 不对');
  lc.includes('canonical" href="' + ORIGIN + '/en/docs/listing-copy.html')
    ? ok('英文上架文案页 canonical 正确') : bad('英文上架文案页 canonical 不对');
  const visLc = [...noScript(lc).matchAll(/>([^<>]+)</g)].map((m) => m[1].trim()).filter((t) => CJK.test(t) && t !== '中文');
  visLc.length === 0 ? ok('英文上架文案页无残留中文') : bad('英文上架文案页仍有中文：' + visLc.slice(0, 3).join(' / '));
  /href="listing-copy\.html"/.test(read('en/docs/index.html')) ? ok('索引已链接英文上架文案') : bad('索引未链接英文上架文案');
} else {
  bad('缺失 en/docs/listing-copy.html');
}

/'en\/docs\/privacy\.html'/.test(read('sw.js')) ? ok('离线缓存含英文文档层') : bad('sw.js 未缓存英文文档层');


// 属性值里混入直双引号会把 content="..." 从中间截断，页面不会报错，
// 只会在分享预览里露出一截。这类事故只能靠构建前静态拦下。
(() => {
  const rows = read('docs/i18n/attrs.txt').split('\n').filter((l) => l.trim());
  const risk = rows.filter((l) => {
    const body = l.split('\t').slice(1).join('\t');
    if (body.includes('"') && body.replace(/\\"/g, '').includes('"')) return true;
    return false;
  });
  risk.length === 0
    ? ok('属性译文无双引号截断风险')
    : bad('属性译文含直双引号，会截断 content：' + risk.map((l) => l.split('\t')[0]).join(','));
})();

console.log(`\n================ 英文版校验 ================\nPASS ${pass} · FAIL ${fails.length}`);
if (fails.length) {
  console.log('FAIL:\n - ' + fails.join('\n - '));
  process.exit(1);
}
console.log('英文版校验通过。');
