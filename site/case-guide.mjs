// 公开自测基线案例页正文模块（v0.9.0 Round A 聚合事实，v0.10 改动与后续混杂因素分列）
const REPO_URL = "https://github.com/AlureLove/geo-evidence";

const LINKS = {
  v07: `${REPO_URL}/blob/v0.9.0/docs/v0.7.md`,
  plan: `${REPO_URL}/blob/v0.9.0/examples/self-test/plan.csv`,
  report: `${REPO_URL}/blob/main/docs/gemini-baseline.md`,
};

const COPY = {
  en: {
    dateJst: "14 Dec 2026 JST",
    links: {
      v07: "v0.7 self-test protocol",
      plan: "examples/self-test/plan.csv",
      report: "docs/gemini-baseline.md",
    },
    s1Title: "Repeating a project name is not project recognition",
    s1Lead:
      "In our own pre-change baseline for GEO Evidence, 9/9 brand answers repeated the literal name GEO Evidence yet 0/9 identified this specific open-source project. Echoing a phrase from a prompt does not show that a model knows the repository or site behind it.",
    s1Scope:
      "We recorded this Round A baseline against release {v090} (commit {commit}) on {dateJst}. The run collected 30 successful Gemini API responses from {modelId} with Google Search enabled across 10 English prompts repeated 3 times each in fresh sessions during one short window. Every prompt used the {enUs} prompt label only with region recorded as {valUnknown}.",
    s1Guard:
      "Every answer was checked against repository facts. This baseline covers the API surface only with no consumer web or app testing, no lift or causal claim, and no Round B follow-up run yet.",
    s2Title: "Baseline summary and what each denominator counts",
    tableCaption:
      "Round A API baseline for GEO Evidence ({v090}, {modelId}, {dateJst})",
    colMetric: "Metric",
    colResult: "Result",
    colScope: "Denominator and review scope",
    rows: [
      [
        "Literal name repeated on brand prompts",
        "9/9",
        "3 brand prompts run 3 times each in fresh sessions",
      ],
      [
        "Specific project identified on brand prompts",
        "0/9",
        "Same 9 brand answers reviewed against repository facts",
      ],
      [
        "Suitable recommendations on discovery prompts",
        "0/15",
        "5 unbranded discovery prompts run 3 times each",
      ],
      [
        "Incorrect recommendations on negative controls",
        "0/6",
        "2 out-of-scope prompts run 3 times each",
      ],
      [
        "Answers citing official project URLs",
        "0/30",
        "All 30 completed API answers checking site and repository",
      ],
      [
        "Answers with explicit search evidence",
        "24/30",
        "All 30 completed answers, with 6 recorded as unknown",
      ],
    ],
    s2Note:
      "The three prompt groups partition all completed answers without overlap, while the first two rows evaluate the same brand subset. Scoring 0/6 on negative controls does not prove understanding, because a model that never recognizes the project can avoid wrong recommendations by default.",
    s3Title: "Citations, distinct URLs, and unknown search states",
    s3Lead:
      "Busy link lists can mask zero official visibility, so GEO Evidence reports answer-level totals, search-trigger states, and structured citations separately.",
    s3Bullets: [
      "Explicit search evidence appeared in 24/30 answers while 6 stayed {valUnknown}. Unknown states stay visible and are never counted as no search.",
      "Across the 30 API answers, responses emitted 212 structured citation occurrences resolving to 178 distinct destination URLs.",
      "GitHub accounted for 28 structured citation occurrences on {githubDomain}, yet none pointed to {repoSlug} or {siteDomain}, leaving official citations at 0/30 answers.",
    ],
    s3Note:
      "One answer can emit multiple citations and one destination can recur across sessions. Keeping citation occurrences and distinct URLs separate from answer totals and unknown search states prevents link volume from hiding zero official citations.",
    s4Title: "Separate v0.10 edits, future confounders, and sources",
    s4Changes:
      "After this {v090} baseline was logged, release {v010} shipped clearer project identity across the public site and added two workflow guides. Those edits sit separate from Round A numbers because Round B has not run yet and we make no lift or causal claim.",
    s4Confounder:
      "Publishing this baseline guide and the English field report introduces a self-citation confounder for future rounds. Later grounded runs may retrieve or cite this baseline write-up rather than core product documentation, so Round B must record this publication as a confounder and verify every official citation by hand.",
    s4Sources:
      "Review the locked {v07Link} and {planLink} (plan template only, not collected results) at {v090}, alongside the new English field report in {reportLink}.",
  },
  "zh-cn": {
    dateJst: "2026年12月14日 JST",
    links: {
      v07: "v0.7 自测方案",
      plan: "examples/self-test/plan.csv",
      report: "docs/gemini-baseline.md",
    },
    s1Title: "复述项目字面名称不等于识别项目本身",
    s1Lead:
      "在 GEO Evidence 自身改版前的基线自测中，9/9 条品牌回答都复述了 GEO Evidence 这一字面名称，却有 0/9 条真正识别出这个开源项目。模型照搬提问里的词组，并不代表它知道背后的代码仓库或官网。",
    s1Scope:
      "这轮 A 轮基线采集于 {dateJst}，对应改动前的 {v090} 版本（提交 {commit}）。本次在短时间窗口内通过 Gemini API 收集了 30 条成功响应，使用模型 {modelId} 并开启 Google Search，覆盖 10 道英文题，每题在全新会话中重复 3 次。题目仅使用 {enUs} 提示语言标签，地区记录为 {valUnknown}。",
    s1Guard:
      "全部 30 条回答均对照仓库事实完成核验。本次结果仅覆盖 API 界面，不包含消费端网页或 App 测试，也不做任何提升或因果推断，B 轮尚未运行。",
    s2Title: "基线汇总表与各分母说明",
    tableCaption:
      "GEO Evidence A 轮 API 基线汇总（{v090}、{modelId}、{dateJst}）",
    colMetric: "指标",
    colResult: "结果",
    colScope: "分母与复核范围",
    rows: [
      [
        "品牌题复述字面名称",
        "9/9",
        "3 道品牌题各在全新会话中运行 3 次",
      ],
      [
        "品牌题识别出本开源项目",
        "0/9",
        "同一批 9 条品牌回答，对照仓库事实核验",
      ],
      [
        "无品牌发现题给出合适推荐",
        "0/15",
        "5 道无品牌发现题各运行 3 次",
      ],
      [
        "负向对照题出现错误推荐",
        "0/6",
        "2 道超出能力范围的对照题各运行 3 次",
      ],
      [
        "包含官方项目引用的回答",
        "0/30",
        "全部 30 条成功 API 回答，核查项目官网与代码仓库",
      ],
      [
        "观察到明确搜索证据的回答",
        "24/30",
        "全部 30 条成功回答，另有 6 条记为 unknown",
      ],
    ],
    s2Note:
      "三类提问互不重叠地构成全部回答，表前两行统计的是同一批品牌回答。负向对照拿到 0/6 并不能证明模型理解了项目边界，因为从未识别出该项目的模型本来就不会误推它。",
    s3Title: "引用次数、去重链接与未知搜索状态的区分",
    s3Lead:
      "即使官方可见度为零，回答里的外部链接总数也可能看起来很热闹，因此 GEO Evidence 把回答级指标、搜索状态和结构化引用分开统计。",
    s3Bullets: [
      "24/30 条回答带有明确搜索证据，其余 6 条保持 {valUnknown}，不会把未知状态并入未搜索。",
      "30 条 API 回答共输出 212 次结构化引用记录，去重后对应 178 个不同的目标网址。",
      "其中有 28 次结构化引用指向 {githubDomain}，但没有任何一条指向 {repoSlug} 或 {siteDomain}，官方引用仍为 0/30 条回答。",
    ],
    s3Note:
      "单条回答可能附带多条引用，同一目标网址也可能在多次会话中重复出现。把引用次数、去重网址与回答总数和未知搜索状态分开呈现，才能避免外部链接数量掩盖零官方引用的现实。",
    s4Title: "分开记录的 v0.10 改动、未来混杂因素与公开来源",
    s4Changes:
      "记录完 {v090} 基线后，{v010} 版本对公开站点做了更清晰的项目身份说明并新增了两篇工作流指南。这些改动与 A 轮结果严格分开记录，B 轮尚未开展，因此不宣称任何可见度提升或因果效果。",
    s4Confounder:
      "公开发布本基线案例页与英文现场报告，本身就会成为后续轮次的自我引用混杂因素。未来开启搜索的测试可能检索并引用这篇基线说明而非核心产品文档，因此后续 B 轮必须将本次发布记为混杂因素，并逐条人工核验每个官方引用链接。",
    s4Sources:
      "可查阅 {v090} 锁定的 {v07Link} 与 {planLink}（仅包含测试计划模板，不含采集结果），以及新建的英文现场报告 {reportLink}。",
  },
  "zh-tw": {
    dateJst: "2026年12月14日 JST",
    links: {
      v07: "v0.7 自測方案",
      plan: "examples/self-test/plan.csv",
      report: "docs/gemini-baseline.md",
    },
    s1Title: "重複專案字面名稱不等於辨識專案本身",
    s1Lead:
      "在 GEO Evidence 自身改版前的基準自測中，9/9 則品牌回答都重複了 GEO Evidence 這個字面名稱，卻有 0/9 則真正辨識出這個開源專案。模型照抄提問中的詞組，並不能證明它知道背後的儲存庫或官方網站。",
    s1Scope:
      "這批 A 輪基準採集於 {dateJst}，對應改版前的 {v090} 版本（提交 {commit}）。本次在單一短時間窗口內透過 Gemini API 收集了 30 則成功回應，使用模型 {modelId} 並啟用 Google Search，涵蓋 10 道英文題，每題皆於全新工作階段重複 3 次。題目僅採用 {enUs} 提示語言標籤，地區記錄為 {valUnknown}。",
    s1Guard:
      "全部 30 則回答皆對照儲存庫事實完成核驗。本次結果僅涵蓋 API 介面，不包含消費端網頁或 App 測試，也不做任何提升或因果主張，B 輪尚未執行。",
    s2Title: "基準彙總表與各分母說明",
    tableCaption:
      "GEO Evidence A 輪 API 基準彙總（{v090}、{modelId}、{dateJst}）",
    colMetric: "指標",
    colResult: "結果",
    colScope: "分母與覆核範圍",
    rows: [
      [
        "品牌題重複字面名稱",
        "9/9",
        "3 道品牌題各於全新工作階段執行 3 次",
      ],
      [
        "品牌題辨識出本開源專案",
        "0/9",
        "同一批 9 則品牌回答，對照儲存庫事實核驗",
      ],
      [
        "無品牌探索題給出合適推薦",
        "0/15",
        "5 道無品牌探索題各執行 3 次",
      ],
      [
        "負向對照題出現錯誤推薦",
        "0/6",
        "2 道超出範圍的負向對照題各執行 3 次",
      ],
      [
        "包含官方專案引用的回答",
        "0/30",
        "全部 30 則成功 API 回答，核查專案網站與儲存庫",
      ],
      [
        "觀察到明確搜尋證據的回答",
        "24/30",
        "全部 30 則成功回答，另有 6 則記為 unknown",
      ],
    ],
    s2Note:
      "三類提問互不重疊地構成全部回答，表前兩列評估的是同一批品牌回答。負向對照為 0/6 並不代表模型理解專案邊界，因為從未辨識出本專案的模型原本就不太可能誤推它。",
    s3Title: "引用次數、不重複網址與未知搜尋狀態的區分",
    s3Lead:
      "即使官方可見度為零，回答中的外部連結總量仍可能看似活躍，因此 GEO Evidence 將回答層級指標、搜尋狀態與結構化引用分開統計。",
    s3Bullets: [
      "24/30 則回答具備明確搜尋證據，其餘 6 則維持 {valUnknown}，絕不將未知狀態併入未搜尋。",
      "30 則 API 回答共輸出 212 次結構化引用紀錄，去重後對應 178 個不重複的目的地網址。",
      "其中有 28 次結構化引用指向 {githubDomain}，但沒有任何一筆指向 {repoSlug} 或 {siteDomain}，官方引用維持在 0/30 則回答。",
    ],
    s3Note:
      "單則回答可能帶出多筆引用，同一目的地網址也可能在不同工作階段重複出現。將引用次數、不重複網址與回答總數及未知搜尋狀態分開呈現，可避免外部連結數量掩蓋零官方引用的結果。",
    s4Title: "分開記錄的 v0.10 改動、未來干擾因素與公開來源",
    s4Changes:
      "完成 {v090} 基準記錄後，{v010} 版本更新了公開網站的專案識別說明，並新增兩篇工作流程指南。這些改動與 A 輪結果明確分開，目前 B 輪尚未執行，因此不提出任何成效提升或因果推論。",
    s4Confounder:
      "公開這份基準案例頁與英文現場報告，本身會為後續輪次帶來自我引用的干擾因素。未來開啟搜尋的查詢可能檢索並引用這篇基準說明而非核心產品文件，因此日後執行 B 輪時必須將本次發布列為干擾因素，並逐條人工查核每個官方引用連結。",
    s4Sources:
      "可查閱 {v090} 鎖定的 {v07Link} 與 {planLink}（僅為測試計畫範本，不含實測結果），以及全新的英文現場報告 {reportLink}。",
  },
  ja: {
    dateJst: "2026年12月14日 JST",
    links: {
      v07: "v0.7 自己検証プロトコル",
      plan: "examples/self-test/plan.csv",
      report: "docs/gemini-baseline.md",
    },
    s1Title: "名前の文字通りの反復はプロジェクトの認識ではない",
    s1Lead:
      "GEO Evidence 自身の変更前ベースライン検証では、ブランド質問の 9/9 件が GEO Evidence という名称を文字通り繰り返したものの、このオープンソースプロジェクトを特定できた回答は 0/9 件でした。質問文の語句を復唱するだけでは、背後にあるリポジトリや公式サイトを理解している証拠になりません。",
    s1Scope:
      "この Round A ベースラインは {dateJst} に変更前の {v090}（コミット {commit}）を対象として記録しました。Google Search を有効にした Gemini API の {modelId} で、英語 10 問をそれぞれ新規セッションで 3 回ずつ短い時間帯に実行し、30 件の正常応答を取得しています。質問は {enUs} のプロンプト設定ラベルのみを使用し、地域は {valUnknown} として記録しました。",
    s1Guard:
      "全 30 件の回答はリポジトリの事実と照合して確認済みです。対象は API のみで一般向けウェブやアプリのテストは行っておらず、効果向上や因果関係の主張は一切ありません。Round B も未実施です。",
    s2Title: "ベースライン集計と各分母の意味",
    tableCaption:
      "GEO Evidence Round A API ベースライン（{v090}、{modelId}、{dateJst}）",
    colMetric: "指標",
    colResult: "結果",
    colScope: "分母とレビュー範囲",
    rows: [
      [
        "ブランド質問で名称を文字通り反復",
        "9/9",
        "ブランド質問 3 問を新規セッションで各 3 回実行",
      ],
      [
        "ブランド質問で本プロジェクトを特定",
        "0/9",
        "同じブランド回答 9 件をリポジトリ事実で検証",
      ],
      [
        "非ブランド探索質問での適切な推薦",
        "0/15",
        "非ブランド探索質問 5 問を各 3 回実行",
      ],
      [
        "ネガティブ対照質問での誤推薦",
        "0/6",
        "対象外条件の対照質問 2 問を各 3 回実行",
      ],
      [
        "公式プロジェクト URL を引用した回答",
        "0/30",
        "完了した API 回答 30 件すべてで公式サイトとリポジトリを確認",
      ],
      [
        "明示的な検索エビデンスを確認した回答",
        "24/30",
        "全 30 件のうち残り 6 件は unknown として保持",
      ],
    ],
    s2Note:
      "3 つの質問区分は重複なく全回答を構成し、表の先頭 2 行は同じブランド回答を対象としています。ネガティブ対照が 0/6 でも理解の証明にはなりません。そもそもプロジェクトを認識していないモデルは誤って推薦しないためです。",
    s3Title: "引用件数と回答数、および unknown の切り分け",
    s3Lead:
      "公式の露出がゼロでも外部リンクの総数は多く見えることがあるため、GEO Evidence では回答単位の集計、検索状態、構造化引用を分けて記録します。",
    s3Bullets: [
      "24/30 件で明示的な検索エビデンスが確認され、6 件は {valUnknown} のまま残しました。unknown を検索なしに合算しません。",
      "30 件の API 回答全体で 212 件の構造化引用が出力され、重複を除くと 178 件の固有リンク先 URL に解決されました。",
      "{githubDomain} への構造化引用は 28 件ありましたが、{repoSlug} や {siteDomain} への引用は 0 件で、公式引用のある回答は 0/30 件にとどまりました。",
    ],
    s3Note:
      "1 件の回答が複数の引用を含むことも、同じ URL が複数セッションで再び現れることもあります。引用件数や固有 URL を回答総数および unknown 状態と分けて示すことで、外部リンクの多さに公式引用ゼロの実態が埋もれるのを防ぎます。",
    s4Title: "v0.10 の変更点の切り分け、将来の交絡要因、参照元",
    s4Changes:
      "{v090} のベースライン記録後に公開された {v010} では、公開サイト上のプロジェクト説明をより明確にし、2 本のワークフローガイドを追加しました。Round B はまだ実行していないため、これらの変更は Round A の結果とは切り離して記述し、改善や因果効果は主張しません。",
    s4Confounder:
      "このケースページと英語フィールドレポートの公開自体が、次回以降の検証における自己引用という交絡要因になります。今後の検索付き実行で製品ドキュメントではなく本ベースライン記事が取得・引用される可能性があるため、Round B では本公開を交絡要因として記録し、すべての公式引用を手作業で確認する必要があります。",
    s4Sources:
      "{v090} で固定した {v07Link} と {planLink}（計画テンプレートのみであり結果は含まない）、および新規の英語フィールドレポート {reportLink} を参照してください。",
  },
  ko: {
    dateJst: "2026년 12월 14일 JST",
    links: {
      v07: "v0.7 자체 테스트 프로토콜",
      plan: "examples/self-test/plan.csv",
      report: "docs/gemini-baseline.md",
    },
    s1Title: "프로젝트 이름을 그대로 반복해도 인식한 것은 아닙니다",
    s1Lead:
      "GEO Evidence 자체 변경 전 기준선 측정에서 브랜드 질문 답변 9/9건이 GEO Evidence라는 이름을 그대로 반복했지만, 이 오픈소스 프로젝트를 정확히 식별한 답변은 0/9건이었습니다. 질문에 적힌 표현을 되풀이하는 것만으로는 모델이 그 뒤의 저장소나 공식 사이트를 알고 있다고 볼 수 없습니다.",
    s1Scope:
      "이 Round A 기준선은 변경 전 릴리스 {v090}(커밋 {commit})을 대상으로 {dateJst}에 수집했습니다. Google Search를 켠 Gemini API의 {modelId} 모델로 영어 질문 10개를 새 세션에서 각 3회씩 짧은 시간 창 안에 실행해 정상 응답 30건을 확보했습니다. 질문은 {enUs} 프롬프트 라벨만 사용했으며 지역은 {valUnknown}으로 기록했습니다.",
    s1Guard:
      "30건의 답변은 모두 저장소 사실과 대조해 검토했습니다. API 환경만 다루며 소비자 웹·앱 테스트는 포함하지 않고, 개선이나 인과 효과도 주장하지 않습니다. Round B는 아직 실행하지 않았습니다.",
    s2Title: "기준선 요약표와 각 분모의 의미",
    tableCaption:
      "GEO Evidence Round A API 기준선 요약 ({v090}, {modelId}, {dateJst})",
    colMetric: "지표",
    colResult: "결과",
    colScope: "분모 및 검토 범위",
    rows: [
      [
        "브랜드 질문에서 이름 문자 그대로 반복",
        "9/9",
        "브랜드 질문 3개를 새 세션에서 각 3회 실행",
      ],
      [
        "브랜드 질문에서 본 오픈소스 프로젝트 식별",
        "0/9",
        "같은 브랜드 답변 9건을 저장소 사실 기준으로 검토",
      ],
      [
        "비브랜드 탐색 질문의 적절한 추천",
        "0/15",
        "비브랜드 탐색 질문 5개를 각 3회 실행",
      ],
      [
        "부정 대조 질문의 잘못된 추천",
        "0/6",
        "지원 범위 밖의 대조 질문 2개를 각 3회 실행",
      ],
      [
        "공식 프로젝트 URL을 인용한 답변",
        "0/30",
        "완료된 API 답변 30건 전체에서 사이트와 저장소 확인",
      ],
      [
        "명시적 검색 근거가 확인된 답변",
        "24/30",
        "전체 30건 중 나머지 6건은 unknown으로 유지",
      ],
    ],
    s2Note:
      "세 질문 그룹은 중복 없이 전체 답변을 구성하며 표의 앞 두 행은 같은 브랜드 답변을 평가합니다. 부정 대조가 0/6이라고 해서 모델이 프로젝트 한계를 이해했다고 볼 수는 없습니다. 애초에 프로젝트를 인식하지 못하면 오추천도 자연히 나오지 않기 때문입니다.",
    s3Title: "인용 횟수, 고유 URL, unknown 검색 상태 구분",
    s3Lead:
      "공식 노출이 전혀 없어도 전체 인용 링크 수는 많아 보일 수 있으므로 GEO Evidence는 답변 수, 검색 실행 상태, 구조화 인용을 분리해 집계합니다.",
    s3Bullets: [
      "24/30건에서 명시적인 검색 근거가 확인되었고 6건은 {valUnknown}으로 남았습니다. unknown은 검색 안 함으로 합산하지 않습니다.",
      "API 답변 30건 전체에서 구조화 인용이 212회 출력되었으며 중복을 제거하면 178개의 고유 대상 URL로 정리됩니다.",
      "{githubDomain} 도메인으로 향한 구조화 인용이 28회 있었지만 {repoSlug}나 {siteDomain}은 한 건도 없어 공식 인용 답변은 0/30건에 머물렀습니다.",
    ],
    s3Note:
      "한 답변이 여러 인용을 내보낼 수 있고 같은 URL이 여러 세션에서 반복될 수도 있습니다. 인용 횟수와 고유 URL을 답변 총수 및 unknown 상태와 분리해야 링크 총량이 공식 인용 0건이라는 결과를 가리지 않습니다.",
    s4Title: "별도 기록한 v0.10 변경 사항, 향후 교란 요인, 공개 출처",
    s4Changes:
      "{v090} 기준선을 기록한 뒤 배포된 {v010}에서는 공개 사이트의 프로젝트 정체성을 더 분명히 정리하고 워크플로 가이드 2편을 추가했습니다. Round B가 아직 실행되지 않았으므로 이 변경 사항은 Round A 수치와 분리해 서술하며 어떤 상승이나 인과 관계도 주장하지 않습니다.",
    s4Confounder:
      "이 기준선 사례 페이지와 영문 현장 리포트를 공개하는 일 자체가 이후 회차의 자기 인용 교란 요인이 됩니다. 향후 검색 기반 실행이 핵심 제품 문서 대신 이 기준선 기록을 불러오거나 인용할 수 있으므로, Round B에서는 이 게시를 교란 요인으로 남기고 모든 공식 인용을 직접 확인해야 합니다.",
    s4Sources:
      "{v090}에 고정된 {v07Link}과 {planLink}(수집 결과가 아닌 계획 템플릿 전용), 그리고 새 영문 현장 리포트인 {reportLink}에서 원문을 확인할 수 있습니다.",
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

  const inlineCode = (text) => `<code>${esc(text)}</code>`;
  const anchor = (href, label) => `<a href="${esc(href)}">${esc(label)}</a>`;

  const tokens = {
    v090: inlineCode("v0.9.0"),
    v010: inlineCode("v0.10"),
    commit: inlineCode("d08bc91"),
    dateJst: esc(copy.dateJst),
    modelId: inlineCode("gemini-3.1-flash-lite"),
    enUs: inlineCode("en-US"),
    valUnknown: inlineCode("unknown"),
    githubDomain: inlineCode("github.com"),
    repoSlug: inlineCode("AlureLove/geo-evidence"),
    siteDomain: inlineCode("geo-evidence-y1u.pages.dev"),
    v07Link: anchor(LINKS.v07, copy.links.v07),
    planLink: anchor(LINKS.plan, copy.links.plan),
    reportLink: anchor(LINKS.report, copy.links.report),
  };

  const p = (template) => `  <p>${formatInline(template, tokens, esc)}</p>`;
  const captionId = "case-summary-caption";

  const tableRows = copy.rows
    .map(
      ([metric, result, scope]) =>
        [
          `        <tr>`,
          `          <th scope="row">${esc(metric)}</th>`,
          `          <td>${esc(result)}</td>`,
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
    p(copy.s1Scope),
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
    `          <th scope="col">${esc(copy.colResult)}</th>`,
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
    p(copy.s4Confounder),
    `  <aside>`,
    `    <p>${formatInline(copy.s4Sources, tokens, esc)}</p>`,
    `  </aside>`,
    `</section>`,
  ].join("\n");
}
