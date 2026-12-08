#!/usr/bin/env node
/**
 * build-en.js —— 从 index.html 生成英文版 en/index.html
 *
 * 设计取舍：不做「运行时切换」，而是构建期生成一份独立英文页。
 *  1) 静态、可缓存、可被搜索引擎抓取（hreflang 对），无闪白；
 *  2) 英文页与中文页同源同构，模型、数字、DOM id 完全一致，差异只在文字；
 *  3) 任何一处漏译，verify-i18n.js 都会数出剩余汉字，不会静默上线。
 *
 * 关键约束：只做「整段替换」，不做子串替换。
 *   文本节点按 trimming 后全等匹配，属性值全等匹配，JS 单引号字面量全等匹配。
 *   原因：中文里「按」「条」「年」这类单字到处出现，子串替换会把 JS 与 CSS 拆碎
 *   （首版就出现过「当前Measured as未干预」这种句子）。
 *
 * 词条按「序号 + 制表符 + 译文」存放（docs/i18n/*.txt），序号对应按出现顺序抽出的条目，
 * 避免手写键名产生错别字。
 *
 * 用法：
 *   node scripts/build-en.js            生成 en/index.html
 *   node scripts/build-en.js --check    只比对，不写入（CI 用，不一致即失败）
 */
const fs = require('fs');
const path = require('path');
const { ORIGIN, BASE_PATH } = require('./site-config');

const ROOT = path.join(__dirname, '..');
const I18N = path.join(ROOT, 'docs', 'i18n');
const read = (p) => fs.readFileSync(p, 'utf8');
const CJK = /[\u4e00-\u9fff]/;

const SCRIPT_RE = /<script>[\s\S]*?<\/script>/g;
const STYLE_RE = /<style>[\s\S]*?<\/style>/g;

function loadEntries(file, expected) {
  const txt = read(path.join(I18N, file));
  const map = new Map();
  for (const line of txt.split('\n')) {
    if (!line.trim()) continue;
    const [n, ...rest] = line.split('\t');
    const idx = Number(n);
    if (!Number.isInteger(idx)) throw new Error(`${file}: 行首不是序号 → ${line.slice(0, 40)}`);
    map.set(idx, rest.join('\t'));
  }
  for (let i = 1; i <= expected; i++) if (!map.has(i)) throw new Error(`${file}: 缺第 ${i} 条`);
  return map;
}

/** 按与初稿相同的规则，从源文件顺序抽取三类条目 */
function extract(html) {
  const noStyle = html.replace(STYLE_RE, '');
  const noScript = noStyle.replace(SCRIPT_RE, '');
  const text = [];
  const seen = new Set();
  for (const m of noScript.matchAll(/>([^<>]+)</g)) {
    const t = m[1].trim();
    if (!CJK.test(t) || seen.has(t)) continue;
    seen.add(t);
    text.push(t);
  }
  const js = [];
  const seenJs = new Set();
  for (const m of noStyle.matchAll(/'([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g)) {
    if (seenJs.has(m[1])) continue;
    seenJs.add(m[1]);
    js.push(m[1]);
  }
  const attrs = [];
  const seenAttr = new Set();
  for (const m of noScript.matchAll(/\b(title|aria-label|placeholder|alt|content)="([^"]*[\u4e00-\u9fff][^"]*)"/g)) {
    if (seenAttr.has(m[2])) continue;
    seenAttr.add(m[2]);
    attrs.push(m[2]);
  }
  return { text, js, attrs };
}


/** 运行时拼出来的句子只能在这里收口：标点前后空格、单位前空格 */
function tidyEN(s) {
  return s
    .replace(/[ \u00a0]+([,.;:)\]])/g, '$1')
    .replace(/([,;:])(?=[A-Za-z])/g, '$1 ')
    .replace(/([0-9A-Za-z)])(<small>|<b>|<span)/g, '$1 $2')
    .replace(/([,;:])(<small>|<b>|<span)/g, '$1 $2')
    .replace(/([A-Za-z]\.)(<small>|<b>|<span)/g, '$1 $2')
    .replace(/ {2,}/g, ' ');
}

