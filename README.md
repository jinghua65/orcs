# ORCS · 器官替代与功能补偿推演台

[![Deploy to GitHub Pages](https://github.com/jinghua65/orcs/actions/workflows/pages.yml/badge.svg)](https://github.com/jinghua65/orcs/actions/workflows/pages.yml)
[![站点校验](https://img.shields.io/badge/verify--site-196%20PASS-0A6A72)](scripts/verify-site.js)
[![P1 一致性](https://img.shields.io/badge/P1-18%20PASS-0A6A72)](scripts/p1-consistency.js)
[![License](https://img.shields.io/badge/code-MIT%20%C2%B7%20content-CC%20BY--NC%204.0-4A5C63)](LICENSE)

把器官替代从一次**手术事件**，折算成一条**可核算的生理年龄曲线**。

12 个器官系统 × 6 条替代路径，在浏览器本地推演三件事：回补多少年、十年花多少钱、免疫负荷扛不扛得住。所有参数、公式、敏感性分析与不确定区间都写在页面里，任何一个数字都能倒推回去。

### 引用与复核

本仓库是为「可复算」而公开的：任何一条读数都应该能顺着 `docs/data/*.csv` 与 `docs/sensitivity.html` 倒推回去。引用时请一并注明**版本号**与**证据等级**——只引「回补 9.9 年」而不引「D 级」，等于把一条条件结论当成了事实结论。

机器可读的引用元数据见 [`CITATION.cff`](CITATION.cff)。代码 MIT、内容 CC BY-NC 4.0（见 `LICENSE`）。

> **示例参数 · 非医疗器械 · 不替代临床判断。** 本仓库的模型用于参数化沟通与决策演练，不构成诊断、治疗、用药或临床决策依据。

**在线访问**：<https://jinghua65.github.io/orcs/>（主站，GitHub Pages）· <https://orcs-nine.vercel.app/>（镜像，Vercel） · 上架物料包 <https://jinghua65.github.io/orcs/docs/listing-kit.html> · 价值评审 <https://jinghua65.github.io/orcs/docs/value-review.html>

<p align="center">
  <img src="assets/screenshot-desktop-01-1440x880.png" alt="ORCS 首屏：结论卡与四项关键读数" width="880">
</p>

当前示例参数（B 预设，6 项组合）下的读数：

| 生理年龄 | 回补 | 十年总成本 | 单次投入 | 免疫负荷 | 证据等级 |
| --- | --- | --- | --- | --- | --- |
| **56.5 岁** | **9.9 年** | **1,236 万元** | 760 万元 | 33 / 100（峰值 38） | **D**（短板项决定） |

基线生理年龄 66.4 岁、实际年龄 58 岁；80% 不确定区间 55.2–57.6 岁；增量成本 124 万元 / 回补年。

---

## 这个系统做什么

它是一台**推演器**，不是查询器。页面上每个数字都由你选中的器官、替代方式与三个滑杆实时算出，换参数即换结论：

1. **选器官系统** —— 12 个系统各有功能储备率与年衰减，点选即载入。
2. **选替代路径** —— 同一器官 6 条路径，按适配度、免疫负荷、可及性、耐久、成本效率、证据成熟度六维打分。
3. **校三个参数** —— 方案依从性 η（50–100%）、协同增益 k_c（0.85–1.25，**未标定**）、是否计入自体细胞重编程增益（3.6 年，D 级）。
4. **读结论并排序** —— 十年轨迹看回补能否维持，A/B/C 三种组织方式横向比，路径排序器在「预算上限 + 免疫负荷上限」双约束内按 80% 下界给首选。

三种组织方式（同一套参数与模型，差异只在覆盖范围）：

| 方案 | 覆盖 | 生理年龄 | 回补 | 十年总成本 | 增量成本 | 免疫负荷 | 证据 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A 单器官优先 | 1 项 | 64.9 岁 | 1.5 年 | 268 万元 | 184 万元/年 | 38 | B |
| B 多系统稳态（推荐） | 6 项 | 56.5 岁 | 9.9 年 | 1,236 万元 | 124 万元/年 | 33（峰 38） | B–D |
| C 全系统年轻化 | 9 项 | 52.3 岁 | 14.1 年 | 2,004 万元 | 142 万元/年 | 62 | A–D |

**这不是什么**（写进首屏，也写进每份文案）：

- 不是医疗器械，不进病历、伦理申请或监管申报；
- 不是个体化预测，参数是示例估值 + 文献量级，未经个体校准；
- 不是收益最大化工具，排序只在约束之内发生，免疫负荷与回补同权呈现。

## 模型要点

- **十年总成本口径**：单次投入 + 年维持 ×10 + 并发症期望成本 + 翻修计提；不含误工、照护与间接成本。
- **增量成本** = 十年总成本 ÷ 回补年数，回答「每多买一年年轻，要付多少钱」。
- **协同增益 k_c** 描述代谢、免疫与肌骨的交叉改善，属模型假设，页面明确标注「未标定 / 未个体校准」，并提供 0.95 保守对照一键重算。
- **不确定区间**：蒙特卡洛 N=5000（固定种子，可复现），取 80% 区间；另有单因素 ±1σ 敏感性条，逐参数显示读数摆动幅度。
- **证据分级**：按方案内最短板项决定（因此 B 方案整体为 D），不取平均。
- **数据留在本机**：不联网、不上传；快照写浏览器 localStorage（3 槽），可导出 `.json`、可一键清除。

## 英文版（English）

英文版不是运行时切换，而是**构建期生成**的独立页面：`en/index.html` 与 `en/docs/`。这样它是纯静态的、可被搜索引擎按 hreflang 对读到的，也没有语言切换的闪白；同一份代码只换文字，DOM id、公式与读数与中文页完全一致。

- 构建：`node scripts/build-en.js` 读 `docs/i18n/{text,js,attrs}.txt`（536 / 244 / 12 条，按「序号 + 制表符 + 译文」存放），生成 `en/index.html`；`--check` 只比对不写入，用来阻止有人手改英文页。
- 校验：`node scripts/verify-i18n.js`（37 项）——界面零残留中文、无孤立全角标点、section 与 id 同构、关键读数同在、`en/` 下相对链接可解析、hreflang 成对、英文文档层与 PWA 清单齐全，并跑一遍 `build-en --check`。
- 分享卡：`assets/share-card-1200x630.png`（中）与 `assets/share-card-en-1200x630.png`（英），由 `tools/store/share-card.py` 生成，版本号自动取自产品页。
- 英文组图：`assets/store/en/`（六张 1080×1920，由 `tools/store/shoot-en.py` 从线上 `/en/` 取帧合成，改英文文案后重跑该脚本即可）。
- 英文文档层：`en/docs/index.html`（文档索引，中文技术文档逐篇给一句英文摘要）、`en/docs/privacy.html`（隐私政策英文版，条款数与中文一致）、`en/docs/listing-copy.html`（上架文案英文版，字段按商店字符上限裁好）。
- 词条纪律：中文里「按」「条」「年」这类单字到处出现，构建器只做**整段替换**（文本节点、属性值、JS 单引号字面量三者全等才算命中），不做子串替换；样式表整块先占位，避免空格收口规则把 `.kpi .k` 压成 `.kpi.k`。
- 加一门语言：复制 `docs/i18n` 填译文，在构建器里加一个输出路径即可，页面代码不用动。

## 快速开始

单文件、零构建、零依赖（图表库有双源兜底，字体有系统栈兜底）：

```bash
git clone <this-repo>.git
cd orcs
python3 -m http.server 8080     # 或直接双击 index.html
```

打开 `http://localhost:8080/` 即可。也可直接部署到 GitHub Pages：仓库已带 `.github/workflows/pages.yml`，在 Settings → Pages 里把 Source 选为 **GitHub Actions**，推送到 `main` 即自动发布。

## 仓库结构

| 路径 | 内容 |
| --- | --- |
| `index.html` | 主产品 v3.8，单文件自包含（11 个章节 + 打印样式） |
| `404.html` | 站点兜底页：四个入口 + 合规三句话 |
| `sw.js` | Service Worker：页面与文档站预缓存，断网可开（HTML 走 network-first，联网永远是新版） |
| `robots.txt` / `sitemap.xml` / `manifest.webmanifest` | 抓取策略、可收录清单（四条 URL，成对 hreflang）与可安装元信息 |
| `docs/index.html` | 文档与物料索引：六张卡片 + 按目的选入口（`/docs/` 的落地页） |
| `docs/listing-kit.html` | 上架物料包 v1.2：路径判定、名称初筛、商店文案、视觉资产、隐私与免责、审核问答、14 项清单、7 天指标 |
| `docs/listing-copy.html` | 上架文案包 v1.2 的可阅读版（与 `.md` 同源，表格已排版） |
| `docs/listing-copy.md` | 上架文案包 v1.2（可直接取用的成品文字） |
| `docs/value-review.html` | 系统作用与价值评审（R-0117-01） |
| `docs/roadmap.html` | 推进路径与预测模型（六道门 S1–S6） |
| `docs/hypothesis.html` | H1 假说检验与预注册方案 v1.4（含 Cochran Q / I² / 随机效应） |
| `docs/kc-calibration.html` | k_c 标定门槛 v1.0：每例观测定义、固定/随机效应样本量矩阵、升级阶梯 D→C→B、含交互计算器 |
| `docs/data/kc-power.csv` | k_c 样本量矩阵 42 行（σ × 半宽、τ × 中心数 → 总例数），由 `kc-power.js` 生成 |
| `docs/sensitivity.html` | 敏感度与替换顺序 v1.0：52 个参数 ±10% 扰动，回补/成本两条名次 + 优先级 |
| `docs/privacy.html` | 隐私政策 v1.0：八条，不收集/不上传/一键清除；商店提审用 URL |
| `assets/store/` | 商店组图 6 张（1080×1920）+ 特色图（1024×500），由 `verify-store.js` 校验 |
| `docs/data/sensitivity.csv` | 敏感度全量结果 52 行，由 `sensitivity.js` 生成 |
| `docs/hypothesis-verdict.md` | H1 判决摘要（示例队列，指纹 a273d5a8） |
| `docs/data/` | H1 CRF 模板与示例队列 CSV |
| `docs/data/model-parameters.csv` | 参数清单（94 行）：12 系统 × 权重/储备/衰减/优先级 + 6 路径 × 7 项 + 4 全局常量，带证据等级 |
| `scripts/export-params.js` | 从页面内核导出上述 CSV；`--check` 比对，CI 用它防止文档与模型漂移 |
| `scripts/p1-consistency.js` | P1 内部一致性校验：18 条断言，从产物 HTML 抽取内核重算 |
| `scripts/verify-site.js` | 站点发布门禁：129 项检查（必需文件 / 元信息 / 断链 / 合规声明 / 禁用词 / 版本串 / 依赖预算 / 标题唯一 / 对比度与表头语义 / 参数清单 / k_c 标定 / 离线缓存一致性） |
| `scripts/h1-analyzer.js` | H1 命令行分析器（随机效应、分层判词、回写 k_c），自带 `--selftest` |
| `scripts/kc-power.js` | k_c 标定样本量计算：固定/随机效应矩阵、`grade()` 升级判词、`--check` 比对 CSV |
| `scripts/sensitivity.js` | 单因素敏感度：抽内核→逐参数 ±10% 重算→两条名次与优先级，`--check` 比对 CSV |
| `scripts/verify-store.js` | 上架素材校验：像素尺寸、单张体积、物料包引用完整性 |
| `scripts/verify-seo.js` | 收录校验：sitemap 结构、canonical、hreflang 互指、分享卡语言、未收录页必须 noindex、JSON-LD 合规 |
| `scripts/set-domain.js` | 换域名：origin、绝对路径、sitemap、canonical 一次迁完（唯一真源 `site.json`） |
| `scripts/verify-links.js` | 内部链接完整性：235 处 href/src 落盘、sitemap URL 落盘、`/orcs/` 双部署前缀规则 |
| `scripts/verify-a11y.js` | 无障碍校验 122 项：lang / 单一 h1 / 图片 alt / 控件可命名 / 对比度 / 读数播报 / 减少动效 |
| `assets/` | 图标（1024 / 512 / 320）、蒙版预览、分享卡、真机截图、商店组图 6 张、特色图 |
| `.github/workflows/pages.yml` | CI：先跑三项校验（verify / P1 / H1 冒烟），全绿才发布到 Pages |

## 复算与校验

```bash
node scripts/export-params.js --check   # 参数清单与内核一致
node scripts/kc-power.js --check       # k_c 样本量矩阵与公式一致
node scripts/sensitivity.js --check     # 敏感度结果与内核一致（52 行）
node scripts/verify-store.js           # 上架素材尺寸/体积/引用（6 组图 + 特色图 + 图标）
node scripts/verify-links.js           # 内部链接（href/src 落盘 / sitemap URL / 部署前缀）
node scripts/verify-seo.js             # 收录（sitemap / canonical / hreflang / 分享卡 / JSON-LD）
node scripts/verify-a11y.js            # 无障碍（语义 / 可命名 / 对比度 / 播报）
node scripts/verify-site.js           # 195 项站点检查（含信息架构、可读性、参数清单与 SW），退出码 0 = 可发布
node scripts/p1-consistency.js        # 18 条断言，退出码 0 = 全部通过
node scripts/h1-analyzer.js --selftest  # 15/15 自检
node scripts/h1-analyzer.js docs/data/h1-sample-cohort.csv
```

CI 把这三条串成门禁：`verify` 作业任一失败，`deploy` 作业不会启动，线上不会出现断链页或缺元信息的页面。

### 双环境部署（同一份代码，两个根路径）

| 目标 | 根路径 | sw.js 基准 | manifest | 说明 |
| --- | --- | --- | --- | --- |
| GitHub Pages | `/orcs/` | 由 `registration.scope` 推出 | 相对路径 | 主站，CI 门禁后自动发布 |
| Vercel | `/` | 同上（作用域为 `/`） | 相对路径 | 连仓库自动部署；`vercel.json` 把 `/orcs/*` 重写到根，旧链接不失效 |

页面与 `sw.js` 都不写死 `/orcs/`：SW 在安装时用 `new URL(self.registration.scope).pathname` 推导站点根，`CORE_PATHS` 存相对清单；页面注册前按 `location.pathname` 判断基准。换域名、换根路径都不用改代码——这是 `verify-site` 第 13 节盯的事。

## 发布与收录策略

站点是**可访问但不进搜索索引**的状态，这是刻意的合规选择，不是遗漏：

- **可收录**：`/`、`/en/`、`/docs/privacy.html`、`/en/docs/privacy.html` 四页，`robots: index,follow`，canonical 自指，成对 hreflang，均列入 `sitemap.xml`。
- **不收录**：`/docs/*` 的其余工作文档与两版上架文案，`robots: noindex`；`robots.txt` 仍允许抓取，只有让爬虫读到 `noindex` 页面才会被正式移除。
- `docs/data/` 与 `scripts/` 在 `robots.txt` 里单独排除，避免 CSV 与脚本被当成内容页收录。
- 要整站退出收录：把 `index.html` 与 `en/index.html` 的 robots 改回 `noindex,nofollow`、删掉 `robots.txt` 的 `Sitemap` 行并删 `sitemap.xml`，`verify-seo.js` 会立刻拦下不一致。
- 分享仍然正常：`og:*` + `twitter:card` 指向 `assets/share-card-1200x630.png`，微信/飞书/Telegram 抓到的都是同一张卡。

P1 校验不复制参数，而是从 `index.html` 里抽取模型内核重新执行，再比对预设读数——所以**只要页面里的内核被改动而断言没跟上，它就会失败**。这是本仓库唯一的内置防回归机制，改模型后请先跑它。

H1 分析器对示例队列的当前判词：**分层成立（仅 ≥2 系统）**，合并固定效应 1.20（1.13–1.26）、随机效应 1.19（1.04–1.33）、Q=8.81 p=0.012 I²=77.3%；≥2 系统亚组 1.25（1.14–1.37）。全层合并因异质性显著，不得直接写回 k_c。

## 版本

产品当前 **v3.8**。v3.7 统一了「回补」符号（方案表与快照卡取正号，与顶部读数一致）；v3.8 在 10 章加入**参数来源表**，把 12 系统储备、6 条路径参数与 4 个全局常量逐项标明取值、量级依据与证据等级（A/B/C/D），并给出替换四步。**两版读数均未变**。完整变更见 [CHANGELOG.md](CHANGELOG.md)。

## 合规边界

- 对外表述禁用：**返老还童 / 逆转衰老 / 延寿 / 疗效 / 治愈 / 可替代医生**；替换表述见 `docs/listing-kit.html` 01 章。
- 三句话必须三处可见：**示例参数 · 非医疗器械 · 不替代临床判断**（页面首屏、分享卡、商店文案）。
- 出现「把示例数值当成自己结论」的反馈即触发停止规则：首屏加拦截提示、暂停分发、回收链接。
- 详见 [DISCLAIMER.md](DISCLAIMER.md)。

## 许可

- **代码**（`index.html` 及其内联脚本样式、`scripts/`、`.github/`）：MIT。
- **文字与图形内容**（`docs/` 正文、`assets/` 图、README）：CC BY-NC 4.0，署名 + 非商业使用。
- 免责声明是**通知性声明**，不是对 MIT 的附加限制；它约束「以 ORCS 名义对外主张」的行为，不约束代码使用。详见 [LICENSE](LICENSE) 与 [DISCLAIMER.md](DISCLAIMER.md)。
