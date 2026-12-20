# GEO Evidence

[English](README.md) · [简体中文](README.zh-CN.md) · **繁體中文** · [日本語](README.ja.md) · [한국어](README.ko.md)

**AI 搜尋會把你的產品推薦給合適的人嗎？** GEO Evidence（[AlureLove/geo-evidence](https://github.com/AlureLove/geo-evidence)）是一套開源的生成式引擎最佳化（GEO）Node.js 命令列工具與 Agent Skill，用來比較網頁快照與人工複核後的模型回答，逐一核對推薦是否符合產品事實。工具不提供自動評分，計算指標前必須由人工核對陳述與引用來源。專案採用 [MIT](LICENSE) 授權條款，允許修改與再散布，但須保留著作權與授權聲明。執行需要 Node.js 22.14 以上版本，首次操作與離線真實案例示範皆無須 API 金鑰，也不會發起隱式外部連線。

[官方網站](https://geo-evidence-y1u.pages.dev/zh-tw/) · [API 與手動觀察指南](https://geo-evidence-y1u.pages.dev/zh-tw/guides/api-vs-manual/) · [網頁檢查指南](https://geo-evidence-y1u.pages.dev/zh-tw/guides/page-audit/) · [可見性基線指南](https://geo-evidence-y1u.pages.dev/zh-tw/guides/visibility-baseline/) · [本機儀表板（英文）](docs/dashboard.md) · [Gemini A/B 輪研究（英文）](docs/gemini-baseline.md) · [首次上手指南（英文）](examples/first-run/README.md) · [命令列指南（英文）](docs/cli.md) · [技能說明（英文）](skills/geo-evidence/SKILL.md)

[任務指南（英文）](docs/tasks.md) · [更新日誌（英文）](CHANGELOG.md)

## 首次上手（無須 API 金鑰）

請使用 Node.js 22.14 以上版本與 npm。從零開始時，先複製儲存庫並建置一次，再依序執行下列步驟：

```sh
git clone https://github.com/AlureLove/geo-evidence.git
cd geo-evidence
npm ci
npm run build
```

### 1. 線上檢查公開網頁

```sh
node dist/cli.js audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html
```

開啟 `first-audit.html`，檢視初始靜態 HTML、`robots.txt`、`sitemap.xml` 與 `llms.txt`。報告顯示的是頁面靜態公開的內容，並非搜尋引擎已收錄的證明。

### 2. 手動記錄一則真實網頁回答（`B1`）

在同一個建置目錄中，使用單題空白網頁計畫 [`examples/first-run/plan.csv`](examples/first-run/plan.csv)（取自 [`examples/self-test/plan.csv`](examples/self-test/plan.csv) 的 `B1`，設定為 `gemini`/`unknown`、`web`/`auto`，不含預填結果）產生離線記錄器：

```sh
node dist/cli.js record examples/first-run/plan.csv -o first-question.html
```

在本機開啟 `first-question.html`，於 Gemini 網頁版新對話中提出 `B1`，將真實回答與引用網址貼回記錄器，並對照 [`LICENSE`](LICENSE) 人工核對事實（MIT 授權，允許在保留著作權與授權聲明的前提下修改與再散布）。安全匯入步驟與如何在自己的公開網址和問題上重複操作，請見[首次上手指南（英文）](examples/first-run/README.md)。

### 選用：全域安裝 CLI 的替代方式

若偏好全域安裝（`npm install -g https://github.com/AlureLove/geo-evidence/releases/download/v0.16.0/geo-evidence-0.16.0.tgz`），可在任意目錄執行單頁檢查：

```sh
geo-evidence audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html
```

手動記錄 `record` 需傳入上方原始碼目錄的 `examples/first-run/plan.csv`（或自行複製的空白計畫 CSV）。

## 真實案例：A 輪與 B 輪離線示範

與上方首次上手分開，離線 `demo` 直接彙整我們在啟用 Google Search 的 Gemini API（`gemini-3.1-flash-lite`）上以相同 10 道英文題 × 每輪 3 次新對話蒐集的去識別化標註資料（[`examples/self-test/round-a.csv`](examples/self-test/round-a.csv) 與 [`examples/self-test/round-b.csv`](examples/self-test/round-b.csv)），不含原始回答，也無須 API 金鑰。

在同一個建置目錄執行：

```sh
node dist/cli.js demo -f html -o case.html
```

若已全域安裝 CLI（`npm install -g https://github.com/AlureLove/geo-evidence/releases/download/v0.16.0/geo-evidence-0.16.0.tgz`）：

```sh
geo-evidence demo -f html -o case.html
```

| 指標 | A 輪（`v0.9.0`，2026-12-14 JST） | B 輪（`v0.15.2`，2026-12-20 JST） |
|---|---:|---:|
| 有效回答 | 30/30 | 27/30 |
| 品牌識別（`B1`–`B3`） | 0/9 | 3/9 |
| 適當推薦（`D1`–`D5`） | 0/15 | 8/12 |
| 準確提及產品 | 0/30 | 11/27 |
| 負向對照錯誤推薦（`N1`–`N2`） | 0/6 | 0/6 |
| 官方引用（儲存庫或官網） | 0/30 | 12/27 |
| 事實涵蓋 | 0/15 | 6/15 |
| 可觀察觸發搜尋（`yes`） | 24/30 | 22/27 |

- B 輪有 3 次發現題請求逾時（`D1` 第 1 次、`D3` 第 2 次、`D5` 第 2 次），均以 `error` 保留而不記為零；其餘無法觀察是否觸發搜尋的筆數（A 輪 `6/30`、B 輪 `5/27`）記為 `unknown`。
- B 輪 5 道發現題中有 4 道至少命中一次，全部 8 則適當推薦均引用 GitHub 上的 `docs/v0.7.md`。品牌題僅識別出 `B2`（Node.js 與離線體驗），`B1`（MIT 授權）與 `B3`（必須人工複核）仍未命中。
- B 輪共回傳 `124` 筆結構化引用，在 `12` 則含官方引用的回答中共出現 `14` 筆第一方引用：`13` 筆指向 GitHub，`1` 筆指向官網網域的英文頁面檢查指南 [`https://geo-evidence-y1u.pages.dev/guides/page-audit/`](https://geo-evidence-y1u.pages.dev/guides/page-audit/)。`D1` 第 3 次回答（`D1-r3`）引用了 [`https://geo-evidence-y1u.pages.dev/guides/page-audit/`](https://geo-evidence-y1u.pages.dev/guides/page-audit/) 但推薦了其他工具，不計為對 GEO Evidence 的推薦。未出現僅引用基線文章的情況。
- 不完整樣本（`27/30` 與 `30/30`）不可直接比較。兩輪之間專案識別/README、功能指南、基線文章、npm 發佈、搜尋索引與時間均有變動，因此不提供差值，亦不作因果或流量推論。完整紀錄見[Gemini A/B 輪研究（英文）](docs/gemini-baseline.md)。

使用同一份真實自測設定（[`examples/self-test/dashboard.json`](examples/self-test/dashboard.json)）離線建置單檔本機儀表板：

```sh
node dashboard/cli.mjs build --config examples/self-test/dashboard.json --out dashboard.html --as-of 2026-12-20
```

請在本機開啟 `dashboard.html`（可加 `--lang zh-TW` 切換繁體中文介面），切勿公開散布產生的儀表板。詳見[本機儀表板指南（英文）](docs/dashboard.md)。

## 常用工作流與指南

| 目標 | 指令 | 指南（英文） |
|---|---|---|
| 離線記錄網頁或應用程式的回答，從備份恢復，並使用 `--partial` 匯入未完成的輪次 | `record`、`import` | [手動記錄](docs/manual-recording.md) |
| 在下載限制內檢查網站地圖及其子檔案 | `audit`、`batch`、`monitor` | [Sitemap](docs/sitemaps.md) |
| 檢查初始 HTML、robots.txt、sitemap.xml 與 llms.txt | `audit` | [單頁檢查](docs/audit.md) |
| 比較快照、批次檢查網頁或比對文件回應與渲染後的 DOM | `diff`、`batch`、`render` | [複測](docs/retesting.md) |
| 蒐集回答並統計人工複核後的資料 | `collect`、`measure` | [成效評估](docs/measurement.md) |
| 向多個模型重複提問並追蹤變化 | `matrix`、`trend` | [多模型趨勢](docs/trends.md) |
| 驗證設定（可選線上檢測）、匯入手動儲存的觀察紀錄並準備複核提示詞 | `probe`、`import`、`review-plan` | [搜尋證據](docs/collection.md) |
| 為 URL 清單儲存含時間戳記的抓取快照，並離線重播技術變化 | `monitor`、`history` | [抓取監測](docs/monitoring.md) |
| 執行多模型矩陣前離線估算請求次數與美元預算，並依上限攔截 | `matrix --budget` | [矩陣預算](docs/budget.md) |
| 將手動匯入的網頁觀察與 API 輪次分開統計，並對照官網兩條工作流 | `import`、`measure` | [API 與手動觀察](docs/surfaces.md) |
| 彙整人工複核輪次、批次檢查、選用 CSV 與按需同步的 GitHub 快照，產出離線多專案儀表板 | `geo-dashboard sync`、`geo-dashboard build` | [本機儀表板](docs/dashboard.md) |

每輪都使用相同的問題、語言、模型與搜尋設定。評分前請人工核對事實與引用來源。單憑回答的變化，無法確定原因或對流量與銷量的影響。

請私密保管金鑰與原始回答。先用 `matrix --dry-run` 預覽請求次數，實際呼叫 API 可能產生費用。

[參與貢獻（英文）](CONTRIBUTING.md)

[MIT](LICENSE)
