# 本地仪表盘（`geo-dashboard`）

[首页](../../README.zh-CN.md) · [English](../dashboard.md)

GEO Evidence v0.12.0 新增本地单文件离线仪表盘，作为独立命令行入口（`geo-dashboard`）发布。它将人工复核后的 GEO 轮次、批量网页审计、运营/改版事件、可选的本地分析/活跃/竞品 CSV 以及按需拉取的 GitHub 仓库快照汇总为单个离线 HTML 文件（也可同时导出结构化 JSON）。

查看真实案例证据请使用 [`examples/self-test/dashboard.json`](../../examples/self-test/dashboard.json)，它加载脱敏后的 Gemini A 轮（[`examples/self-test/round-a.csv`](../../examples/self-test/round-a.csv)）与 B 轮（[`examples/self-test/round-b.csv`](../../examples/self-test/round-b.csv)）自测记录，不含原始回答。`test/fixtures/dashboard/` 下的**合成测试样例**（虚构 **Pineleaf Notes**）仅作为技术测试输入保留，用于演示可选分析、活跃、竞品和留存字段格式，并非真实案例证据。

## 隐私与安全边界

- **不要公开发布生成的 HTML 或 JSON。** 离线 HTML 内嵌了配置文件中**全部项目**的提示词文本、事件标题与详情、网页审计发现以及聚合指标。请将配置文件、原始 CSV 与生成产物保存在本地私有目录（例如 `reports/` 或 `private/`）。
- **无遥测、无默认埋点。** 生成的仪表盘仅包含内联 CSS 与 JavaScript，不加载外部脚本或字体，也不含任何默认追踪逻辑。
- **严格白名单输出。** 原始轮次 CSV 全文、`answer_evidence_path` 本地证据路径、原始引用 URL 与查询参数，以及 `activity.csv` 中的 `activeId` 伪匿名标识，均不会写入 HTML 或 `--json` 输出。

## 包入口、运行环境与构建前提

- **运行环境：** Node.js `22.14+`，位于 `dashboard/` 目录下的原生 ESM `.mjs` 模块。
- **独立入口：** 在包中作为独立可执行文件 `"geo-dashboard": "dashboard/cli.mjs"` 提供；原有 `geo-evidence` 命令（`dist/cli.js`）保持不变。
- **零新增依赖：** 不引入新的运行时依赖，也不依赖前端框架。
- **先构建再运行：** 从源码目录运行 `node dashboard/cli.mjs` 前必须先执行 `npm run build` 将 `src/` 编译到 `dist/`（仪表盘会调用 `dist/measure.js` 中的 `measureRuns`）。

## 离线快速开始

在仓库根目录使用 Node.js 22.14+ 与 npm 安装依赖并构建一次 `dist/`（`npm ci` 通常会访问 npm registry 下载依赖；完成安装后，下方命令全程本地离线运行，无需 API 密钥也不发起网络请求）：

```sh
npm ci
npm run build
node dashboard/cli.mjs build --config examples/self-test/dashboard.json --out dashboard.html --as-of 2026-12-20
```

在本地浏览器中打开 `dashboard.html`。真实自测配置（[`examples/self-test/dashboard.json`](../../examples/self-test/dashboard.json)）汇总了脱敏后的 A 轮（`2026-12-14`，[`examples/self-test/round-a.csv`](../../examples/self-test/round-a.csv)）与 B 轮（`2026-12-20`，[`examples/self-test/round-b.csv`](../../examples/self-test/round-b.csv)）人工标注记录，不含原始回答。

如需指定中文界面、预选默认时间窗口或同时导出结构化 JSON：

```sh
mkdir -p reports
node dashboard/cli.mjs build \
  --config examples/self-test/dashboard.json \
  --out reports/dashboard.html \
  --lang zh-CN \
  --as-of 2026-12-20 \
  --period 7 \
  --json reports/dashboard.json
```

`--lang` 支持：`en`（默认）、`zh-CN`、`zh-TW`、`ja`、`ko`。`--period` 支持：`7`（默认）、`28`、`30`。

