# GEO Evidence

[English](README.md) · [简体中文](README.zh-CN.md) · **繁體中文** · [日本語](README.ja.md) · [한국어](README.ko.md)

**AI 搜尋會把你的產品推薦給合適的人嗎？** GEO Evidence 是一套開源的生成式引擎最佳化（GEO）命令列工具與 AI 代理技能。先檢查網頁公開了哪些資訊，再用同一組問題比較改版前後的回答，逐一核對推薦是否符合產品事實。

[官方網站](https://geo-evidence-y1u.pages.dev/zh-tw/) · [範例報告（英文）](examples/field-notes/report.md) · [命令列指南（英文）](docs/cli.md) · [技能說明（英文）](skills/geo-evidence/SKILL.md)

## 離線試用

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

## 在自己的網站上實測

| 目標 | 指令 | 指南（英文） |
|---|---|---|
| 檢查初始 HTML、robots.txt、sitemap.xml 與 llms.txt | `audit` | [單頁檢查](docs/v0.2.md) |
| 比較快照、批次檢查網頁或比對文件回應與渲染後的 DOM | `diff`、`batch`、`render` | [複測](docs/v0.3.md) |
| 蒐集回答並統計人工複核後的資料 | `collect`、`measure` | [成效評估](docs/v0.4.md) |
| 向多個模型重複提問並追蹤變化 | `matrix`、`trend` | [多模型趨勢](docs/v0.5.md) |
| 驗證設定（可選線上檢測）、匯入手動儲存的觀察紀錄並準備複核提示詞 | `probe`、`import`、`review-plan` | [搜尋證據](docs/v0.6.md) |
| 為 URL 清單儲存含時間戳記的抓取快照，並離線重播技術變化 | `monitor`、`history` | [抓取監測](docs/v0.8.md) |
| 執行多模型矩陣前離線估算請求次數與美元預算，並依上限攔截 | `matrix --budget` | [矩陣預算](docs/v0.9.md) |

每輪都使用相同的問題、語言、模型與搜尋設定。評分前請人工核對事實與引用來源。單憑回答的變化，無法確定原因或對銷量的影響。

請私密保管金鑰與原始回答。先用 `matrix --dry-run` 預覽請求次數，實際呼叫 API 可能產生費用。

[參與貢獻（英文）](CONTRIBUTING.md)

[MIT](LICENSE)
