const REPO_URL = "https://github.com/AlureLove/geo-evidence";
const BLOB_URL = `${REPO_URL}/blob/main`;

const FIRST_AUDIT_COMMANDS = [
  "node dist/cli.js audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html",
].join("\n");

const DIFF_COMMANDS = [
  "mkdir -p private/page-audit",
  "node dist/cli.js audit https://your-site.example/ -f json -o private/page-audit/before.json",
  "node dist/cli.js audit https://your-site.example/ -f json -o private/page-audit/after.json",
  "node dist/cli.js diff private/page-audit/before.json private/page-audit/after.json -f html -o private/page-audit/change.html",
].join("\n");

const RENDER_COMMANDS = [
  "node dist/cli.js render https://your-site.example/ --wait-ms 1500 -f html -o private/page-audit/render.html",
].join("\n");

const COPY = {
  en: {
    step1Heading: "Run your first online static audit",
    step1Intro:
      "Run these commands with Node.js 22.14+ using an installed geo-evidence binary or a source checkout after npm ci and npm run build (node dist/cli.js). No API key, browser, or implicit external call is required. Start with a public online audit of https://geo-evidence-y1u.pages.dev/ and open first-audit.html.",
    step1Body:
      "The audit command follows redirects, records target.finalUrl, and inspects initial HTML without running page scripts. In parallel, it checks robots.txt, sitemap.xml, and llms.txt at the final origin root. Clean static HTML and sitemap checks confirm what the page exposes—not proof of crawling or indexing.",
    step1Bullets: [
      "Initial HTML checks cover static-visible-text, heading-h1, page-title, meta-description, canonical-url, html-lang, hreflang-alternates, image-alt, visible-links, open-graph, json-ld, and robots-noindex.",
      "Root discovery checks read robots-txt, crawler-access, sitemap-xml, and llms-txt, rejecting homepage HTML fallbacks that return status 200. A missing optional llms.txt is not a critical error, and a sitemap can live at another path.",
      "Exit code 0 means the scan completed even when checks report warnings or failures. Save HTML for readable evidence review and JSON for offline before-and-after diffs.",
    ],
    step1LinkBefore: "Read the full check list and request limits in the ",
    step1LinkLabel: "page audit documentation",
    step1LinkAfter: " on GitHub.",

    step2Heading: "Repeat on your own URL and diff snapshots offline",
    step2Intro:
      "Replace the placeholder URL below with a public page you own, save a JSON baseline under private/ before editing, capture an after snapshot on the exact same URL once deployed, and compare both files locally with diff. The diff command runs completely offline without sending network requests.",
    step2Body:
      "Check warnings and comparable first when opening the diff report. Directional improvement and regression labels across fail, warn, and pass apply only when both snapshots share the same final URL, tool version, and report schema version in chronological order. If any of those drift, diff preserves the raw check changes while withholding directional verdicts.",
    step2Aside:
      "Why diff matters: moving product specs into initial HTML can improve static-visible-text while a template edit accidentally drops or mispoints the canonical tag, sending canonical-url from pass to warn or fail. Comparing before.json and after.json offline catches that regression before anyone assumes a release is clean.",
    step2LinkBefore: "See comparability rules and exit codes in the ",
    step2LinkLabel: "retesting documentation",
    step2LinkAfter: " on GitHub.",

    step3Heading: "Compare initial HTML with the rendered DOM",
    step3Intro:
      "When headings, body copy, links, canonical tags, or JSON-LD depend on client-side JavaScript, run render against the same trusted URL you own. It compares 12 HTML page checks between the initial document response and the live rendered DOM during one Chromium navigation, skipping the three root site files.",
    step3Chrome:
      "Only render needs a browser. GEO Evidence does not download one, so it launches a locally installed Google Chrome by default or a compatible Chromium binary passed via --browser-path. Regular audit and diff runs work on machines without Chrome.",
    step3Wait:
      "By default render waits 1000 ms after DOMContentLoaded, with an allowed range of 0 to 10000 ms via --wait-ms. Because the page executes scripts and loads subresources, limit render to trusted pages, record the browser version and landing URL, and re-check manually if dynamic content keeps shifting.",
    step3LinkBefore: "Review browser options and rendered check scope in the ",
    step3LinkLabel: "CLI guide",
    step3LinkAfter: " on GitHub.",

    step4Heading: "Apply human judgement and move to answer capture",
    step4Judgement:
      "Automated checks surface observable signals, not business intent. Confirm whether a robots-noindex directive or a crawler-access block exists on purpose before removing it, and inspect the underlying evidence behind info, added, or removed items because a lifted restriction and a failed robots.txt fetch mean very different things.",
    step4Limits:
      "Keep files under private/ out of version control because reports can include URLs, local paths, and page excerpts. Clean audit, diff, and render reports verify what a page exposes, yet they never guarantee crawling, indexing, rankings, AI citations, or sales.",
    step4Next:
      "Once static page facts are verified, continue to manual one-question capture with record examples/first-run/plan.csv -o first-question.html and verify real AI answers by hand before computing metrics.",
    step4GuideBefore: "Continue with the ",
    step4GuideLabel: "guide to API search and manual web observations",
    step4GuideAfter: ".",
    step4CaseBefore: "See how this guide was cited without recommending us in the ",
    step4CaseLabel: "Gemini A/B visibility case guide",
    step4CaseAfter: ".",
    step4RepoBefore: "Browse the public source code and MIT license on ",
    step4RepoLabel: "GitHub AlureLove/geo-evidence",
    step4RepoAfter: ".",
  },

  "zh-cn": {
    step1Heading: "先完成你的第一次在线静态审计",
    step1Intro:
      "在 Node.js 22.14+ 环境下，使用已安装的 geo-evidence 命令，或在源码根目录执行 npm ci 与 npm run build 后用 node dist/cli.js 运行。无需 API 密钥、无需浏览器，也不会发起隐式外部请求。先对公开站点 https://geo-evidence-y1u.pages.dev/ 运行审计并打开 first-audit.html。",
    step1Body:
      "audit 命令会跟随重定向并记录 target.finalUrl，在不执行页面脚本的前提下检查初始 HTML，同时并行探测最终站点根路径下的 robots.txt、sitemap.xml 和 llms.txt。静态 HTML 与站点地图检查通过只说明页面暴露清晰，不能证明已被抓取或收录。",
    step1Bullets: [
      "初始 HTML 检查覆盖 static-visible-text、heading-h1、page-title、meta-description、canonical-url、html-lang、hreflang-alternates、image-alt、visible-links、open-graph、json-ld 和 robots-noindex。",
      "根路径检查读取 robots-txt、crawler-access、sitemap-xml 和 llms-txt，不会把返回状态码 200 的首页回退 HTML 误判为有效文件。缺少可选的 llms.txt 不属于关键错误，站点地图也可能位于其他路径。",
      "退出码 0 表示扫描已完成，即使报告中存在警告或失败项。保存 HTML 便于人工查阅证据，保存 JSON 用于离线前后对比。",
    ],
    step1LinkBefore: "完整检查项与请求超时上限见 GitHub 上的",
    step1LinkLabel: "页面静态审计文档",
    step1LinkAfter: "。",

    step2Heading: "换成你自己的网址并离线对比快照",
    step2Intro:
      "把下面命令中的占位网址替换为你自己拥有的公开页面：改版前在 private/ 下保存 JSON 基线，上线后对完全相同的网址再采集一份快照，并用 diff 在本地离线比较。diff 只读取本地文件，不发起任何网络请求。",
    step2Body:
      "打开对比报告后请先看 warnings 和 comparable。只有两份快照的最终网址、工具版本和报告格式版本一致，且采集时间顺序正确时，fail、warn、pass 之间的改善与退化判断才生效。只要其中任一条件不一致，diff 会保留具体变化条目，但暂停方向性结论。",
    step2Aside:
      "为什么需要 diff：把产品规格写进初始 HTML 可以改善 static-visible-text，但如果模板修改顺带删掉了规范标签或写错地址，canonical-url 会从 pass 降为 warn 或 fail。离线比对 before.json 和 after.json 可以立刻暴露这类回归。",
    step2LinkBefore: "可比性判定与退出码说明见 GitHub 上的",
    step2LinkLabel: "改版复测文档",
    step2LinkAfter: "。",

    step3Heading: "将初始 HTML 与 Chromium 渲染后的 DOM 对照",
    step3Intro:
      "如果页面标题、正文、链接、canonical 标签或 JSON-LD 依赖客户端 JavaScript 注入，可以对同一可信自有网址运行 render。它在一次 Chromium 导航中比较初始文档响应与实时渲染 DOM 的 12 项页面检查，不再重复探测三个站点根文件。",
    step3Chrome:
      "只有 render 需要浏览器。GEO Evidence 不会自动下载浏览器，默认调用本机已安装的 Google Chrome，也可通过 --browser-path 指定兼容的 Chromium 可执行文件。没有安装 Chrome 的环境依然可以正常运行 audit 和 diff。",
    step3Wait:
      "render 默认在 DOMContentLoaded 后等待 1000 毫秒，可通过 --wait-ms 设置 0 至 10000 毫秒的等待时间。由于该命令会执行页面脚本并加载子资源，请仅对自有可信页面运行，记录浏览器版本与落地网址，并在动态内容持续变化时辅以人工核查。",
    step3LinkBefore: "浏览器参数与渲染对照边界见 GitHub 上的",
    step3LinkLabel: "CLI 使用指南",
    step3LinkAfter: "。",

    step4Heading: "结合人工判断并进入真实回答记录",
    step4Judgement:
      "自动化检查只能展示页面暴露出的技术信号，无法替代业务判断。修改 robots-noindex 或 crawler-access 限制前，请先确认规则是否是有意设置。查看 diff 中的 info、新增或消失项时也要核对原始证据，因为主动放开访问限制与 robots.txt 拉取失败含义截然不同。",
    step4Limits:
      "private/ 目录下的报告可能包含网址、本机路径与页面摘录，请保持私密且不要提交进版本库。audit、diff 和 render 全部通过只能说明页面信息清晰可见，并不能保证搜索引擎抓取、收录、排名、AI 引用或实际成交。",
    step4Next:
      "确认页面静态事实无误后，接着运行 record examples/first-run/plan.csv -o first-question.html 记录 1 道真实手动回答，并在计算任何指标前逐条人工核验。",
    step4GuideBefore: "下一步请阅读",
    step4GuideLabel: "API 搜索与手动网页观察指南",
    step4GuideAfter: "。",
    step4CaseBefore: "查看本指南被引用但未推荐我们的真实记录：",
    step4CaseLabel: "Gemini A/B 可见性实测案例指南",
    step4CaseAfter: "。",
    step4RepoBefore: "查看公开源码与 MIT 许可证请访问 GitHub 仓库 ",
    step4RepoLabel: "AlureLove/geo-evidence",
    step4RepoAfter: "。",
  },

  "zh-tw": {
    step1Heading: "先完成你的第一次線上靜態稽核",
    step1Intro:
      "在 Node.js 22.14+ 環境下，使用已安裝的 geo-evidence 指令，或在儲存庫根目錄執行 npm ci 與 npm run build 後以 node dist/cli.js 執行。無需 API 金鑰、瀏覽器或隱式外部連線。先對公開網站 https://geo-evidence-y1u.pages.dev/ 執行稽核並開啟 first-audit.html。",
    step1Body:
      "audit 指令會跟隨重新導向並記錄 target.finalUrl，在不執行頁面腳本的情況下檢查初始 HTML，同時平行探測最終站點根路徑的 robots.txt、sitemap.xml 與 llms.txt。靜態 HTML 與網站地圖檢查通過只代表頁面公開內容清晰，並非已被抓取或收錄的證明。",
    step1Bullets: [
      "初始 HTML 檢查涵蓋 static-visible-text、heading-h1、page-title、meta-description、canonical-url、html-lang、hreflang-alternates、image-alt、visible-links、open-graph、json-ld 與 robots-noindex。",
      "根路徑檢查讀取 robots-txt、crawler-access、sitemap-xml 與 llms-txt，不會將回傳狀態碼 200 的首頁回退 HTML 誤判為有效檔案。缺少選用的 llms.txt 不算嚴重錯誤，網站地圖也可能放在其他路徑。",
      "結束代碼 0 代表掃描已完成，即使報告含有警告或失敗項目亦然。保存 HTML 方便人工檢視證據，保存 JSON 供離線前後比對。",
    ],
    step1LinkBefore: "完整檢查清單與逾時上限請見 GitHub 上的",
    step1LinkLabel: "頁面靜態稽核文件（英文）",
    step1LinkAfter: "。",

    step2Heading: "換成你自己的網址並離線比對快照",
    step2Intro:
      "將下方指令中的佔位網址換成你自己擁有的公開頁面：改版前於 private/ 保存 JSON 基準，上線後對完全相同的網址再擷取一份快照，並用 diff 在本機離線比對。diff 只讀取本機檔案，不會發出任何網路請求。",
    step2Body:
      "開啟差異報告時請先查看 warnings 與 comparable。唯有兩份快照的最終網址、工具版本與報告格式版本一致，且時間先後正確時，fail、warn、pass 之間的改善與退化標記才會套用。只要條件不符，diff 會保留原始項目變更，但暫停方向性判定。",
    step2Aside:
      "為何需要 diff：把產品規格寫進初始 HTML 可改善 static-visible-text，但版型修改若不小心刪掉或寫錯規範標籤，canonical-url 會從 pass 掉到 warn 或 fail。離線比對 before.json 與 after.json 就能立刻發現這類退化。",
    step2LinkBefore: "可比性規則與結束代碼詳見 GitHub 上的",
    step2LinkLabel: "複測文件（英文）",
    step2LinkAfter: "。",

    step3Heading: "將初始 HTML 與 Chromium 渲染後的 DOM 對照",
    step3Intro:
      "若標題、內文、連結、canonical 標籤或 JSON-LD 依賴前端 JavaScript 動態產生，可對同一可信自有網址執行 render。它會在單次 Chromium 瀏覽中比對初始文件回應與即時渲染 DOM 的 12 項頁面檢查，並略過三個站點根檔案。",
    step3Chrome:
      "只有 render 需要瀏覽器。GEO Evidence 不會自行下載瀏覽器，預設呼叫本機已安裝的 Google Chrome，也可透過 --browser-path 指定相容的 Chromium 執行檔。沒有安裝 Chrome 的機器依然能正常執行 audit 與 diff。",
    step3Wait:
      "render 預設在 DOMContentLoaded 後等待 1000 毫秒，可透過 --wait-ms 調整為 0 至 10000 毫秒。因為頁面會執行腳本並載入子資源，請僅對自有可信網址執行，記錄瀏覽器版本與落地網址，並在動態內容持續變動時以人工複查確認。",
    step3LinkBefore: "瀏覽器參數與渲染對照範圍請參閱 GitHub 上的",
    step3LinkLabel: "CLI 指南（英文）",
    step3LinkAfter: "。",

    step4Heading: "結合人工判斷並進入真實回答記錄",
    step4Judgement:
      "自動化檢查呈現的是可觀測的技術訊號，無法取代業務判斷。調整 robots-noindex 或 crawler-access 規則前，請先確認限制是否出自刻意規劃。檢視 diff 中的 info、新增或消失項目時也須核對底層證據，因為移除封鎖規則與讀取 robots.txt 失敗意義完全不同。",
    step4Limits:
      "private/ 目錄下的報告可能包含網址、本機路徑與頁面摘錄，請保持私密且勿納入版本控制。audit、diff 與 render 全部通過只能確認頁面公開內容清楚可讀，並不能保證搜尋引擎抓取、收錄、排名、AI 引用或銷售成長。",
    step4Next:
      "確認頁面靜態事實無誤後，繼續以 record examples/first-run/plan.csv -o first-question.html 記錄 1 題真實手動回答，並在計算任何指標前逐條人工覆核。",
    step4GuideBefore: "下一步可閱讀",
    step4GuideLabel: "API 搜尋與手動網頁觀察指南",
    step4GuideAfter: "。",
    step4CaseBefore: "檢視本指南被引用卻未推薦我們的實測紀錄：",
    step4CaseLabel: "Gemini A/B 可見性實測案例指南",
    step4CaseAfter: "。",
    step4RepoBefore: "檢視公開原始碼與 MIT 授權條款請前往 GitHub 儲存庫 ",
    step4RepoLabel: "AlureLove/geo-evidence",
    step4RepoAfter: "。",
  },

  ja: {
    step1Heading: "最初のオンライン静的監査を実行する",
    step1Intro:
      "Node.js 22.14+ でインストール済みの geo-evidence コマンドを使うか、npm ci と npm run build 済みのリポジトリルートから node dist/cli.js を実行します。API キー・ブラウザ・暗黙の外部通信はいずれも不要です。まず公開サイト https://geo-evidence-y1u.pages.dev/ を監査し、first-audit.html を開いて確認します。",
    step1Body:
      "audit コマンドはリダイレクトを追跡して target.finalUrl を記録し、ページのスクリプトを実行せずに初期 HTML を検査します。あわせて最終オリジンのルートにある robots.txt、sitemap.xml、llms.txt を並列で確認します。静的 HTML とサイトマップの確認通過は公開状態の検証であり、クロールやインデックス登録の証明ではありません。",
    step1Bullets: [
      "初期 HTML では static-visible-text、heading-h1、page-title、meta-description、canonical-url、html-lang、hreflang-alternates、image-alt、visible-links、open-graph、json-ld、robots-noindex を検査します。",
      "ルートファイル検査は robots-txt、crawler-access、sitemap-xml、llms-txt を確認し、ステータス 200 でトップページの HTML を返すフォールバックを有効ファイルと誤認しません。任意の llms.txt がなくても重大エラーにならず、サイトマップは別のパスに置かれている場合もあります。",
      "警告や失敗項目があってもスキャン自体が完了すれば終了コードは 0 です。目視確認用の HTML と、オフライン前後比較用の JSON を保存してください。",
    ],
    step1LinkBefore: "全チェック項目とタイムアウト上限は GitHub の",
    step1LinkLabel: "ページ監査ドキュメント（英語）",
    step1LinkAfter: "で確認できます。",

    step2Heading: "自社 URL で繰り返し、オフラインで差分を取る",
    step2Intro:
      "下のプレースホルダー URL を自社管理の公開ページに置き換え、編集前に private/ へ JSON ベースラインを保存します。公開後に同じ URL で 2 つ目のスナップショットを取得し、diff でローカル比較してください。diff は通信を行いません。",
    step2Body:
      "差分レポートを開いたら、最初に warnings と comparable を確認してください。fail、warn、pass の改善や悪化の判定は、最終 URL、ツールバージョン、レポートスキーマバージョンが一致し、取得時刻が時系列順である場合にだけ適用されます。条件がずれると、個別の変更内容は保持しつつ方向性の判定は保留されます。",
    step2Aside:
      "diff が重要な理由：製品仕様を初期 HTML に追加して static-visible-text が改善しても、テンプレート編集ミスで canonical タグが消えたり別 URL を指したりして canonical-url が pass から warn または fail に下がることがあります。before.json と after.json のオフライン比較で直ちに検知できます。",
    step2LinkBefore: "比較条件と終了コードの仕様は GitHub の",
    step2LinkLabel: "再検証ドキュメント（英語）",
    step2LinkAfter: "を参照してください。",

    step3Heading: "初期 HTML と Chromium のレンダリング済み DOM を比較する",
    step3Intro:
      "見出し、本文、リンク、canonical タグ、JSON-LD がクライアント側の JavaScript に依存している場合は、信頼できる自社 URL に対して render を実行します。1 回の Chromium ナビゲーション内で初期ドキュメント応答と描画後 DOM の 12 項目を比較し、3 つのサイトルートファイルは対象外とします。",
    step3Chrome:
      "ブラウザが必要なのは render だけです。GEO Evidence はブラウザを自動ダウンロードせず、既定ではローカルの Google Chrome を起動し、別の実行ファイルを使う場合は --browser-path で互換 Chromium を指定します。Chrome がない環境でも audit と diff は問題なく動きます。",
    step3Wait:
      "既定では DOMContentLoaded の後に 1000 ミリ秒待機し、--wait-ms で 0 から 10000 ミリ秒の範囲を指定できます。スクリプトを実行しサブリソースも読み込むため、自社管理の信頼できるページだけに使い、ブラウザバージョンと到達 URL を記録したうえで、動的に変わり続ける要素は人の目で確認してください。",
    step3LinkBefore: "ブラウザ指定と描画比較の詳細は GitHub の",
    step3LinkLabel: "CLI ガイド（英語）",
    step3LinkAfter: "に記載しています。",

    step4Heading: "人手の判断を加え、実際の回答記録へ進む",
    step4Judgement:
      "自動チェックが示すのは観測できた技術シグナルであり、運用上の意図ではありません。robots-noindex や crawler-access の制限を外す前に意図的な設定かどうかを確かめてください。diff の info 項目や追加・消失した項目も、制限解除と robots.txt 取得失敗を混同しないよう根拠まで確認してください。",
    step4Limits:
      "private/ 配下のレポートには URL、ローカルパス、ページ抜粋が含まれるため、バージョン管理に入れず非公開で扱ってください。audit、diff、render に問題がなくても、ページが公開している事実を確認できただけであり、クロール、インデックス登録、検索順位、AI による引用、売上を保証するものではありません。",
    step4Next:
      "ページの記載事実を確認できたら、record examples/first-run/plan.csv -o first-question.html で 1 問の手動回答記録へ進み、指標集計前に人手で検証してください。",
    step4GuideBefore: "次のステップとして",
    step4GuideLabel: "API 検索と手動 Web 観察ガイド",
    step4GuideAfter: "を参照してください。",
    step4CaseBefore: "本ガイドが引用されつつ別ツールが推薦された実例は",
    step4CaseLabel: "Gemini A/B 可視性実測ケースガイド",
    step4CaseAfter: "で確認できます。",
    step4RepoBefore: "公開ソースコードと MIT ライセンスは GitHub の ",
    step4RepoLabel: "AlureLove/geo-evidence",
    step4RepoAfter: " で確認できます。",
  },

  ko: {
    step1Heading: "첫 온라인 정적 감사 실행하기",
    step1Intro:
      "Node.js 22.14+ 환경에서 설치된 geo-evidence 명령을 사용하거나, npm ci와 npm run build를 마친 저장소 루트에서 node dist/cli.js로 실행하세요. API 키, 브라우저, 암묵적인 외부 호출이 모두 필요하지 않습니다. 먼저 공개 사이트 https://geo-evidence-y1u.pages.dev/ 를 감사하고 first-audit.html을 열어 확인하세요.",
    step1Body:
      "audit 명령은 리디렉션을 따라가 target.finalUrl을 기록하고 페이지 스크립트를 실행하지 않은 채 초기 HTML을 검사합니다. 동시에 최종 오리진 루트의 robots.txt, sitemap.xml, llms.txt를 병렬로 확인합니다. 정적 HTML과 사이트맵 통과는 페이지 노출 확인일 뿐 크롤링이나 색인의 증거가 아닙니다.",
    step1Bullets: [
      "초기 HTML 점검은 static-visible-text, heading-h1, page-title, meta-description, canonical-url, html-lang, hreflang-alternates, image-alt, visible-links, open-graph, json-ld, robots-noindex 항목을 다룹니다.",
      "루트 파일 점검은 robots-txt, crawler-access, sitemap-xml, llms-txt를 읽으며, 상태 코드 200으로 홈페이지 HTML을 반환하는 폴백 응답을 정상 파일로 오인하지 않습니다. 선택 사항인 llms.txt가 없어도 치명적인 오류가 아니며 사이트맵은 다른 경로에 있을 수 있습니다.",
      "경고나 실패 항목이 발견되어도 스캔이 정상 완료되면 종료 코드는 0입니다. 검토용 HTML과 오프라인 전후 비교용 JSON을 함께 저장해 두세요.",
    ],
    step1LinkBefore: "전체 점검 항목과 요청 제한은 GitHub의 ",
    step1LinkLabel: "페이지 감사 문서(영어)",
    step1LinkAfter: "에서 확인할 수 있습니다.",

    step2Heading: "내 URL에 반복하고 스냅샷을 오프라인 비교하기",
    step2Intro:
      "아래 명령의 예시 URL을 직접 소유한 공개 페이지로 바꾸고, 수정 전에 private/ 아래에 JSON 기준 스냅샷을 저장하세요. 배포 후 같은 URL로 두 번째 스냅샷을 저장해 diff로 로컬 비교합니다. diff는 네트워크 요청을 보내지 않습니다.",
    step2Body:
      "비교 리포트를 열면 warnings와 comparable부터 확인하세요. fail, warn, pass 간의 개선 또는 회귀 판정은 두 스냅샷의 최종 URL, 도구 버전, 리포트 스키마 버전이 같고 시간 순서가 맞을 때만 적용됩니다. 조건이 다르면 개별 변화 기록은 유지하되 방향성 판정은 보류합니다.",
    step2Aside:
      "diff가 필요한 이유: 제품 사양을 초기 HTML에 추가해 static-visible-text가 개선되어도 템플릿 수정 과정에서 canonical 태그가 빠지거나 잘못된 주소를 가리키면 canonical-url이 pass에서 warn 또는 fail로 떨어질 수 있습니다. before.json과 after.json을 오프라인 비교하면 즉시 포착할 수 있습니다.",
    step2LinkBefore: "비교 가능 조건과 종료 코드 규칙은 GitHub의 ",
    step2LinkLabel: "재테스트 문서(영어)",
    step2LinkAfter: "를 참고하세요.",

    step3Heading: "초기 HTML과 Chromium 렌더링 DOM 비교하기",
    step3Intro:
      "제목, 본문, 링크, canonical 태그, JSON-LD가 클라이언트 JavaScript에 의존한다면 신뢰할 수 있는 자사 URL에 render를 실행하세요. 한 번의 Chromium 탐색에서 초기 문서 응답과 실시간 렌더링 DOM의 12개 페이지 점검 항목을 비교하며, 루트 사이트 파일 3개는 건너뜁니다.",
    step3Chrome:
      "브라우저가 필요한 명령은 render뿐입니다. GEO Evidence는 브라우저를 내려받지 않으며 기본으로 로컬에 설치된 Google Chrome을 사용하고, 필요하면 --browser-path로 호환 Chromium 실행 파일을 지정할 수 있습니다. Chrome이 없는 환경에서도 audit과 diff는 정상 동작합니다.",
    step3Wait:
      "render는 기본적으로 DOMContentLoaded 이후 1000ms를 대기하며 --wait-ms로 0에서 10000ms 사이 값을 줄 수 있습니다. 페이지 스크립트를 실행하고 하위 리소스를 불러오므로 신뢰할 수 있는 자사 페이지에만 사용하고, 브라우저 버전과 도착 URL을 기록한 뒤 동적 콘텐츠가 계속 바뀌면 직접 확인하세요.",
    step3LinkBefore: "브라우저 옵션과 렌더링 비교 범위는 GitHub의 ",
    step3LinkLabel: "CLI 가이드(영어)",
    step3LinkAfter: "에서 볼 수 있습니다.",

    step4Heading: "사람의 판단을 더하고 실제 답변 기록으로 넘어가기",
    step4Judgement:
      "자동 점검은 관측된 기술 신호를 보여 줄 뿐 운영 의도를 판단하지 못합니다. robots-noindex 지시어나 crawler-access 차단을 바꾸기 전에 의도된 제한인지 먼저 확인하세요. diff의 info 항목이나 추가 및 삭제된 항목도 차단 해제와 robots.txt 요청 실패를 혼동하지 않도록 원시 근거를 살펴야 합니다.",
    step4Limits:
      "private/ 아래 리포트에는 URL, 로컬 경로, 페이지 발췌 내용이 담길 수 있으므로 버전 관리에 올리지 말고 비공개로 보관하세요. audit, diff, render 결과가 깨끗하더라도 페이지 노출 사실만 검증된 것이며, 크롤링, 색인, 검색 순위, AI 인용, 매출을 보장하지는 않습니다.",
    step4Next:
      "페이지 정적 사실을 확인한 뒤에는 record examples/first-run/plan.csv -o first-question.html로 1문항 수동 답변 기록을 진행하고 지표 계산 전에 사람이 직접 검토하세요.",
    step4GuideBefore: "다음으로 ",
    step4GuideLabel: "API 검색과 수동 웹 관찰 가이드",
    step4GuideAfter: "를 읽어 보세요.",
    step4CaseBefore: "이 가이드가 인용되고도 다른 도구가 추천된 실제 사례는 ",
    step4CaseLabel: "Gemini A/B 가시성 실측 사례 가이드",
    step4CaseAfter: "에서 볼 수 있습니다.",
    step4RepoBefore: "공개 소스 코드와 MIT 라이선스는 GitHub의 ",
    step4RepoLabel: "AlureLove/geo-evidence",
    step4RepoAfter: "에서 확인할 수 있습니다.",
  },
};