### 可选 CSV 合成测试样例（`test/fixtures/dashboard/project.json`）

如需使用**合成测试样例**（虚构 Pineleaf Notes——仅作技术测试输入，并非真实案例证据）离线演练可选分析、伪匿名活跃、留存与竞品 CSV 格式：

```sh
mkdir -p reports
node dashboard/cli.mjs build --config test/fixtures/dashboard/project.json --out reports/fixture-dashboard.html --as-of 2026-11-14
```

该合成测试样例（[`test/fixtures/dashboard/project.json`](../../test/fixtures/dashboard/project.json)）包含：

- 两份合成复核测试样例：[test/fixtures/field-notes/before.csv](../../test/fixtures/field-notes/before.csv)（`2026-11-01`，`Round A`）与 [test/fixtures/field-notes/after.csv](../../test/fixtures/field-notes/after.csv)（`2026-11-08`，`Round B`）。
- 连续 14 天（`2026-11-01` 至 `2026-11-14`）的虚构每日 [analytics.csv](../../test/fixtures/dashboard/analytics.csv) 与伪匿名 [activity.csv](../../test/fixtures/dashboard/activity.csv)，演示完整的 7 天对比前 7 天统计、跨天复访去重（周活 WAU 小于每日活跃之和），以及一个观测零活日（`2026-11-03`）。
- 两条虚构项目事件，以及 [competitors.csv](../../test/fixtures/dashboard/competitors.csv) 中的示意性竞品标注。

## 同步、构建与打印

### 1. 按需同步 GitHub 快照（`sync`）

`geo-dashboard sync` 是 `geo-dashboard` 中**唯一**会联网的子命令，需要手动显式执行，`build` 阶段绝不触发网络请求。

```sh
geo-dashboard sync --repo owner/repo --dir private/github/my-project
# 或在源码仓库中运行：
node dashboard/cli.mjs sync --repo owner/repo --dir private/github/my-project
```

- 依赖本机已安装并登录的 GitHub CLI（`gh`）账号。
- 读取 GitHub Traffic 接口（访问量、克隆量、来源 referrers、热门路径 paths）要求当前登录账号对 `owner/repo` 具备 **push 权限**。
- 会在 `--dir` 下按 UTC 日期保存本地 JSON 快照；同一天重复同步会覆盖更新当天快照。
- GitHub Traffic API 仅保留最近 14 天数据，定期本地同步可沉淀更长历史，并用于计算 stars、forks 与 release 下载量的周期净增量。

### 2. 离线构建仪表盘（`build`）

```sh
geo-dashboard build --config FILE --out FILE.html [--lang en|zh-CN|zh-TW|ja|ko] [--as-of YYYY-MM-DD] [--period 7|28|30] [--json FILE.json]
```

- 全程离线运行，不产生任何网络请求。
- `--as-of YYYY-MM-DD` 指定滚动流量、分析、活跃与快照净增量窗口（`7`、`28`、`30`）的 UTC 截止日期（含当天）；省略时默认为 **UTC 昨天**，确保统计的是已完整结束的自然日。`--as-of` **不会**截断 `rounds`、`audits`、`events`（时间线）或最新 GitHub 快照总量（`stars`、`forks`、`issues`、`downloads`、`referrers`、`paths`）。
- `--period 7|28|30` 预选打开 HTML 时的默认滚动周期（默认 `7`），适合定时生成周报（`--period 7`）或月报（`--period 28` / `--period 30`）本地副本；全部三个周期（`7`、`28`、`30`）仍会完整计算，并可在仪表盘内随时切换。
- 传入非法参数、未知选项、错误日期格式、不支持的语言或无效的 `--period` 值时会直接报错退出。

### 3. 打印与导出 PDF

直接用本地浏览器打开生成的单文件 `.html`（`file://` 路径），切换到需要的项目与时间窗口后，使用浏览器打印功能（macOS 按 `Cmd+P`，Windows/Linux 按 `Ctrl+P`）即可打印或另存为本地 PDF。导出的 PDF 与 HTML 同属私密文件，请勿公开分享。

