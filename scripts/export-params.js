#!/usr/bin/env node
/**
 * export-params.js · 从产品页内核导出「可替换参数清单」
 *
 * 为什么要有这个脚本：参数表如果手抄，就一定会有抄错和漂移的一天。
 * 这里直接从 index.html 抽取 ORGANS / MODS / 四个全局常量，导出 CSV，
 * CI 再跑 --check 比对，保证「页面里跑的」和「文档里写的」是同一组数。
 *
 * 用法：
 *   node scripts/export-params.js          # 写出 docs/data/model-parameters.csv
 *   node scripts/export-params.js --check  # 只比对，漂移则退出码 1
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const OUT = path.join(ROOT, 'docs/data/model-parameters.csv');

const html = fs.readFileSync(SRC, 'utf8');
const start = html.lastIndexOf('var CA =');
const end = html.indexOf('/* ---------- DOM ---------- */');
if (start < 0 || end < 0) {
  console.error('未找到模型内核（var CA = … / DOM 分界）');
  process.exit(1);
}
const core = html.slice(start, end);
const mod = { exports: {} };
// 内核是纯声明 + 函数，不含 DOM 依赖；只取数据部分
const dataOnly = core.split('function byOrg')[0];
new Function('module', dataOnly + '\nmodule.exports = { CA: CA, K: K, DREF: DREF, EPI: EPI, ORGANS: ORGANS, MODS: MODS };')(mod);
const { CA, K, DREF, EPI, ORGANS, MODS } = mod.exports;

// 证据等级口径：沿用页面既有的 evL（A 注册/指南 · B 多中心 · C 单队列或文献量级 · D 工程判断/示例估值）
const rows = [];
const push = (group, metric, key, value, unit, basis, grade) =>
  rows.push([group, metric, key, value, unit, basis, grade]);

ORGANS.forEach((o) => {
  push('器官', '权重 w', o.name, o.w.toFixed(2), '份额', '12 系统合计 1.00，按功能权重分配', 'D');
  push('器官', '储备 F', o.name, String(o.F), '% 预计值', '示例个体功能储备估值', 'C');
  push('器官', '年衰减 rate', o.name, o.rate.toFixed(1), '%/年', '同龄人群衰减量级', 'C');
  push('器官', '优先级 pri', o.name, String(o.pri), '指数', '按缺口×可逆性排序的工程赋值', 'D');
});
MODS.forEach((m) => {
  push('路径', '恢复率 rec', m.name, m.rec.toFixed(2), '比例', '该路径下功能恢复的示例上限', m.evL);
  push('路径', '免疫负荷 imm', m.name, String(m.imm), '/100', '按免疫抑制强度分级赋值', m.evL);
  push('路径', '可及性 avail', m.name, String(m.avail), '/100', '按辖区技术可及与技术成熟度赋值', m.evL);
  push('路径', '单次成本 cost', m.name, String(m.cost), '万元', '示例价格区间中位，非报价', 'C');
  push('路径', '年维持 maint', m.name, String(m.maint), '万元/年', '随访与药物维持的示例值', 'C');
  push('路径', '耐久 dur', m.name, String(m.dur), '年', '器械/移植物寿命的文献量级', m.evL);
  push('路径', '并发症 comp', m.name, String(m.comp), '万元', '并发症期望成本的示例值', 'D');
});
push('全局', '实际年龄 CA', '示例个体', String(CA), '岁', '占位值，使用者应替换为自己', 'D');
push('全局', '换算斜率 K', '亏欠→年', String(K), '年/单位亏欠', '把加权亏欠折算为年数的比例常数', 'C');
push('全局', '参考亏欠 D_REF', '基线', DREF.toFixed(2), '当量', '同龄参考人群的加权亏欠基线', 'D');
push('全局', '重编程增益 EPI', 'M6 独立项', EPI.toFixed(1), '年', '部分重编程的独立增益假设', 'D');

const header = ['组', '参数', '对象', '取值', '单位', '量级依据', '证据等级'];
const csv = [header, ...rows].map((r) => r.map((c) => (/[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c)).join(',')).join('\n') + '\n';

if (process.argv.includes('--check')) {
  const prev = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (prev !== csv) {
    console.error('参数清单与内核不一致：页面改了常量但 CSV 没重新导出。');
    console.error('修复：node scripts/export-params.js 后再提交。');
    process.exit(1);
  }
  console.log('参数清单与内核一致（' + rows.length + ' 行）。');
} else {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, csv);
  console.log('已导出 ' + rows.length + ' 行 → docs/data/model-parameters.csv');
}
