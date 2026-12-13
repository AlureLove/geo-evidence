const data = (() => {
  const el = typeof document !== "undefined" ? document.getElementById("dashboard-data") : null;
  if (!el || !el.textContent) {
    return {
      schemaVersion: "0.12.0",
      title: "GEO Evidence",
      generatedAt: "",
      asOf: "",
      lang: "en",
      projects: [],
    };
  }
  return JSON.parse(el.textContent);
})();

let lang = typeof data?.lang === "string" && ["en", "zh-CN", "zh-TW", "ja", "ko"].includes(data.lang)
  ? data.lang
  : "en";

const __geoCommon = (() => {
  const LOCALES = {
    en: "en-US",
    "zh-CN": "zh-CN",
    "zh-TW": "zh-TW",
    ja: "ja-JP",
    ko: "ko-KR",
  };

  const METRIC_LABELS = {
    views: ["Views", "浏览量", "瀏覽量", "閲覧数", "조회수"],
    viewUniques: ["Unique viewers", "独立访客", "獨立訪客", "ユニーク閲覧者", "순 조회자"],
    clones: ["Clones", "克隆次数", "複製次數", "クローン数", "클론 수"],
    cloneUniques: ["Unique cloners", "独立克隆者", "獨立複製者", "ユニーククローン", "순 클로너"],
    stars: ["Stars", "Star 数", "Star 數", "スター数", "스타"],
    forks: ["Forks", "Fork 数", "Fork 數", "フォーク数", "포크"],
    issues: ["Issues", "议题数", "議題數", "イシュー数", "이슈"],
    downloads: ["Downloads", "下载量", "下載量", "ダウンロード数", "다운로드"],
    pageviews: ["Pageviews", "页面浏览量", "頁面瀏覽量", "ページビュー", "페이지뷰"],
    sessions: ["Sessions", "会话数", "工作階段", "セッション数", "세션"],
    aiReferrals: ["AI referrals", "AI 来源访问", "AI 來源造訪", "AI参照流入", "AI 유입"],
    impressions: ["Impressions", "展示量", "曝光次數", "表示回数", "노출수"],
    clicks: ["Clicks", "点击量", "點擊次數", "クリック数", "클릭수"],
    signups: ["Signups", "注册数", "註冊數", "登録数", "가입수"],
    paid: ["Paid", "付费转化", "付費轉換", "有料転換", "유료 전환"],
    active: ["Active users", "活跃用户", "活躍用戶", "アクティブユーザー", "활성 사용자"],
    dau: ["Daily active", "日活跃", "日活躍", "日次アクティブ", "일간 활성"],
    wau: ["Weekly active", "周活跃", "週活躍", "週次アクティブ", "주간 활성"],
    mau: ["Monthly active", "月活跃", "月活躍", "月次アクティブ", "월간 활성"],
    mention: ["Mention", "提及率", "提及率", "言及率", "언급률"],
    recommendation: ["Recommendation", "推荐率", "推薦率", "推奨率", "추천률"],
    wrongRecommendation: ["Wrong recommendation", "错误推荐", "錯誤推薦", "誤推奨率", "오추천률"],
    officialCitation: ["Official citation", "官方引用", "官方引用", "公式引用率", "공식 인용률"],
    accuracy: ["Accuracy", "准确度", "準確度", "正確性", "정확도"],
    coverage: ["Coverage", "覆盖率", "覆蓋率", "カバレッジ", "커버리지"],
    recognition: ["Recognition", "品牌识别", "品牌識別", "ブランド認知", "브랜드 인식"],
    search: ["Search triggered", "触发搜索", "觸發搜尋", "検索起動率", "검색 실행률"],
    citations: ["Citations", "引用数", "引用數", "引用数", "인용 수"],
    distinctUrls: ["Distinct URLs", "独立 URL", "獨立 URL", "固有URL数", "고유 URL"],
    ctr: ["CTR", "点击率", "點擊率", "クリック率", "클릭률"],
    conversion: ["Conversion", "转化率", "轉換率", "転換率", "전환율"],
    pass: ["Pass", "通过", "通過", "合格", "통과"],
    warn: ["Warnings", "警告", "警告", "警告", "경고"],
    fail: ["Failures", "失败", "失敗", "失敗", "실패"],
    info: ["Info", "信息", "資訊", "情報", "정보"],
    valid: ["Valid", "有效", "有效", "有効", "유효"],
    total: ["Total", "总计", "總計", "合計", "전체"],
  };

  function locale() {
    return LOCALES[lang] || "en-US";
  }

  function toFiniteNumber(value) {
    if (value === null || value === undefined || value === "" || typeof value === "boolean") {
      return null;
    }
    const num = Number(value);
    return Number.isFinite(num) ? (Object.is(num, -0) ? 0 : num) : null;
  }

  function formatDecimal(num, defaultMaxDigits) {
    if (num === 0) return "0";
    if (Number.isInteger(num)) {
      return new Intl.NumberFormat(locale(), { maximumFractionDigits: 0 }).format(num);
    }
    const abs = Math.abs(num);
    if (abs < 1e-8) {
      return num.toExponential(1);
    }
    let maxDigits = defaultMaxDigits;
    if (abs >= 100) {
      maxDigits = Math.min(defaultMaxDigits, 1);
    } else if (abs < 1) {
      // Preserve non-zero significant digits so small decimals never round to false zero.
      const leadingZeros = Math.max(0, -Math.floor(Math.log10(abs)) - 1);
      maxDigits = Math.min(9, Math.max(defaultMaxDigits, leadingZeros + 2));
    }
    return new Intl.NumberFormat(locale(), {
      minimumFractionDigits: 0,
      maximumFractionDigits: maxDigits,
    }).format(num);
  }

  function formatPercentValue(percentNum) {
    if (percentNum === 0) return "0%";
    const abs = Math.abs(percentNum);
    if (abs < 1e-6) {
      return `${percentNum.toExponential(1)}%`;
    }
    let maxDigits = 1;
    if (abs < 1) {
      const leadingZeros = Math.max(0, -Math.floor(Math.log10(abs)) - 1);
      maxDigits = Math.min(8, Math.max(2, leadingZeros + 2));
    } else {
      // Avoid rounding values like 99.96% to a misleading 100%.
      const distTo100 = Math.abs(100 - abs);
      if (distTo100 > 0 && distTo100 < 0.1) {
        const leadingZeros = Math.max(0, -Math.floor(Math.log10(distTo100)) - 1);
        maxDigits = Math.min(6, Math.max(2, leadingZeros + 1));
      }
    }
    const formatted = new Intl.NumberFormat(locale(), {
      minimumFractionDigits: 0,
      maximumFractionDigits: maxDigits,
    }).format(percentNum);
    return `${formatted}%`;
  }

  function parseUtcDate(dateStr) {
    if (typeof dateStr !== "string") return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
    if (!match) return null;
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
      return null;
    }
    return dt;
  }

  function formatUtcShortDate(dateStr) {
    const dt = parseUtcDate(dateStr);
    if (!dt) return String(dateStr ?? "");
    return new Intl.DateTimeFormat(locale(), {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(dt);
  }

  function formatUtcFullDate(dateStr) {
    const dt = parseUtcDate(dateStr);
    if (!dt) return String(dateStr ?? "");
    return new Intl.DateTimeFormat(locale(), {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(dt);
  }

  function niceStep(rawStep, integerOnly) {
    if (!Number.isFinite(rawStep) || rawStep <= 0) return 1;
    const exp = Math.floor(Math.log10(rawStep));
    const mag = Math.pow(10, exp);
    const frac = rawStep / mag;
    let niceFrac;
    if (frac <= 1) niceFrac = 1;
    else if (frac <= 2) niceFrac = 2;
    else if (frac <= 2.5 && (!integerOnly || mag >= 10)) niceFrac = 2.5;
    else if (frac <= 5) niceFrac = 5;
    else niceFrac = 10;
    let step = niceFrac * mag;
    if (integerOnly && step < 1) step = 1;
    return Number(step.toPrecision(12));
  }

  function computeYScale(values) {
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const allIntegers = values.every((v) => Number.isInteger(v));

    if (rawMin >= 0 && rawMax === 0) {
      return { yMin: 0, yMax: 1, ticks: [0, 1] };
    }
    if (rawMin >= 0) {
      if (allIntegers && rawMax <= 4) {
        const ticks = [];
        for (let i = 0; i <= rawMax; i += 1) ticks.push(i);
        return { yMin: 0, yMax: rawMax, ticks };
      }
      const step = niceStep(rawMax / 4, allIntegers);
      const yMax = Number((Math.ceil(rawMax / step) * step).toPrecision(12));
      const ticks = [];
      const count = Math.round(yMax / step);
      for (let i = 0; i <= count; i += 1) {
        ticks.push(Number((i * step).toPrecision(12)));
      }
      return { yMin: 0, yMax, ticks };
    }

    const lo = Math.min(rawMin, 0);
    const hi = Math.max(rawMax, 0);
    const step = niceStep((hi - lo || 1) / 4, allIntegers);
    const yMin = Number((Math.floor(lo / step) * step).toPrecision(12));
    const yMax = Number((Math.ceil(hi / step) * step).toPrecision(12));
    const ticks = [];
    const count = Math.round((yMax - yMin) / step);
    for (let i = 0; i <= count; i += 1) {
      const val = Number((yMin + i * step).toPrecision(12));
      ticks.push(Object.is(val, -0) ? 0 : val);
    }
    return { yMin, yMax, ticks };
  }

  function pickXTickIndices(length) {
    if (length <= 0) return [];
    if (length === 1) return [0];
    if (length <= 7) {
      return Array.from({ length }, (_, idx) => idx);
    }
    const target = 6;
    const indices = new Set();
    for (let i = 0; i < target; i += 1) {
      indices.add(Math.round((i * (length - 1)) / (target - 1)));
    }
    return Array.from(indices).sort((a, b) => a - b);
  }

  function roundCoord(value) {
    return Number(value.toFixed(2));
  }

  // Inject zero-specificity fallback styles so shared components stay cohesive
  // without overriding global stylesheet rules.
  if (typeof document !== "undefined" && document.head && !document.querySelector('style[data-geo-common="1"]')) {
    const style = document.createElement("style");
    style.setAttribute("data-geo-common", "1");
    style.textContent = [
      ":where(.change){display:inline-flex;align-items:baseline;gap:.25em;font-variant-numeric:tabular-nums;font-weight:600;white-space:nowrap;}",
      ":where(.change.up){color:#0f6b47;}",
      ":where(.change.down){color:#b42318;}",
      ":where(.change.flat){color:#526071;font-weight:500;}",
      ":where(.ratio){display:inline-flex;align-items:baseline;gap:.3em;font-variant-numeric:tabular-nums;}",
      ":where(.chart){margin:0;display:flex;flex-direction:column;gap:8px;break-inside:avoid;page-break-inside:avoid;}",
      ":where(.chart-head){display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:6px 12px;font-size:12px;line-height:1.4;}",
      ":where(.chart-title){font-weight:600;color:#141c2b;}",
      ":where(.chart-meta){display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 12px;font-variant-numeric:tabular-nums;}",
      ":where(.chart-svg){display:block;width:100%;height:auto;max-width:100%;}",
      ":where(.chart-pt){cursor:crosshair;}",
      ":where(.chart-pt:hover .chart-dot){stroke-width:2.5;}",
      ":where(.empty p){margin:0;}",
      ":where(.empty p + p){margin-top:4px;}",
      "@media print{:where(.chart,.kpi){break-inside:avoid;page-break-inside:avoid;}}",
    ].join("");
    document.head.appendChild(style);
  }

  return {
    METRIC_LABELS,
    toFiniteNumber,
    formatDecimal,
    formatPercentValue,
    formatUtcShortDate,
    formatUtcFullDate,
    computeYScale,
    pickXTickIndices,
    roundCoord,
  };
})();

function t(en, cn, tw, ja, ko) {
  switch (lang) {
    case "zh-CN":
      return cn ?? en ?? "";
    case "zh-TW":
      return tw ?? cn ?? en ?? "";
    case "ja":
      return ja ?? en ?? "";
    case "ko":
      return ko ?? en ?? "";
    default:
      return en ?? "";
  }
}

function esc(value) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return ch;
    }
  });
}

