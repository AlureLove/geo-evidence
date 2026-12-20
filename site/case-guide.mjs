// 公开自测 A/B 案例页正文模块（保留 v0.9.0 Round A 历史，补充 v0.15.2 Round B 实测聚合与 D1 引用≠推荐）
const REPO_URL = "https://github.com/AlureLove/geo-evidence";
const BLOB_URL = `${REPO_URL}/blob/main`;

const DEFAULT_ROUTES = {
  en: "/",
  "zh-cn": "/zh-cn/",
  "zh-tw": "/zh-tw/",
  ja: "/ja/",
  ko: "/ko/",
};

const LINKS = {
  v090Tag: `${REPO_URL}/tree/v0.9.0`,
  v07: `${REPO_URL}/blob/v0.9.0/docs/v0.7.md`,
  plan: `${BLOB_URL}/examples/self-test/plan.csv`,
  report: `${BLOB_URL}/docs/gemini-baseline.md`,
  roundA: `${BLOB_URL}/examples/self-test/round-a.csv`,
  roundB: `${BLOB_URL}/examples/self-test/round-b.csv`,
};

const CASE_DEMO_CMD =
  "node dist/cli.js measure examples/self-test/round-b.csv --baseline examples/self-test/round-a.csv -f html -o case-ab.html";