## 配置文件与路径规则

```json
{
  "title": "我的私有 GEO 仪表盘",
  "projects": [
    {
      "id": "pineleaf-notes",
      "name": "Pineleaf Notes (Fictional)",
      "repo": "owner/repo",
      "site": "https://pineleaf.example",
      "githubDir": "github/pineleaf-notes",
      "rounds": [
        {
          "csv": "../field-notes/before.csv",
          "sources": "sources/round-a-sources.csv",
          "label": "Round A",
          "date": "2026-11-01"
        },
        {
          "csv": "../field-notes/after.csv",
          "label": "Round B",
          "date": "2026-11-08"
        }
      ],
      "audits": [
        {
          "file": "audits/2026-11-01-batch.json",
          "label": "改版前审计",
          "date": "2026-11-01"
        }
      ],
      "events": [
        {
          "date": "2026-11-04",
          "title": "将产品事实从图片改为可见 HTML 文本",
          "detail": "可选说明，用于记录改动背景。"
        }
      ],
      "analytics": "analytics.csv",
      "activity": "activity.csv",
      "competitors": "competitors.csv"
    }
  ]
}
```

### 路径与结构约定

- **相对配置文件解析：** 所有文件与目录路径（`githubDir`、`rounds[].csv`、`rounds[].sources`、`audits[].file`、`analytics`、`activity`、`competitors`）一律**相对于配置文件所在目录**解析，而非当前工作目录。
- **可选项省略而非 `null`：** 未使用的可选字段直接省略，不要写成 `null`。
- **项目完全隔离：** `projects` 数组中的每个项目独立读取与计算，轮次、审计、分析、活跃、竞品与 GitHub 快照不会跨项目混算。
- **编辑日期与统计窗口分离：** `rounds`、`audits`、`events` 中的 `date` 为人工记录的 `YYYY-MM-DD` 编辑日期，独立于 GitHub 与 UTC 滚动周期窗口。

## 输入文件与可选 CSV 表头

| 配置字段 | 常见文件名 | 格式 / 必填表头 | 说明 |
|---|---|---|---|
| `rounds[].csv` | `before.csv`、`after.csv`、`runs.csv` | 现有可由 `dist/measure.js`（`measureRuns`）解析的人工复核 CSV | 输出按时间从早到晚排序。原始 CSV 与 `answer_evidence_path` 不会内嵌到输出。 |
| `rounds[].sources` | `sources.csv` | UTF-8 CSV：`run_id,prompt_id,destination,domain,cited` | 可选。`cited` 取 `True`/`False`（仅统计 `True` 行），用于替代原始 `citation_urls` 的已解析链接；原始 URL 与查询参数不写入输出。 |
| `audits[].file` | `batch.json` | 现有 `geo-evidence batch ... -f json` 输出 | 可选。输出按时间从早到晚排序。顶层 `warn` 与 `fail` 为检查项计数。 |
| `analytics` | `analytics.csv` | UTF-8 CSV：`date,pageviews,sessions,aiReferrals,impressions,clicks,signups,paid` | 可选每日汇总指标。数值为非负整数；单元格留空表示未知（`null`），绝不补 0。 |
| `activity` | `activity.csv` | UTF-8 CSV：`date,activeId` | 可选每日活跃明细。每个伪匿名 ID 每个 UTC 日记一条有效核心使用；`activeId` 留空（`YYYY-MM-DD,`）表示观测零活日；标识符永不写入输出。 |
| `competitors` | `competitors.csv` | UTF-8 CSV：`round,promptId,competitor,recommended` | 可选竞品推荐标注。`recommended` 为 `yes`/`no`（每条被评估的回答/名称占一行）；`round` 必须与对应 `rounds[].label` 一致。 |
| `githubDir` | `github/<project>/` | 由 `geo-dashboard sync` 生成的每日 JSON 快照目录 | 可选。省略 `repo`/`githubDir` 时输出中 `github` 为 `null`。 |

### 最小 CSV 示例

