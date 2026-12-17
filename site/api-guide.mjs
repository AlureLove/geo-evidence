const BLOB_URL = "https://github.com/AlureLove/geo-evidence/blob/main";

const DEFAULT_ROUTES = {
  en: "/",
  "zh-cn": "/zh-cn/",
  "zh-tw": "/zh-tw/",
  ja: "/ja/",
  ko: "/ko/",
};

const LINKS = {
  plan: `${BLOB_URL}/examples/field-notes/plan.csv`,
  targets: `${BLOB_URL}/examples/search/targets.example.json`,
  v06: `${BLOB_URL}/docs/collection.md`,
  webPlan: `${BLOB_URL}/examples/search/web-plan.csv`,
  webAnswers: `${BLOB_URL}/examples/search/web-answers.json`,
  webReviewed: `${BLOB_URL}/examples/search/web-reviewed.csv`,
  brief: `${BLOB_URL}/examples/field-notes/brief.md`,
  answers: `${BLOB_URL}/examples/field-notes/answers.csv`,
  report: `${BLOB_URL}/examples/field-notes/report.md`,
  before: `${BLOB_URL}/examples/field-notes/before.csv`,
  after: `${BLOB_URL}/examples/field-notes/after.csv`,
  v04: `${BLOB_URL}/docs/measurement.md`,
  v07: `${BLOB_URL}/docs/site-protocol.md`,
};

const COMMANDS = {
  matrixDryRun:
    "node dist/cli.js matrix examples/field-notes/plan.csv --targets examples/search/targets.example.json --dry-run",
  importWeb: [
    "mkdir -p private",
    "node dist/cli.js import examples/search/web-plan.csv examples/search/web-answers.json -o private/guide-web",
  ].join("\n"),
  measureWeb:
    "node dist/cli.js measure examples/search/web-reviewed.csv -f html -o private/web-report.html",
  measureApi:
    "node dist/cli.js measure examples/field-notes/after.csv --baseline examples/field-notes/before.csv -f html -o private/api-report.html",
};

