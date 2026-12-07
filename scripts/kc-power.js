#!/usr/bin/env node
/**
 * kc-power.js · k_c 标定需要多少例
 *
 * 背景：k_c（多系统协同系数）在模型里一直是「未标定 / D 级」。要把它变成可引用的估计，
 * 需要的不是更多说法，而是三个可核对的数：样本量、区间半宽、异质性上限。
 *
 * 口径（全部写在 docs/kc-calibration.html 里）：
 *   每例观测 k_i = 实测回补 / 可加预测回补；取 y_i = ln k_i，避免比值分布的偏斜。
 *   固定效应：SE = σ/√N。随机效应（K 中心，中心间 SD 为 τ）：SE² = σ²/(K·n) + τ²/K。
 *   目标：k_c 的 95% 区间半宽 ≤ h（以 k_c 为单位），换算到对数尺度 h_log = h / k_c。
 *
 * 用法：
 *   node scripts/kc-power.js              # 打印表并写 docs/data/kc-power.csv
 *   node scripts/kc-power.js --check      # 只比对 CSV
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'docs/data/kc-power.csv');

const Z = 1.959964;
const KC = 1.18;                      // 当前示例参数下的协同名义值，用于把半宽换算到对数尺度
const SIGMAS = [0.10, 0.15, 0.20, 0.25, 0.30];
const HALVES = [0.03, 0.05, 0.08];
const TAUS = [0, 0.05, 0.10];         // 中心间 SD（对数尺度）
const CENTERS = [1, 3, 5];

const hLog = (h) => h / KC;

/** 固定效应：总例数 */
function nFixed(sigma, half) {
  return Math.ceil(Math.pow((Z * sigma) / hLog(half), 2));
}

/** 随机效应：给定中心数 K，每中心需要的例数 n 与总例数 N */
function nRandom(sigma, tau, half, K) {
  const h2 = Math.pow(hLog(half), 2);
  const share = h2 - Math.pow(tau, 2) / K;
  if (share <= 0) return null; // τ 已经吃掉整个预算：加例数也救不回来
  const n = Math.ceil(Math.pow(sigma, 2) / (K * share));
  return { n, N: n * K };
}

/** 证据阶梯：把「有多少例 + 多低异质性」判成等级 */
function grade(N, I2, centers) {
  if (!N || N <= 0) return { g: 'D', why: '无实测队列，k_c 为假设值' };
  if (N < 30) return { g: 'D', why: '例数 <30，区间宽于 ±0.08，只能当方向参考' };
  if (I2 > 50) return { g: 'D', why: 'I²>50%，合并值不可回写（需先解释异质性）' };
  if (N < 60) return { g: 'C−', why: '30–59 例且 I²≤50%，可作单队列量级' };
  if (centers < 2) return { g: 'C', why: '≥60 例、单中心、I²≤50%：单队列级' };
  if (I2 <= 25 && centers >= 3 && N >= 150) return { g: 'B', why: '≥150 例、≥3 中心、I²≤25%：多中心级' };
  return { g: 'C+', why: '多中心但例数或异质性未达 B 门槛' };
}

const rows = [['尺度', '参数', '取值', '目标半宽', '中心数', '每中心例数', '总例数', '说明']];
SIGMAS.forEach((s) => {
  HALVES.forEach((h) => {
    const N = nFixed(s, h);
    rows.push(['固定效应', '每例 ln k 的 SD σ', s.toFixed(2), '±' + h.toFixed(2), '1', String(N), String(N), '单中心、无中心间变异']);
  });
});
TAUS.forEach((t) => {
  CENTERS.forEach((K) => {
    HALVES.forEach((h) => {
      const r = nRandom(0.20, t, h, K);
      if (!r) {
        rows.push(['随机效应', 'τ（中心间 SD）', t.toFixed(2), '±' + h.toFixed(2), String(K), '—', '—', 'τ²/K 已超过目标精度，加例数无效']);
      } else {
        rows.push(['随机效应', 'τ（中心间 SD）', t.toFixed(2), '±' + h.toFixed(2), String(K), String(r.n), String(r.N), 'σ=0.20，按随机效应分配']);
      }
    });
  });
});

const csv = rows.map((r) => r.join(',')).join('\n') + '\n';

if (process.argv.includes('--check')) {
  const prev = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (prev !== csv) {
    console.error('kc-power.csv 与脚本输出不一致，请重跑 node scripts/kc-power.js');
    process.exit(1);
  }
  console.log('kc-power.csv 一致（' + (rows.length - 1) + ' 行）。');
} else {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, csv);
  console.log('已写出 ' + (rows.length - 1) + ' 行 → docs/data/kc-power.csv');
}

if (!process.argv.includes('--check')) {
  console.log('\n固定效应：每例 ln k 的 σ × 目标半宽 → 总例数');
  console.log('  σ\\h    ' + HALVES.map((h) => '±' + h.toFixed(2).padEnd(6)).join(' '));
  SIGMAS.forEach((s) => {
    console.log('  ' + s.toFixed(2) + '   ' + HALVES.map((h) => String(nFixed(s, h)).padEnd(8)).join(' '));
  });
  console.log('\n随机效应：σ=0.20，τ × 中心数 × 半宽 → 总例数');
  TAUS.forEach((t) => {
    CENTERS.forEach((K) => {
      const cells = HALVES.map((h) => {
        const r = nRandom(0.20, t, h, K);
        return (r ? String(r.N) : '不可达').padEnd(8);
      });
      console.log('  τ=' + t.toFixed(2) + ' K=' + K + '  ' + cells.join(' '));
    });
  });
  console.log('\n证据阶梯判词示例：');
  [[0, 77.3, 1], [45, 40, 1], [72, 38, 2], [180, 18, 3]].forEach(([N, I2, K]) => {
    const g = grade(N, I2, K);
    console.log('  N=' + N + ' I²=' + I2 + '% K=' + K + ' → ' + g.g + '（' + g.why + '）');
  });
}