`analytics.csv`：
```csv
date,pageviews,sessions,aiReferrals,impressions,clicks,signups,paid
2026-11-01,118,84,3,410,22,4,0
2026-11-02,124,89,4,435,24,5,
```
（上例中 `2026-11-02` 的 `paid` 留空，表示当天该指标未知而非 0。）

`activity.csv`：
```csv
date,activeId
2026-11-01,demo-u01
2026-11-01,demo-u02
2026-11-03,
```
（`2026-11-03,` 这一行显式标记该日已观测且活跃为 0，用于区分“确实为 0”和“缺少数据”。）

`competitors.csv`：
```csv
round,promptId,competitor,recommended
Round A,Q2,CedarPad (Illustrative),yes
Round A,Q2,BirchNote (Illustrative),no
```

`sources.csv`（按轮次可选提供）：
```csv
run_id,prompt_id,destination,domain,cited
B1,Q1,https://pineleaf.example/product,pineleaf.example,True
B1,Q1,https://pineleaf.example/help/export,pineleaf.example,True
B2,Q2,https://pineleaf.example/product,pineleaf.example,False
```

## 周期口径与数据完整度规则

每个项目按 UTC 计算 `"7"`、`"28"`、`"30"` 三个滚动窗口，截止日均为 `--as-of`（含当天，默认 UTC 昨天）：

- **滚动 7 天（`"7"`）：** 当前窗口为最近 7 个已结束 UTC 日 `[asOf - 6, asOf]`，对比窗口为前 7 个 UTC 日 `[asOf - 13, asOf - 7]`。当 `--as-of 2026-11-14` 时，当前期为 `2026-11-08`..`2026-11-14`，前期为 `2026-11-01`..`2026-11-07`。
- **滚动 28 天（`"28"`）：** `[asOf - 27, asOf]` 对比 `[asOf - 55, asOf - 28]`。
- **滚动 30 天（`"30"`）：** `[asOf - 29, asOf]` 对比 `[asOf - 59, asOf - 30]`。

### 完整度与 `null` 原则

- **`null` 表示未知，绝不把缺失日期补 0。** CSV 或 GitHub 快照中缺席的日期统一保留 `null`。
- **周期汇总要求完整覆盖：** 对 `periods[N].metrics` 中的任意指标，只有当前窗口全部 `N` 天均有观测值时才计算 `value`，否则为 `null`；`previous` 同理要求前期全部 `N` 天完整覆盖。
- **观测天数与部分日序列：** `days` 与 `previousDays` 如实记录已观测天数，同时日序列 `series` 仍会展示已有的部分日数据。以 14 天 Pineleaf Notes 样例（`--as-of 2026-11-14`）为例：`"7"` 窗口 7/7 对比 7/7 完整覆盖，而 `"28"` 与 `"30"` 会显示 `days: 14`、`value: null`、`previous: null`，并在日序列中绘制已有 14 天。
- **活跃用户去重（`active`）：** `series[].active` 为单日去重人数，`metrics.active.value` / `previous` 为整个周期跨天去重人数（如 7 天 WAU）。绝不将日活直接相加当作 WAU、28 日活或 30 日活。
- **活跃留存（相邻完整窗口）：**
  - 定义为**两个相邻完整窗口的去重活跃人数交集 ÷ 上一窗口的去重活跃人数**（`|当前 ∩ 上期| / |上期|`），在构建时基于 `activeId` 伪匿名标识去重计算，且绝不输出任何标识符。
  - **完整度与分母为 `0` 规则：** 当前窗口与紧邻上一窗口均须具备完整每日观测（`N/N` 个 UTC 日，观测为零日需通过 `YYYY-MM-DD,` 显式记录）。若任一窗口存在缺失日，`period.retention` 为 `null`（空值，非对象）；若两个窗口均完整覆盖且上一窗口去重人数为 `0`（`previousActive: 0`），`period.retention` 仍返回对象 `{ retained: 0, previousActive: 0, currentActive, rate: null }`，仅 `rate` 为 `null`。
  - **仅当前窗口活跃不等于新客户：** 仅在当前窗口出现而未在紧邻上一窗口出现的人（`当前` 减去留存人数），可能包含更早前使用过、只是上一窗口未活跃的回流用户，因此不能直接等同于新增客户。
