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
!/href="docs\//.test(en) ? ok('en/ 下无 docs/ 相对路径（应为 ../docs/）') : bad('en/index.html 仍有 href="docs/，在 /en/ 下会 404');
!/"\/orcs\//.test(noScript(en)) ? ok('无 /orcs/ 绝对资源路径') : bad('仍有 /orcs/ 绝对路径，Vercel 根部署会断');
/<html lang="en">/.test(en) ? ok('en 页 lang="en"') : bad('en 页 lang 不是 en');
/hreflang="zh-CN"/.test(en) && /hreflang="en"/.test(en) ? ok('en 页有 zh-CN / en 互链') : bad('en 页缺 hreflang 互链');
/hreflang="en"/.test(zh) && /hreflang="x-default"/.test(zh) ? ok('zh 页有 en / x-default 互链') : bad('zh 页缺 hreflang');
/canonical" href="https:\/\/jinghua65\.github\.io\/orcs\/en\/"/.test(en) ? ok('en 页 canonical 指向 /en/') : bad('en 页 canonical 不是 /en/');
/href="en\/"/.test(zh) ? ok('中文页有 EN 切换入口') : bad('中文页缺 EN 入口');
/href="\.\.\/" hreflang="zh-CN"/.test(en) ? ok('英文页有中文切换入口') : bad('英文页缺中文入口');

console.log('\n[5] 可重建（防止手改英文页）');
try {
  execFileSync(process.execPath, [path.join(__dirname, 'build-en.js'), '--check'], { stdio: 'pipe' });
  ok('build-en --check 通过');
} catch (e) {
  bad('build-en --check 失败：' + String(e.stderr || e.message).split('\n')[0]);
}

console.log(`\n================ 英文版校验 ================\nPASS ${pass} · FAIL ${fails.length}`);
if (fails.length) {
  console.log('FAIL:\n - ' + fails.join('\n - '));
  process.exit(1);
}
console.log('英文版校验通过。');