function fmt(n) {
  const num = __geoCommon.toFiniteNumber(n);
  if (num === null) return "—";
  return __geoCommon.formatDecimal(num, 2);
}

function pct(rate) {
  const num = __geoCommon.toFiniteNumber(rate);
  if (num === null) return "—";
  return __geoCommon.formatPercentValue(num * 100);
}

function metricName(key) {
  if (key === null || key === undefined) return "";
  const k = String(key);
  const entry = __geoCommon.METRIC_LABELS[k];
  if (entry) {
    return t(entry[0], entry[1], entry[2], entry[3], entry[4]);
  }
  return k;
}

function delta(value, previous) {
  const cur = __geoCommon.toFiniteNumber(value);
  const prev = __geoCommon.toFiniteNumber(previous);
  if (cur === null || prev === null) {
    const label = t(
      "No prior comparison",
      "无上期对比",
      "無上期對比",
      "前期比較なし",
      "이전 기간 비교 없음",
    );
    return `<span class="change flat mono" aria-label="${esc(label)}">—</span>`;
  }

  let diff = cur - prev;
  // Snap pure IEEE-754 cancellation noise without erasing real small non-zero differences.
  if (cur !== 0 && prev !== 0 && Math.abs(diff) <= Number.EPSILON * Math.max(Math.abs(cur), Math.abs(prev)) * 4) {
    diff = 0;
  }

  const dir = diff > 0 ? "up" : diff < 0 ? "down" : "flat";
  const absText = diff > 0
    ? `+${fmt(diff)}`
    : diff < 0
      ? `-${fmt(Math.abs(diff))}`
      : "0";

  let text = absText;
  if (prev !== 0) {
    const rel = diff / Math.abs(prev);
    const relText = rel > 0
      ? `+${pct(rel)}`
      : rel < 0
        ? `-${pct(Math.abs(rel))}`
        : "0%";
    text = `${absText} (${relText})`;
  }

  return `<span class="change ${dir} mono">${esc(text)}</span>`;
}