- **GitHub 流量与快照：**
  - `github.days` 会剔除早于仓库 `createdAt` 的日期，省略未知日期，同日重复刷新则覆盖替换。GitHub 缺失的日度记录（例如 GitHub Traffic API 未返回的日期或超出本地快照历史的日期）一律按**未知（`null`）**处理，绝不补 0；因此缺失日在 `series` 中保持 `null`，并使对应周期的 `views`/`clones` 汇总保持 `null`。
  - 周期指标中的 `stars`、`forks`、`downloads` 为**跨快照边界的净变化量**（需要 `start - 1` 与 `end` 两端边界快照，缺失时为 `null`）。由于每日快照记录的是运行 `geo-dashboard sync` 时的抓取时间（`capturedAt`）数据，因此该净变化量反映的是两次抓取时刻之间的差值，不一定对应精确的 UTC 日末。
  - 顶层 `github.stars`、`github.forks`、`github.issues`、`github.downloads` 是**累计总量**，不是周增量。
  - `github.referrers` 与 `github.paths` 为最近一次同步拿到的 GitHub 14 天汇总。

## 内嵌与 `--json` 输出 Schema

离线 HTML 内嵌的数据与 `--json` 导出的多项目白名单 JSON 结构完全一致（顶层包含 `initialPeriod`，默认 `7`，由 `--period` 指定）：

```json
{
  "schemaVersion": "0.12.0",
  "title": "GEO Evidence Sample Dashboard (Fictional)",
  "generatedAt": "2026-11-15T00:00:00.000Z",
  "asOf": "2026-11-14",
  "lang": "zh-CN",
  "initialPeriod": 7,
  "projects": [
    {
      "id": "pineleaf-notes",
      "name": "Pineleaf Notes (Fictional)",
      "site": "https://pineleaf.example",
      "github": null,
      "periods": {
        "7": {
          "start": "2026-11-08",
          "end": "2026-11-14",
          "previousStart": "2026-11-01",
          "previousEnd": "2026-11-07",
          "series": [
            {
              "date": "2026-11-08",
              "views": null,
              "clones": null,
              "pageviews": 148,
              "sessions": 106,
              "aiReferrals": 8,
              "impressions": 530,
              "clicks": 34,
              "signups": 7,
              "paid": 1,
              "active": 3
            }
          ],
          "metrics": {
            "views": { "value": null, "previous": null, "days": 0, "previousDays": 0 },
            "clones": { "value": null, "previous": null, "days": 0, "previousDays": 0 },
            "pageviews": { "value": 1132, "previous": 867, "days": 7, "previousDays": 7 },
            "sessions": { "value": 813, "previous": 621, "days": 7, "previousDays": 7 },
            "aiReferrals": { "value": 71, "previous": 29, "days": 7, "previousDays": 7 },
            "impressions": { "value": 4065, "previous": 3060, "days": 7, "previousDays": 7 },
            "clicks": { "value": 275, "previous": 172, "days": 7, "previousDays": 7 },
            "signups": { "value": 52, "previous": 31, "days": 7, "previousDays": 7 },
            "paid": { "value": 6, "previous": 3, "days": 7, "previousDays": 7 },
            "active": { "value": 11, "previous": 6, "days": 7, "previousDays": 7 },
            "stars": { "value": null, "previous": null, "days": 0, "previousDays": 0 },
            "forks": { "value": null, "previous": null, "days": 0, "previousDays": 0 },
            "downloads": { "value": null, "previous": null, "days": 0, "previousDays": 0 }
          },
          "retention": {
            "retained": 5,
            "previousActive": 6,
            "currentActive": 11,
            "rate": 0.8333333333333334
          }
        },
        "28": { "...": "相同 Period 结构" },
        "30": { "...": "相同 Period 结构" }
      },
      "rounds": ["..."],
      "audits": ["..."],
      "events": [
        { "date": "2026-11-04", "title": "...", "detail": "..." }
      ],
      "competitors": [
        { "round": "Round A", "promptId": "Q2", "competitor": "CedarPad (Illustrative)", "recommended": true }
      ]
    }
  ]
}
```

