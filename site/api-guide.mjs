const BLOB_URL = "https://github.com/AlureLove/geo-evidence/blob/main";

const DEFAULT_ROUTES = {
  en: "/",
  "zh-cn": "/zh-cn/",
  "zh-tw": "/zh-tw/",
  ja: "/ja/",
  ko: "/ko/",
};

const LINKS = {
  selfPlan: `${BLOB_URL}/examples/self-test/plan.csv`,
  firstRunPlan: `${BLOB_URL}/examples/first-run/plan.csv`,
  roundA: `${BLOB_URL}/examples/self-test/round-a.csv`,
  roundB: `${BLOB_URL}/examples/self-test/round-b.csv`,
  targets: `${BLOB_URL}/examples/search/targets.example.json`,
  license: `${BLOB_URL}/LICENSE`,
  collection: `${BLOB_URL}/docs/collection.md`,
  manualRecording: `${BLOB_URL}/docs/manual-recording.md`,
  measurement: `${BLOB_URL}/docs/measurement.md`,
  protocol: `${BLOB_URL}/docs/site-protocol.md`,
  baseline: `${BLOB_URL}/docs/gemini-baseline.md`,
};

const COMMANDS = {
  matrixDryRun:
    "node dist/cli.js matrix examples/self-test/plan.csv --targets examples/search/targets.example.json --dry-run",
  recordFirst:
    "node dist/cli.js record examples/first-run/plan.csv -o first-question.html",
  importFirst: [
    "mkdir -p private",
    "node dist/cli.js import examples/first-run/plan.csv private/answers.json -o private/first-run",
  ].join("\n"),
  measureCase:
    "node dist/cli.js measure examples/self-test/round-b.csv --baseline examples/self-test/round-a.csv -f html -o private/case-ab.html",
  measureOwnWeb:
    "node dist/cli.js measure private/my-web-reviewed.csv -f html -o private/my-web-report.html",
};