function build() {
  const src = read(path.join(ROOT, 'index.html'));
  const { text, js, attrs } = extract(src);

  const tText = loadEntries('text.txt', text.length);
  const tJs = loadEntries('js.txt', js.length);
  const tAttr = loadEntries('attrs.txt', attrs.length);

  const textMap = new Map();
  text.forEach((s, i) => textMap.set(s, tidyEN(tText.get(i + 1))));
  const jsMap = new Map();
  js.forEach((s, i) => jsMap.set(s, tidyEN(tJs.get(i + 1))));
  const attrMap = new Map();
  attrs.forEach((s, i) => attrMap.set(s, tAttr.get(i + 1)));

  // 样式表整块保护起来：下面的空格与标点收口是给正文/脚本用的，
  // 一旦作用到 CSS 上，`.kpi .k` 会被压成 `.kpi.k`，整站样式就废了。
  // 分享卡要跟着语言走：英文页挂中文卡，转发出去就是一张看不懂的图
  const shareCard = src.replace(/assets\/share-card-1200x630\.png/g, 'assets/share-card-en-1200x630.png');

  const styles = [];
  let out = shareCard.replace(/<style>[\s\S]*?<\/style>/g, (m) => {
    styles.push(m);
    return `<!--ORCS_STYLE_${styles.length - 1}-->`;
  });

  // 1) 文本节点：保留原有前后空白
  out = out.replace(/(>)([^<>]+)(<)/g, (all, a, body, b) => {
    const key = body.trim();
    if (!textMap.has(key)) return all;
    const lead = body.match(/^\s*/)[0];
    const tail = body.match(/\s*$/)[0];
    return a + lead + textMap.get(key) + tail + b;
  });

  // 2) 属性值：全等匹配
  out = out.replace(/\b(title|aria-label|placeholder|alt|content)="([^"]*)"/g, (all, name, val) =>
    attrMap.has(val) ? `${name}="${attrMap.get(val)}"` : all
  );

  // 3) JS 单引号字面量：全等匹配；译文里的单引号需转义，否则会截断字符串
  out = out.replace(/'([^'\n]*)'/g, (all, body) => {
    if (!jsMap.has(body)) return all;
    return "'" + jsMap.get(body).replace(/'/g, "\\'") + "'";
  });

  // ---- 中英混排收拾 ----
  // 原文把句子拆在多个行内标签里（"一次性<b>手术</b>，"），译成英文后标点与空格会错位：
  // 全角标点变成孤立的文本节点，中英边界少一个空格。这里统一收一遍。
  const PUNCT = { '，': ', ', '。': '. ', '、': ', ', '；': '; ', '：': ': ', '（': ' (', '）': ') ', '　': ' ' };
  const PUNCT_RE = /[\u3000-\u303f\uff00-\uffef]/;
  out = out.replace(/>([^<>]+)</g, (all, body) => {
    if (!/^[\s\u3000-\u303f\uff00-\uffef]*$/.test(body) || !PUNCT_RE.test(body)) return all;
    const t = body.replace(PUNCT_RE, (c) => PUNCT[c] || '').replace(/\s+/g, ' ');
    // 标点后已带空格，避免与原有空白叠加
    return '>' + (t.startsWith(' ') ? '' : '') + t + '<';
  });
  const INLINE = 'b|strong|em|i|span|a|code|sub|sup';
  out = out.replace(new RegExp(`</(?:${INLINE})>(?=[A-Za-z0-9¥(])`, 'g'), (m) => m + ' ');
  out = out.replace(new RegExp(`([A-Za-z0-9%)])(<(?:${INLINE})\\b)`, 'g'), '$1 $2');
  // 逗号/句号/分号要紧贴行内标签时，英文也留一个空格（"payer, <b>not ..."）
  out = out.replace(new RegExp(`([,;:])(<(?:${INLINE})\\b)`, 'g'), '$1 $2');
  // 句号后紧跟行内标签：只在「字母 + 句号」时补空格，避开 3.6 / e.g. 这类
  out = out.replace(new RegExp(`([.,;:])(<(?:${INLINE})\\b)`, 'g'), '$1 $2');
  // 收尾：多余空格、行首标点前的空格
  // 数字/字母后紧跟单位标签（<small> 装的是「年/级/万元」）→ 英文需要一个空格
  out = out.replace(/([0-9A-Za-z])<small>/g, '$1 <small>');
  out = out.replace(/ {2,}/g, ' ').replace(/[ \u00a0]+([,.;:)\]])/g, '$1').replace(/[\u00a0]/g, ' ');

  // 标题：英文句长与中文不同，去掉原稿的硬换行，交给 balance 折行
  out = out.replace(/<h1[\s\S]*?<\/h1>/, (h) =>
    h.replace(/<br\s*\/?>/g, ' ').replace(/<\/em>,\s*/, '</em> ').replace(/\s{2,}/g, ' ')
  );

  // ---- 语言与路径改写 ----
  out = out.replace('<html lang="zh-CN">', '<html lang="en">');
  out = out.replace('content="zh_CN"', 'content="en_US"');
  out = out.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${ORIGIN}/en/">`);
  out = out.replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${ORIGIN}/en/">`);
  out = out.replace(/<a class="lang"[^>]*>EN<\/a>/, '<a class="lang" href="../" hreflang="zh-CN" lang="zh-CN">中文</a>');
  // 英文页在子目录里，站点根绝对路径必须改回相对；否则换到根域名后 /assets 与
  // /manifest 会指向站点根而不是 en/，图标与 PWA 清单双双失效。
  out = out.split('"' + (BASE_PATH || '') + '/assets/').join('"../assets/');
  out = out.split('"' + (BASE_PATH || '') + '/manifest.webmanifest"').join('"../manifest.webmanifest"');
  out = out.replace(/href="docs\//g, 'href="../docs/');
  // 英文版有独立的文档入口与 PWA 清单：入口指到 en/docs/，其余中文技术文档显式标注语言
  out = out.replace(/href="\.\.\/docs\/index\.html"/g, 'href="docs/index.html"');
  out = out.replace(/href="\.\.\/docs\/([a-z0-9-]+)\.html"/g, 'href="../docs/$1.html" hreflang="zh-CN" lang="zh-CN"');
  out = out.replace(/href="\.\.\/manifest\.webmanifest"/g, 'href="manifest.webmanifest"');

  // 33 /100、1,236 / 10k 这类「数字 + 空格 + 斜杠」收成紧凑写法
  out = out.replace(/(\d) \/(?=\d)/g, '$1/');
  out = out.replace(/(\d)\/(\d)/g, '$1/$2');

  // JS 里那些「只有全角标点、没有汉字」的片段（'）；' '。'）不在词条里，
  // 整段替换抓不到，这里统一转一遍：全角标点在 JS 语法中本就非法，全局替换是安全的。
  const P2 = { '，': ', ', '。': '. ', '、': ', ', '；': '; ', '：': ': ', '（': ' (', '）': ')' };
  out = out.replace(/[，。、；：（）]/g, (c) => P2[c]).replace(/ \(/g, ' (').replace(/(\d) \/ (\d)/g, '$1/$2').replace(/ {2,}/g, ' ');

  // 数字与 / 之间被标签隔开时不要再留空格（33 /100 → 33/100）
  out = out.replace(/(\d) (<(?:span|small)\b[^>]*>)\//g, '$1$2/');

  // 还原样式表（正文处理完毕后才放回，避免被空格收口规则误伤）
  out = out.replace(/<!--ORCS_STYLE_(\d+)-->/g, (m, i) => styles[Number(i)]);

  // 英文排版：同字号下英文更宽，标题用 balance 折行而不是按中文字数定死字号
  if (!out.includes('en-typography')) {
    out = out.replace('</head>', `<style>/* EN typography */
.hero h1{text-wrap:balance;font-size:clamp(21px,calc((100vw - 36px)/18.6),38px);letter-spacing:0}
</style>
</head>`);
  }

  // 只用一次的单位说明：¥10k 容易被读成「万元」以外的量级
  const anchor = '<p class="lede">';
  if (out.includes(anchor) && !out.includes('units of ¥10,000')) {
    out = out.replace(anchor, '<p class="lede" style="font-size:12.5px;color:var(--ink-3);margin-top:-2px">Money is shown in units of ¥10,000 (¥10k); ages in years. All figures are illustrative.</p>\n      ' + anchor);
  }

  return { out, text, js, attrs };
}

const { out, text, js, attrs } = build();
const target = path.join(ROOT, 'en', 'index.html');
const check = process.argv.includes('--check');

if (check) {
  if (!fs.existsSync(target)) {
    console.error('FAIL en/index.html 不存在，先跑 node scripts/build-en.js');
    process.exit(1);
  }
  if (read(target) !== out) {
    console.error('FAIL en/index.html 与源文件＋词条不一致（有人手改了英文页，或源改了没重建）');
    process.exit(1);
  }
  console.log(`PASS en/index.html 与源一致（${text.length} 条正文 / ${js.length} 条脚本 / ${attrs.length} 条属性）`);
} else {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, out);
  const left = [...out.matchAll(/>([^<>]+)</g)]
    .map((m) => m[1].trim())
    .filter((t) => CJK.test(t) && t !== '中文');
  console.log(`写入 en/index.html · ${(out.length / 1024).toFixed(0)} KB`);
  console.log(`未译正文片段：${left.length}`);
  left.slice(0, 10).forEach((t) => console.log('  · ' + t.slice(0, 70)));
}