### CLI `--json` 与页面内“导出 JSON”的区别

- **CLI `--json` / HTML 内嵌数据（多项目）：** `{ schemaVersion, title, generatedAt, asOf, lang, initialPeriod, projects: [...] }`，在 `projects[]` 中包含配置文件里的全部项目以及默认周期 `initialPeriod`。
- **仪表盘内“导出 JSON”按钮（仅当前选中项目）：** `{ schemaVersion, title, generatedAt, asOf, lang, selection: { windowDays, roundIndex }, project: { ... } }`，仅在 `project`（单数，非 `projects[]`）下导出当前选中的单个项目，并附带当前界面的 `lang` 与选择状态 `selection`（`windowDays` 与 `roundIndex`）。

### 嵌套对象结构

- **`Github`（或 `null`）：**
  - `{ repo, capturedAt, createdAt, stars, forks, issues, downloads, releases: [{ tag, downloads }], referrers: [{ name, count, uniques }], paths: [{ name, count, uniques }], days: [{ date, views, viewUniques, clones, cloneUniques }], snapshots: [{ date, stars, forks, downloads }] }`
  - `days[]` 中的 `views`、`viewUniques`、`clones`、`cloneUniques` 均为 `number | null`。
- **`Period`（键为 `"7"`、`"28"`、`"30"`）：**
  - `{ start, end, previousStart, previousEnd, series: [{ date, views, clones, pageviews, sessions, aiReferrals, impressions, clicks, signups, paid, active }], metrics: { [key]: { value, previous, days, previousDays } }, retention }`
  - `retention` 为 `{ retained, previousActive, currentActive, rate }` 或 `null`：当当前窗口或上一窗口每日覆盖不完整时，整个 `retention` 为 `null`（非对象）；当两个相邻窗口均完整覆盖且 `previousActive: 0` 时，返回 `{ retained: 0, previousActive: 0, currentActive, rate: null }`（对象存在，仅 `rate` 为 `null`）；当两个窗口完整且 `previousActive > 0` 时，`rate` 为 `retained / previousActive`（`0..1` 小数）。
- **`Round`（按时间从早到晚排序）：**
  - `{ date, label, campaign, version, models, surface, total, valid, comparable, deltaPp, warnings, metrics, prompts, domains, citations, distinctUrls, breakdown }`
  - `models[]` 与 `breakdown[].model` 统一使用 `platform/model` 命名格式（拼接 CSV 中的 `platform` 与 `model` 列）。
  - `comparable` 为 `boolean | null`；`deltaPp` 为 `object | null`（存在上一轮时计算百分点差值）。
  - `metrics[key]` 为 `{ numerator, denominator, rate }`，其中 `rate` 为 `0..1` 小数（分母为 0 时为 `null`）。除现有 `measure` 指标（`mention`、`recommendation`、`wrongRecommendation`、`officialCitation`、`accuracy`、`coverage`）外，还包含 `recognition`（仅品牌题中正确提及产品）与 `search`（有效回答中显式触发搜索/AI 的占比）。
  - `prompts[]`：`{ id, text, type, valid, mentioned, recommended, cited }`（`cited` 为包含官网引用的回答数）。
  - `domains[]`：`{ domain, count }`（仅输出聚合后的域名计数，不嵌入完整 URL 与查询参数）。
  - `breakdown[]`：`{ model, valid, metrics }`。
- **`Audit`（按时间从早到晚排序）：**
  - `{ date, label, total, succeeded, failed, warn, fail, pages: [{ url, status, pass, warn, fail, info, findings: [{ id, status, title, suggestion }] }] }`
  - `pages[].status` 为 `"ok"` 或 `"error"`；顶层 `warn` 与 `fail` 为跨页面累计的检查项数量。
