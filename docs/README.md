# 文档索引

除 `index.html`（主产品）外的全部文字与数据产物。所有页面均为单文件自包含，可直接双击打开，也可随仓库发布到 GitHub Pages。

| 文件 | 中文名 | 作用 | 版本 |
| --- | --- | --- | --- |
| [`listing-kit.html`](listing-kit.html) | 上架物料包 | 路径判定 → 名称初筛 → 商店文案 → 视觉资产 → 隐私与免责 → 审核问答 → 14 项清单 → 7 天指标 | v1.2 |
| [`listing-copy.html`](listing-copy.html) | 上架文案包（可读版） | 同上内容的排版版：8 张表格，适合评审与打印 | v1.2 |
| [`listing-copy.md`](listing-copy.md) | 上架文案包 | 可直接取用的成品文字：名称、六段文案、隐私八条、免责五条、禁用词、问答、清单、指标 | v1.2 |
| [`value-review.html`](value-review.html) | 系统作用与价值评审 | R-0117-01：价值边界、适用与不适用人群、与替代方案的比较 | v1.0 |
| [`roadmap.html`](roadmap.html) | 推进路径与预测模型 | 六道门 S1–S6、可量化里程碑、蒙特卡洛 N=5000（种子 20261124） | v1.0 |
| [`hypothesis.html`](hypothesis.html) | H1 假说检验与预注册 | 主假说、分层、异质性闸（Q / I²）、随机效应、判词规则、回写口径 | v1.4 |
| [`kc-calibration.html`](kc-calibration.html) | k_c 标定门槛 | 协同系数的实测门槛：每例观测定义、样本量矩阵（固定/随机效应）、升级阶梯 D→C→B、回写四步 | v1.0 |
| [`sensitivity.html`](sensitivity.html) | 敏感度与替换顺序 | 52 个参数 ±10% 单因素扰动：回补/成本两条名次、证据等级、优先级分 | v1.0 |
| [`hypothesis-verdict.md`](hypothesis-verdict.md) | H1 判决摘要 | 示例队列的当前读数与判词 | — |
| [`data/h1-crf-template.csv`](data/h1-crf-template.csv) | H1 CRF 模板 | 病例报告表字段定义 | — |
| [`data/h1-sample-cohort.csv`](data/h1-sample-cohort.csv) | H1 示例队列 | 123 例示例数据（有效 116，指纹 a273d5a8） | — |
| [`data/kc-power.csv`](data/kc-power.csv) | k_c 样本量矩阵 | 42 行：σ × 目标半宽、τ × 中心数 → 总例数 | — |
| [`data/sensitivity.csv`](data/sensitivity.csv) | 敏感度结果 | 52 行：组 / 参数 / 对象 / 两侧取值 / Δ回补 / Δ成本 / 两条名次 / 证据 / 优先级 | — |

## 建议阅读顺序

1. 先看 `../index.html` 首屏与 00 章使用指南，知道这台推演器怎么用；
2. 再看 `value-review.html`，确认它值不值得用、什么情况下不该用；
3. 要对外发布，走 `listing-kit.html` 的 00 章路径判定，别从文案开始；
4. 要检验模型假设，看 `hypothesis.html` 与 `hypothesis-verdict.md`，并用 `../scripts/h1-analyzer.js` 复算；
5. 要知道「先替换哪个参数」，看 `sensitivity.html`：影响 × 证据不确定性排序，EPI 与再细胞化排在最前；
6. 要判断「这套数到底能不能改口」，看 `kc-calibration.html`：k_c 当前 0 例实测（D 级），升到 C 级约需 60 例且 I²≤50%。

## 一致性约定

- 三处版本号（产品页脚、物料包页脚、文案包首行）必须同日同号。
- 产品改模型 → 必须重跑 `scripts/p1-consistency.js`；读数变 → 必须重拍截图与商店组图。
- 物料里的数字只能来自产品页面，不允许手工改数。
- 任何页面改动后跑 `node ../scripts/verify-site.js`：元信息、断链、合规声明、禁用词语境、版本串一次过；CI 用它当发布闸门。
