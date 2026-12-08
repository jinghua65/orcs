#!/usr/bin/env node
/**
 * 换域名：一条命令把全站从 GitHub Pages 子路径迁到自有域名根路径。
 *
 *   node scripts/set-domain.js orcs.run            # 预演，只打印将要改什么
 *   node scripts/set-domain.js orcs.run --write    # 真的改
 *
 * 要处理的不止"换主机名"：
 *   1. origin 从 https://jinghua65.github.io/orcs 换成 https://<domain>
 *   2. 站内绝对路径 /orcs/x 要退回 /x —— 根域名下 /orcs/ 不存在，
 *      不改这一条，换完域名首页 shell 正常、样式与图表全 404。
 *   3. sitemap / canonical / hreflang / og:url / JSON-LD 一并跟随。
 *
 * 改完必须跑：verify-seo / verify-links / verify-site / build-en --check
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const arg = (process.argv[2] || '').trim();
const write = process.argv.includes('--write');

if (!arg) {
  console.error('用法：node scripts/set-domain.js <域名或完整 URL> [--write]');
  process.exit(1);
}

const host = arg.replace(/^https?:\/\//, '').replace(/\/+$/, '');
if (!/^[a-z0-9.-]+\.[a-z]{2,}(:[0-9]+)?$/i.test(host)) {
  console.error(`域名格式可疑：${host}`);
  process.exit(1);
}
const NEW_ORIGIN = 'https://' + host;
const OLD_ORIGIN = 'https://jinghua65.github.io/orcs';
const OLD_HOST = 'jinghua65.github.io/orcs';

const SKIP = new Set(['.git', 'node_modules', 'assets']); // assets 是二进制，不扫
const CONFIG = path.join(ROOT, 'site.json');
const TEXT = /\.(html|js|cff|md|txt|xml|yml|yaml|json|py|css)$/;

function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      if (!SKIP.has(f)) walk(p, out);
    } else if (TEXT.test(f)) out.push(p);
  }
  return out;
}

const files = walk(ROOT);
let changed = 0;
const detail = [];

for (const f of files) {
  const rel = path.relative(ROOT, f).split(path.sep).join('/');
  let s = fs.readFileSync(f, 'utf8');
  const before = s;

  // 1) 完整 origin
  s = s.split(OLD_ORIGIN).join(NEW_ORIGIN);
  // 2) 裸 host（CITATION.cff、README 徽章里出现过）
  s = s.split(OLD_HOST).join(host);
  // 3) 站内绝对子路径："/orcs/ 与 '/orcs/ 收成根
  s = s.split('"/orcs/').join('"/');
  s = s.split("'/orcs/").join("'/");
  // 4) 单独一条 href="/orcs/"
  s = s.split('"/orcs/"').join('"/"');
  s = s.split("'/orcs/'").join("'/");

  if (s !== before) {
    changed++;
    const n = (before.match(new RegExp(OLD_ORIGIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length
      + (before.match(/\//g) ? 0 : 0);
    detail.push(`${rel}  (${n} 处 origin)`);
    if (write) fs.writeFileSync(f, s);
  }
}

console.log(`目标 origin：${NEW_ORIGIN}`);
console.log(`命中文件：${changed} 个 / 扫描 ${files.length} 个`);
detail.slice(0, 30).forEach((d) => console.log('  ' + d));
if (detail.length > 30) console.log(`  …其余 ${detail.length - 30} 个`);

// site.json 是唯一真源：verify-seo / verify-site / build-en 都从这里取 origin
if (write) {
  const cfg = JSON.parse(fs.readFileSync(CONFIG, 'utf8'));
  cfg.origin = NEW_ORIGIN;
  cfg.basePath = '';            // 根域名：站内路径不再带前缀
  fs.writeFileSync(CONFIG, JSON.stringify(cfg, null, 2) + '\n');
  console.log('  site.json 已更新为 ' + NEW_ORIGIN + '（basePath 置空）');
}

if (!write) {
  console.log('\n[预演] 未写入。确认无误后加 --write。');
  console.log('提醒：CORE_PATHS 在 sw.js 里是相对路径，不用改；但对已装过离线缓存的读者，');
  console.log('     BUILD 必须同步变更，否则旧缓存会继续用旧 origin 的导航兜底。');
} else {
  console.log('\n已写入。下一步：');
  console.log('  node scripts/build-en.js');
  console.log('  node scripts/verify-seo.js && node scripts/verify-links.js && node scripts/verify-site.js');
}