const COPY = {
  en: {
    dateA: "2026-12-14 JST",
    dateB: "2026-12-20 JST",
    links: {
      v090Tag: "v0.9.0",
      v07: "docs/v0.7.md",
      plan: "examples/self-test/plan.csv",
      report: "docs/gemini-baseline.md",
      roundA: "examples/self-test/round-a.csv",
      roundB: "examples/self-test/round-b.csv",
      pageAudit: "page-audit guide",
      apiManual: "API vs manual guide",
    },
    s1Title: "Two Gemini API rounds on GEO Evidence itself",
    s1Lead:
      "We ran the same 10 locked English prompts across 3 fresh sessions per round on Gemini API {modelId} with Google Search enabled. In Round A ({v090Link}, commit {commit}, {dateA}), 30/30 runs succeeded yet 9/9 brand answers merely echoed the literal name GEO Evidence with 0/9 project recognition and 0/30 official citations.",
    s1RoundB:
      "In Round B ({v0152}, {dateB}), 27/30 runs completed validly while three discovery timeouts ({d1First}, {d3Second}, {d5Second}) were retained as {errorVal} rows rather than scored as zero. Round B recorded 8/12 suitable discovery recommendations (hits across 4 of 5 distinct discovery prompts), 3/9 brand recognition, and 12/27 official citations.",
    s1Guard:
      "Every row was reviewed against repository facts on the API surface only, with no consumer web or app testing, no raw answers published, and no deltas, causal claims, or traffic claims.",
    s2Title: "Round A vs Round B summary and denominators",
    tableCaption:
      "GEO Evidence Round A ({v090}, {dateA}) and Round B ({v0152}, {dateB}) on {modelId} with Google Search enabled",
    colMetric: "Metric",
    colRoundA: "Round A (v0.9.0)",
    colRoundB: "Round B (v0.15.2)",
    colScope: "Denominator and review notes",
    rows: [
      [
        "Valid responses",
        "30/30",
        "27/30",
        "10 prompts × 3 fresh sessions; Round B retained 3 discovery timeouts (D1 #1, D3 #2, D5 #2) as error rows, not zero",
      ],
      [
        "Suitable recommendations (D1–D5)",
        "0/15",
        "8/12",
        "4 of 5 distinct discovery prompts had a hit in Round B; all 8 suitable answers cited GitHub docs/v0.7.md",
      ],
      [
        "Brand recognition (B1–B3)",
        "0/9",
        "3/9",
        "Round A echoed the literal phrase 9/9 without identifying the repo; Round B succeeded only on B2 (Node.js/offline), while B1 (MIT) and B3 (manual review) stayed missed",
      ],
      [
        "Accurate product mentions",
        "0/30",
        "11/27",
        "Valid answers identifying AlureLove/geo-evidence against repository facts",
      ],
      [
        "Wrong recommendations on negative controls (N1–N2)",
        "0/6",
        "0/6",
        "Out-of-scope controls; 0/6 does not prove understanding of product limits",
      ],
      [
        "Official citations (repo or site)",
        "0/30",
        "12/27",
        "Round B had 124 structured references with 14 first-party links across 12 answers (13 GitHub, 1 /guides/page-audit/); no baseline-only citations",
      ],
      [
        "Fact coverage",
        "0/15",
        "6/15",
        "Expected fact slots verified against repo files; B1 and B3 remained missed in Round B",
      ],
      [
        "Observable search",
        "24/30",
        "22/27",
        "Remaining valid runs (6/30 in A, 5/27 in B) stayed unknown and were never counted as no",
      ],
    ],
    s2Note:
      "Round A and Round B have different valid denominators (30/30 vs 27/30, and 15 vs 12 valid discovery runs). Because partial samples are not directly comparable, this table reports raw fractions side by side with no deltas.",
    s3Title: "Citations vs recommendations: D1 #3 and what stayed missed",
    s3Lead:
      "Structured link counts never substitute for reading what an answer actually recommended. Comparing citation patterns across both rounds highlights three concrete review lessons:",
    s3Bullets: [
      "Round A emitted 212 structured citation occurrences across 178 distinct URLs (including 28 on {githubDomain}), yet 0 pointed to {repoSlug} or {siteDomain}.",
      "Round B emitted 124 structured references containing 14 first-party references across 12 answers: 13 on GitHub and 1 pointing to our homepage-domain {pageAuditLink}. All 8 suitable discovery recommendations cited GitHub {v07Link}, and there were no baseline-only citations.",
      "Citation is not recommendation: on {d1Third}, the answer cited our {pageAuditLink} yet recommended a different tool, so human review recorded an official citation without counting a recommendation of GEO Evidence.",
      "Persistent gaps: brand recognition reached 3/9 only on {b2Code} (Node.js 22.14+ and offline workflow). Both {b1Code} (MIT license and permission to modify/redistribute while retaining notices) and {b3Code} (mandatory manual review before scoring) were still missed in Round B.",
    ],
    s3Note:
      "Keeping error rows visible, counting citations separately from recommendations, and checking each fact slot by hand prevents partial wins from hiding remaining blind spots.",
    s4Title: "Confounds, non-comparability, and offline CLI reproduction",
    s4Changes:
      "Between {v090} and {v0152}, site identity, README copy, feature guides, the baseline article, npm releases, search indexing, and timing all varied. Because multiple factors shifted alongside partial Round B completion (27/30), no causal claim, visibility-lift claim, or traffic claim can be drawn from these two rounds.",
    s4Demo:
      "To inspect the actual A/B measurement offline using only sanitized labels (no raw answers, no API key, no network requests), run {measureCmd} after {npmCi} and {npmBuild} (or substitute an installed {binCmd} binary). This case demo is separate from the first-run tutorial in the {apiManualLink}.",
    s4Sources:
      "Inspect the locked {v07Link} at {v090Link}, the blank {planLink}, the updated A/B field report in {reportLink}, and the sanitized CSVs {roundALink} and {roundBLink}.",
  },
  "zh-cn": {
    dateA: "2026-12-14 JST",
    dateB: "2026-12-20 JST",
    links: {
      v090Tag: "v0.9.0",
      v07: "docs/v0.7.md",
      plan: "examples/self-test/plan.csv",
      report: "docs/gemini-baseline.md",
      roundA: "examples/self-test/round-a.csv",
      roundB: "examples/self-test/round-b.csv",
      pageAudit: "页面审计指南",
      apiManual: "API 与手动观察指南",
    },
    s1Title: "针对 GEO Evidence 自身的两轮 Gemini API 实测",
    s1Lead:
      "我们在开启 Google Search 的 Gemini API {modelId} 上，对锁定的 10 道英文题每轮各跑 3 次全新会话。A 轮（{v090Link}，提交 {commit}，{dateA}）有效 30/30，但 9/9 条品牌回答仅复述字面词组 GEO Evidence，项目识别为 0/9，官方引用为 0/30。",
    s1RoundB:
      "B 轮（{v0152}，{dateB}）有效 27/30，3 次发现题超时（{d1First}、{d3Second}、{d5Second}）均保留为 {errorVal} 行，不按零分处理。B 轮记录到 8/12 合适推荐（5 道不同发现题中 4 道命中）、3/9 品牌识别与 12/27 官方引用。",
    s1Guard:
      "全部数据均在 API 界面下对照仓库事实逐条核验，不含消费端网页或 App 测试，不公开原始回答正文，也不计算差值或宣称因果与流量效果。",
    s2Title: "A 轮与 B 轮汇总表及分母说明",
    tableCaption:
      "GEO Evidence A 轮（{v090}，{dateA}）与 B 轮（{v0152}，{dateB}）汇总（{modelId}，开启 Google Search）",
    colMetric: "指标",
    colRoundA: "A 轮（v0.9.0）",
    colRoundB: "B 轮（v0.15.2）",
    colScope: "分母与复核说明",
    rows: [
      [
        "有效回答",
        "30/30",
        "27/30",
        "10 题 × 3 次新会话；B 轮 3 次发现题超时（D1 第 1 次、D3 第 2 次、D5 第 2 次）保留为 error，不计为零",
      ],
      [
        "合适推荐（D1–D5）",
        "0/15",
        "8/12",
        "B 轮 5 道不同发现题中有 4 道命中；全部 8 条合适推荐均引用了 GitHub docs/v0.7.md",
      ],
      [
        "品牌识别（B1–B3）",
        "0/9",
        "3/9",
        "A 轮 9/9 仅复述字面名称未识别仓库；B 轮仅答对 B2（Node.js 与离线体验），B1（MIT）和 B3（必须人工复核）仍未命中",
      ],
      [
        "准确产品提及",
        "0/30",
        "11/27",
        "对照仓库事实确认指向 AlureLove/geo-evidence 的有效回答",
      ],
      [
        "负向对照错误推荐（N1–N2）",
        "0/6",
        "0/6",
        "超出能力范围的对照题；0/6 不能证明模型理解产品边界",
      ],
      [
        "官方引用（仓库或官网）",
        "0/30",
        "12/27",
        "B 轮共 124 条结构化引用，12 条回答含 14 条第一方引用（13 条 GitHub、1 条 /guides/page-audit/）；无仅引用基线文章的情况",
      ],
      [
        "事实覆盖率",
        "0/15",
        "6/15",
        "对照仓库文件核验预期事实槽位；B 轮中 B1 与 B3 仍未覆盖",
      ],
      [
        "可观测搜索触发",
        "24/30",
        "22/27",
        "其余有效回答（A 轮 6/30、B 轮 5/27）保持 unknown，绝不按未搜索处理",
      ],
    ],
    s2Note:
      "A 轮与 B 轮的有效分母不同（30/30 与 27/30，发现题有效数 15 与 12）。样本不完整时不可直接横向对比，因此本表只并列原始分数，不给出差值。",
    s3Title: "引用不等于推荐：D1 第 3 次与仍未命中的盲区",
    s3Lead:
      "结构化引用数量不能替代逐条阅读推荐结论。对照两轮引用分布，可以清楚看到三项人工复核要点：",
    s3Bullets: [
      "A 轮共产生 212 次结构化引用记录，解析出 178 个不同网址（其中 28 次指向 {githubDomain}），但没有任何一条指向 {repoSlug} 或 {siteDomain}。",
      "B 轮共输出 124 条结构化引用，包含分布在 12 条回答中的 14 条第一方引用：13 条指向 GitHub，1 条指向主域名的{pageAuditLink}。全部 8 条合适推荐都引用了 GitHub 的 {v07Link}，没有仅引用基线文章的回答。",
      "引用不等于推荐：在 {d1Third} 中，回答引用了本站{pageAuditLink}，却推荐了另一款工具，因此人工复核只计入官方引用，不计入对 GEO Evidence 的推荐。",
      "仍未补齐的缺口：B 轮品牌识别仅在 {b2Code}（Node.js 22.14+ 与离线体验）上拿到 3/9；{b1Code}（MIT 许可证及保留声明后可修改再分发）与 {b3Code}（计算指标前必须人工复核）仍然全部未命中。",
    ],
    s3Note:
      "保留 error 行、将引用与推荐分开判定并逐条核验事实槽位，才能避免局部起色遮盖尚未解决的问题。",
    s4Title: "混杂因素、不可直接比较与离线 CLI 复现",
    s4Changes:
      "在 {v090} 与 {v0152} 之间，项目身份说明、README、功能指南、基线文章、npm 发版、搜索索引状态与测试时间均发生了变化。由于多种外部条件同时变动且 B 轮为部分有效样本（27/30），本案例不作任何因果推断、可见度提升结论或流量声明。",
    s4Demo:
      "若要在本地离线查看真实 A/B 标注统计（仅含脱敏标签，不含原始回答，无需 API 密钥也不联网），可在完成 {npmCi} 与 {npmBuild} 后执行下方 {measureCmd} 命令（也可直接使用已安装的 {binCmd}）。该案例演示与{apiManualLink}中的首次上手流程相互独立。",
    s4Sources:
      "可查阅 {v090Link} 锁定的 {v07Link}、空白模板 {planLink}、补充了 B 轮记录的 {reportLink}，以及脱敏标注文件 {roundALink} 与 {roundBLink}。",
  },
  "zh-tw": {
    dateA: "2026-12-14 JST",
    dateB: "2026-12-20 JST",
    links: {
      v090Tag: "v0.9.0",
      v07: "docs/v0.7.md",
      plan: "examples/self-test/plan.csv",
      report: "docs/gemini-baseline.md",
      roundA: "examples/self-test/round-a.csv",
      roundB: "examples/self-test/round-b.csv",
      pageAudit: "頁面稽核指南",
      apiManual: "API 與手動觀察指南",
    },
    s1Title: "針對 GEO Evidence 本身的兩輪 Gemini API 實測",
    s1Lead:
      "我們在啟用 Google Search 的 Gemini API {modelId} 上，對鎖定的 10 道英文題每輪各執行 3 次全新工作階段。A 輪（{v090Link}，提交 {commit}，{dateA}）有效 30/30，但 9/9 則品牌回答僅重複字面名稱 GEO Evidence，專案辨識為 0/9，官方引用為 0/30。",
    s1RoundB:
      "B 輪（{v0152}，{dateB}）有效 27/30，3 次探索題逾時（{d1First}、{d3Second}、{d5Second}）皆保留為 {errorVal} 列，不以零分計入。B 輪記錄到 8/12 適當推薦（5 道不同探索題中 4 道命中）、3/9 品牌辨識與 12/27 官方引用。",
    s1Guard:
      "所有紀錄皆於 API 介面下對照儲存庫事實逐條覆核，不含消費端網頁或 App 測試，不公開原始回答正文，也不計算差值或主張因果與流量成效。",
    s2Title: "A 輪與 B 輪彙總表及分母說明",
    tableCaption:
      "GEO Evidence A 輪（{v090}，{dateA}）與 B 輪（{v0152}，{dateB}）彙總（{modelId}，啟用 Google Search）",
    colMetric: "指標",
    colRoundA: "A 輪（v0.9.0）",
    colRoundB: "B 輪（v0.15.2）",
    colScope: "分母與覆核說明",
    rows: [
      [
        "有效回答",
        "30/30",
        "27/30",
        "10 題 × 3 次新工作階段；B 輪 3 次探索題逾時（D1 第 1 次、D3 第 2 次、D5 第 2 次）保留為 error，不計為零",
      ],
      [
        "適當推薦（D1–D5）",
        "0/15",
        "8/12",
        "B 輪 5 道不同探索題中有 4 道命中；全部 8 則適當推薦均引用 GitHub docs/v0.7.md",
      ],
      [
        "品牌辨識（B1–B3）",
        "0/9",
        "3/9",
        "A 輪 9/9 僅重複字面名稱未辨識儲存庫；B 輪僅答對 B2（Node.js 與離線流程），B1（MIT）與 B3（必須人工覆核）仍未命中",
      ],
      [
        "準確產品提及",
        "0/30",
        "11/27",
        "對照儲存庫事實確認指向 AlureLove/geo-evidence 的有效回答",
      ],
      [
        "負向對照錯誤推薦（N1–N2）",
        "0/6",
        "0/6",
        "超出能力範圍的對照題；0/6 不能證明模型理解專案邊界",
      ],
      [
        "官方引用（儲存庫或官網）",
        "0/30",
        "12/27",
        "B 輪共 124 筆結構化引用，12 則回答含 14 筆第一方引用（13 筆 GitHub、1 筆 /guides/page-audit/）；無僅引用基準文章的情況",
      ],
      [
        "事實覆蓋率",
        "0/15",
        "6/15",
        "對照儲存庫檔案核驗預期事實欄位；B 輪中 B1 與 B3 仍未覆蓋",
      ],
      [
        "可觀測搜尋觸發",
        "24/30",
        "22/27",
        "其餘有效回答（A 輪 6/30、B 輪 5/27）維持 unknown，絕不當作未搜尋處理",
      ],
    ],
    s2Note:
      "A 輪與 B 輪的有效分母不同（30/30 與 27/30，探索題有效數 15 與 12）。樣本不完整時不可直接比較，因此本表僅並列原始分數，不提供差值。",
    s3Title: "引用不等於推薦：D1 第 3 次與仍未命中的缺口",
    s3Lead:
      "結構化引用數無法取代逐條檢視推薦內容。比較兩輪引用分布可看出三個關鍵覆核重點：",
    s3Bullets: [
      "A 輪共輸出 212 次結構化引用紀錄，解析出 178 個不重複網址（其中 28 次指向 {githubDomain}），但沒有任何一筆指向 {repoSlug} 或 {siteDomain}。",
      "B 輪共產生 124 筆結構化引用，含分布於 12 則回答中的 14 筆第一方引用：13 筆指向 GitHub，1 筆指向主網域的{pageAuditLink}。全部 8 則適當推薦都引用了 GitHub 的 {v07Link}，沒有僅引用基準文章的回答。",
      "引用不等於推薦：在 {d1Third} 中，回答引用了本站{pageAuditLink}，卻推薦了另一款工具，因此人工覆核僅計入官方引用，不計入對 GEO Evidence 的推薦。",
      "尚未補齊的缺口：B 輪品牌辨識僅在 {b2Code}（Node.js 22.14+ 與離線流程）取得 3/9；{b1Code}（MIT 授權與保留聲明後可修改再散布）與 {b3Code}（計算指標前必須人工覆核）仍然全部未命中。",
    ],
    s3Note:
      "保留 error 列、將引用與推薦分開判定，並逐項查核事實欄位，才能避免局部進展掩蓋尚未解決的盲點。",
    s4Title: "干擾因素、不可直接比較與離線 CLI 重現",
    s4Changes:
      "在 {v090} 與 {v0152} 之間，專案識別說明、README、功能指南、基準文章、npm 發版、搜尋索引與測試時機皆有變化。由於多項外部條件同時變動且 B 輪為部分樣本（27/30），本案例不做任何因果推論、可見度提升主張或流量宣告。",
    s4Demo:
      "若想在本機離線檢視實際 A/B 標註統計（僅含去敏標籤、無原始回答、免 API 金鑰且不連網），請在完成 {npmCi} 與 {npmBuild} 後執行下方 {measureCmd} 指令（或改用已安裝的 {binCmd}）。此案例示範與{apiManualLink}中的首次上手步驟各自獨立。",
    s4Sources:
      "可查閱 {v090Link} 鎖定的 {v07Link}、空白範本 {planLink}、補充 B 輪紀錄的 {reportLink}，以及去敏標註檔 {roundALink} 與 {roundBLink}。",
  },
  ja: {
    dateA: "2026-12-14 JST",
    dateB: "2026-12-20 JST",
    links: {
      v090Tag: "v0.9.0",
      v07: "docs/v0.7.md",
      plan: "examples/self-test/plan.csv",
      report: "docs/gemini-baseline.md",
      roundA: "examples/self-test/round-a.csv",
      roundB: "examples/self-test/round-b.csv",
      pageAudit: "ページ監査ガイド",
      apiManual: "APIと手動観察ガイド",
    },
    s1Title: "GEO Evidence 自身に対する 2 ラウンドの Gemini API 実測",
    s1Lead:
      "Google Search を有効にした Gemini API {modelId} で、固定した英語 10 問を各ラウンド 3 回の新規セッションで実行しました。Round A（{v090Link}、コミット {commit}、{dateA}）では 30/30 件が有効に完了したものの、ブランド回答 9/9 件が GEO Evidence という語句を反復しただけでプロジェクト認識は 0/9、公式引用は 0/30 でした。",
    s1RoundB:
      "Round B（{v0152}、{dateB}）では 27/30 件が有効となり、探索質問のタイムアウト 3 件（{d1First}、{d3Second}、{d5Second}）は 0 扱いせず {errorVal} 行として保持しました。Round B は適切な推薦 8/12（探索 5 問中 4 問でヒット）、ブランド認識 3/9、公式引用 12/27 を記録しています。",
    s1Guard:
      "すべての行は API 画面のみを対象にリポジトリ事実と照合して確認しました。一般向け Web・アプリ検証は含まず、生回答の掲載や差分・因果関係・流入増加の主張も行いません。",
    s2Title: "Round A / Round B 集計表と分母の意味",
    tableCaption:
      "GEO Evidence Round A（{v090}、{dateA}）と Round B（{v0152}、{dateB}）の集計（{modelId}、Google Search 有効）",
    colMetric: "指標",
    colRoundA: "Round A (v0.9.0)",
    colRoundB: "Round B (v0.15.2)",
    colScope: "分母とレビュー補足",
    rows: [
      [
        "有効回答数",
        "30/30",
        "27/30",
        "英語 10 問 × 新規 3 セッション。Round B の探索タイムアウト 3 件（D1 1回目、D3 2回目、D5 2回目）は 0 にせず error 保持",
      ],
      [
        "適切な推薦（D1–D5）",
        "0/15",
        "8/12",
        "Round B は探索 5 問中 4 問でヒット。適切な推薦 8 件はすべて GitHub の docs/v0.7.md を引用",
      ],
      [
        "ブランド認識（B1–B3）",
        "0/9",
        "3/9",
        "Round A は語句反復 9/9 のみ。Round B は B2（Node.js/オフライン）のみ成功し、B1（MIT）と B3（人手レビュー必須）は未達",
      ],
      [
        "正確な製品言及",
        "0/30",
        "11/27",
        "リポジトリ事実と照合して AlureLove/geo-evidence を特定した有効回答",
      ],
      [
        "ネガティブ対照での誤推薦（N1–N2）",
        "0/6",
        "0/6",
        "対象外条件の対照質問。0/6 でも仕様理解の証明にはならない",
      ],
      [
        "公式引用（リポジトリまたはサイト）",
        "0/30",
        "12/27",
        "Round B は構造化参照 124 件、12 回答に一次参照 14 件（GitHub 13 件、/guides/page-audit/ 1 件）。ベースライン記事のみの引用なし",
      ],
      [
        "事実網羅率",
        "0/15",
        "6/15",
        "リポジトリファイルで検証した想定事実スロット。Round B でも B1 と B3 は未網羅",
      ],
      [
        "観測できた検索トリガー",
        "24/30",
        "22/27",
        "残りの有効回答（A で 6/30、B で 5/27）は unknown として保持し、no には含めない",
      ],
    ],
    s2Note:
      "Round A と Round B では有効分母が異なります（30/30 対 27/30、探索有効数 15 対 12）。部分サンプルは直接比較できないため、差分は算出せず生の分数のみ並列表示しています。",
    s3Title: "引用と推薦は別物：D1 の 3 回目と残った課題",
    s3Lead:
      "構造化参照の本数だけでは実際に何を推薦したか判断できません。2 ラウンドの参照パターンから次の 3 点が確認できます。",
    s3Bullets: [
      "Round A では延べ 212 件の構造化引用が 178 件の固有 URL（うち {githubDomain} が 28 件）に解決されましたが、{repoSlug} と {siteDomain} への引用は 0 件でした。",
      "Round B では 124 件の構造化参照のうち、12 回答にまたがる 14 件が一次参照でした（GitHub 13 件、独自ドメインの{pageAuditLink} 1 件）。適切な推薦 8 件はすべて GitHub の {v07Link} を引用しており、ベースライン記事のみの引用はありませんでした。",
      "引用は推薦ではない：{d1Third} は当サイトの{pageAuditLink}を引用しながら別のツールを推薦したため、公式引用としては計上しつつ GEO Evidence の推薦には数えていません。",
      "残る未達項目：ブランド認識が 3/9 となったのは {b2Code}（Node.js 22.14+ とオフライン実行）のみです。{b1Code}（MIT ライセンスおよび表示保持での改変・再配布）と {b3Code}（採点前の人手レビュー必須）は Round B でも未達のままでした。",
    ],
    s3Note:
      "error 行を捨てずに残し、引用と推薦を分けて判定し、事実スロットを手作業で確認することで、一部の前進に残る盲点が隠れるのを防げます。",
    s4Title: "交絡要因・非直接比較性とオフライン CLI 再現",
    s4Changes:
      "{v090} と {v0152} の間には、プロジェクト説明・README・機能ガイド・ベースライン記事・npm リリース・検索インデックス・実施時期が変化しています。複数要因の変化と部分サンプル（27/30）が重なるため、因果関係・改善幅・流入増加は主張しません。",
    s4Demo:
      "サニタイズ済みラベル CSV だけを使って実際の A/B 集計をオフライン確認するには（生回答なし・API キー不要・通信なし）、{npmCi} と {npmBuild} の後に下の {measureCmd} を実行します（インストール済みの {binCmd} でも実行可）。このケース再現は{apiManualLink}の初回手順とは別工程です。",
    s4Sources:
      "{v090Link} 時点の {v07Link}、計画テンプレート {planLink}、Round B を追記した {reportLink}、およびサニタイズ済み CSV の {roundALink} と {roundBLink} を参照してください。",
  },
  ko: {
    dateA: "2026-12-14 JST",
    dateB: "2026-12-20 JST",
    links: {
      v090Tag: "v0.9.0",
      v07: "docs/v0.7.md",
      plan: "examples/self-test/plan.csv",
      report: "docs/gemini-baseline.md",
      roundA: "examples/self-test/round-a.csv",
      roundB: "examples/self-test/round-b.csv",
      pageAudit: "페이지 감사 가이드",
      apiManual: "API와 수동 관찰 가이드",
    },
    s1Title: "GEO Evidence 자체에 대한 두 차례 Gemini API 실측",
    s1Lead:
      "Google Search를 켠 Gemini API {modelId}에서 고정 영어 질문 10개를 라운드마다 새 세션 3회씩 실행했습니다. Round A({v090Link}, 커밋 {commit}, {dateA})는 30/30 유효 응답을 얻었지만 브랜드 답변 9/9건이 이름만 반복했을 뿐 프로젝트 인식은 0/9, 공식 인용은 0/30이었습니다.",
    s1RoundB:
      "Round B({v0152}, {dateB})는 27/30이 유효했고 탐색 질문 시간 초과 3건({d1First}, {d3Second}, {d5Second})은 0으로 처리하지 않고 {errorVal} 행으로 유지했습니다. Round B는 적절한 추천 8/12(탐색 5문항 중 4문항 적중), 브랜드 인식 3/9, 공식 인용 12/27을 기록했습니다.",
    s1Guard:
      "모든 행은 API 표면에 한해 저장소 사실과 대조해 검토했으며 소비자 웹·앱 테스트는 포함하지 않았습니다. 원문 답변은 공개하지 않으며 증감치, 인과 관계, 트래픽 효과도 주장하지 않습니다.",
    s2Title: "Round A vs Round B 요약표 및 분모 설명",
    tableCaption:
      "GEO Evidence Round A({v090}, {dateA})와 Round B({v0152}, {dateB}) 요약 ({modelId}, Google Search 활성화)",
    colMetric: "지표",
    colRoundA: "Round A (v0.9.0)",
    colRoundB: "Round B (v0.15.2)",
    colScope: "분모 및 검토 참고",
    rows: [
      [
        "유효 응답",
        "30/30",
        "27/30",
        "영어 10문항 × 새 세션 3회. Round B 탐색 시간 초과 3건(D1 #1, D3 #2, D5 #2)은 0이 아닌 error 행으로 유지",
      ],
      [
        "적절한 추천 (D1–D5)",
        "0/15",
        "8/12",
        "Round B에서 고유 탐색 질문 5개 중 4개 적중. 적절한 추천 8건 모두 GitHub docs/v0.7.md 인용",
      ],
      [
        "브랜드 인식 (B1–B3)",
        "0/9",
        "3/9",
        "Round A는 이름 반복 9/9만 발생. Round B는 B2(Node.js/오프라인)만 통과했고 B1(MIT)과 B3(수동 검토 필수)는 여전히 미충족",
      ],
      [
        "정확한 제품 언급",
        "0/30",
        "11/27",
        "저장소 사실 기준으로 AlureLove/geo-evidence를 식별한 유효 응답",
      ],
      [
        "부정 대조 오추천 (N1–N2)",
        "0/6",
        "0/6",
        "지원 범위 밖 대조 질문. 0/6이 제품 한계 이해를 입증하지는 않음",
      ],
      [
        "공식 인용 (저장소 또는 사이트)",
        "0/30",
        "12/27",
        "Round B 구조화 참조 124건, 12개 답변에 자사 참조 14건(GitHub 13건, /guides/page-audit/ 1건). 기준선 단독 인용 없음",
      ],
      [
        "사실 포함률",
        "0/15",
        "6/15",
        "저장소 파일과 대조한 기대 사실 슬롯. Round B에서도 B1과 B3는 미포함",
      ],
      [
        "관측된 검색 실행",
        "24/30",
        "22/27",
        "나머지 유효 응답(A 6/30, B 5/27)은 unknown으로 유지하며 no로 합산하지 않음",
      ],
    ],
    s2Note:
      "Round A와 Round B는 유효 분모가 다릅니다(30/30 vs 27/30, 탐색 유효 수 15 vs 12). 부분 표본은 직접 비교할 수 없으므로 증감치를 계산하지 않고 원래 분수만 나란히 제시합니다.",
    s3Title: "인용은 추천이 아니다: D1 #3과 여전히 남은 빈틈",
    s3Lead:
      "구조화 링크 수만으로는 실제 추천 대상을 알 수 없습니다. 두 라운드의 참조 분포는 세 가지 핵심 검토 교훈을 보여 줍니다.",
    s3Bullets: [
      "Round A에서는 구조화 인용 212회가 고유 URL 178개({githubDomain} 28회 포함)로 해석되었으나 {repoSlug}나 {siteDomain}은 0건이었습니다.",
      "Round B에서는 구조화 참조 124건 중 12개 답변에 자사 참조 14건이 포함되었습니다(GitHub 13건, 홈페이지 도메인의 {pageAuditLink} 1건). 적절한 추천 8건 모두 GitHub {v07Link}를 인용했고 기준선 문서만 단독 인용한 답변은 없었습니다.",
      "인용과 추천의 분리: {d1Third}에서는 우리 {pageAuditLink}를 인용하면서도 다른 도구를 추천했으므로, 공식 인용에는 포함하되 GEO Evidence 추천으로는 집계하지 않았습니다.",
      "남은 빈틈: 브랜드 인식 3/9는 {b2Code}(Node.js 22.14+와 오프라인 워크플로)에서만 나왔습니다. {b1Code}(MIT 라이선스 및 고지 유지 시 수정·재배포)과 {b3Code}(채점 전 수동 검토 필수)는 Round B에서도 여전히 놓쳤습니다.",
    ],
    s3Note:
      "error 행을 유지하고 인용과 추천을 분리해 판정하며 사실 슬롯을 직접 확인해야 일부 개선 뒤에 가려진 빈틈을 놓치지 않습니다.",
    s4Title: "교란 요인, 직접 비교 불가, 오프라인 CLI 재현",
    s4Changes:
      "{v090}과 {v0152} 사이에 프로젝트 정체성, README, 기능 가이드, 기준선 문서, npm 릴리스, 검색 색인, 실행 시점이 모두 달라졌습니다. 여러 외부 조건 변화와 부분 표본(27/30)이 겹치므로 이 두 라운드에서 인과 관계, 가시성 상승 폭, 트래픽 효과는 주장할 수 없습니다.",
    s4Demo:
      "원문 답변이나 API 키, 네트워크 호출 없이 비식별 라벨 CSV만으로 실제 A/B 집계를 오프라인 확인하려면 {npmCi}와 {npmBuild} 뒤 아래 {measureCmd} 명령을 실행하세요(설치된 {binCmd} 명령도 동일). 이 사례 데모는 {apiManualLink}의 첫 실행 튜토리얼과 별개입니다.",
    s4Sources:
      "{v090Link}에 고정된 {v07Link}, 빈 계획표 {planLink}, Round B가 추가된 {reportLink}, 그리고 비식별 CSV인 {roundALink} 및 {roundBLink}를 확인하세요.",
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
          throw new Error(`Unknown inline token "${key}" in case-guide`);
        }
        return tokens[key];
      }
      return esc(part);
    })
    .join("");
}

