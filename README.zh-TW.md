# GEO Evidence

[English](README.md) · [简体中文](README.zh-CN.md) · **繁體中文** · [日本語](README.ja.md) · [한국어](README.ko.md)

**AI 搜尋會把你的產品推薦給合適的人嗎？** GEO Evidence（[AlureLove/geo-evidence](https://github.com/AlureLove/geo-evidence)）是一套開源的生成式引擎最佳化（GEO）Node.js 命令列工具與 Agent Skill，用來比較網頁快照與人工複核後的模型回答，逐一核對推薦是否符合產品事實。工具不提供自動評分，計算指標前必須由人工核對陳述與引用來源。專案採用 [MIT](LICENSE) 授權條款，允許修改與再散布，但須保留著作權與授權聲明。執行需要 Node.js 22.14 以上版本，完成安裝後即可在本機執行離線示範，無須 API 金鑰。

[官方網站](https://geo-evidence-y1u.pages.dev/zh-tw/) · [API 與手動觀察指南](https://geo-evidence-y1u.pages.dev/zh-tw/guides/api-vs-manual/) · [網頁檢查指南](https://geo-evidence-y1u.pages.dev/zh-tw/guides/page-audit/) · [可見性基線指南](https://geo-evidence-y1u.pages.dev/zh-tw/guides/visibility-baseline/) · [本機儀表板（英文）](docs/dashboard.md) · [Gemini 基線技術文章（英文）](docs/gemini-baseline.md) · [範例報告（英文）](examples/field-notes/report.md) · [命令列指南（英文）](docs/cli.md) · [技能說明（英文）](skills/geo-evidence/SKILL.md)

[任務指南（英文）](docs/tasks.md) · [更新日誌（英文）](CHANGELOG.md)

## 離線試用

建置完成後，執行 `node dist/cli.js demo` 即可使用虛構資料進行離線比較。若已安裝套件，請使用 `geo-evidence demo`。

請使用 Node.js 22.14 以上版本與 npm。安裝完成後，即可在本機執行這個虛構案例，無須 API 金鑰。

```sh
git clone https://github.com/AlureLove/geo-evidence.git
cd geo-evidence
npm ci
npm run build
mkdir -p reports
node dist/cli.js measure examples/field-notes/after.csv --baseline examples/field-notes/before.csv -f html -o reports/comparison.html
```

開啟 `reports/comparison.html`。五道題中，一題直接詢問品牌，三題描述適合使用這款產品的情境，還有一題提出產品無法滿足的需求。

| 指標 | 改版前 | 改版後 |
|---|---:|---:|
| 提及產品 | 2/5 | 5/5 |
| 適當推薦 | 1/3 | 2/3 |
| 錯誤推薦 | 0/1 | 1/1 |

**看看 B5。** 回答把一款僅支援 Mac 的軟體推薦給 Windows 使用者，還引用了載明這項限制的官網頁面。統計時，這筆回答同時計入官網引用與錯誤推薦。

如要以同一組虛構 Pineleaf Notes 輪次搭配範例分析、偽匿名活躍與事件，在本機離線預覽單檔儀表板（完成安裝與建置後無須連線）：

```sh
mkdir -p reports
node dashboard/cli.mjs build --config examples/dashboard/project.json --out reports/dashboard.html --as-of 2026-11-14
```

請在本機開啟 `reports/dashboard.html`（可加上 `--lang zh-TW` 切換繁體中文介面），切勿公開散布產生的儀表板。詳見[本機儀表板指南（英文）](docs/dashboard.md)。

## 在自己的網站上實測

| 目標 | 指令 | 指南（英文） |
|---|---|---|
| 離線記錄網頁或應用程式的回答，從備份恢復，並使用 `--partial` 匯入未完成的輪次。 | `record`, `import` | [手動記錄（英文）](docs/manual-recording.md) |
| [在下載限制內檢查網站地圖及其子檔案（英文）](docs/sitemaps.md) | `audit`, `batch`, `monitor` | [Sitemap](docs/sitemaps.md) |
| 檢查初始 HTML、robots.txt、sitemap.xml 與 llms.txt | `audit` | [單頁檢查](docs/audit.md) |
| 比較快照、批次檢查網頁或比對文件回應與渲染後的 DOM | `diff`、`batch`、`render` | [複測](docs/retesting.md) |
| 蒐集回答並統計人工複核後的資料 | `collect`、`measure` | [成效評估](docs/measurement.md) |
| 向多個模型重複提問並追蹤變化 | `matrix`、`trend` | [多模型趨勢](docs/trends.md) |
| 驗證設定（可選線上檢測）、匯入手動儲存的觀察紀錄並準備複核提示詞 | `probe`、`import`、`review-plan` | [搜尋證據](docs/collection.md) |
| 為 URL 清單儲存含時間戳記的抓取快照，並離線重播技術變化 | `monitor`、`history` | [抓取監測](docs/monitoring.md) |
| 執行多模型矩陣前離線估算請求次數與美元預算，並依上限攔截 | `matrix --budget` | [矩陣預算](docs/budget.md) |
| 將手動匯入的網頁觀察與 API 輪次分開統計，並對照官網兩條工作流 | `import`、`measure` | [API 與手動觀察](docs/surfaces.md) |
| 彙整人工複核輪次、批次檢查、選用 CSV 與按需同步的 GitHub 快照，產出離線多專案儀表板 | `geo-dashboard sync`、`geo-dashboard build` | [本機儀表板](docs/dashboard.md) |

每輪都使用相同的問題、語言、模型與搜尋設定。評分前請人工核對事實與引用來源。單憑回答的變化，無法確定原因或對銷量的影響。

請私密保管金鑰與原始回答。先用 `matrix --dry-run` 預覽請求次數，實際呼叫 API 可能產生費用。

[參與貢獻（英文）](CONTRIBUTING.md)

[MIT](LICENSE)
