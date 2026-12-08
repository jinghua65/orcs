/** 站点 origin / 子路径的唯一来源。换域名只改 site.json，不要改脚本。 */
const fs = require('fs');
const path = require('path');
const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site.json'), 'utf8'));

const ORIGIN = String(cfg.origin || '').replace(/\/+$/, '');
const BASE_PATH = String(cfg.basePath || '').replace(/\/+$/, ''); // '/orcs' 或 ''
const HOST = ORIGIN.replace(/^https?:\/\//, '');

if (!/^https:\/\//.test(ORIGIN)) throw new Error('site.json origin 必须是 https 绝对地址');

module.exports = { ORIGIN, BASE_PATH, HOST };