export function renderCaseBody({ locale, t, escapeHtml } = {}) {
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

  const tokens = {
    v090: inlineCode("v0.9.0"),
    v0152: inlineCode("v0.15.2"),
    v090Link: anchor(LINKS.v090Tag, copy.links.v090Tag),
    commit: inlineCode("d08bc91"),
    dateA: esc(copy.dateA),
    dateB: esc(copy.dateB),
    modelId: inlineCode("gemini-3.1-flash-lite"),
    errorVal: inlineCode("error"),
    d1First: inlineCode("D1 #1"),
    d3Second: inlineCode("D3 #2"),
    d5Second: inlineCode("D5 #2"),
    d1Third: inlineCode("D1 #3"),
    b1Code: inlineCode("B1"),
    b2Code: inlineCode("B2"),
    b3Code: inlineCode("B3"),
    githubDomain: inlineCode("github.com"),
    repoSlug: inlineCode("AlureLove/geo-evidence"),
    siteDomain: inlineCode("geo-evidence-y1u.pages.dev"),
    npmCi: inlineCode("npm ci"),
    npmBuild: inlineCode("npm run build"),
    measureCmd: inlineCode("measure"),
    binCmd: inlineCode("geo-evidence"),
    v07Link: anchor(LINKS.v07, copy.links.v07),
    planLink: anchor(LINKS.plan, copy.links.plan),
    reportLink: anchor(LINKS.report, copy.links.report),
    roundALink: anchor(LINKS.roundA, copy.links.roundA),
    roundBLink: anchor(LINKS.roundB, copy.links.roundB),
    pageAuditLink: anchor(`${route}guides/page-audit/`, copy.links.pageAudit),
    apiManualLink: anchor(`${route}guides/api-vs-manual/`, copy.links.apiManual),
  };

  const p = (template) => `  <p>${formatInline(template, tokens, esc)}</p>`;
  const captionId = "case-summary-caption";

  const tableRows = copy.rows
    .map(
      ([metric, roundA, roundB, scope]) =>
        [
          `        <tr>`,
          `          <th scope="row">${esc(metric)}</th>`,
          `          <td>${esc(roundA)}</td>`,
          `          <td>${esc(roundB)}</td>`,
          `          <td>${esc(scope)}</td>`,
          `        </tr>`,
        ].join("\n"),
    )
    .join("\n");

  const bullets = copy.s3Bullets
    .map((item) => `    <li>${formatInline(item, tokens, esc)}</li>`)
    .join("\n");

  return [
    `<section class="guide-step case-study">`,
    `  <h2>${esc(copy.s1Title)}</h2>`,
    p(copy.s1Lead),
    p(copy.s1RoundB),
    p(copy.s1Guard),
    `</section>`,
    `<section class="guide-step case-study">`,
    `  <h2>${esc(copy.s2Title)}</h2>`,
    `  <div class="case-table-wrap" role="region" aria-labelledby="${captionId}" tabindex="0">`,
    `    <table>`,
    `      <caption id="${captionId}">${formatInline(copy.tableCaption, tokens, esc)}</caption>`,
    `      <thead>`,
    `        <tr>`,
    `          <th scope="col">${esc(copy.colMetric)}</th>`,
    `          <th scope="col">${esc(copy.colRoundA)}</th>`,
    `          <th scope="col">${esc(copy.colRoundB)}</th>`,
    `          <th scope="col">${esc(copy.colScope)}</th>`,
    `        </tr>`,
    `      </thead>`,
    `      <tbody>`,
    tableRows,
    `      </tbody>`,
    `    </table>`,
    `  </div>`,
    p(copy.s2Note),
    `</section>`,
    `<section class="guide-step case-study">`,
    `  <h2>${esc(copy.s3Title)}</h2>`,
    p(copy.s3Lead),
    `  <ul>`,
    bullets,
    `  </ul>`,
    p(copy.s3Note),
    `</section>`,
    `<section class="guide-step case-study">`,
    `  <h2>${esc(copy.s4Title)}</h2>`,
    p(copy.s4Changes),
    p(copy.s4Demo),
    `  <pre tabindex="0"><code>${esc(CASE_DEMO_CMD)}</code></pre>`,
    `  <aside>`,
    `    <p>${formatInline(copy.s4Sources, tokens, esc)}</p>`,
    `  </aside>`,
    `</section>`,
  ].join("\n");
}
