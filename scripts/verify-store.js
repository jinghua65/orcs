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


console.log('\n[4] 英文上架文案（listing-copy.en）');
const enMd = p('docs/listing-copy.en.md');
const enHtml = p('en/docs/listing-copy.html');
ck('英文文案 md 存在', fs.existsSync(enMd), 'docs/listing-copy.en.md');
ck('英文文案 html 存在', fs.existsSync(enHtml), 'en/docs/listing-copy.html');
if (fs.existsSync(enMd)) {
  const md = fs.readFileSync(enMd, 'utf8');
  const sec = (prefix) => {
    const m = md.match(new RegExp('^### ' + prefix + '[^\\n]*\\n\\n([^\\n]+)', 'm'));
    return m ? m[1].trim() : '';
  };
  const limits = [['Subtitle', 30], ['Short description', 80], ['Promotional text', 170], ['Keywords', 100]];
  limits.forEach(([name, lim]) => {
    const v = sec(name);
    ck(name + ' 在 ' + lim + ' 字符内', !!v && v.length <= lim, v ? v.length + ' 字符' : '未找到');
  });
  ck('长描述 ≤ 4000 字符', (md.match(/### Full description[\s\S]*?### Keywords/) || [''])[0].length <= 4000, 'ok');
  ['not a medical device', 'checkable', 'replaceable', 'threshold'].forEach((k) =>
    ck('含必要表述「' + k + '」', md.toLowerCase().includes(k))
  );
  // 第 6 节本身就是「禁用词 → 该写什么」的对照表，扫描前先切掉，否则永远自证有罪
  const body = md.split('## 6. Compliance word list')[0].toLowerCase();
  ['reverse ageing', 'rejuvenate', 'extend lifespan', 'clinically proven', 'cure', 'efficacy'].forEach((w) =>
    ck('正文无禁用词 ' + w, !body.includes(w))
  );
  ['56.5', '9.9', '1,236', '33', 'grade D'].forEach((n) => ck('读数与产品一致 ' + n, md.includes(n)));
}
if (fs.existsSync(enHtml)) {
  const h = fs.readFileSync(enHtml, 'utf8');
  ck('英文文案页 lang="en"', /<html lang="en">/.test(h));
  ck('英文文案页声明非医疗器械', /not a medical device/i.test(h));
}

console.log('\n[英文组图 1080×1920]');
const enDir = p('assets/store/en');
if (!fs.existsSync(enDir)) {
  ck('缺失 assets/store/en/', false);
} else {
  const files = fs.readdirSync(enDir).filter((f) => f.endsWith('.png')).sort();
  ck('英文组图恰为 6 张', files.length === 6, files.length + ' 张');
  [1, 2, 3, 4, 5, 6].forEach((n) => {
    const f = files.find((x) => x.startsWith('store-0' + n + '-'));
    if (!f) return ck('缺失英文组图 0' + n, false);
    const s = pngSize(path.join(enDir, f));
    ck('EN 0' + n + ' ' + f.replace(/^store-\d+-/, ''), s && s.w === 1080 && s.h === 1920 && s.bytes <= 1024 * 1024, s ? s.w + '×' + s.h + ' · ' + Math.round(s.bytes / 1024) + ' KB' : 'not png');
  });
  const noCJK = files.every((f) => !/[\u4e00-\u9fff]/.test(f));
  ck('英文组图文件名无中文', noCJK);
}
ck('英文组图可复现（tools/store/shoot-en.py）', fs.existsSync(p('tools/store/shoot-en.py')));
if (fs.existsSync(enMd)) {
  ck('英文文案指向 assets/store/en', fs.readFileSync(enMd, 'utf8').includes('assets/store/en/'));
}

console.log('\n[物料页文件名与实物一致]');
(function () {
  const fs2 = fs;
  const pages = ['docs/listing-kit.html', 'docs/listing-copy.html', 'en/docs/listing-copy.html'];
  const missing = [];
  pages.forEach((f) => {
    if (!fs2.existsSync(p(f))) return;
    const html = fs2.readFileSync(p(f), 'utf8');
    const names = new Set();
    (html.match(/商店组图-(\d{2})-([^<"\s]+)/g) || []).forEach((m) => {
      const mm = m.match(/商店组图-(\d{2})-([^<"\s]+)/);
      let nm = mm[2].replace(/\.png$/, '').replace(/-1080x1920$/, '');
      names.add('store-' + mm[1] + '-' + nm + '-1080x1920.png');
    });
    names.forEach((n) => { if (!fs2.existsSync(p('assets/store', n))) missing.push(f + ' → ' + n); });
  });
  ck('物料页提到的组图都真实存在', missing.length === 0, missing.slice(0, 3).join(' / ') || 'ok');
})();

console.log('\n' + (fail ? fail + ' 项不合格' : '上架素材校验：全部通过'));
process.exit(fail ? 1 : 0);
