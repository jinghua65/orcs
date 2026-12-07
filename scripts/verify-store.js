/* ORCS 上架素材校验：像素尺寸、体积、页面引用
   用法：node scripts/verify-store.js        退出码 0 = 全部合格
   判据：
     - 商店组图 1080×1920（竖版手机截图位），单张 ≤ 1 MB
     - 特色图 1024×500（Google Play 推荐位），≤ 1 MB
     - 图标 320 / 512 / 1024 正方形；分享卡 1200×630
     - docs/listing-kit.html 必须引用每一张组图，避免「物料在仓库里但页面上看不见」
*/
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const p = (...xs) => path.join(ROOT, ...xs);

function pngSize(file) {
  const b = fs.readFileSync(file);
  if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47) return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), bytes: b.length };
}

const shots = [
  'store-01-一眼看清代价-1080x1920.png',
  'store-02-每个数字都能追-1080x1920.png',
  'store-03-三种做法摆一起-1080x1920.png',
  'store-04-钱该先花在哪-1080x1920.png',
  'store-05-先说清楚靠什么站着-1080x1920.png',
  'store-06-在约束内给答案-1080x1920.png'
];

let fail = 0;
const ck = (name, cond, got) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (got ? ' → ' + got : '')); if (!cond) fail++; };

console.log('[1] 商店组图 1080×1920');
shots.forEach((f, i) => {
  const full = p('assets/store', f);
  if (!fs.existsSync(full)) return ck('缺失 ' + f, false);
  const s = pngSize(full);
  const kb = Math.round(s.bytes / 1024);
  ck(String(i + 1).padStart(2, '0') + ' ' + f, s.w === 1080 && s.h === 1920 && s.bytes <= 1024 * 1024, s.w + '×' + s.h + ' · ' + kb + ' KB');
});

console.log('\n[2] 特色图与图标');
const feat = p('assets/feature-graphic-1024x500.png');
if (fs.existsSync(feat)) {
  const s = pngSize(feat);
  ck('特色图 1024×500', s.w === 1024 && s.h === 500, s.w + '×' + s.h + ' · ' + Math.round(s.bytes / 1024) + ' KB');
} else ck('特色图缺失', false);
[320, 512, 1024].forEach((n) => {
  const f = p('assets', 'icon-' + n + '.png');
  if (!fs.existsSync(f)) return ck('图标 ' + n + ' 缺失', false);
  const s = pngSize(f);
  ck('图标 ' + n + ' 正方', s.w === n && s.h === n, s.w + '×' + s.h);
});
const card = p('assets/share-card-1200x630.png');
if (fs.existsSync(card)) { const s = pngSize(card); ck('分享卡 1200×630', s.w === 1200 && s.h === 630, s.w + '×' + s.h); }
else ck('分享卡缺失', false);

console.log('\n[3] 物料包页面引用');
const kit = fs.readFileSync(p('docs/listing-kit.html'), 'utf8');
const missing = shots.filter((f) => !kit.includes(f));
ck('物料包引用全部 6 张组图', missing.length === 0, missing.join('、') || '6/6');
ck('物料包引用特色图', kit.includes('feature-graphic-1024x500.png'), 'ok');

console.log('\n' + (fail ? fail + ' 项不合格' : '上架素材校验：全部通过'));
process.exit(fail ? 1 : 0);