function ratio(metric) {
  if (!metric || typeof metric !== "object") {
    return '<span class="ratio mono muted">—</span>';
  }
  const num = __geoCommon.toFiniteNumber(metric.numerator);
  const den = __geoCommon.toFiniteNumber(metric.denominator);
  const hasExplicitRate = Object.prototype.hasOwnProperty.call(metric, "rate") && metric.rate !== undefined;
  const rate = hasExplicitRate
    ? metric.rate
    : (num !== null && den !== null && den > 0 ? num / den : null);
  const pctText = pct(rate);

  if (num !== null && den !== null) {
    const fracText = `${fmt(num)}/${fmt(den)}`;
    return `<span class="ratio mono"><span>${esc(pctText)}</span> <span class="muted">(${esc(fracText)})</span></span>`;
  }
  return `<span class="ratio mono">${esc(pctText)}</span>`;
}

function empty(title, detail = "") {
  const heading = title !== null && title !== undefined && String(title) !== ""
    ? String(title)
    : t("No data available", "暂无数据", "暫無資料", "データがありません", "데이터가 없습니다");
  const detailHtml = detail !== null && detail !== undefined && String(detail) !== ""
    ? `<p class="muted">${esc(detail)}</p>`
    : "";
  return `<div class="empty" role="status"><p><strong>${esc(heading)}</strong></p>${detailHtml}</div>`;
}