const COPY = {
  en: {
    links: {
      plan: "examples/field-notes/plan.csv",
      targets: "examples/search/targets.example.json",
      v06: "v0.6 search evidence guide",
      webPlan: "examples/search/web-plan.csv",
      webAnswers: "examples/search/web-answers.json",
      webReviewed: "examples/search/web-reviewed.csv",
      brief: "examples/field-notes/brief.md",
      answers: "examples/field-notes/answers.csv",
      report: "examples/field-notes/report.md",
      before: "examples/field-notes/before.csv",
      after: "examples/field-notes/after.csv",
      v04: "v0.4 measurement guide",
      v07: "v0.7 self-test protocol",
      pageAudit: "page audit guide",
    },
    step1Title: "Preview API plans and separate search layers",
    step1Lead:
      "Run every command below from the repository root with Node.js 22.14+ after {npmCi} and {npmBuild}. Everything in this guide runs offline without an API key or paid requests. Start by previewing the fictional Pineleaf Notes plan {planLink} against the ten provider templates in {targetsLink}.",
    step1AfterCmd:
      "The dry run counts 50 planned API requests across 5 prompts and 10 templates while sending nothing over the network. API rows store {apiSurface} in {productSurface} and separate four search evidence layers documented in the {v06Link}.",
    step1Bullets: [
      "Search configured records {searchMode} from each target provider and boolean {searchField}, staying off by default when {searchField} is omitted.",
      "Search triggered records {searchTriggered} as {valYes}, {valNo}, or {valUnknown} from tool events or call counts, never treating {valUnknown} as {valNo}.",
      "Retrieved sources are stored in {sourceUrls} under {answersDir} and list identifiable candidate pages returned by search.",
      "Structured citations are stored in {citationUrls} under {answersDir} and in the CSV. A retrieved page can still go uncited, and prose URLs are never auto-counted as official citations.",
    ],
    step1Scope:
      "API responses never represent what people see in consumer chat or search products. GEO Evidence does not log in to, automate, or scrape consumer interfaces.",
    step2Title: "Import manual web and app observations",
    step2Lead:
      "Keep consumer observations in their own plan with {productSurface} set to {webSurface} or {appSurface}, and record {valUnknown} when the interface hides the model name. Keep your own screenshots privately and store each raw answer, timezone-aware timestamp, optional {citationUrls} array, and trigger status in JSON as shown in {webPlanLink} and {webAnswersLink}.",
    step2AfterCmd:
      "Create {privateDir} first and pass a fresh output folder such as {guideWebDir} to {importCmd}. The command imports the two fictional Pineleaf Notes web rows offline without touching any external service.",
    step2Awaits:
      "Row {rowA1} sets {searchTriggered} to {valYes} with {citationUrls} pointing to the official product page, while row {rowA2} leaves {searchTriggered} as {valUnknown} with no citations. Imported {runsCsv} leaves every judgment column blank and awaits human review before it can be passed to {measureCmd}.",
    step3Title: "Review claims and citations by hand",
    step3Lead:
      "Human review of claims and every entry in {citationUrls} is required before computing metrics. Leave raw captures under {answersDir} untouched and label a copy of {runsCsv} against verified product facts in {briefLink}. You can run {reviewPlanCmd} offline to draft a local checklist, while still verifying every proposed label by hand.",
    step3Example:
      "The fictional Pineleaf Notes API fixtures ({answersLink} and {reportLink}) illustrate what to verify before and after a page edit without using customer data. From Round A ({beforeLink}) to Round B ({afterLink}), mentions move from 2/5 to 5/5, suitable recommendations rise from 1/3 to 2/3, official-site citations climb from 1/5 to 3/5, and expected fact coverage rises from 1/2 to 2/2.",
    step3Watch:
      "Headline totals still hide two critical findings. Row {rowB4} mentions the app without recommending it, and row {rowB5} cites the official product page in {citationUrls} while wrongly recommending a macOS-only app for Windows, pushing wrong recommendations from 0/1 to 1/1 and lowering verifiable claim accuracy from 2/2 to 4/5.",
    step3WebCopy:
      "For the two fictional web rows imported above, {webReviewedLink} provides a manually reviewed copy prepared under the labeling rules in the {v04Link}.",
    step4Title: "Export separate offline HTML reports",
    step4WebLead:
      "Measure each {productSurface} separately and write standalone offline HTML reports into {privateDir}. First generate the report for the two reviewed fictional web rows in {webReviewedLink}.",
    step4ApiLead:
      "Next generate a separate before and after HTML report for the Pineleaf Notes API fixture in {afterLink} compared only against its same-surface API baseline in {beforeLink}.",
    step4Aside:
      "Never pool {apiSurface}, {webSurface}, and {appSurface} rows in one CSV, and never pass an {apiSurface} file as the baseline for a {webSurface} report. Differences between surfaces cannot prove a before and after change. For multi-round controls and technical page checks, see the {v07Link} and the {pageAuditLink}.",
  },
  "zh-cn": {
    links: {
      plan: "examples/field-notes/plan.csv",
      targets: "examples/search/targets.example.json",
      v06: "v0.6 搜索证据指南",
      webPlan: "examples/search/web-plan.csv",
      webAnswers: "examples/search/web-answers.json",
      webReviewed: "examples/search/web-reviewed.csv",
      brief: "examples/field-notes/brief.md",
      answers: "examples/field-notes/answers.csv",
      report: "examples/field-notes/report.md",
      before: "examples/field-notes/before.csv",
      after: "examples/field-notes/after.csv",
      v04: "v0.4 评估指南",
      v07: "v0.7 自测方案",
      pageAudit: "页面审计指南",
    },
    step1Title: "预览 API 计划并区分搜索证据层次",
    step1Lead:
      "以下命令都在仓库根目录使用 Node.js 22.14+ 运行，需先执行 {npmCi} 和 {npmBuild}。本指南全程离线完成，无需 API 密钥，也不会产生调用费用。先用虚构的 Pineleaf Notes 计划表 {planLink} 对照 {targetsLink} 中的 10 个服务商模板做离线预览。",
    step1AfterCmd:
      "预演统计 5 道题与 10 个模板组成的 50 次计划请求，不会发起任何网络访问。API 记录在 {productSurface} 中写入 {apiSurface}，并按 {v06Link} 将搜索证据拆成四个独立层次。",
    step1Bullets: [
      "配置是否开启搜索由目标里的服务商与布尔字段 {searchField} 决定并写入 {searchMode}，省略 {searchField} 时默认关闭。",
      "是否实际触发搜索记录在 {searchTriggered}，依据工具事件或调用次数标为 {valYes}、{valNo} 或 {valUnknown}，绝不把 {valUnknown} 当作 {valNo}。",
      "检索到的候选来源保存在 {answersDir} 下的 {sourceUrls} 中，列出搜索返回的可识别页面。",
      "结构化引用记录在 {answersDir} 与 CSV 的 {citationUrls} 中。页面进入候选来源并不代表被引用，正文里随意出现的网址也不会自动计为官网引用。",
    ],
    step1Scope:
      "API 返回结果不能代表用户在消费端网页或 App 界面看到的内容。GEO Evidence 不会登录、自动化操作或抓取消费端产品界面。",
    step2Title: "导入手动记录的网页与 App 观察",
    step2Lead:
      "消费端观察应单独建表，把 {productSurface} 设为 {webSurface} 或 {appSurface}，界面未显示模型名时记为 {valUnknown}。原始截图自行私密保存，把每条原文回答、带时区的时间戳、可选的 {citationUrls} 数组与触发状态写入 JSON，格式见 {webPlanLink} 与 {webAnswersLink}。",
    step2AfterCmd:
      "先创建 {privateDir} 目录，再向 {importCmd} 传入全新的输出目录 {guideWebDir}。该命令完全离线导入两条虚构的 Pineleaf Notes 网页观察，不访问任何外部服务。",
    step2Awaits:
      "行 {rowA1} 将 {searchTriggered} 标为 {valYes} 并在 {citationUrls} 中记录了官方产品页，行 {rowA2} 则将 {searchTriggered} 记为 {valUnknown} 且无引用。导入生成的 {runsCsv} 会把所有判定列留空，需完成人工复核后才能交给 {measureCmd}。",
    step3Title: "计算指标前先人工核验陈述与引用",
    step3Lead:
      "计算任何指标前都必须逐条人工核验产品陈述与 {citationUrls} 中的链接。保持 {answersDir} 内的原始文件不动，对照 {briefLink} 中的已核实事实在 {runsCsv} 副本上标注。你也可以离线运行 {reviewPlanCmd} 生成本地核查清单，但所有建议标签都必须经人工确认。",
    step3Example:
      "虚构的 Pineleaf Notes API 样例（{answersLink} 与 {reportLink}）不含任何客户数据，展示了页面改动前后应重点排查的细节。从 A 轮（{beforeLink}）到 B 轮（{afterLink}），品牌提及从 2/5 升至 5/5，有效推荐从 1/3 升至 2/3，官网引用从 1/5 升至 3/5，预期事实覆盖从 1/2 升至 2/2。",
    step3Watch:
      "只看汇总数字会忽略两处关键风险。行 {rowB4} 只提及产品并未推荐，行 {rowB5} 虽然在 {citationUrls} 中引用了官方产品页，却把仅支持 macOS 的应用错误推荐给了 Windows 用户，使错误推荐从 0/1 升至 1/1，可核实陈述准确率从 2/2 降至 4/5。",
    step3WebCopy:
      "对于上方导入的两条虚构网页观察，公开文件 {webReviewedLink} 提供了依据 {v04Link} 完成人工复核的副本。",
    step4Title: "按产品界面分别导出离线 HTML 报告",
    step4WebLead:
      "按不同的 {productSurface} 分开执行 {measureCmd}，将独立的离线 HTML 报告写入 {privateDir}。先为两条已复核的虚构网页观察 {webReviewedLink} 生成报告。",
    step4ApiLead:
      "再单独为 Pineleaf Notes 的 API 样例 {afterLink} 生成前后对比 HTML 报告，仅以同一 API 界面的 {beforeLink} 作为基线。",
    step4Aside:
      "严禁将 {apiSurface}、{webSurface} 与 {appSurface} 的行合并进同一份 CSV，也不要把 {apiSurface} 文件当作 {webSurface} 报告的基线。跨产品界面的差异不能证明前后改动效果。多轮对照规范与页面技术检查请参阅 {v07Link} 与 {pageAuditLink}。",
  },
  "zh-tw": {
    links: {
      plan: "examples/field-notes/plan.csv",
      targets: "examples/search/targets.example.json",
      v06: "v0.6 搜尋證據指南",
      webPlan: "examples/search/web-plan.csv",
      webAnswers: "examples/search/web-answers.json",
      webReviewed: "examples/search/web-reviewed.csv",
      brief: "examples/field-notes/brief.md",
      answers: "examples/field-notes/answers.csv",
      report: "examples/field-notes/report.md",
      before: "examples/field-notes/before.csv",
      after: "examples/field-notes/after.csv",
      v04: "v0.4 評估指南",
      v07: "v0.7 自測方案",
      pageAudit: "頁面稽核指南",
    },
    step1Title: "預覽 API 計畫並區分搜尋證據層次",
    step1Lead:
      "以下指令都在儲存庫根目錄使用 Node.js 22.14+ 執行，需先完成 {npmCi} 與 {npmBuild}。本指南全程離線運作，不需要 API 金鑰，也不會產生呼叫費用。先用虛構的 Pineleaf Notes 計畫表 {planLink} 對照 {targetsLink} 中的 10 個服務商範本進行離線預覽。",
    step1AfterCmd:
      "預演計算 5 道題目與 10 個範本組成的 50 次計畫請求，不會送出任何網路連線。API 紀錄會在 {productSurface} 寫入 {apiSurface}，並依 {v06Link} 將搜尋證據拆成四個獨立層次。",
    step1Bullets: [
      "設定是否開啟搜尋由目標中的服務商與布林欄位 {searchField} 決定並寫入 {searchMode}，省略 {searchField} 時預設關閉。",
      "是否實際觸發搜尋記錄在 {searchTriggered}，依工具事件或呼叫次數標為 {valYes}、{valNo} 或 {valUnknown}，絕不將 {valUnknown} 當作 {valNo}。",
      "檢索到的候選來源儲存在 {answersDir} 下的 {sourceUrls} 中，列出搜尋傳回的可識別頁面。",
      "結構化引用記錄在 {answersDir} 與 CSV 的 {citationUrls} 中。頁面進入候選來源並不代表已被引用，正文裡任意出現的網址也不會自動計為官網引用。",
    ],
    step1Scope:
      "API 回應不能代表使用者在消費端網頁或 App 介面看到的內容。GEO Evidence 不會登入、自動化操作或抓取消費端產品介面。",
    step2Title: "匯入手動記錄的網頁與 App 觀察",
    step2Lead:
      "消費端觀察應獨立建表，將 {productSurface} 設為 {webSurface} 或 {appSurface}，介面未顯示模型名時填寫 {valUnknown}。原始截圖請私密保存，並將每則原文回答、含時區的時間戳記、選用的 {citationUrls} 陣列與觸發狀態寫入 JSON，格式見 {webPlanLink} 與 {webAnswersLink}。",
    step2AfterCmd:
      "先建立 {privateDir} 目錄，再向 {importCmd} 指定全新的輸出資料夾 {guideWebDir}。這個指令完全離線匯入兩則虛構的 Pineleaf Notes 網頁觀察，不會存取任何外部服務。",
    step2Awaits:
      "列 {rowA1} 將 {searchTriggered} 標為 {valYes} 並在 {citationUrls} 記錄了官方產品頁，列 {rowA2} 則將 {searchTriggered} 記為 {valUnknown} 且沒有引用。匯入後的 {runsCsv} 會將所有判定欄位留空，必須先經人工覆核才能交給 {measureCmd}。",
    step3Title: "計算指標前先人工覆核陳述與引用",
    step3Lead:
      "計算任何指標前都必須逐條人工核驗產品陳述與 {citationUrls} 中的連結。保持 {answersDir} 內的原始檔案不動，對照 {briefLink} 裡的已核實事實在 {runsCsv} 副本上標註。你也可以離線執行 {reviewPlanCmd} 產生本機核查清單，但所有建議標籤仍須由人工確認。",
    step3Example:
      "虛構的 Pineleaf Notes API 範例（{answersLink} 與 {reportLink}）不含任何客戶資料，示範頁面改動前後該留意的細節。從 A 輪（{beforeLink}）到 B 輪（{afterLink}），品牌提及從 2/5 升至 5/5，適當推薦從 1/3 升至 2/3，官網引用從 1/5 升至 3/5，預期事實覆蓋從 1/2 升至 2/2。",
    step3Watch:
      "只看總數會忽略兩個關鍵細節。列 {rowB4} 只提到產品並未推薦，列 {rowB5} 雖然在 {citationUrls} 引用了官方產品頁，卻將僅支援 macOS 的應用程式錯誤推薦給 Windows 使用者，讓錯誤推薦從 0/1 升至 1/1，可核實陳述準確率從 2/2 降至 4/5。",
    step3WebCopy:
      "對應上方匯入的兩則虛構網頁觀察，公開檔案 {webReviewedLink} 提供了依據 {v04Link} 完成人工覆核的副本。",
    step4Title: "依產品介面分別匯出離線 HTML 報告",
    step4WebLead:
      "依不同的 {productSurface} 分別執行 {measureCmd}，將獨立的離線 HTML 報告寫入 {privateDir}。先為兩則已覆核的虛構網頁觀察 {webReviewedLink} 產生報告。",
    step4ApiLead:
      "接著另外為 Pineleaf Notes 的 API 範例 {afterLink} 產生前後比較 HTML 報告，僅以同一 API 介面的 {beforeLink} 作為基準。",
    step4Aside:
      "切勿將 {apiSurface}、{webSurface} 與 {appSurface} 的資料混進同一份 CSV，也不要把 {apiSurface} 檔案當作 {webSurface} 報告的基準。跨產品介面的差異無法證明前後改動效果。多輪對照規範與頁面技術檢查請參閱 {v07Link} 與 {pageAuditLink}。",
  },
  ja: {
    links: {
      plan: "examples/field-notes/plan.csv",
      targets: "examples/search/targets.example.json",
      v06: "v0.6 検索エビデンスガイド",
      webPlan: "examples/search/web-plan.csv",
      webAnswers: "examples/search/web-answers.json",
      webReviewed: "examples/search/web-reviewed.csv",
      brief: "examples/field-notes/brief.md",
      answers: "examples/field-notes/answers.csv",
      report: "examples/field-notes/report.md",
      before: "examples/field-notes/before.csv",
      after: "examples/field-notes/after.csv",
      v04: "v0.4 計測ガイド",
      v07: "v0.7 自己検証プロトコル",
      pageAudit: "ページ監査ガイド",
    },
    step1Title: "API計画を事前確認し検索エビデンスを分ける",
    step1Lead:
      "以下のコマンドはすべてリポジトリルートで Node.js 22.14+ を使い、{npmCi} と {npmBuild} の実行後に動かします。このガイドは API キーや課金呼び出しなしで完全にオフライン実行できます。まず架空の Pineleaf Notes 計画表 {planLink} を {targetsLink} の 10 種類のプロバイダーテンプレートと組み合わせて確認します。",
    step1AfterCmd:
      "ドライランでは 5 問と 10 テンプレートによる 50 件の予定リクエストを集計し、外部へは何も送信しません。API 記録は {productSurface} に {apiSurface} を保存し、{v06Link} に沿って検索エビデンスを 4 層に分けて扱います。",
    step1Bullets: [
      "検索設定の有無は各ターゲットのプロバイダー指定と真偽値 {searchField} から {searchMode} に記録され、{searchField} を省略すると既定でオフになります。",
      "実際に検索が起動したかはツール実行イベントや回数から {searchTriggered} に {valYes}、{valNo}、{valUnknown} のいずれかで記録し、{valUnknown} を {valNo} とはみなしません。",
      "検索で取得された候補ソースは {answersDir} 配下の {sourceUrls} に保存され、識別可能な候補ページを一覧化します。",
      "構造化された引用は {answersDir} と CSV の {citationUrls} に保存されます。取得候補に含まれても引用されない場合があり、本文中の一般的な URL を公式引用として自動計上することはありません。",
    ],
    step1Scope:
      "API の応答結果は一般向けウェブやアプリの画面表示の代わりにはなりません。GEO Evidence は一般向け製品へのログイン、操作自動化、スクレイピングを行いません。",
    step2Title: "手動で記録したウェブ・アプリ観察を取り込む",
    step2Lead:
      "一般向け画面の観察は別ファイルで管理し、{productSurface} を {webSurface} または {appSurface} に設定します。モデル名が画面に表示されない場合は {valUnknown} と記録してください。スクリーンショットは各自で非公開保管し、原文の回答、タイムゾーン付き日時、任意の {citationUrls} 配列、検索起動状況を JSON にまとめます。形式は {webPlanLink} と {webAnswersLink} を参照してください。",
    step2AfterCmd:
      "先に {privateDir} を作成し、{importCmd} の出力先には {guideWebDir} のような新規ディレクトリを指定します。架空の Pineleaf Notes のウェブ観察 2 件が外部通信なしで取り込まれます。",
    step2Awaits:
      "行 {rowA1} は {searchTriggered} が {valYes} で {citationUrls} に公式製品ページを記録し、行 {rowA2} は引用なしで {searchTriggered} が {valUnknown} になります。取り込んだ {runsCsv} は判定列が空欄のまま保存されるため、人手レビューを済ませるまで {measureCmd} には渡せません。",
    step3Title: "採点前に主張と引用を人手で検証する",
    step3Lead:
      "指標を算出する前に、すべての主張と {citationUrls} の各リンクを人手で検証する必要があります。{answersDir} 内の生データは変更せず、{briefLink} の検証済み事実と照らし合わせて {runsCsv} の複製にラベルを記入してください。{reviewPlanCmd} はローカル確認表を作る補助としてオフライン実行できますが、提案内容は必ず人間が確認します。",
    step3Example:
      "顧客データを含まない架空の Pineleaf Notes API サンプル（{answersLink} と {reportLink}）は、ページ編集前後で何を確認すべきかを示しています。Round A（{beforeLink}）から Round B（{afterLink}）にかけて、製品言及は 2/5 から 5/5、適切な推薦は 1/3 から 2/3、公式サイト引用は 1/5 から 3/5、想定事実の網羅率は 1/2 から 2/2 へ増えます。",
    step3Watch:
      "合計値だけでは重要な見落としが残ります。行 {rowB4} は言及のみで推薦しておらず、行 {rowB5} は {citationUrls} に公式製品ページを引用しながら macOS 専用アプリを Windows 向けに誤って推薦しています。その結果、誤った推薦は 0/1 から 1/1 へ増え、検証可能な主張の正確率は 2/2 から 4/5 へ下がります。",
    step3WebCopy:
      "先ほど取り込んだ架空ウェブ観察 2 件については、{v04Link} の基準に沿って人手レビューを済ませた複製 {webReviewedLink} を公開しています。",
    step4Title: "画面種別ごとにオフライン HTML レポートを出力する",
    step4WebLead:
      "{productSurface} ごとに別々で {measureCmd} を実行し、単体で開けるオフライン HTML レポートを {privateDir} に保存します。まずレビュー済みの架空ウェブ観察 {webReviewedLink} のレポートを作成します。",
    step4ApiLead:
      "続いて、別系統の Pineleaf Notes API サンプル {afterLink} を同じ API 条件の基準ファイル {beforeLink} と比較し、専用の前後 HTML レポートを出力します。",
    step4Aside:
      "{apiSurface}、{webSurface}、{appSurface} の行を 1 つの CSV に混ぜないでください。また、{apiSurface} ファイルを {webSurface} レポートの基準に指定してはいけません。異なる {productSurface} 間の差は変更前後の効果を示しません。複数ラウンドの管理手順とページの技術監査は {v07Link} と {pageAuditLink} を参照してください。",
  },
  ko: {
    links: {
      plan: "examples/field-notes/plan.csv",
      targets: "examples/search/targets.example.json",
      v06: "v0.6 검색 근거 가이드",
      webPlan: "examples/search/web-plan.csv",
      webAnswers: "examples/search/web-answers.json",
      webReviewed: "examples/search/web-reviewed.csv",
      brief: "examples/field-notes/brief.md",
      answers: "examples/field-notes/answers.csv",
      report: "examples/field-notes/report.md",
      before: "examples/field-notes/before.csv",
      after: "examples/field-notes/after.csv",
      v04: "v0.4 측정 가이드",
      v07: "v0.7 자체 테스트 프로토콜",
      pageAudit: "페이지 감사 가이드",
    },
    step1Title: "API 계획을 미리 점검하고 검색 근거를 구분하기",
    step1Lead:
      "아래 명령은 모두 저장소 루트에서 Node.js 22.14+로 {npmCi}와 {npmBuild}를 실행한 뒤 사용합니다. 이 가이드의 모든 단계는 API 키나 유료 호출 없이 오프라인으로 동작합니다. 먼저 가상의 Pineleaf Notes 계획표 {planLink}와 {targetsLink}의 제공업체 템플릿 10개를 대상으로 드라이런을 실행하세요.",
    step1AfterCmd:
      "드라이런은 질문 5개와 템플릿 10개로 구성된 예정 요청 50건만 집계하며 네트워크 요청을 보내지 않습니다. API 기록은 {productSurface} 열에 {apiSurface}를 남기고, {v06Link} 기준에 따라 검색 근거를 네 단계로 나누어 관리합니다.",
    step1Bullets: [
      "검색 설정 여부는 대상 설정의 제공업체와 불리언 필드 {searchField}에 따라 {searchMode}에 기록되며, {searchField}를 생략하면 기본으로 꺼집니다.",
      "실제 검색 실행 여부는 도구 호출 이벤트나 횟수를 기준으로 {searchTriggered}에 {valYes}, {valNo}, {valUnknown}으로 기록하며, {valUnknown}을 {valNo}로 간주하지 않습니다.",
      "검색으로 수집된 후보 출처는 {answersDir} 아래 {sourceUrls}에 저장되어 식별 가능한 후보 페이지를 보관합니다.",
      "구조화된 인용은 {answersDir}와 CSV의 {citationUrls}에 따로 저장됩니다. 후보 출처에 포함되었더라도 인용되지 않을 수 있으며, 본문에 단순 표기된 URL을 공식 인용으로 자동 집계하지 않습니다.",
    ],
    step1Scope:
      "API 응답은 일반 사용자가 웹이나 앱 화면에서 보는 결과를 대신하지 못합니다. GEO Evidence는 소비자 제품에 로그인하거나 자동 조작 및 스크래핑을 수행하지 않습니다.",
    step2Title: "수동 기록한 웹·앱 관찰 결과 가져오기",
    step2Lead:
      "소비자 화면 관찰은 별도 계획표에 정리하고 {productSurface}를 {webSurface} 또는 {appSurface}로 지정합니다. 인터페이스에 모델명이 보이지 않으면 {valUnknown}으로 적습니다. 스크린샷은 비공개로 보관하고 원문 답변, 시간대가 포함된 시각, 선택 항목인 {citationUrls} 배열, 검색 실행 상태를 JSON으로 기록하세요. 형식은 {webPlanLink}과 {webAnswersLink}에서 확인할 수 있습니다.",
    step2AfterCmd:
      "먼저 {privateDir} 폴더를 만든 뒤 {importCmd}의 출력 경로로 {guideWebDir} 같은 새 디렉터리를 지정하세요. 외부 서비스 접속 없이 가상의 Pineleaf Notes 웹 관찰 2건을 오프라인으로 가져옵니다.",
    step2Awaits:
      "행 {rowA1}은 {searchTriggered}가 {valYes}이고 {citationUrls}에 공식 제품 페이지가 기록되며, 행 {rowA2}는 인용 없이 {searchTriggered}가 {valUnknown}으로 남습니다. 가져온 {runsCsv}는 검토 열이 비어 있으므로 사람의 검토를 마칠 때까지 {measureCmd}에 바로 넘길 수 없습니다.",
    step3Title: "채점 전 주장과 인용을 직접 검증하기",
    step3Lead:
      "지표를 계산하기 전에 모든 제품 주장과 {citationUrls}의 링크를 사람이 직접 확인해야 합니다. {answersDir}의 원본 파일은 그대로 두고 {briefLink}의 검증된 사실과 대조해 {runsCsv} 사본에 판정을 기입하세요. {reviewPlanCmd}는 로컬 체크리스트를 만드는 보조 도구로 오프라인 실행할 수 있지만, 제안된 라벨은 반드시 사람이 최종 확인해야 합니다.",
    step3Example:
      "고객 데이터가 없는 가상의 Pineleaf Notes API 예시({answersLink}, {reportLink})는 페이지 수정 전후에 무엇을 확인해야 하는지 보여 줍니다. Round A({beforeLink})에서 Round B({afterLink})로 넘어가면 제품 언급은 2/5에서 5/5로, 적절한 추천은 1/3에서 2/3로, 공식 사이트 인용은 1/5에서 3/5로, 기대 사실 포함률은 1/2에서 2/2로 늘어납니다.",
    step3Watch:
      "요약 수치만 보면 중요한 오류를 놓칩니다. 행 {rowB4}는 앱을 언급할 뿐 추천하지 않았고, 행 {rowB5}는 {citationUrls}에 공식 제품 페이지를 인용하면서도 macOS 전용 앱을 Windows용으로 잘못 추천했습니다. 이 때문에 잘못된 추천은 0/1에서 1/1로 늘고 검증 가능한 주장 정확도는 2/2에서 4/5로 떨어집니다.",
    step3WebCopy:
      "앞선 가상 웹 관찰 2건에 대해서는 {v04Link} 기준에 따라 수동 검토를 마친 사본인 {webReviewedLink}가 공개되어 있습니다.",
    step4Title: "제품 인터페이스별로 오프라인 HTML 리포트 내보내기",
    step4WebLead:
      "{productSurface}마다 {measureCmd}를 따로 실행해 독립 실행형 오프라인 HTML 리포트를 {privateDir}에 저장하세요. 먼저 검토를 마친 가상 웹 관찰 {webReviewedLink}의 리포트를 만듭니다.",
    step4ApiLead:
      "다음으로 별도 API 예시인 {afterLink}를 같은 API 환경의 기준 파일 {beforeLink}와 비교해 전용 전후 HTML 리포트를 생성합니다.",
    step4Aside:
      "{apiSurface}, {webSurface}, {appSurface} 행을 하나의 CSV에 합치지 말고, {apiSurface} 파일을 {webSurface} 리포트의 기준선으로 넘기지 마세요. 서로 다른 {productSurface} 사이의 차이는 변경 전후 개선을 입증하지 못합니다. 다회차 통제 기준과 페이지 기술 감사는 {v07Link}와 {pageAuditLink}에서 확인하세요.",
  },
};

function defaultEscapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatInline(template, tokens, esc) {
  return template
    .split(/(\{[a-zA-Z0-9_]+\})/g)
    .map((part) => {
      if (part.startsWith("{") && part.endsWith("}")) {
        const key = part.slice(1, -1);
        if (!Object.prototype.hasOwnProperty.call(tokens, key)) {
          throw new Error(`Unknown inline token "${key}" in api-guide`);
        }
        return tokens[key];
      }
      return esc(part);
    })
    .join("");
}

export function renderApiBody({ locale, t, escapeHtml }) {
  void t;
  const esc = typeof escapeHtml === "function" ? escapeHtml : defaultEscapeHtml;
  const localeId =
    locale && typeof locale.id === "string" && Object.prototype.hasOwnProperty.call(COPY, locale.id)
      ? locale.id
      : "en";
  const copy = COPY[localeId];
  const route =
    locale && typeof locale.route === "string"
      ? locale.route
      : (DEFAULT_ROUTES[localeId] ?? "/");

  const inlineCode = (text) => `<code>${esc(text)}</code>`;
  const anchor = (href, label) => `<a href="${esc(href)}">${esc(label)}</a>`;
  const cmdBlock = (cmd) => `<pre tabindex="0"><code>${esc(cmd)}</code></pre>`;

  const tokens = {
    npmCi: inlineCode("npm ci"),
    npmBuild: inlineCode("npm run build"),
    productSurface: inlineCode("product_surface"),
    apiSurface: inlineCode("api"),
    webSurface: inlineCode("web"),
    appSurface: inlineCode("app"),
    searchMode: inlineCode("search_mode"),
    searchField: inlineCode("search"),
    searchTriggered: inlineCode("search_or_ai_triggered"),
    valYes: inlineCode("yes"),
    valNo: inlineCode("no"),
    valUnknown: inlineCode("unknown"),
    sourceUrls: inlineCode("source_urls"),
    citationUrls: inlineCode("citation_urls"),
    answersDir: inlineCode("answers/"),
    privateDir: inlineCode("private/"),
    guideWebDir: inlineCode("private/guide-web"),
    runsCsv: inlineCode("runs.csv"),
    importCmd: inlineCode("import"),
    measureCmd: inlineCode("measure"),
    reviewPlanCmd: inlineCode("review-plan"),
    rowA1: inlineCode("A1"),
    rowA2: inlineCode("A2"),
    rowB4: inlineCode("B4"),
    rowB5: inlineCode("B5"),
    planLink: anchor(LINKS.plan, copy.links.plan),
    targetsLink: anchor(LINKS.targets, copy.links.targets),
    v06Link: anchor(LINKS.v06, copy.links.v06),
    webPlanLink: anchor(LINKS.webPlan, copy.links.webPlan),
    webAnswersLink: anchor(LINKS.webAnswers, copy.links.webAnswers),
    webReviewedLink: anchor(LINKS.webReviewed, copy.links.webReviewed),
    briefLink: anchor(LINKS.brief, copy.links.brief),
    answersLink: anchor(LINKS.answers, copy.links.answers),
    reportLink: anchor(LINKS.report, copy.links.report),
    beforeLink: anchor(LINKS.before, copy.links.before),
    afterLink: anchor(LINKS.after, copy.links.after),
    v04Link: anchor(LINKS.v04, copy.links.v04),
    v07Link: anchor(LINKS.v07, copy.links.v07),
    pageAuditLink: anchor(`${route}guides/page-audit/`, copy.links.pageAudit),
  };

  const p = (template) => `  <p>${formatInline(template, tokens, esc)}</p>`;
  const bullets = copy.step1Bullets
    .map((item) => `    <li>${formatInline(item, tokens, esc)}</li>`)
    .join("\n");

  return [
    `<section class="guide-step">`,
    `  <h2>${esc(copy.step1Title)}</h2>`,
    p(copy.step1Lead),
    `  ${cmdBlock(COMMANDS.matrixDryRun)}`,
    p(copy.step1AfterCmd),
    `  <ul>`,
    bullets,
    `  </ul>`,
    p(copy.step1Scope),
    `</section>`,
    `<section class="guide-step">`,
    `  <h2>${esc(copy.step2Title)}</h2>`,
    p(copy.step2Lead),
    `  ${cmdBlock(COMMANDS.importWeb)}`,
    p(copy.step2AfterCmd),
    p(copy.step2Awaits),
    `</section>`,
    `<section class="guide-step">`,
    `  <h2>${esc(copy.step3Title)}</h2>`,
    p(copy.step3Lead),
    p(copy.step3Example),
    p(copy.step3Watch),
    p(copy.step3WebCopy),
    `</section>`,
    `<section class="guide-step">`,
    `  <h2>${esc(copy.step4Title)}</h2>`,
    p(copy.step4WebLead),
    `  ${cmdBlock(COMMANDS.measureWeb)}`,
    p(copy.step4ApiLead),
    `  ${cmdBlock(COMMANDS.measureApi)}`,
    `  <aside>`,
    `    <p>${formatInline(copy.step4Aside, tokens, esc)}</p>`,
    `  </aside>`,
    `</section>`,
  ].join("\n");
}