const COPY = {
  en: {
    links: {
      selfPlan: "examples/self-test/plan.csv",
      firstRunPlan: "examples/first-run/plan.csv",
      roundA: "examples/self-test/round-a.csv",
      roundB: "examples/self-test/round-b.csv",
      targets: "examples/search/targets.example.json",
      license: "LICENSE",
      collection: "search evidence guide",
      manualRecording: "manual recording guide",
      measurement: "measurement guide",
      protocol: "v0.7 self-test protocol",
      baseline: "docs/gemini-baseline.md",
      pageAudit: "page audit guide",
      caseGuide: "A/B visibility case guide",
    },
    step1Title: "Preview API plans and separate search layers",
    step1Lead:
      "Run these commands with Node.js 22.14+ using an installed {binCmd} binary or a source checkout after {npmCi} and {npmBuild} ({nodeCli}). Everything below runs offline with no API key and no implicit external calls. Preview the locked 10-question plan {selfPlanLink} against the ten provider templates in {targetsLink}.",
    step1AfterCmd:
      "The dry run counts 300 planned API requests (30 rows × 10 templates) while sending nothing over the network. API rows store {apiSurface} in {productSurface} and separate four search evidence layers documented in the {collectionLink}.",
    step1Bullets: [
      "Search configured records {searchMode} from each target provider and boolean {searchField}, staying off by default when {searchField} is omitted.",
      "Search triggered records {searchTriggered} as {valYes}, {valNo}, or {valUnknown} from tool events or call counts, never treating {valUnknown} as {valNo}.",
      "Retrieved sources are stored in {sourceUrls} under {answersDir} and list identifiable candidate pages returned by search.",
      "Structured citations are stored in {citationUrls} under {answersDir} and in the CSV. A retrieved page can still go uncited, and prose URLs are never auto-counted as official citations.",
    ],
    step1Scope:
      "API responses never represent what people see in consumer chat or search products. GEO Evidence does not log in to, automate, or scrape consumer interfaces.",
    step2Title: "Capture one real web answer with record and import offline",
    step2Lead:
      "Keep consumer observations in their own plan with {productSurface} set to {webSurface} or {appSurface}, and record {valUnknown} when the interface hides the model name. For your first manual run, generate a local offline recorder from {firstRunPlanLink}, which uses prompt {b1Code} from {selfPlanLink} with no prefilled outcomes.",
    step2AfterRecord:
      "Open {firstQuestionHtml} locally, ask {b1Code} in a fresh Gemini web chat, and paste the actual answer, timestamp, search status ({valUnknown} when not observable), and one cited URL per line into {citationUrls}. Export {answersJson} into {privateDir} and import it offline with {importCmd} (see {manualRecordingLink}).",
    step2Awaits:
      "Imported {runsCsv} leaves every judgment column blank and awaits human review before it can be passed to {measureCmd}. Keep raw answers, screenshots, and browser backups private.",
    step3Title: "Review claims and citations by hand",
    step3Lead:
      "Human review of claims and every entry in {citationUrls} is required before computing metrics. Leave raw captures under {answersDir} untouched and label a copy of {runsCsv} against verified facts. You can run {reviewPlanCmd} offline to draft a local checklist while still verifying every label by hand.",
    step3VerifyB1:
      "For {b1Code}, verify the captured answer directly against {licenseLink}: GEO Evidence uses the MIT License and permits teams to modify and redistribute it while retaining the copyright notice and permission notice.",
    step3CaseLesson:
      "Our real Gemini API self-test ({caseGuideLink} and {baselineLink}) shows why manual review matters: in Round B (27/30 valid, 3 discovery timeouts retained as {errorVal}), {b1Code} and {b3Code} were still missed (3/9 brand recognition, only {b2Code}), and on {d1Third} the answer cited our {pageAuditLink} yet recommended a different tool.",
    step4Title: "Run the offline A/B case demo and measure your own surface separately",
    step4CaseLead:
      "Distinct from your first-run manual capture, you can run {measureCmd} completely offline on the sanitized Round A and Round B label CSVs ({roundALink} and {roundBLink}, no raw answers, no API key) to inspect the actual API self-test report.",
    step4OwnLead:
      "Next, copy {firstRunPlanLink} into {privateDir}, replace {b1Code} with a question about your own public site, capture and review the answer under the rules in the {measurementLink}, and measure your reviewed {webSurface} CSV in its own report.",
    step4Aside:
      "Never pool {apiSurface}, {webSurface}, and {appSurface} rows in one CSV, and never pass an {apiSurface} file as the baseline for a {webSurface} report. Differences between surfaces cannot prove a before-and-after change. See the {protocolLink} and {pageAuditLink} for locked multi-round controls and static page checks.",
  },
  "zh-cn": {
    links: {
      selfPlan: "examples/self-test/plan.csv",
      firstRunPlan: "examples/first-run/plan.csv",
      roundA: "examples/self-test/round-a.csv",
      roundB: "examples/self-test/round-b.csv",
      targets: "examples/search/targets.example.json",
      license: "LICENSE",
      collection: "搜索证据指南",
      manualRecording: "手动记录指南",
      measurement: "评估指南",
      protocol: "v0.7 自测方案",
      baseline: "docs/gemini-baseline.md",
      pageAudit: "页面审计指南",
      caseGuide: "A/B 可见性案例指南",
    },
    step1Title: "预览 API 计划并区分搜索证据层次",
    step1Lead:
      "在 Node.js 22.14+ 环境下，可直接使用已安装的 {binCmd}，或在源码根目录执行 {npmCi} 和 {npmBuild} 后用 {nodeCli} 运行。以下所有离线步骤均无需 API 密钥，也不会发起隐式外部请求。先用锁定的 10 题自测计划 {selfPlanLink} 对照 {targetsLink} 中的 10 个服务商模板做预演。",
    step1AfterCmd:
      "预演统计 300 次计划 API 请求（30 行 × 10 个模板），不会发起任何网络访问。API 记录在 {productSurface} 中写入 {apiSurface}，并按 {collectionLink} 将搜索证据拆为四个独立层次。",
    step1Bullets: [
      "配置是否开启搜索由目标服务商与布尔字段 {searchField} 决定并写入 {searchMode}，省略 {searchField} 时默认关闭。",
      "是否实际触发搜索记录在 {searchTriggered}，依据工具事件或调用次数标为 {valYes}、{valNo} 或 {valUnknown}，绝不把 {valUnknown} 当作 {valNo}。",
      "检索到的候选来源保存在 {answersDir} 下的 {sourceUrls} 中，列出搜索返回的可识别页面。",
      "结构化引用记录在 {answersDir} 与 CSV 的 {citationUrls} 中。页面进入候选来源并不代表被引用，正文里随意出现的网址也不会自动计为官网引用。",
    ],
    step1Scope:
      "API 返回结果不能代表用户在消费端网页或 App 界面看到的内容。GEO Evidence 不会登录、自动化操作或抓取消费端产品界面。",
    step2Title: "用 record 记录 1 道真实网页回答并离线导入",
    step2Lead:
      "消费端观察应单独建表，把 {productSurface} 设为 {webSurface} 或 {appSurface}，界面未显示模型名时记为 {valUnknown}。首次手动上手时，先用 {firstRunPlanLink} 生成本地离线记录页——它取自 {selfPlanLink} 中的 {b1Code}，且不含任何预填结果。",
    step2AfterRecord:
      "在本地打开 {firstQuestionHtml}，在全新的 Gemini 网页对话中提问 {b1Code}，把真实回答、时间戳、搜索状态（不可观测时选 {valUnknown}）以及每行一条的引用网址粘贴进 {citationUrls}。导出 {answersJson} 到 {privateDir} 后，用 {importCmd} 离线导入（详见{manualRecordingLink}）。",
    step2Awaits:
      "导入生成的 {runsCsv} 会把所有判定列留空，需完成人工复核后才能交给 {measureCmd}。原始回答、截图与浏览器备份请保持私密。",
    step3Title: "计算指标前先人工核验陈述与引用",
    step3Lead:
      "计算任何指标前都必须逐条人工核验产品陈述与 {citationUrls} 中的链接。保持 {answersDir} 内的原始文件不动，对照经核实的事实在 {runsCsv} 副本上标注。你也可以离线运行 {reviewPlanCmd} 起草本地核查清单，但每条建议都必须经人工确认。",
    step3VerifyB1:
      "针对 {b1Code}，请直接对照 {licenseLink} 核验回答：GEO Evidence 采用 MIT 许可证，允许团队在保留版权声明与许可声明的前提下修改和再分发。",
    step3CaseLesson:
      "我们的真实 Gemini API 自测（见{caseGuideLink}与 {baselineLink}）说明了人工核验的必要性：在 B 轮（有效 27/30，3 次发现题超时保留为 {errorVal}）中，{b1Code} 与 {b3Code} 依然未答对（品牌识别 3/9，仅命中 {b2Code}），而且 {d1Third} 引用了本站{pageAuditLink}却推荐了另一款工具。",
    step4Title: "离线运行 A/B 案例演示并分开统计你自己的界面",
    step4CaseLead:
      "与上面的首次上手记录相互独立：你可以直接对脱敏的 A 轮与 B 轮标注文件（{roundALink} 与 {roundBLink}，不含原始回答、无需 API 密钥）离线运行 {measureCmd}，查看真实 API 自测报告。",
    step4OwnLead:
      "接着，将 {firstRunPlanLink} 复制到 {privateDir}，把 {b1Code} 换成你自己的公开站点问题，参照{measurementLink}完成人工核验，再为自己的 {webSurface} CSV 单独生成报告。",
    step4Aside:
      "严禁将 {apiSurface}、{webSurface} 与 {appSurface} 的行合并进同一份 CSV，也不要把 {apiSurface} 文件当作 {webSurface} 报告的基线。跨产品界面的差异不能证明前后改动效果。多轮对照规范与页面静态审计请参阅 {protocolLink} 与{pageAuditLink}。",
  },
  "zh-tw": {
    links: {
      selfPlan: "examples/self-test/plan.csv",
      firstRunPlan: "examples/first-run/plan.csv",
      roundA: "examples/self-test/round-a.csv",
      roundB: "examples/self-test/round-b.csv",
      targets: "examples/search/targets.example.json",
      license: "LICENSE",
      collection: "搜尋證據指南",
      manualRecording: "手動記錄指南",
      measurement: "評估指南",
      protocol: "v0.7 自測方案",
      baseline: "docs/gemini-baseline.md",
      pageAudit: "頁面稽核指南",
      caseGuide: "A/B 可見性案例指南",
    },
    step1Title: "預覽 API 計畫並區分搜尋證據層次",
    step1Lead:
      "在 Node.js 22.14+ 環境下，可直接使用已安裝的 {binCmd}，或在儲存庫根目錄執行 {npmCi} 與 {npmBuild} 後以 {nodeCli} 執行。以下離線步驟均不需要 API 金鑰，也不會發起隱式外部連線。先以鎖定的 10 題計畫表 {selfPlanLink} 對照 {targetsLink} 中的 10 個服務商範本預演。",
    step1AfterCmd:
      "預演計算 300 次計畫 API 請求（30 列 × 10 個範本），不會送出任何網路流量。API 紀錄會在 {productSurface} 寫入 {apiSurface}，並依 {collectionLink} 將搜尋證據拆為四個獨立層次。",
    step1Bullets: [
      "設定是否開啟搜尋由目標服務商與布林欄位 {searchField} 決定並寫入 {searchMode}，省略 {searchField} 時預設關閉。",
      "是否實際觸發搜尋記錄在 {searchTriggered}，依工具事件或呼叫次數標為 {valYes}、{valNo} 或 {valUnknown}，絕不將 {valUnknown} 當作 {valNo}。",
      "檢索到的候選來源儲存在 {answersDir} 下的 {sourceUrls} 中，列出搜尋傳回的可識別頁面。",
      "結構化引用記錄在 {answersDir} 與 CSV 的 {citationUrls} 中。頁面進入候選來源並不代表已被引用，正文裡任意出現的網址也不會自動計為官網引用。",
    ],
    step1Scope:
      "API 回應不能代表使用者在消費端網頁或 App 介面看到的內容。GEO Evidence 不會登入、自動化操作或抓取消費端產品介面。",
    step2Title: "以 record 記錄 1 題真實網頁回答並離線匯入",
    step2Lead:
      "消費端觀察應獨立建表，將 {productSurface} 設為 {webSurface} 或 {appSurface}，介面未顯示模型名時填寫 {valUnknown}。首次手動上手時，先由 {firstRunPlanLink} 產生本機離線記錄頁——它採用 {selfPlanLink} 的 {b1Code}，且不含預填結果。",
    step2AfterRecord:
      "在本機開啟 {firstQuestionHtml}，於全新的 Gemini 網頁對話提問 {b1Code}，將真實回答、時間戳記、搜尋狀態（不可觀測時選 {valUnknown}）及每行一筆的引用網址貼入 {citationUrls}。匯出 {answersJson} 至 {privateDir} 後，以 {importCmd} 離線匯入（見{manualRecordingLink}）。",
    step2Awaits:
      "匯入後的 {runsCsv} 會將所有判定欄位留空，必須先完成人工覆核才能交給 {measureCmd}。原始回答、截圖與瀏覽器備份請維持私密。",
    step3Title: "計算指標前先人工覆核陳述與引用",
    step3Lead:
      "計算任何指標前都必須逐條人工核驗產品陳述與 {citationUrls} 中的連結。保持 {answersDir} 內的原始檔案不動，對照已核實事實在 {runsCsv} 副本上標註。也可離線執行 {reviewPlanCmd} 起草本機核查清單，但所有建議標籤仍須由人工確認。",
    step3VerifyB1:
      "針對 {b1Code}，請直接對照 {licenseLink} 核驗回答：GEO Evidence 採用 MIT 授權條款，允許團隊在保留著作權聲明與授權許可聲明的前提下修改與再散布。",
    step3CaseLesson:
      "我們的真實 Gemini API 自測（見{caseGuideLink}與 {baselineLink}）展現了人工覆核的必要：在 B 輪（有效 27/30，3 次探索題逾時保留為 {errorVal}）中，{b1Code} 與 {b3Code} 仍未答對（品牌辨識 3/9，僅命中 {b2Code}），且 {d1Third} 引用了本站{pageAuditLink}卻推薦了另一款工具。",
    step4Title: "離線執行 A/B 案例示範並分開統計自己的介面",
    step4CaseLead:
      "與上方首次上手流程分開：你可以直接對去敏的 A 輪與 B 輪標註檔（{roundALink} 與 {roundBLink}，無原始回答、免 API 金鑰）離線執行 {measureCmd}，檢視真實 API 自測報告。",
    step4OwnLead:
      "接著將 {firstRunPlanLink} 複製到 {privateDir}，把 {b1Code} 換成你自己公開站點的問題，依{measurementLink}完成人工核驗後，再為自己的 {webSurface} CSV 獨立產生報告。",
    step4Aside:
      "切勿將 {apiSurface}、{webSurface} 與 {appSurface} 的資料混進同一份 CSV，也不要把 {apiSurface} 檔案當作 {webSurface} 報告的基準。跨產品介面的差異無法證明前後改動效果。多輪對照規範與頁面靜態稽核請參閱 {protocolLink} 與{pageAuditLink}。",
  },
  ja: {
    links: {
      selfPlan: "examples/self-test/plan.csv",
      firstRunPlan: "examples/first-run/plan.csv",
      roundA: "examples/self-test/round-a.csv",
      roundB: "examples/self-test/round-b.csv",
      targets: "examples/search/targets.example.json",
      license: "LICENSE",
      collection: "検索エビデンスガイド",
      manualRecording: "手動記録ガイド",
      measurement: "計測ガイド",
      protocol: "v0.7 自己検証プロトコル",
      baseline: "docs/gemini-baseline.md",
      pageAudit: "ページ監査ガイド",
      caseGuide: "A/B 可視性ケースガイド",
    },
    step1Title: "API 計画を事前確認し検索エビデンスを分ける",
    step1Lead:
      "以下の手順は Node.js 22.14+ でインストール済みの {binCmd} を使うか、リポジトリルートで {npmCi} と {npmBuild} を済ませた後に {nodeCli} で実行します。オフライン手順に API キーは不要で、暗黙の外部通信も発生しません。まず固定 10 問の計画表 {selfPlanLink} を {targetsLink} の 10 テンプレートと組み合わせて事前確認します。",
    step1AfterCmd:
      "ドライランでは 300 件の予定 API リクエスト（30 行 × 10 テンプレート）を集計し、外部へは何も送信しません。API 記録は {productSurface} に {apiSurface} を保存し、{collectionLink} に沿って検索エビデンスを 4 層に分けます。",
    step1Bullets: [
      "検索設定の有無は各ターゲットのプロバイダー指定と真偽値 {searchField} から {searchMode} に記録され、{searchField} を省略すると既定でオフになります。",
      "実際に検索が起動したかはツール実行イベントや回数から {searchTriggered} に {valYes}、{valNo}、{valUnknown} のいずれかで記録し、{valUnknown} を {valNo} とはみなしません。",
      "検索で取得された候補ソースは {answersDir} 配下の {sourceUrls} に保存され、識別可能な候補ページを一覧化します。",
      "構造化された引用は {answersDir} と CSV の {citationUrls} に保存されます。取得候補に含まれても引用されない場合があり、本文中の一般的な URL を公式引用として自動計上することはありません。",
    ],
    step1Scope:
      "API の応答結果は一般向け Web やアプリの画面表示の代わりにはなりません。GEO Evidence は一般向け製品へのログイン、操作自動化、スクレイピングを行いません。",
    step2Title: "record で実際の Web 回答を 1 問記録しオフライン取り込みする",
    step2Lead:
      "一般向け画面の観察は別ファイルで管理し、{productSurface} を {webSurface} または {appSurface} に設定します。モデル名が表示されない場合は {valUnknown} と記録してください。最初の手動記録では、{selfPlanLink} の {b1Code} を採用し結果が事前入力されていない {firstRunPlanLink} からローカルレコーダーを生成します。",
    step2AfterRecord:
      "ローカルで {firstQuestionHtml} を開き、新規の Gemini Web チャットで {b1Code} を質問して、実際の回答・日時・検索状態（確認できない場合は {valUnknown}）・1 行 1 URL の {citationUrls} を記録します。{answersJson} を {privateDir} に保存してから {importCmd} でオフライン取り込みしてください（{manualRecordingLink}参照）。",
    step2Awaits:
      "取り込んだ {runsCsv} は判定列が空欄のまま保存されるため、人手レビューを済ませるまで {measureCmd} には渡せません。生の回答・スクリーンショット・バックアップは非公開で保管してください。",
    step3Title: "採点前に主張と引用を人手で検証する",
    step3Lead:
      "指標を算出する前に、すべての主張と {citationUrls} の各リンクを人手で検証する必要があります。{answersDir} 内の生データは変更せず、検証済み事実と照合して {runsCsv} の複製にラベルを記入してください。{reviewPlanCmd} はローカル確認表の補助としてオフライン実行できますが、提案は必ず人間が確認します。",
    step3VerifyB1:
      "{b1Code} については {licenseLink} と直接照合します。GEO Evidence は MIT ライセンスであり、著作権表示と許諾表示を保持すれば改変・再配布が可能です。",
    step3CaseLesson:
      "実際の Gemini API 自己検証（{caseGuideLink}および {baselineLink}）でも人手確認の重要性が示されています。Round B（有効 27/30、探索タイムアウト 3 件を {errorVal} 保持）でも {b1Code} と {b3Code} は未達のまま（ブランド認識 3/9 は {b2Code} のみ）であり、{d1Third} は当サイトの{pageAuditLink}を引用しながら別のツールを推薦しました。",
    step4Title: "オフライン A/B デモを実行し自社画面は別に計測する",
    step4CaseLead:
      "初回の手動記録とは別に、サニタイズ済みの Round A / Round B ラベル CSV（{roundALink} と {roundBLink}、生回答なし・API キー不要）へ {measureCmd} をオフライン実行し、実測 API レポートを確認できます。",
    step4OwnLead:
      "次に {firstRunPlanLink} を {privateDir} へ複製し、{b1Code} を自社公開サイト向けの質問に置き換え、{measurementLink} に沿って人手検証したうえで自身の {webSurface} CSV を単独レポートとして計測します。",
    step4Aside:
      "{apiSurface}、{webSurface}、{appSurface} の行を 1 つの CSV に混ぜないでください。また、{apiSurface} ファイルを {webSurface} レポートの基準に指定してはいけません。異なる {productSurface} 間の差は変更前後の効果を示しません。複数ラウンド管理と静的ページ監査は {protocolLink} と{pageAuditLink}を参照してください。",
  },
  ko: {
    links: {
      selfPlan: "examples/self-test/plan.csv",
      firstRunPlan: "examples/first-run/plan.csv",
      roundA: "examples/self-test/round-a.csv",
      roundB: "examples/self-test/round-b.csv",
      targets: "examples/search/targets.example.json",
      license: "LICENSE",
      collection: "검색 근거 가이드",
      manualRecording: "수동 기록 가이드",
      measurement: "측정 가이드",
      protocol: "v0.7 자체 테스트 프로토콜",
      baseline: "docs/gemini-baseline.md",
      pageAudit: "페이지 감사 가이드",
      caseGuide: "A/B 가시성 사례 가이드",
    },
    step1Title: "API 계획을 미리 점검하고 검색 근거를 구분하기",
    step1Lead:
      "아래 명령은 Node.js 22.14+에서 설치된 {binCmd} 명령을 사용하거나, 저장소 루트에서 {npmCi}와 {npmBuild}를 마친 뒤 {nodeCli}로 실행합니다. 오프라인 단계에는 API 키가 필요 없으며 암묵적인 외부 호출도 발생하지 않습니다. 먼저 고정 10문항 계획표 {selfPlanLink}와 {targetsLink}의 제공업체 템플릿 10개를 드라이런으로 확인하세요.",
    step1AfterCmd:
      "드라이런은 예정 API 요청 300건(30행 × 10개 템플릿)만 집계하며 네트워크 요청을 보내지 않습니다. API 기록은 {productSurface} 열에 {apiSurface}를 저장하고 {collectionLink} 기준에 따라 검색 근거를 네 단계로 분리합니다.",
    step1Bullets: [
      "검색 설정 여부는 대상 설정의 제공업체와 불리언 필드 {searchField}에 따라 {searchMode}에 기록되며, {searchField}를 생략하면 기본으로 꺼집니다.",
      "실제 검색 실행 여부는 도구 호출 이벤트나 횟수를 기준으로 {searchTriggered}에 {valYes}, {valNo}, {valUnknown}으로 기록하며, {valUnknown}을 {valNo}로 간주하지 않습니다.",
      "검색으로 수집된 후보 출처는 {answersDir} 아래 {sourceUrls}에 저장되어 식별 가능한 후보 페이지를 보관합니다.",
      "구조화된 인용은 {answersDir}와 CSV의 {citationUrls}에 따로 저장됩니다. 후보 출처에 포함되었더라도 인용되지 않을 수 있으며, 본문에 단순 표기된 URL을 공식 인용으로 자동 집계하지 않습니다.",
    ],
    step1Scope:
      "API 응답은 일반 사용자가 웹이나 앱 화면에서 보는 결과를 대신하지 못합니다. GEO Evidence는 소비자 제품에 로그인하거나 자동 조작 및 스크래핑을 수행하지 않습니다.",
    step2Title: "record로 실제 웹 답변 1문항을 기록하고 오프라인 가져오기",
    step2Lead:
      "소비자 화면 관찰은 별도 계획표에 정리하고 {productSurface}를 {webSurface} 또는 {appSurface}로 지정합니다. 인터페이스에 모델명이 보이지 않으면 {valUnknown}으로 적습니다. 첫 수동 기록은 {selfPlanLink}의 {b1Code} 문항을 담고 사전 입력 결과가 없는 {firstRunPlanLink}로 로컬 레코더를 생성해 시작하세요.",
    step2AfterRecord:
      "로컬에서 {firstQuestionHtml}을 열고 새 Gemini 웹 채팅에서 {b1Code}을 질문한 뒤, 실제 답변·시각·검색 상태(확인 불가 시 {valUnknown})·한 줄당 하나씩의 {citationUrls}를 입력합니다. {answersJson}을 {privateDir}에 저장한 다음 {importCmd}로 오프라인 가져오기 하세요({manualRecordingLink} 참고).",
    step2Awaits:
      "가져온 {runsCsv}는 모든 검토 열이 비어 있으므로 사람의 검토를 마칠 때까지 {measureCmd}에 바로 넘길 수 없습니다. 원문 답변, 스크린샷, 브라우저 백업은 비공개로 보관하세요.",
    step3Title: "채점 전 주장과 인용을 직접 검증하기",
    step3Lead:
      "지표를 계산하기 전에 모든 제품 주장과 {citationUrls}의 링크를 사람이 직접 확인해야 합니다. {answersDir}의 원본 파일은 그대로 두고 검증된 사실과 대조해 {runsCsv} 사본에 판정을 기입하세요. {reviewPlanCmd}로 로컬 체크리스트를 오프라인 초안 생성할 수 있지만 최종 판정은 반드시 사람이 확인해야 합니다.",
    step3VerifyB1:
      "{b1Code} 답변은 {licenseLink}와 직접 대조하세요. GEO Evidence는 MIT 라이선스를 사용하며 저작권 표시와 허가 고지를 유지하면 수정 및 재배포할 수 있습니다.",
    step3CaseLesson:
      "실제 Gemini API 자체 테스트({caseGuideLink} 및 {baselineLink})가 수동 검토의 이유를 보여 줍니다. Round B(유효 27/30, 탐색 시간 초과 3건 {errorVal} 유지)에서도 {b1Code}과 {b3Code}는 여전히 놓쳤고(브랜드 인식 3/9, {b2Code}만 통과), {d1Third}는 우리 {pageAuditLink}를 인용하면서도 다른 도구를 추천했습니다.",
    step4Title: "오프라인 A/B 사례 데모 실행 및 자사 표면 별도 측정",
    step4CaseLead:
      "첫 수동 기록과 별개로, 비식별 Round A 및 Round B 라벨 CSV({roundALink}, {roundBLink}, 원문 답변 없음·API 키 불필요)에 {measureCmd}를 오프라인 실행해 실제 API 자체 테스트 리포트를 확인할 수 있습니다.",
    step4OwnLead:
      "이어서 {firstRunPlanLink}을 {privateDir}로 복사해 {b1Code}을 자사 공개 사이트 질문으로 바꾸고, {measurementLink} 기준에 따라 검토한 뒤 본인의 {webSurface} CSV를 별도 리포트로 측정하세요.",
    step4Aside:
      "{apiSurface}, {webSurface}, {appSurface} 행을 하나의 CSV에 합치지 말고, {apiSurface} 파일을 {webSurface} 리포트의 기준선으로 넘기지 마세요. 서로 다른 {productSurface} 사이의 차이는 변경 전후 개선을 입증하지 못합니다. 다회차 통제 기준과 정적 페이지 감사는 {protocolLink}과 {pageAuditLink}에서 확인하세요.",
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
  const isZhCn = localeId === "zh-cn";
  const route =
    locale && typeof locale.route === "string"
      ? locale.route
      : (DEFAULT_ROUTES[localeId] ?? "/");

  const inlineCode = (text) => `<code>${esc(text)}</code>`;
  const anchor = (href, label) => `<a href="${esc(href)}">${esc(label)}</a>`;
  const cmdBlock = (cmd) => `<pre tabindex="0"><code>${esc(cmd)}</code></pre>`;

  const manualLinkHref = isZhCn
    ? `${BLOB_URL}/docs/zh-CN/manual-recording.md`
    : LINKS.manualRecording;

  const tokens = {
    binCmd: inlineCode("geo-evidence"),
    nodeCli: inlineCode("node dist/cli.js"),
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
    errorVal: inlineCode("error"),
    sourceUrls: inlineCode("source_urls"),
    citationUrls: inlineCode("citation_urls"),
    answersDir: inlineCode("answers/"),
    privateDir: inlineCode("private/"),
    firstQuestionHtml: inlineCode("first-question.html"),
    answersJson: inlineCode("answers.json"),
    runsCsv: inlineCode("runs.csv"),
    importCmd: inlineCode("import"),
    measureCmd: inlineCode("measure"),
    reviewPlanCmd: inlineCode("review-plan"),
    b1Code: inlineCode("B1"),
    b2Code: inlineCode("B2"),
    b3Code: inlineCode("B3"),
    d1Third: inlineCode("D1 #3"),
    selfPlanLink: anchor(LINKS.selfPlan, copy.links.selfPlan),
    firstRunPlanLink: anchor(LINKS.firstRunPlan, copy.links.firstRunPlan),
    roundALink: anchor(LINKS.roundA, copy.links.roundA),
    roundBLink: anchor(LINKS.roundB, copy.links.roundB),
    targetsLink: anchor(LINKS.targets, copy.links.targets),
    licenseLink: anchor(LINKS.license, copy.links.license),
    collectionLink: anchor(LINKS.collection, copy.links.collection),
    manualRecordingLink: anchor(manualLinkHref, copy.links.manualRecording),
    measurementLink: anchor(LINKS.measurement, copy.links.measurement),
    protocolLink: anchor(LINKS.protocol, copy.links.protocol),
    baselineLink: anchor(LINKS.baseline, copy.links.baseline),
    pageAuditLink: anchor(`${route}guides/page-audit/`, copy.links.pageAudit),
    caseGuideLink: anchor(`${route}guides/visibility-baseline/`, copy.links.caseGuide),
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
    `  ${cmdBlock(COMMANDS.recordFirst)}`,
    p(copy.step2AfterRecord),
    `  ${cmdBlock(COMMANDS.importFirst)}`,
    p(copy.step2Awaits),
    `</section>`,
    `<section class="guide-step">`,
    `  <h2>${esc(copy.step3Title)}</h2>`,
    p(copy.step3Lead),
    p(copy.step3VerifyB1),
    p(copy.step3CaseLesson),
    `</section>`,
    `<section class="guide-step">`,
    `  <h2>${esc(copy.step4Title)}</h2>`,
    p(copy.step4CaseLead),
    `  ${cmdBlock(COMMANDS.measureCase)}`,
    p(copy.step4OwnLead),
    `  ${cmdBlock(COMMANDS.measureOwnWeb)}`,
    `  <aside>`,
    `    <p>${formatInline(copy.step4Aside, tokens, esc)}</p>`,
    `  </aside>`,
    `</section>`,
  ].join("\n");
}