function kpi(label, valueHtml, noteHtml = "") {
  const val = valueHtml === null || valueHtml === undefined || valueHtml === ""
    ? "—"
    : String(valueHtml);
  const note = noteHtml !== null && noteHtml !== undefined && String(noteHtml) !== ""
    ? `<div class="kpi-note">${String(noteHtml)}</div>`
    : "";
  return `<div class="kpi"><div class="kpi-label">${esc(label)}</div><div class="kpi-value mono">${val}</div>${note}</div>`;
}

function table(headers, rows, caption = "") {
  const cols = Array.isArray(headers) ? headers : [];
  const list = Array.isArray(rows) ? rows : [];
  const capText = caption !== null && caption !== undefined ? String(caption) : "";
  const capHtml = capText ? `<caption>${esc(capText)}</caption>` : "";
  const regionAttrs = capText
    ? ` role="region" aria-label="${esc(capText)}" tabindex="0"`
    : ' tabindex="0"';

  const theadHtml = cols.length
    ? `<thead><tr>${cols.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead>`
    : "";

  let tbodyHtml;
  if (list.length === 0) {
    const span = Math.max(1, cols.length);
    const noRows = t(
      "No rows to display",
      "暂无记录",
      "暫無紀錄",
      "表示する行がありません",
      "표시할 행이 없습니다",
    );
    tbodyHtml = `<tbody><tr><td colspan="${span}" class="muted">${esc(noRows)}</td></tr></tbody>`;
  } else {
    tbodyHtml = `<tbody>${list.map((row) => {
      const cells = Array.isArray(row) ? row : [row];
      return `<tr>${cells.map((cell) => {
        const content = cell === null || cell === undefined ? "—" : String(cell);
        return `<td>${content}</td>`;
      }).join("")}</tr>`;
    }).join("")}</tbody>`;
  }

  return `<div class="table-wrap"${regionAttrs}><table>${capHtml}${theadHtml}${tbodyHtml}</table></div>`;
}