function getLinks(locale) {
  const isZhCn = locale?.id === "zh-cn";
  const rawRoute =
    typeof locale?.route === "string" && locale.route.length > 0 ? locale.route : "/";
  const routeBase = rawRoute.endsWith("/") ? rawRoute : `${rawRoute}/`;

  return {
    v02: isZhCn ? `${BLOB_URL}/docs/zh-CN/audit.md` : `${BLOB_URL}/docs/audit.md`,
    v03: isZhCn ? `${BLOB_URL}/docs/zh-CN/retesting.md` : `${BLOB_URL}/docs/retesting.md`,
    cli: isZhCn ? `${BLOB_URL}/docs/zh-CN/cli.md` : `${BLOB_URL}/docs/cli.md`,
    repo: REPO_URL,
    apiVsManual: `${routeBase}guides/api-vs-manual/`,
    caseGuide: `${routeBase}guides/visibility-baseline/`,
  };
}

function renderLinkSentence(escapeHtml, before, href, label, after) {
  return `${escapeHtml(before)}<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>${escapeHtml(after)}`;
}

function renderCommandBlock(escapeHtml, commands) {
  return `<pre tabindex="0"><code>${escapeHtml(commands)}</code></pre>`;
}

export function renderAuditBody({ locale, t, escapeHtml }) {
  void t;
  const copy = COPY[locale?.id] ?? COPY.en;
  const links = getLinks(locale);
  const bulletItems = copy.step1Bullets
    .map((item) => `    <li>${escapeHtml(item)}</li>`)
    .join("\n");

  return [
    `<section class="guide-step">`,
    `  <h2>${escapeHtml(copy.step1Heading)}</h2>`,
    `  <p>${escapeHtml(copy.step1Intro)}</p>`,
    `  ${renderCommandBlock(escapeHtml, FIRST_AUDIT_COMMANDS)}`,
    `  <p>${escapeHtml(copy.step1Body)}</p>`,
    `  <ul>`,
    bulletItems,
    `  </ul>`,
    `  <p>${renderLinkSentence(escapeHtml, copy.step1LinkBefore, links.v02, copy.step1LinkLabel, copy.step1LinkAfter)}</p>`,
    `</section>`,
    `<section class="guide-step">`,
    `  <h2>${escapeHtml(copy.step2Heading)}</h2>`,
    `  <p>${escapeHtml(copy.step2Intro)}</p>`,
    `  ${renderCommandBlock(escapeHtml, DIFF_COMMANDS)}`,
    `  <p>${escapeHtml(copy.step2Body)}</p>`,
    `  <aside>`,
    `    <p>${escapeHtml(copy.step2Aside)}</p>`,
    `  </aside>`,
    `  <p>${renderLinkSentence(escapeHtml, copy.step2LinkBefore, links.v03, copy.step2LinkLabel, copy.step2LinkAfter)}</p>`,
    `</section>`,
    `<section class="guide-step">`,
    `  <h2>${escapeHtml(copy.step3Heading)}</h2>`,
    `  <p>${escapeHtml(copy.step3Intro)}</p>`,
    `  ${renderCommandBlock(escapeHtml, RENDER_COMMANDS)}`,
    `  <p>${escapeHtml(copy.step3Chrome)}</p>`,
    `  <p>${escapeHtml(copy.step3Wait)}</p>`,
    `  <p>${renderLinkSentence(escapeHtml, copy.step3LinkBefore, links.cli, copy.step3LinkLabel, copy.step3LinkAfter)}</p>`,
    `</section>`,
    `<section class="guide-step">`,
    `  <h2>${escapeHtml(copy.step4Heading)}</h2>`,
    `  <p>${escapeHtml(copy.step4Judgement)}</p>`,
    `  <p>${escapeHtml(copy.step4Limits)}</p>`,
    `  <p>${escapeHtml(copy.step4Next)}</p>`,
    `  <ul>`,
    `    <li>${renderLinkSentence(escapeHtml, copy.step4GuideBefore, links.apiVsManual, copy.step4GuideLabel, copy.step4GuideAfter)}</li>`,
    `    <li>${renderLinkSentence(escapeHtml, copy.step4CaseBefore, links.caseGuide, copy.step4CaseLabel, copy.step4CaseAfter)}</li>`,
    `    <li>${renderLinkSentence(escapeHtml, copy.step4RepoBefore, links.repo, copy.step4RepoLabel, copy.step4RepoAfter)}</li>`,
    `  </ul>`,
    `</section>`,
  ].join("\n");
}