function panel(title, bodyHtml, meta = "") {
  const metaHtml = meta !== null && meta !== undefined && String(meta) !== ""
    ? `<span class="muted">${esc(meta)}</span>`
    : "";
  const body = bodyHtml === null || bodyHtml === undefined ? "" : String(bodyHtml);
  return `<section class="panel"><div class="panel-head"><h2>${esc(title)}</h2>${metaHtml}</div>${body}</section>`;
}

function chart(series, key, label) {
  const metricLabel = label !== null && label !== undefined && String(label) !== ""
    ? String(label)
    : metricName(key);

  if (!Array.isArray(series) || series.length === 0) {
    return empty(
      t("No daily series available", "暂无每日序列数据", "暫無每日序列資料", "日次データがありません", "일별 시계열 데이터가 없습니다"),
      t(
        "No UTC calendar days are available in the selected window.",
        "所选时间窗口内暂无可用的 UTC 日期数据。",
        "所選時間視窗內暫無可用的 UTC 日期資料。",
        "選択した期間内に利用可能なUTC日次データがありません。",
        "선택한 기간에 사용 가능한 UTC 일별 데이터가 없습니다.",
      ),
    );
  }

  const points = series.map((item, idx) => {
    const rawDate = item && typeof item.date === "string" ? item.date : "";
    const val = item && typeof item === "object" ? __geoCommon.toFiniteNumber(item[key]) : null;
    return {
      idx,
      date: rawDate,
      shortDate: __geoCommon.formatUtcShortDate(rawDate),
      fullDate: __geoCommon.formatUtcFullDate(rawDate),
      value: val,
    };
  });

  const observed = points.filter((p) => p.value !== null);
  const startFull = points[0].fullDate;
  const endFull = points[points.length - 1].fullDate;
  const rangeText = points.length === 1 ? startFull : `${startFull} – ${endFull}`;

  if (observed.length === 0) {
    const title = t(
      `No ${metricLabel} observations`,
      `${metricLabel}暂无观测数据`,
      `${metricLabel}暫無觀測資料`,
      `${metricLabel}の観測データなし`,
      `${metricLabel} 관측 데이터 없음`,
    );
    const detail = t(
      `No recorded values for ${metricLabel} across ${rangeText} (UTC). Missing days remain blank rather than zero-filled.`,
      `在 ${rangeText} (UTC) 期间暂无“${metricLabel}”的观测记录。缺失日期保持空白，不会以 0 填充。`,
      `在 ${rangeText} (UTC) 期間暫無「${metricLabel}」的觀測紀錄。缺失日期保持空白，不會以 0 補齊。`,
      `${rangeText} (UTC) の期間中、${metricLabel}の記録値はありません。欠損日は0で補完せず空白のままにしています。`,
      `${rangeText} (UTC) 기간 동안 ${metricLabel} 기록 값이 없습니다. 누락된 날짜는 0으로 채우지 않고 비워 둡니다.`,
    );
    return empty(title, detail);
  }

  const values = observed.map((p) => p.value);
  const { yMin, yMax, ticks: yTicks } = __geoCommon.computeYScale(values);
  const ySpan = yMax - yMin || 1;
  const focused = observed[observed.length - 1];
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);

  const width = 560;
  const height = 240;
  const maxTickChars = Math.max(...yTicks.map((v) => fmt(v).length), 2);
  const padLeft = Math.min(92, Math.max(46, Math.round(maxTickChars * 7.4 + 16)));
  const padRight = 22;
  const padTop = 34;
  const padBottom = 46;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xAt = (index) => {
    if (points.length === 1) return __geoCommon.roundCoord(padLeft + plotW / 2);
    return __geoCommon.roundCoord(padLeft + (index / (points.length - 1)) * plotW);
  };
  const yAt = (val) => __geoCommon.roundCoord(padTop + plotH - ((val - yMin) / ySpan) * plotH);
  const baseY = yAt(yMin < 0 && yMax > 0 ? 0 : yMin);

  // Split contiguous non-null runs so missing days render as honest gaps.
  const segments = [];
  let currentRun = [];
  for (const pt of points) {
    if (pt.value !== null) {
      currentRun.push(pt);
    } else if (currentRun.length > 0) {
      segments.push(currentRun);
      currentRun = [];
    }
  }
  if (currentRun.length > 0) segments.push(currentRun);

  const gridLines = yTicks.map((tickVal) => {
    const y = yAt(tickVal);
    const isZeroLine = tickVal === 0;
    const stroke = isZeroLine ? "#b8c4cf" : "#dde3ea";
    const dash = isZeroLine ? "" : ' stroke-dasharray="2 3"';
    return [
      `<line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="${stroke}" stroke-width="1"${dash}/>`,
      `<text x="${padLeft - 8}" y="${__geoCommon.roundCoord(y + 4)}" text-anchor="end" fill="#526071" font-size="11" font-family="ui-monospace,SFMono-Regular,Menlo,monospace">${esc(fmt(tickVal))}</text>`,
    ].join("");
  }).join("");

  const areaPaths = segments
    .filter((seg) => seg.length >= 2)
    .map((seg) => {
      const firstX = xAt(seg[0].idx);
      const lastX = xAt(seg[seg.length - 1].idx);
      const lineCoords = seg.map((pt) => `L ${xAt(pt.idx)} ${yAt(pt.value)}`).join(" ");
      return `<path d="M ${firstX} ${baseY} ${lineCoords} L ${lastX} ${baseY} Z" fill="#0f6b75" fill-opacity="0.11"/>`;
    })
    .join("");

  const linePaths = segments
    .filter((seg) => seg.length >= 2)
    .map((seg) => {
      const d = seg
        .map((pt, i) => `${i === 0 ? "M" : "L"} ${xAt(pt.idx)} ${yAt(pt.value)}`)
        .join(" ");
      return `<path d="${d}" fill="none" stroke="#0f6b75" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/>`;
    })
    .join("");

  // Isolated single-point segments get a subtle vertical guide down to baseline.
  const singleStems = segments
    .filter((seg) => seg.length === 1)
    .map((seg) => {
      const pt = seg[0];
      const x = xAt(pt.idx);
      const y = yAt(pt.value);
      if (Math.abs(y - baseY) < 2) return "";
      return `<line x1="${x}" y1="${y}" x2="${x}" y2="${baseY}" stroke="#0f6b75" stroke-opacity="0.35" stroke-width="1.5" stroke-dasharray="2 2"/>`;
    })
    .join("");

  const xTickIndices = __geoCommon.pickXTickIndices(points.length);
  const xTicksHtml = xTickIndices.map((idx) => {
    const pt = points[idx];
    const x = xAt(idx);
    const anchor = points.length === 1
      ? "middle"
      : idx === 0
        ? "start"
        : idx === points.length - 1
          ? "end"
          : "middle";
    return [
      `<line x1="${x}" y1="${padTop + plotH}" x2="${x}" y2="${padTop + plotH + 4}" stroke="#b8c4cf" stroke-width="1"/>`,
      `<text x="${x}" y="${padTop + plotH + 18}" text-anchor="${anchor}" fill="#526071" font-size="11" font-family="ui-sans-serif,system-ui,-apple-system,sans-serif">${esc(pt.shortDate)}</text>`,
    ].join("");
  }).join("");

  const noDataWord = t("No data", "无数据", "無資料", "データなし", "데이터 없음");
  const dotRadius = points.length > 20 ? 2.6 : 3.2;

  const pointsHtml = points.map((pt) => {
    const x = xAt(pt.idx);
    if (pt.value === null) {
      const tip = `${pt.fullDate} · ${metricLabel}: ${noDataWord}`;
      return [
        `<g class="chart-pt">`,
        `<title>${esc(tip)}</title>`,
        `<line x1="${x}" y1="${__geoCommon.roundCoord(baseY - 3)}" x2="${x}" y2="${__geoCommon.roundCoord(baseY + 3)}" stroke="#cbd5e1" stroke-width="1.5"/>`,
        `<circle class="chart-hit" cx="${x}" cy="${baseY}" r="9" fill="transparent"/>`,
        `</g>`,
      ].join("");
    }
    const y = yAt(pt.value);
    const isFocused = pt.idx === focused.idx;
    const tip = `${pt.fullDate} · ${metricLabel}: ${fmt(pt.value)}`;
    if (isFocused) {
      return [
        `<g class="chart-pt">`,
        `<title>${esc(tip)}</title>`,
        `<circle cx="${x}" cy="${y}" r="7" fill="#c3f34c" fill-opacity="0.65"/>`,
        `<circle class="chart-dot" cx="${x}" cy="${y}" r="4.2" fill="#141c2b" stroke="#ffffff" stroke-width="1.75"/>`,
        `<circle class="chart-hit" cx="${x}" cy="${y}" r="11" fill="transparent"/>`,
        `</g>`,
      ].join("");
    }
    return [
      `<g class="chart-pt">`,
      `<title>${esc(tip)}</title>`,
      `<circle class="chart-dot" cx="${x}" cy="${y}" r="${dotRadius}" fill="#0f6b75" stroke="#ffffff" stroke-width="1.5"/>`,
      `<circle class="chart-hit" cx="${x}" cy="${y}" r="10" fill="transparent"/>`,
      `</g>`,
    ].join("");
  }).join("");

  // Focused value callout positioned cleanly inside the plot bounds.
  const fx = xAt(focused.idx);
  const fy = yAt(focused.value);
  const focusValueText = fmt(focused.value);
  const badgeW = Math.max(40, Math.round(focusValueText.length * 7.6 + 18));
  const badgeH = 22;
  const badgeX = __geoCommon.roundCoord(
    Math.min(Math.max(fx - badgeW / 2, padLeft + 2), width - padRight - badgeW - 2),
  );
  const preferAboveY = fy - badgeH - 10;
  const badgeY = __geoCommon.roundCoord(
    preferAboveY >= padTop - 6 ? preferAboveY : Math.min(fy + 11, padTop + plotH - badgeH - 2),
  );
  const focusCallout = [
    `<g pointer-events="none">`,
    `<rect x="${badgeX}" y="${badgeY}" width="${badgeW}" height="${badgeH}" rx="5" fill="#141c2b"/>`,
    `<text x="${__geoCommon.roundCoord(badgeX + badgeW / 2)}" y="${__geoCommon.roundCoord(badgeY + 15)}" text-anchor="middle" fill="#ffffff" font-size="11.5" font-weight="600" font-family="ui-monospace,SFMono-Regular,Menlo,monospace">${esc(focusValueText)}</text>`,
    `</g>`,
  ].join("");

  const xAxisTitle = t("Date (UTC)", "日期 (UTC)", "日期 (UTC)", "日付 (UTC)", "날짜 (UTC)");
  const latestLabel = t("Latest", "最新", "最新", "最新", "최신");
  const observedText = t(
    `${fmt(observed.length)}/${fmt(points.length)} days`,
    `已观测 ${fmt(observed.length)}/${fmt(points.length)} 天`,
    `已觀測 ${fmt(observed.length)}/${fmt(points.length)} 天`,
    `${fmt(observed.length)}/${fmt(points.length)}日観測`,
    `${fmt(observed.length)}/${fmt(points.length)}일 관측`,
  );
  const ariaSummary = t(
    `${metricLabel} line chart from ${rangeText} (UTC). ${observed.length} of ${points.length} days observed. Latest value ${fmt(focused.value)} on ${focused.fullDate}. Range ${fmt(minVal)} to ${fmt(maxVal)}.`,
    `${metricLabel}折线图，范围 ${rangeText} (UTC)。已观测 ${observed.length}/${points.length} 天，最新值 ${fmt(focused.value)}（${focused.fullDate}），区间 ${fmt(minVal)} 至 ${fmt(maxVal)}。`,
    `${metricLabel}折線圖，範圍 ${rangeText} (UTC)。已觀測 ${observed.length}/${points.length} 天，最新值 ${fmt(focused.value)}（${focused.fullDate}），區間 ${fmt(minVal)} 至 ${fmt(maxVal)}。`,
    `${metricLabel}の折れ線グラフ（${rangeText}・UTC）。${points.length}日中${observed.length}日を観測。最新値 ${fmt(focused.value)}（${focused.fullDate}）、最小 ${fmt(minVal)}、最大 ${fmt(maxVal)}。`,
    `${metricLabel} 추이 차트 (${rangeText}, UTC). ${points.length}일 중 ${observed.length}일 관측. 최신 값 ${fmt(focused.value)} (${focused.fullDate}), 범위 ${fmt(minVal)}~${fmt(maxVal)}.`,
  );

  const svgHtml = [
    `<svg class="chart-svg" viewBox="0 0 ${width} ${height}" width="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(ariaSummary)}">`,
    `<title>${esc(metricLabel)}</title>`,
    `<desc>${esc(ariaSummary)}</desc>`,
    `<text x="${padLeft}" y="16" text-anchor="start" fill="#475569" font-size="11" font-weight="600" font-family="ui-sans-serif,system-ui,-apple-system,sans-serif">${esc(metricLabel)}</text>`,
    gridLines,
    areaPaths,
    singleStems,
    linePaths,
    xTicksHtml,
    `<text x="${width - padRight}" y="${height - 6}" text-anchor="end" fill="#526071" font-size="10.5" font-family="ui-sans-serif,system-ui,-apple-system,sans-serif">${esc(xAxisTitle)}</text>`,
    pointsHtml,
    focusCallout,
    `</svg>`,
  ].join("");

  return [
    `<figure class="chart">`,
    `<figcaption class="chart-head">`,
    `<span class="chart-title">${esc(metricLabel)} <span class="muted">· ${esc(rangeText)}</span></span>`,
    `<span class="chart-meta mono">`,
    `<span>${esc(latestLabel)}: <strong>${esc(fmt(focused.value))}</strong> <span class="muted">(${esc(focused.shortDate)})</span></span>`,
    `<span class="muted">${esc(observedText)}</span>`,
    `</span>`,
    `</figcaption>`,
    svgHtml,
    `</figure>`,
  ].join("");
}
