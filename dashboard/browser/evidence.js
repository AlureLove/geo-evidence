// Evidence page renderers for GEO Evidence local dashboard.
// Concatenated inside the shared IIFE after common.js and overview.js.

const evKit = (() => {
  const CORE_METRICS = [
    "mention",
    "recommendation",
    "officialCitation",
    "recognition",
    "accuracy",
    "coverage",
    "wrongRecommendation",
    "search"
  ];

  const STYLES = [
    "<style>",
    ".ev-stack{display:flex;flex-direction:column;gap:16px}",
    ".ev-meta-row{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;margin-top:10px}",
    ".ev-hero-chip{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;font-size:12px;line-height:1.35;background:rgba(255,255,255,.1);color:#e2e8f0;border:1px solid rgba(255,255,255,.14)}",
    ".ev-hero-chip-lime{background:#c3f34c;color:#141c2b;border-color:#c3f34c;font-weight:600}",
    ".ev-hero-chip-warn{background:rgba(245,158,11,.18);color:#fde68a;border-color:rgba(245,158,11,.36)}",
    ".ev-hero-stat{display:flex;flex-direction:column;gap:4px;padding:10px 12px;border-radius:10px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1)}",
    ".ev-hero-stat-label{font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:#cbd5e1}",
    ".ev-hero-stat-val{font-size:26px;font-weight:700;line-height:1.1;color:#f8fafc;font-variant-numeric:tabular-nums}",
    ".ev-hero-stat-sub{font-size:12px;color:#cbd5e1;display:flex;flex-wrap:wrap;gap:6px;align-items:center}",
    ".ev-hero-delta-pos{color:#c3f34c;font-weight:600}",
    ".ev-hero-delta-neg{color:#fca5a5;font-weight:600}",
    ".ev-num{font-variant-numeric:tabular-nums}",
    ".ev-badge{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;line-height:1.4;white-space:nowrap}",
    ".ev-badge-lime{background:#c3f34c;color:#141c2b}",
    ".ev-badge-pos{background:#dcfce7;color:#166534}",
    ".ev-badge-neg{background:#fee2e2;color:#991b1b}",
    ".ev-badge-warn{background:#fef3c7;color:#92400e}",
    ".ev-badge-info{background:#e0f2fe;color:#075985}",
    ".ev-badge-muted{background:#e2e8f0;color:#334155}",
    ".ev-badge-ink{background:#141c2b;color:#f8fafc}",
    ".ev-delta{display:inline-flex;align-items:center;gap:4px;font-variant-numeric:tabular-nums;font-weight:600}",
    ".ev-warn-list{margin:6px 0 0;padding-left:18px;display:flex;flex-direction:column;gap:4px}",
    ".ev-warn-list li{font-size:13px;line-height:1.45}",
    ".ev-kv{display:flex;flex-direction:column;gap:8px}",
    ".ev-kv-row{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:6px 0;border-bottom:1px solid rgba(20,28,43,.08);font-size:13px}",
    ".ev-kv-row:last-child{border-bottom:0}",
    ".ev-kv-key{color:#475569;flex-shrink:0}",
    ".ev-kv-val{color:#141c2b;font-weight:500;text-align:right;overflow-wrap:anywhere}",
    ".ev-bar-cell{display:flex;align-items:center;gap:8px;min-width:110px}",
    ".ev-bar-cell .bar-track{flex:1;min-width:48px;height:7px;background:#e2e8f0;border-radius:999px;overflow:hidden}",
    ".ev-bar-cell .bar-fill{height:100%;border-radius:999px;background:#0f766e}",
    ".ev-bar-fill-blue{background:#2563eb!important}",
    ".ev-bar-fill-ink{background:#141c2b!important}",
    ".ev-bar-fill-lime{background:#84cc16!important}",
    ".ev-legend{display:flex;flex-wrap:wrap;gap:10px 16px;font-size:12px;color:#334155;margin-bottom:8px}",
    ".ev-legend-item{display:inline-flex;align-items:center;gap:6px}",
    ".ev-swatch{width:12px;height:3px;border-radius:2px;display:inline-block}",
    ".ev-swatch-dash{width:14px;height:0;border-top:2px dashed #94a3b8;display:inline-block}",
    ".ev-svg-wrap{width:100%;overflow-x:auto}",
    ".ev-svg{width:100%;max-width:100%;height:auto;display:block}",
    ".ev-prompt-text{max-width:420px;line-height:1.45;overflow-wrap:anywhere}",
    ".ev-url{overflow-wrap:anywhere;word-break:break-word;font-size:12px}",
    ".ev-details{border:1px solid rgba(20,28,43,.1);border-radius:10px;background:#fff;overflow:hidden}",
    ".ev-details+.ev-details{margin-top:10px}",
    ".ev-summary{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px;padding:11px 14px;cursor:pointer;list-style:none;background:#fafbfc}",
    ".ev-summary::-webkit-details-marker{display:none}",
    ".ev-summary:focus-visible{outline:2px solid #141c2b;outline-offset:-2px}",
    ".ev-summary-left{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0;flex:1}",
    ".ev-summary-counts{display:flex;flex-wrap:wrap;gap:6px;align-items:center}",
    ".ev-details-body{padding:12px 14px;border-top:1px solid rgba(20,28,43,.08)}",
    ".ev-finding-list{display:flex;flex-direction:column;gap:8px}",
    ".ev-finding{padding:9px 11px;border-radius:8px;background:#f8fafc;border-left:3px solid #94a3b8;display:flex;flex-direction:column;gap:4px}",
    ".ev-finding-fail{border-left-color:#b91c1c;background:#fef2f2}",
    ".ev-finding-warn{border-left-color:#d97706;background:#fffbeb}",
    ".ev-finding-pass{border-left-color:#0f766e;background:#f0fdfa}",
    ".ev-finding-head{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;font-size:13px;font-weight:600;color:#141c2b}",
    ".ev-finding-sug{font-size:12.5px;color:#334155;line-height:1.45;margin:0}",
    ".ev-tl-item{display:flex;flex-direction:column;gap:6px;padding:12px 14px;border-radius:10px;background:#fff;border:1px solid rgba(20,28,43,.09);border-left:4px solid #64748b}",
    ".ev-tl-round{border-left-color:#141c2b}",
    ".ev-tl-audit{border-left-color:#0f766e}",
    ".ev-tl-event{border-left-color:#2563eb}",
    ".ev-tl-head{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px}",
    ".ev-tl-title{font-size:14px;font-weight:600;color:#141c2b;margin:0}",
    ".ev-tl-detail{font-size:13px;color:#334155;line-height:1.5;margin:0;overflow-wrap:anywhere}",
    ".ev-tl-metrics{display:flex;flex-wrap:wrap;gap:6px 12px;font-size:12px;color:#334155}",
    ".ev-pill-wrap{display:flex;flex-wrap:wrap;gap:5px}",
    ".ev-row-active{background:rgba(195,243,76,.18)}",
    ".ev-footnote{font-size:12px;color:#475569;line-height:1.5;margin:0}",
    ".ev-compare-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}",
    ".ev-compare-card{padding:12px 14px;border-radius:10px;background:#f8fafc;border:1px solid rgba(20,28,43,.08);display:flex;flex-direction:column;gap:6px}",
    "@media (max-width:520px){.ev-hero-stat-val{font-size:22px}.ev-summary{padding:10px 12px}.ev-details-body{padding:10px 12px}}",
    "@media print{.ev-details,.ev-tl-item,.ev-compare-card{break-inside:avoid}.ev-hero-chip-lime,.ev-badge-lime{-webkit-print-color-adjust:exact;print-color-adjust:exact}}",
    "</style>"
  ].join("");

  function isNum(v) {
    return typeof v === "number" && Number.isFinite(v);
  }

  function arr(v) {
    return Array.isArray(v) ? v : [];
  }

  function resolveRound(project, roundIndex) {
    const rounds = arr(project && project.rounds);
    if (!rounds.length) {
      return { rounds, idx: -1, round: null, prev: null };
    }
    let idx = -1;
    if (Number.isInteger(roundIndex) && roundIndex >= 0 && roundIndex < rounds.length) {
      idx = roundIndex;
    } else if (roundIndex !== -1) {
      idx = rounds.length - 1;
    }
    if (idx < 0) {
      return { rounds, idx: -1, round: null, prev: null };
    }
    return {
      rounds,
      idx,
      round: rounds[idx],
      prev: idx > 0 ? rounds[idx - 1] : null
    };
  }

  function safeMetric(metricsObj, key) {
    const m = metricsObj && typeof metricsObj === "object" ? metricsObj[key] : null;
    if (!m || typeof m !== "object") {
      return { numerator: null, denominator: null, rate: null };
    }
    return {
      numerator: isNum(m.numerator) ? m.numerator : null,
      denominator: isNum(m.denominator) ? m.denominator : null,
      rate: isNum(m.rate) ? m.rate : null
    };
  }

  function safeRatioHtml(m) {
    if (!m || typeof m !== "object" || (!isNum(m.rate) && !isNum(m.denominator))) {
      return '<span class="muted">—</span>';
    }
    return ratio(m);
  }

  function fracText(m) {
    if (!m || !isNum(m.numerator) || !isNum(m.denominator)) {
      return "—";
    }
    return `${fmt(m.numerator)} / ${fmt(m.denominator)}`;
  }

  function getDeltaPp(round, prev, key) {
    if (!round || round.comparable !== true) {
      return null;
    }
    if (round.deltaPp && typeof round.deltaPp === "object") {
      if (Object.prototype.hasOwnProperty.call(round.deltaPp, key)) {
        return isNum(round.deltaPp[key]) ? round.deltaPp[key] : null;
      }
    }
    if (!prev) {
      return null;
    }
    const currM = safeMetric(round.metrics, key);
    const prevM = safeMetric(prev.metrics, key);
    if (isNum(currM.rate) && isNum(prevM.rate)) {
      return (currM.rate - prevM.rate) * 100;
    }
    return null;
  }

  function ppUnit() {
    return t("pp", "百分点", "百分點", "pt", "pp");
  }

  function formatPp(val, key, onDark) {
    if (!isNum(val)) {
      return '<span class="muted">—</span>';
    }
    const rounded = Math.abs(val) < 0.05 ? 0 : val;
    const sign = rounded > 0 ? "+" : (rounded < 0 ? "−" : "");
    const text = `${sign}${Math.abs(rounded).toFixed(1)} ${ppUnit()}`;
    let cls = "muted";
    if (rounded !== 0 && key !== "search") {
      const lowerIsBetter = key === "wrongRecommendation";
      const good = lowerIsBetter ? rounded < 0 : rounded > 0;
      if (onDark) {
        cls = good ? "ev-hero-delta-pos" : "ev-hero-delta-neg";
      } else {
        cls = good ? "positive" : "negative";
      }
    }
    return `<span class="ev-delta ${cls}">${esc(text)}</span>`;
  }

  function formatCountDelta(curr, prev, lowerIsBetter) {
    if (!isNum(curr) || !isNum(prev)) {
      return '<span class="muted">—</span>';
    }
    const diff = curr - prev;
    if (diff === 0) {
      return '<span class="ev-delta muted">0</span>';
    }
    const sign = diff > 0 ? "+" : "−";
    const good = lowerIsBetter ? diff < 0 : diff > 0;
    const cls = good ? "positive" : "negative";
    return `<span class="ev-delta ${cls}">${esc(sign + fmt(Math.abs(diff)))}</span>`;
  }

  function compChipHtml(round, prev, onDark) {
    if (!round || !prev || round.comparable === null || round.comparable === undefined) {
      const label = t("Baseline round", "基线轮次", "基線輪次", "ベースライン回", "기준 라운드");
      return onDark
        ? `<span class="ev-hero-chip">${esc(label)}</span>`
        : `<span class="ev-badge ev-badge-muted">${esc(label)}</span>`;
    }
    if (round.comparable === true) {
      const label = t("Comparable vs prior", "与上轮可比", "與上輪可比", "前回と比較可能", "이전 라운드와 비교 가능");
      return onDark
        ? `<span class="ev-hero-chip ev-hero-chip-lime">${esc(label)}</span>`
        : `<span class="ev-badge ev-badge-lime">${esc(label)}</span>`;
    }
    const label = t("Not comparable vs prior", "与上轮不可比", "與上輪不可比", "前回と比較不可", "이전 라운드와 비교 불가");
    return onDark
      ? `<span class="ev-hero-chip ev-hero-chip-warn">${esc(label)}</span>`
      : `<span class="ev-badge ev-badge-warn">${esc(label)}</span>`;
  }

  function barHtml(value, max, colorClass) {
    const ratioVal = isNum(value) && isNum(max) && max > 0
      ? Math.max(0, Math.min(100, (value / max) * 100))
      : 0;
    const cls = colorClass ? `bar-fill ${colorClass}` : "bar-fill";
    return `<span class="bar-track" aria-hidden="true"><span class="${cls}" style="width:${ratioVal.toFixed(1)}%"></span></span>`;
  }

  function mName(key) {
    try {
      const n = metricName(key);
      if (n) {
        return String(n);
      }
    } catch (_e) {
      // Fallback below if helper throws on unknown key.
    }
    return String(key);
  }

  function roundTrendSvg(rounds, selectedIdx) {
    const seriesSpec = [
      { key: "mention", color: "#2563eb", label: mName("mention") },
      { key: "recommendation", color: "#0f766e", label: mName("recommendation") },
      { key: "officialCitation", color: "#141c2b", label: mName("officialCitation") }
    ];

    const w = 680;
    const h = 216;
    const padL = 42;
    const padR = 20;
    const padT = 16;
    const padB = 42;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const n = rounds.length;

    const xAt = (i) => (n <= 1 ? padL + plotW / 2 : padL + (i / (n - 1)) * plotW);
    const yAt = (rate) => padT + (1 - Math.max(0, Math.min(1, rate))) * plotH;

    const gridLines = [0, 0.25, 0.5, 0.75, 1].map((g) => {
      const y = yAt(g).toFixed(1);
      const lbl = `${Math.round(g * 100)}%`;
      return (
        `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="#e2e8f0" stroke-width="1"/>` +
        `<text x="${padL - 8}" y="${(Number(y) + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#64748b" font-family="ui-monospace,SFMono-Regular,Menlo,monospace">${lbl}</text>`
      );
    }).join("");

    let selectedGuide = "";
    if (selectedIdx >= 0 && selectedIdx < n) {
      const sx = xAt(selectedIdx).toFixed(1);
      selectedGuide = `<line x1="${sx}" y1="${padT}" x2="${sx}" y2="${padT + plotH}" stroke="#c3f34c" stroke-width="6" stroke-opacity="0.45"/>`;
    }

    const step = n > 8 ? Math.ceil(n / 6) : 1;
    const xLabels = rounds.map((r, i) => {
      if (i !== 0 && i !== n - 1 && i !== selectedIdx && i % step !== 0) {
        return "";
      }
      const x = xAt(i).toFixed(1);
      const raw = r.label || r.date || `#${i + 1}`;
      const shortLbl = raw.length > 14 ? `${raw.slice(0, 13)}…` : raw;
      const weight = i === selectedIdx ? "700" : "400";
      const fill = i === selectedIdx ? "#141c2b" : "#64748b";
      return (
        `<text x="${x}" y="${h - 20}" text-anchor="middle" font-size="10.5" font-weight="${weight}" fill="${fill}">${esc(shortLbl)}</text>` +
        `<text x="${x}" y="${h - 7}" text-anchor="middle" font-size="9.5" fill="#94a3b8" font-family="ui-monospace,SFMono-Regular,Menlo,monospace">${esc(r.date || "")}</text>`
      );
    }).join("");

    // Draw line segments: solid only when the target round is comparable, dashed across comparability breaks.
    const linesAndDots = seriesSpec.map((s) => {
      const segs = [];
      const dots = [];
      for (let i = 0; i < n; i++) {
        const m = safeMetric(rounds[i].metrics, s.key);
        if (!isNum(m.rate)) {
          continue;
        }
        const x = xAt(i);
        const y = yAt(m.rate);
        if (i > 0) {
          const prevM = safeMetric(rounds[i - 1].metrics, s.key);
          if (isNum(prevM.rate)) {
            const px = xAt(i - 1);
            const py = yAt(prevM.rate);
            const isComp = rounds[i].comparable === true;
            segs.push(
              `<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${s.color}" stroke-width="${isComp ? "2.2" : "1.5"}" ${isComp ? "" : 'stroke-dasharray="4 4" stroke-opacity="0.55"'}/>`
            );
          }
        }
        const isSel = i === selectedIdx;
        dots.push(
          `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${isSel ? "4.6" : "3.2"}" fill="${isSel ? "#c3f34c" : "#ffffff"}" stroke="${s.color}" stroke-width="${isSel ? "2.4" : "2"}">` +
          `<title>${esc(`${rounds[i].label || rounds[i].date} · ${s.label}: ${pct(m.rate)} (${fracText(m)})`)}</title></circle>`
        );
      }
      return segs.join("") + dots.join("");
    }).join("");

    const titleText = t(
      "Visibility rate trend across rounds (0% to 100%)",
      "各轮次可见度趋势图（0% 至 100%）",
      "各輪次可見度趨勢圖（0% 至 100%）",
      "ラウンド別の可視性トレンド（0%〜100%）",
      "라운드별 가시성 추이 (0%~100%)"
    );

    const legend =
      `<div class="ev-legend">` +
      seriesSpec.map((s) => (
        `<span class="ev-legend-item"><span class="ev-swatch" style="background:${s.color}"></span>${esc(s.label)}</span>`
      )).join("") +
      `<span class="ev-legend-item"><span class="ev-swatch-dash"></span>${esc(t("Non-comparable break", "不可比断点", "不可比斷點", "比較不可の区切り", "비교 불가 구간"))}</span>` +
      `</div>`;

    return (
      legend +
      `<div class="ev-svg-wrap">` +
      `<svg class="ev-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(titleText)}">` +
      `<title>${esc(titleText)}</title>` +
      gridLines + selectedGuide + linesAndDots + xLabels +
      `</svg></div>`
    );
  }

  function auditTrendSvg(audits) {
    const w = 680;
    const h = 180;
    const padL = 42;
    const padR = 20;
    const padT = 16;
    const padB = 38;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const n = audits.length;

    let maxVal = 0;
    for (const a of audits) {
      if (isNum(a.fail) && a.fail > maxVal) maxVal = a.fail;
      if (isNum(a.warn) && a.warn > maxVal) maxVal = a.warn;
    }
    const yMax = Math.max(4, Math.ceil(maxVal / 4) * 4);
    const xAt = (i) => (n <= 1 ? padL + plotW / 2 : padL + (i / (n - 1)) * plotW);
    const yAt = (v) => padT + (1 - Math.max(0, Math.min(1, v / yMax))) * plotH;

    const grid = [0, 0.5, 1].map((g) => {
      const val = Math.round(yMax * g);
      const y = yAt(val).toFixed(1);
      return (
        `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="#e2e8f0" stroke-width="1"/>` +
        `<text x="${padL - 8}" y="${(Number(y) + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#64748b" font-family="ui-monospace,SFMono-Regular,Menlo,monospace">${esc(fmt(val))}</text>`
      );
    }).join("");

    const specs = [
      { key: "fail", color: "#b91c1c", label: t("Failed checks", "失败检查数", "失敗檢查數", "失敗チェック数", "실패 점검 수") },
      { key: "warn", color: "#d97706", label: t("Warning checks", "警告检查数", "警告檢查數", "警告チェック数", "경고 점검 수") }
    ];

    const body = specs.map((s) => {
      const segs = [];
      const dots = [];
      for (let i = 0; i < n; i++) {
        const v = audits[i][s.key];
        if (!isNum(v)) continue;
        const x = xAt(i);
        const y = yAt(v);
        if (i > 0 && isNum(audits[i - 1][s.key])) {
          segs.push(
            `<line x1="${xAt(i - 1).toFixed(1)}" y1="${yAt(audits[i - 1][s.key]).toFixed(1)}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${s.color}" stroke-width="2.2"/>`
          );
        }
        dots.push(
          `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.4" fill="#ffffff" stroke="${s.color}" stroke-width="2">` +
          `<title>${esc(`${audits[i].label || audits[i].date} · ${s.label}: ${fmt(v)}`)}</title></circle>`
        );
      }
      return segs.join("") + dots.join("");
    }).join("");

    const step = n > 8 ? Math.ceil(n / 6) : 1;
    const xLabels = audits.map((a, i) => {
      if (i !== 0 && i !== n - 1 && i % step !== 0) return "";
      const x = xAt(i).toFixed(1);
      const lbl = a.label || a.date || `#${i + 1}`;
      const shortLbl = lbl.length > 14 ? `${lbl.slice(0, 13)}…` : lbl;
      return (
        `<text x="${x}" y="${h - 18}" text-anchor="middle" font-size="10.5" fill="#475569">${esc(shortLbl)}</text>` +
        `<text x="${x}" y="${h - 6}" text-anchor="middle" font-size="9.5" fill="#94a3b8" font-family="ui-monospace,SFMono-Regular,Menlo,monospace">${esc(a.date || "")}</text>`
      );
    }).join("");

    const titleText = t(
      "Technical audit check counts over time",
      "技术审计检查数趋势",
      "技術稽核檢查數趨勢",
      "テクニカル監査のチェック数推移",
      "기술 감사 점검 수 추이"
    );

    const legend =
      `<div class="ev-legend">` +
      specs.map((s) => `<span class="ev-legend-item"><span class="ev-swatch" style="background:${s.color}"></span>${esc(s.label)}</span>`).join("") +
      `</div>`;

    return (
      legend +
      `<div class="ev-svg-wrap">` +
      `<svg class="ev-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(titleText)}">` +
      `<title>${esc(titleText)}</title>` +
      grid + body + xLabels +
      `</svg></div>`
    );
  }

  function statusLabel(rawStatus) {
    const s = String(rawStatus || "").toLowerCase();
    if (s === "fail" || s === "error") {
      return {
        text: s === "error"
          ? t("Error", "错误", "錯誤", "エラー", "오류")
          : t("Fail", "失败", "失敗", "失敗", "실패"),
        badge: "ev-badge-neg",
        box: "ev-finding-fail",
        rank: 0
      };
    }
    if (s === "warn" || s === "warning") {
      return {
        text: t("Warn", "警告", "警告", "警告", "경고"),
        badge: "ev-badge-warn",
        box: "ev-finding-warn",
        rank: 1
      };
    }
    if (s === "info") {
      return {
        text: t("Info", "提示", "提示", "情報", "정보"),
        badge: "ev-badge-info",
        box: "",
        rank: 2
      };
    }
    if (s === "pass" || s === "ok") {
      return {
        text: s === "ok"
          ? t("OK", "正常", "正常", "正常", "정상")
          : t("Pass", "通过", "通過", "合格", "통과"),
        badge: "ev-badge-pos",
        box: "ev-finding-pass",
        rank: 3
      };
    }
    return {
      text: rawStatus ? String(rawStatus) : "—",
      badge: "ev-badge-muted",
      box: "",
      rank: 4
    };
  }

  function isNegativePrompt(p) {
    return Boolean(p && typeof p.type === "string" && p.type.trim().toLowerCase() === "negative");
  }

  function promptGapBadge(p) {
    const valid = isNum(p && p.valid) ? p.valid : null;
    const mentioned = isNum(p && p.mentioned) ? p.mentioned : 0;
    const recNum = isNum(p && p.recommended) ? p.recommended : null;
    const recommended = recNum !== null ? recNum : 0;
    const cited = isNum(p && p.cited) ? p.cited : 0;
    if (isNegativePrompt(p)) {
      if (valid === null || valid <= 0 || recNum === null) {
        return `<span class="ev-badge ev-badge-muted">${esc(t("Unknown", "未知", "未知", "不明", "알 수 없음"))}</span>`;
      }
      if (recommended > 0) {
        return `<span class="ev-badge ev-badge-neg">${esc(t("Wrong recommendation", "错误推荐", "錯誤推薦", "誤推奨", "오추천"))}</span>`;
      }
      return `<span class="ev-badge ev-badge-pos">${esc(t("No recommendation", "未推荐", "未推薦", "推奨なし", "미추천"))}</span>`;
    }
    if (valid === null || valid <= 0) {
      return `<span class="ev-badge ev-badge-muted">${esc(t("No valid runs", "无有效回答", "無有效回答", "有効回答なし", "유효 응답 없음"))}</span>`;
    }
    if (recommended > 0 && cited > 0) {
      return `<span class="ev-badge ev-badge-lime">${esc(t("Rec + Cited", "推荐且引用", "推薦且引用", "推奨＋引用", "추천+인용"))}</span>`;
    }
    if (recommended > 0 && cited === 0) {
      return `<span class="ev-badge ev-badge-warn">${esc(t("Uncited rec", "推荐未引用", "推薦未引用", "引用なし推奨", "인용 없는 추천"))}</span>`;
    }
    if (mentioned > 0 && recommended === 0) {
      return `<span class="ev-badge ev-badge-info">${esc(t("Mentioned only", "仅提及未推荐", "僅提及未推薦", "言及のみ", "언급만 됨"))}</span>`;
    }
    return `<span class="ev-badge ev-badge-neg">${esc(t("Missed", "未提及", "未提及", "未言及", "미언급"))}</span>`;
  }

  function noRoundsEmpty(contextText) {
    return empty(
      t(
        "No visibility rounds configured",
        "尚未配置可见度评测轮次",
        "尚未設定可見度評測輪次",
        "可視性ラウンドが未設定です",
        "가시성 라운드가 설정되지 않았습니다"
      ),
      contextText
    );
  }

  return {
    CORE_METRICS,
    STYLES,
    isNum,
    arr,
    resolveRound,
    safeMetric,
    safeRatioHtml,
    fracText,
    getDeltaPp,
    formatPp,
    formatCountDelta,
    compChipHtml,
    barHtml,
    mName,
    roundTrendSvg,
    auditTrendSvg,
    statusLabel,
    isNegativePrompt,
    promptGapBadge,
    noRoundsEmpty
  };
})();

function renderVisibility(project, roundIndex) {
  const { rounds, idx, round, prev } = evKit.resolveRound(project, roundIndex);
  if (!round) {
    return evKit.STYLES + evKit.noRoundsEmpty(
      t(
        "Add reviewed round CSVs under this project's rounds array in your dashboard config (csv, label, date) and rebuild to track AI visibility, model breakdowns, and comparable trends.",
        "在仪表盘配置中为该项目添加 rounds（含已审核 CSV 路径、label 与 YYYY-MM-DD 日期）并重新构建，即可查看 AI 可见度、模型拆解与可比趋势。",
        "在儀表板設定中為此專案新增 rounds（含已審核 CSV 路徑、label 與 YYYY-MM-DD 日期）並重新建置，即可檢視 AI 可見度、模型拆解與可比趨勢。",
        "ダッシュボード設定の rounds にレビュー済み CSV・label・YYYY-MM-DD 日付を追加して再ビルドすると、AI 可視性やモデル別内訳・比較トレンドが表示されます。",
        "대시보드 설정의 rounds 항목에 검토된 CSV, label, YYYY-MM-DD 날짜를 추가하고 다시 빌드하면 AI 가시성, 모델별 분석 및 비교 추이를 확인할 수 있습니다."
      )
    );
  }

  const valid = evKit.isNum(round.valid) ? round.valid : null;
  const total = evKit.isNum(round.total) ? round.total : null;
  const validRate = valid !== null && total !== null && total > 0 ? valid / total : null;
  const models = evKit.arr(round.models);
  const warnings = evKit.arr(round.warnings);
  const recM = evKit.safeMetric(round.metrics, "recommendation");
  const menM = evKit.safeMetric(round.metrics, "mention");
  const recPp = evKit.getDeltaPp(round, prev, "recommendation");
  const menPp = evKit.getDeltaPp(round, prev, "mention");

  const heroChips = [
    `<span class="ev-hero-chip mono">${esc(round.date || "—")}</span>`,
    evKit.compChipHtml(round, prev, true)
  ];
  if (round.surface) {
    heroChips.push(`<span class="ev-hero-chip">${esc(t("Surface", "入口", "入口", "サーフェス", "서피스"))}: ${esc(round.surface)}</span>`);
  }
  if (round.version) {
    heroChips.push(`<span class="ev-hero-chip mono">${esc(round.version)}</span>`);
  }
  heroChips.push(
    `<span class="ev-hero-chip mono">${esc(t("Valid", "有效", "有效", "有効", "유효"))}: ${esc(fmt(valid))} / ${esc(fmt(total))}${validRate !== null ? ` (${esc(pct(validRate))})` : ""}</span>`
  );

  const heroHtml =
    `<section class="hero" aria-label="${esc(t("Selected round summary", "当前轮次概览", "目前輪次概覽", "選択ラウンド概要", "선택 라운드 요약"))}">` +
    `<div class="hero-main">` +
    `<div class="eyebrow">${esc(t("AI Visibility Round", "AI 可见度轮次", "AI 可見度輪次", "AI 可視性ラウンド", "AI 가시성 라운드"))} · ${esc((project && project.name) || "")}</div>` +
    `<h2>${esc(round.label || round.date || "—")}</h2>` +
    `<p class="muted">${esc(round.campaign || t("Reviewed multi-model visibility evaluation", "已审核多模型可见度评测", "已審核多模型可見度評測", "レビュー済みマルチモデル可視性評価", "검토된 멀티모델 가시성 평가"))}</p>` +
    `<div class="ev-meta-row">${heroChips.join("")}</div>` +
    `</div>` +
    `<div class="hero-side">` +
    `<div class="ev-stack" style="gap:8px">` +
    `<div class="ev-hero-stat">` +
    `<span class="ev-hero-stat-label">${esc(evKit.mName("recommendation"))}</span>` +
    `<span class="ev-hero-stat-val">${esc(pct(recM.rate))}</span>` +
    `<span class="ev-hero-stat-sub"><span class="mono">${esc(evKit.fracText(recM))}</span>${recPp !== null ? evKit.formatPp(recPp, "recommendation", true) : ""}</span>` +
    `</div>` +
    `<div class="ev-hero-stat">` +
    `<span class="ev-hero-stat-label">${esc(evKit.mName("mention"))}</span>` +
    `<span class="ev-hero-stat-val">${esc(pct(menM.rate))}</span>` +
    `<span class="ev-hero-stat-sub"><span class="mono">${esc(evKit.fracText(menM))}</span>${menPp !== null ? evKit.formatPp(menPp, "mention", true) : ""}</span>` +
    `</div>` +
    `</div>` +
    `</div>` +
    `</section>`;

  const warningsHtml = warnings.length > 0
    ? `<div class="notice warning" role="status">` +
      `<strong>${esc(t("Round warnings", "轮次注意事项", "輪次注意事項", "ラウンドの注意事項", "라운드 주의 사항"))} (${esc(fmt(warnings.length))})</strong>` +
      `<ul class="ev-warn-list">${warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` +
      `</div>`
    : "";

  // Core 8 KPI cards with explicit denominators and comparable percentage-point deltas.
  const kpiCards = evKit.CORE_METRICS.map((key) => {
    const m = evKit.safeMetric(round.metrics, key);
    const pp = evKit.getDeltaPp(round, prev, key);
    let deltaPart = "";
    if (round.comparable === true) {
      deltaPart = ` · ${evKit.formatPp(pp, key, false)}`;
    } else if (round.comparable === false) {
      deltaPart = ` · <span class="muted">${esc(t("N/A (not comparable)", "不可比", "不可比", "比較不可", "비교 불가"))}</span>`;
    } else if (!prev) {
      deltaPart = ` · <span class="muted">${esc(t("Baseline", "基线", "基線", "基準", "기준"))}</span>`;
    }
    return kpi(
      evKit.mName(key),
      `<span class="mono ev-num">${esc(pct(m.rate))}</span>`,
      `<span class="mono ev-num">${esc(evKit.fracText(m))}</span>${deltaPart}`
    );
  }).join("");

  const kpiSection = `<section class="grid-4" aria-label="${esc(t("Visibility metrics", "可见度核心指标", "可見度核心指標", "可視性指標", "가시성 핵심 지표"))}">${kpiCards}</section>`;

  // Search evidence & round context panels side-by-side.
  const searchM = evKit.safeMetric(round.metrics, "search");
  const citeM = evKit.safeMetric(round.metrics, "officialCitation");
  const recogM = evKit.safeMetric(round.metrics, "recognition");
  const wrongM = evKit.safeMetric(round.metrics, "wrongRecommendation");

  const searchBody =
    `<div class="ev-stack">` +
    `<div class="ev-kv">` +
    `<div class="ev-kv-row"><span class="ev-kv-key">${esc(evKit.mName("search"))}</span><span class="ev-kv-val mono ev-num">${evKit.safeRatioHtml(searchM)}</span></div>` +
    `<div class="ev-bar-cell">${evKit.barHtml(searchM.rate, 1, "ev-bar-fill-blue")}<span class="mono muted">${esc(pct(searchM.rate))}</span></div>` +
    `<div class="ev-kv-row"><span class="ev-kv-key">${esc(evKit.mName("officialCitation"))}</span><span class="ev-kv-val mono ev-num">${evKit.safeRatioHtml(citeM)}</span></div>` +
    `<div class="ev-kv-row"><span class="ev-kv-key">${esc(evKit.mName("recognition"))}</span><span class="ev-kv-val mono ev-num">${evKit.safeRatioHtml(recogM)}</span></div>` +
    `<div class="ev-kv-row"><span class="ev-kv-key">${esc(evKit.mName("wrongRecommendation"))}</span><span class="ev-kv-val mono ev-num">${evKit.safeRatioHtml(wrongM)}</span></div>` +
    `</div>` +
    `<p class="ev-footnote">${esc(t(
      "Search triggered measures valid answers that explicitly triggered live retrieval. Recognition isolates brand-prompt correct project mentions; wrong recommendation tracks explicit recommendations on negative control prompts (lower is better).",
      "触发搜索统计明确触发实时检索的有效回答占比；品牌识别仅统计品牌类问题中的正确项目提及；错误推荐统计在负向对照题中被明确推荐的占比（越低越好）。",
      "觸發搜尋統計明確觸發即時檢索的有效回答佔比；品牌識別僅統計品牌類問題中的正確專案提及；錯誤推薦統計在負向對照題中被明確推薦的佔比（越低越好）。",
      "検索起動率はライブ検索を明示的に実行した有効回答の割合です。ブランド認知はブランド質問での正確なプロジェクト言及、誤推奨率はネガティブ対照質問で明示的に推奨された割合を示します（低いほど良好）。",
      "검색 실행률은 실시간 검색을 명시적으로 실행한 유효 응답 비율입니다. 브랜드 인식은 브랜드 질문에서의 정확한 프로젝트 언급 비율이며, 오추천률은 부정 대조 질문에서 명시적으로 추천된 비율을 뜻합니다(낮을수록 좋음)."
    ))}</p>` +
    `</div>`;

  const contextBody =
    `<div class="ev-kv">` +
    `<div class="ev-kv-row"><span class="ev-kv-key">${esc(t("Editorial date", "记录日期", "記錄日期", "記録日", "기록 날짜"))}</span><span class="ev-kv-val mono">${esc(round.date || "—")}</span></div>` +
    `<div class="ev-kv-row"><span class="ev-kv-key">${esc(t("Campaign", "评测批次", "評測批次", "キャンペーン", "캠페인"))}</span><span class="ev-kv-val">${esc(round.campaign || "—")}</span></div>` +
    `<div class="ev-kv-row"><span class="ev-kv-key">${esc(t("Version", "版本", "版本", "バージョン", "버전"))}</span><span class="ev-kv-val mono">${esc(round.version || "—")}</span></div>` +
    `<div class="ev-kv-row"><span class="ev-kv-key">${esc(t("Surface", "产品入口", "產品入口", "サーフェス", "서피스"))}</span><span class="ev-kv-val">${esc(round.surface || "—")}</span></div>` +
    `<div class="ev-kv-row"><span class="ev-kv-key">${esc(t("Valid / Total answers", "有效 / 总回答数", "有效 / 總回答數", "有効 / 総回答数", "유효 / 전체 응답"))}</span><span class="ev-kv-val mono">${esc(fmt(valid))} / ${esc(fmt(total))}</span></div>` +
    `<div class="ev-kv-row"><span class="ev-kv-key">${esc(t("Models", "模型列表", "模型列表", "モデル一覧", "모델 목록"))}</span><span class="ev-kv-val">${models.length ? models.map((m) => `<span class="chip">${esc(m)}</span>`).join(" ") : '<span class="muted">—</span>'}</span></div>` +
    `</div>`;

  const midGrid =
    `<div class="grid-2">` +
    panel(
      t("Search & Signal Evidence", "搜索触发与信号拆解", "搜尋觸發與訊號拆解", "検索根拠とシグナル内訳", "검색 근거 및 신호 분석"),
      searchBody,
      round.label || ""
    ) +
    panel(
      t("Round Configuration", "轮次配置上下文", "輪次設定上下文", "ラウンド設定", "라운드 구성 정보"),
      contextBody,
      t("Editorial scope", "编辑口径", "編輯口徑", "記録スコープ", "편집 기준")
    ) +
    `</div>`;

  // Model breakdown table.
  const breakdown = evKit.arr(round.breakdown);
  let breakdownPanel = "";
  if (breakdown.length > 0) {
    const bHeaders = [
      t("Model", "模型", "模型", "モデル", "모델"),
      t("Valid", "有效数", "有效數", "有効数", "유효 수"),
      evKit.mName("mention"),
      evKit.mName("recommendation"),
      evKit.mName("officialCitation"),
      evKit.mName("recognition"),
      evKit.mName("accuracy"),
      evKit.mName("wrongRecommendation"),
      evKit.mName("search")
    ];
    const bRows = breakdown.map((b) => [
      `<span class="mono">${esc(b.model || "—")}</span>`,
      `<span class="mono ev-num">${esc(fmt(evKit.isNum(b.valid) ? b.valid : null))}</span>`,
      evKit.safeRatioHtml(evKit.safeMetric(b.metrics, "mention")),
      evKit.safeRatioHtml(evKit.safeMetric(b.metrics, "recommendation")),
      evKit.safeRatioHtml(evKit.safeMetric(b.metrics, "officialCitation")),
      evKit.safeRatioHtml(evKit.safeMetric(b.metrics, "recognition")),
      evKit.safeRatioHtml(evKit.safeMetric(b.metrics, "accuracy")),
      evKit.safeRatioHtml(evKit.safeMetric(b.metrics, "wrongRecommendation")),
      evKit.safeRatioHtml(evKit.safeMetric(b.metrics, "search"))
    ]);
    breakdownPanel = panel(
      t("Model Breakdown", "分模型表现", "分模型表現", "モデル別内訳", "모델별 분석"),
      table(
        bHeaders,
        bRows,
        t("Visibility rates by model with denominators", "各模型可见度比率与样本分母", "各模型可見度比率與樣本分母", "モデル別の可視性比率と分母", "모델별 가시성 비율 및 분모")
      ),
      `${fmt(breakdown.length)} ${t("models", "个模型", "個模型", "モデル", "개 모델")}`
    );
  } else {
    breakdownPanel = panel(
      t("Model Breakdown", "分模型表现", "分模型表現", "モデル別内訳", "모델별 분석"),
      empty(
        t("No per-model breakdown", "暂无分模型明细", "暫無分模型明細", "モデル別内訳はありません", "모델별 세부 내역 없음"),
        t("This round does not include per-model rows.", "该轮次未包含按模型拆分的统计结果。", "此輪次未包含按模型拆分的統計結果。", "このラウンドにはモデル別の集計行がありません。", "이 라운드에는 모델별 집계 행이 없습니다.")
      )
    );
  }

  // Multi-round trend chart + comparison table.
  let trendPanel = "";
  if (rounds.length > 1) {
    const tHeaders = [
      t("Round", "轮次", "輪次", "ラウンド", "라운드"),
      t("Date", "日期", "日期", "日付", "날짜"),
      t("Valid / Total", "有效 / 总数", "有效 / 總數", "有効 / 合計", "유효 / 전체"),
      t("Comparability", "可比性", "可比性", "比較可能性", "비교 가능성"),
      evKit.mName("mention"),
      evKit.mName("recommendation"),
      evKit.mName("officialCitation"),
      evKit.mName("search")
    ];
    const tRows = rounds.map((r, i) => {
      const p = i > 0 ? rounds[i - 1] : null;
      const isCur = i === idx;
      const rMen = evKit.safeMetric(r.metrics, "mention");
      const rRec = evKit.safeMetric(r.metrics, "recommendation");
      const rCit = evKit.safeMetric(r.metrics, "officialCitation");
      const rSea = evKit.safeMetric(r.metrics, "search");
      const menDelta = evKit.getDeltaPp(r, p, "mention");
      const recDelta = evKit.getDeltaPp(r, p, "recommendation");
      const citDelta = evKit.getDeltaPp(r, p, "officialCitation");

      return [
        `${isCur ? `<span class="ev-badge ev-badge-lime">${esc(t("Selected", "当前", "目前", "選択中", "선택됨"))}</span> ` : ""}<strong>${esc(r.label || `#${i + 1}`)}</strong>`,
        `<span class="mono">${esc(r.date || "—")}</span>`,
        `<span class="mono ev-num">${esc(fmt(evKit.isNum(r.valid) ? r.valid : null))} / ${esc(fmt(evKit.isNum(r.total) ? r.total : null))}</span>`,
        evKit.compChipHtml(r, p, false),
        `${evKit.safeRatioHtml(rMen)}${menDelta !== null ? `<div>${evKit.formatPp(menDelta, "mention", false)}</div>` : ""}`,
        `${evKit.safeRatioHtml(rRec)}${recDelta !== null ? `<div>${evKit.formatPp(recDelta, "recommendation", false)}</div>` : ""}`,
        `${evKit.safeRatioHtml(rCit)}${citDelta !== null ? `<div>${evKit.formatPp(citDelta, "officialCitation", false)}</div>` : ""}`,
        evKit.safeRatioHtml(rSea)
      ];
    });

    trendPanel = panel(
      t("Comparable Round Trends", "可比轮次趋势", "可比輪次趨勢", "比較可能なラウンド推移", "비교 가능한 라운드 추이"),
      `<div class="ev-stack">` +
      evKit.roundTrendSvg(rounds, idx) +
      table(
        tHeaders,
        tRows,
        t("Chronological round comparison with percentage-point deltas", "按时间顺序排列的轮次对比与百分点变化", "按時間順序排列的輪次對比與百分點變化", "時系列のラウンド比較とポイント変化", "시간순 라운드 비교 및 퍼센트포인트 변화")
      ) +
      `</div>`,
      `${fmt(rounds.length)} ${t("rounds", "轮", "輪", "ラウンド", "라운드")}`
    );
  } else {
    trendPanel = panel(
      t("Comparable Round Trends", "可比轮次趋势", "可比輪次趨勢", "比較可能なラウンド推移", "비교 가능한 라운드 추이"),
      `<p class="ev-footnote">${esc(t(
        "Only one round is configured so far. Add a second comparable round with the same prompt set and model lineup to unlock percentage-point trend tracking.",
        "当前仅配置了 1 个评测轮次。添加相同问题集与模型组合的后续可比轮次后，即可自动计算百分点变化趋势。",
        "目前僅設定了 1 個評測輪次。新增相同問題集與模型組合的後續可比輪次後，即可自動計算百分點變化趨勢。",
        "現在設定されているラウンドは 1 回のみです。同じ質問セットとモデル構成で 2 回目以降の比較可能なラウンドを追加すると、ポイント推移が表示されます。",
        "현재 1개 라운드만 설정되어 있습니다. 동일한 프롬프트 세트와 모델 구성으로 비교 가능한 다음 라운드를 추가하면 퍼센트포인트 추이가 표시됩니다."
      ))}</p>`
    );
  }

  return `${evKit.STYLES}<div class="ev-stack">${heroHtml}${warningsHtml}${kpiSection}${midGrid}${breakdownPanel}${trendPanel}</div>`;
}

function renderCitations(project, roundIndex) {
  const { rounds, idx, round, prev } = evKit.resolveRound(project, roundIndex);
  if (!round) {
    return evKit.STYLES + evKit.noRoundsEmpty(
      t(
        "Configure at least one round CSV (and optionally a resolved sources CSV with run_id, prompt_id, destination, domain, cited) to inspect citation domains and official answer rates.",
        "至少配置一个轮次 CSV（可选附带含 run_id, prompt_id, destination, domain, cited 的解析来源 CSV），即可查看引用域名排行与官方来源回答占比。",
        "至少設定一個輪次 CSV（可選附帶含 run_id, prompt_id, destination, domain, cited 的解析來源 CSV），即可檢視引用網域排行與官方來源回答佔比。",
        "少なくとも 1 つのラウンド CSV（任意で run_id, prompt_id, destination, domain, cited を含む解決済みソース CSV）を設定すると、引用ドメインと公式回答率を確認できます。",
        "최소 1개의 라운드 CSV(선택적으로 run_id, prompt_id, destination, domain, cited가 포함된 소스 CSV)를 설정하면 인용 도메인 순위와 공식 인용 응답률을 볼 수 있습니다."
      )
    );
  }

  const citeM = evKit.safeMetric(round.metrics, "officialCitation");
  const searchM = evKit.safeMetric(round.metrics, "search");
  const citePp = evKit.getDeltaPp(round, prev, "officialCitation");
  const totalCitations = evKit.isNum(round.citations) ? round.citations : null;
  const distinctUrls = evKit.isNum(round.distinctUrls) ? round.distinctUrls : null;
  const valid = evKit.isNum(round.valid) ? round.valid : null;

  const domains = evKit.arr(round.domains)
    .filter((d) => d && d.domain)
    .slice()
    .sort((a, b) => {
      const ca = evKit.isNum(a.count) ? a.count : -1;
      const cb = evKit.isNum(b.count) ? b.count : -1;
      return (cb - ca) || String(a.domain).localeCompare(String(b.domain));
    });

  const domainSum = domains.reduce((acc, d) => acc + (evKit.isNum(d.count) ? d.count : 0), 0);
  const hasUrlRows = (totalCitations !== null && totalCitations > 0) ||
    (distinctUrls !== null && distinctUrls > 0) ||
    domains.length > 0;
  const hasDistinctUrls = distinctUrls !== null && distinctUrls > 0;
  const shareDenom = totalCitations !== null && totalCitations > 0 ? Math.max(totalCitations, domainSum) : domainSum;
  const topDomain = domains.length > 0 ? domains[0] : null;
  const topShare = topDomain && shareDenom > 0 && evKit.isNum(topDomain.count) ? topDomain.count / shareDenom : null;
  const citesPerValid = hasUrlRows && totalCitations !== null && valid !== null && valid > 0
    ? (totalCitations / valid).toFixed(2)
    : null;
  const urlReuse = hasUrlRows && totalCitations !== null && hasDistinctUrls
    ? (totalCitations / distinctUrls).toFixed(2)
    : null;

  const kpis =
    `<section class="grid-4" aria-label="${esc(t("Citation metrics", "引用核心指标", "引用核心指標", "引用指標", "인용 핵심 지표"))}">` +
    kpi(
      evKit.mName("officialCitation"),
      `<span class="mono ev-num">${esc(pct(citeM.rate))}</span>`,
      `<span class="mono ev-num">${esc(evKit.fracText(citeM))}</span>` +
      (round.comparable === true ? ` · ${evKit.formatPp(citePp, "officialCitation", false)}` : "")
    ) +
    kpi(
      t("Attached Citation URLs", "附带引用 URL 次数", "附帶引用 URL 次數", "添付引用 URL 数", "첨부된 인용 URL 수"),
      `<span class="mono ev-num">${hasUrlRows ? esc(fmt(totalCitations)) : "—"}</span>`,
      citesPerValid !== null
        ? `<span class="mono">${esc(citesPerValid)}</span> ${esc(t("per valid answer", "次 / 有效回答", "次 / 有效回答", "件 / 有効回答", "회 / 유효 응답"))}`
        : `<span class="muted">${esc(t("No URL details attached", "未附带 URL 明细", "未附帶 URL 明細", "URL 明細なし", "URL 세부 정보 없음"))}</span>`
    ) +
    kpi(
      t("Distinct Attached URLs", "附带去重 URL 数", "附帶去重 URL 數", "添付ユニーク URL 数", "첨부된 고유 URL 수"),
      `<span class="mono ev-num">${hasDistinctUrls ? esc(fmt(distinctUrls)) : "—"}</span>`,
      urlReuse !== null
        ? `<span class="mono">${esc(urlReuse)}×</span> ${esc(t("avg citations / URL", "平均引用 / URL", "平均引用 / URL", "平均引用 / URL", "평균 인용 / URL"))}`
        : (hasUrlRows
          ? `<span class="muted">${esc(t("Raw URLs not embedded", "不内嵌原始 URL", "不內嵌原始 URL", "生 URL は非埋め込み", "원본 URL 미포함"))}</span>`
          : `<span class="muted">${esc(t("Omitted or not attached", "可能已脱敏省略或未附带", "可能已去識別省略或未附帶", "省略または未添付", "생략되었거나 미첨부"))}</span>`)
    ) +
    kpi(
      t("Attached Citation Domains", "附带引用域名数", "附帶引用網域數", "添付引用ドメイン数", "첨부된 인용 도메인 수"),
      `<span class="mono ev-num">${hasUrlRows ? esc(fmt(domains.length)) : "—"}</span>`,
      topDomain
        ? `${esc(t("Top", "首位", "首位", "最多", "최다"))}: <span class="mono">${esc(topDomain.domain)}</span> (${esc(pct(topShare))})`
        : `<span class="muted">${esc(t("Separate from official rate", "独立于官方引用率", "獨立於官方引用率", "公式引用率とは別集計", "공식 인용률과 별도 집계"))}</span>`
    ) +
    `</section>`;

  // Attached URL details vs Official answer rate framing panel.
  const spreadValHtml = hasUrlRows && hasDistinctUrls
    ? `${esc(fmt(distinctUrls))} <span class="muted">/ ${esc(fmt(totalCitations))}</span>`
    : (hasUrlRows
      ? `<span class="muted">— / </span>${esc(fmt(totalCitations))}`
      : `<span class="muted">— / —</span>`);
  const spreadBarHtml = hasUrlRows && totalCitations !== null && totalCitations > 0 && hasDistinctUrls
    ? `${evKit.barHtml(distinctUrls, totalCitations, "ev-bar-fill-blue")}<span class="mono muted">${esc(pct(distinctUrls / totalCitations))}</span>`
    : `${evKit.barHtml(0, 1, "ev-bar-fill-blue")}<span class="mono muted">—</span>`;
  const spreadNote = hasUrlRows
    ? t(
      "Counts only citation URLs attached in the round CSV or optional sources CSV (separate from the reviewed official citation rate). Full URLs and query strings are intentionally omitted from dashboard output.",
      "仅统计轮次 CSV 或可选 sources CSV 中附带的引用 URL（独立于人工审核的官方引用率）。出于安全与精简，仪表盘输出不内嵌完整 URL 与查询参数。",
      "僅統計輪次 CSV 或可選 sources CSV 中附帶的引用 URL（獨立於人工審核的官方引用率）。出於安全與精簡，儀表板輸出不內嵌完整 URL 與查詢參數。",
      "ラウンド CSV または任意の sources CSV に添付された引用 URL のみを集計します（レビュー済み公式引用率とは別集計）。完全な URL とクエリ文字列は出力に含まれません。",
      "라운드 CSV 또는 선택적 sources CSV에 첨부된 인용 URL만 집계하며 검토된 공식 인용률과는 별도입니다. 전체 URL과 쿼리 문자열은 대시보드 출력에 포함되지 않습니다."
    )
    : t(
      "No citation URL rows are attached for this round (shown as — rather than 0). URL details can be omitted in sanitized data and are tracked separately from the reviewed official citation rate.",
      "本轮未附带引用 URL 明细行（显示为 —，不代表实际为 0）。脱敏数据可能省略 URL 明细，与人工审核的官方引用率分开统计。",
      "本輪未附帶引用 URL 明細列（顯示為 —，不代表實際為 0）。去識別資料可能省略 URL 明細，與人工審核的官方引用率分開統計。",
      "このラウンドには引用 URL 行が添付されていません（実測 0 と区別するため — を表示）。サニタイズ済みデータでは URL 明細が省略される場合があり、レビュー済みの公式引用率とは別集計です。",
      "이 라운드에는 첨부된 인용 URL 행이 없습니다(실제 0과 구분하기 위해 —로 표시). 정제된 데이터에서는 URL 세부 정보가 생략될 수 있으며 검토된 공식 인용률과 별도로 집계됩니다."
    );

  const comparisonBody =
    `<div class="ev-compare-grid">` +
    `<div class="ev-compare-card">` +
    `<span class="kpi-label">${esc(t("Answer Breadth: Official Citation Rate", "回答覆盖面：官方来源引用率", "回答覆蓋面：官方來源引用率", "回答カバレッジ：公式引用率", "응답 범위: 공식 인용률"))}</span>` +
    `<div class="kpi-value mono ev-num">${esc(pct(citeM.rate))}</div>` +
    `<div class="ev-bar-cell">${evKit.barHtml(citeM.rate, 1, "ev-bar-fill-ink")}<span class="mono muted">${esc(evKit.fracText(citeM))}</span></div>` +
    `<p class="ev-footnote">${esc(t(
      "Share of valid answers manually reviewed as citing an official site or repository. Tracked independently of whether citation URL details are attached.",
      "经人工审核包含至少 1 条官方网站或代码库引用的有效回答占比，独立于是否附带引用 URL 明细。",
      "經人工審核包含至少 1 條官方網站或程式碼庫引用的有效回答佔比，獨立於是否附帶引用 URL 明細。",
      "公式サイトまたはリポジトリを引用したと手動レビューされた有効回答の割合。引用 URL 明細の添付有無とは独立して集計されます。",
      "공식 사이트 또는 저장소를 인용한 것으로 수동 검토된 유효 응답 비율이며, 인용 URL 세부 정보 첨부 여부와 별도로 집계됩니다."
    ))}</p>` +
    `</div>` +
    `<div class="ev-compare-card">` +
    `<span class="kpi-label">${esc(t("Attached URL Spread: Distinct vs Attached URLs", "附带 URL 分布：去重 URL 与附带引用次数", "附帶 URL 分佈：去重 URL 與附帶引用次數", "添付 URL の広がり：ユニーク対 添付引用数", "첨부 URL 분포: 고유 URL 대 첨부 인용 수"))}</span>` +
    `<div class="kpi-value mono ev-num">${spreadValHtml}</div>` +
    `<div class="ev-bar-cell">${spreadBarHtml}</div>` +
    `<p class="ev-footnote">${esc(spreadNote)}</p>` +
    `</div>` +
    `<div class="ev-compare-card">` +
    `<span class="kpi-label">${esc(t("Grounding Context: Search Trigger Rate", "检索背景：搜索触发率", "檢索背景：搜尋觸發率", "検索コンテキスト：検索実行率", "검색 맥락: 검색 실행률"))}</span>` +
    `<div class="kpi-value mono ev-num">${esc(pct(searchM.rate))}</div>` +
    `<div class="ev-bar-cell">${evKit.barHtml(searchM.rate, 1, "")}<span class="mono muted">${esc(evKit.fracText(searchM))}</span></div>` +
    `<p class="ev-footnote">${esc(t(
      "Models rarely emit citations without live retrieval. Interpret citation rates alongside how often search was triggered in this round.",
      "模型未触发联网搜索时通常不会产生引用，因此应结合本轮搜索触发率共同解读引用率。",
      "模型未觸發聯網搜尋時通常不會產生引用，因此應結合本輪搜尋觸發率共同解讀引用率。",
      "ライブ検索が走らない回答では引用が出にくいため、本ラウンドの検索実行率と合わせて解釈してください。",
      "실시간 검색이 실행되지 않으면 인용이 거의 나타나지 않으므로 이번 라운드의 검색 실행률과 함께 해석해야 합니다."
    ))}</p>` +
    `</div>` +
    `</div>`;

  const comparisonPanel = panel(
    t("Attached URL Details vs Official Answer Rate", "附带 URL 明细与官方回答引用率对照", "附帶 URL 明細與官方回答引用率對照", "添付 URL 明細と公式回答引用率の対比", "첨부 URL 세부 정보 대 공식 응답 인용률 비교"),
    comparisonBody,
    `${round.label || ""} · ${round.date || ""}`
  );

  // Ranked domain table with visual count bars.
  let domainsPanel = "";
  if (domains.length > 0) {
    const maxCount = domains[0].count || 0;
    const dHeaders = [
      t("Rank", "排名", "排名", "順位", "순위"),
      t("Domain", "域名", "網域", "ドメイン", "도메인"),
      t("Attached URLs", "附带引用数", "附帶引用數", "添付 URL 数", "첨부 URL 수"),
      t("Share", "占比", "佔比", "構成比", "비중"),
      t("Relative Volume", "相对体量", "相對體量", "相対ボリューム", "상대 비중")
    ];
    const dRows = domains.map((d, i) => {
      const share = shareDenom > 0 && evKit.isNum(d.count) ? d.count / shareDenom : null;
      return [
        `<span class="mono muted">#${i + 1}</span>`,
        `<span class="mono ev-url">${esc(d.domain)}</span>`,
        `<span class="mono ev-num">${esc(fmt(evKit.isNum(d.count) ? d.count : null))}</span>`,
        `<span class="mono ev-num">${esc(pct(share))}</span>`,
        `<div class="ev-bar-cell">${evKit.barHtml(d.count, maxCount, i === 0 ? "ev-bar-fill-ink" : "")}</div>`
      ];
    });
    domainsPanel = panel(
      t("Ranked Attached Citation Domains", "附带引用域名排行", "附帶引用網域排行", "添付引用ドメインランキング", "첨부 인용 도메인 순위"),
      table(
        dHeaders,
        dRows,
        t("Attached citation domains ranked by URL count", "按附带引用 URL 次数排序的域名列表", "按附帶引用 URL 次數排序的網域列表", "添付引用 URL 数順のドメイン一覧", "첨부 인용 URL 수 기준 도메인 순위")
      ),
      `${fmt(domains.length)} ${t("domains", "个域名", "個網域", "ドメイン", "개 도메인")}`
    );
  } else {
    domainsPanel = panel(
      t("Ranked Attached Citation Domains", "附带引用域名排行", "附帶引用網域排行", "添付引用ドメインランキング", "첨부 인용 도메인 순위"),
      empty(
        t("No attached citation URL details", "未附带引用 URL 明细", "未附帶引用 URL 明細", "添付された引用 URL 明細はありません", "첨부된 인용 URL 세부 정보 없음"),
        t(
          "URL details can be omitted in sanitized data or left unattached for this round, which does not mean zero citations occurred (see the reviewed official citation rate above). Attach citation_urls or an optional sources CSV (run_id, prompt_id, destination, domain, cited) to rank domains.",
          "脱敏数据可能省略 URL 明细，或本轮尚未附带引用链接，这并不代表实际引用为 0（请参考上方人工审核的官方引用率）。如需域名排行，可在轮次 CSV 填入 citation_urls 或提供可选 sources CSV（run_id, prompt_id, destination, domain, cited）。",
          "去識別資料可能省略 URL 明細，或本輪尚未附帶引用連結，這並不代表實際引用為 0（請參考上方人工審核的官方引用率）。如需網域排行，可在輪次 CSV 填入 citation_urls 或提供可選 sources CSV（run_id, prompt_id, destination, domain, cited）。",
          "サニタイズ済みデータでは URL 明細が省略される場合があり、未添付は引用数 0 を意味しません（上のレビュー済み公式引用率を参照）。ドメイン順位を見るには citation_urls または任意の sources CSV（run_id, prompt_id, destination, domain, cited）を添付してください。",
          "정제된 데이터에서는 URL 세부 정보가 생략될 수 있으며, 미첨부가 실제 인용 0건을 뜻하지는 않습니다(상단의 검토된 공식 인용률 참고). 도메인 순위를 보려면 citation_urls 또는 선택적 sources CSV(run_id, prompt_id, destination, domain, cited)를 첨부하세요."
        )
      )
    );
  }

  // Cross-round citation history when multiple rounds exist.
  let historyPanel = "";
  if (rounds.length > 1) {
    const hHeaders = [
      t("Round", "轮次", "輪次", "ラウンド", "라운드"),
      t("Date", "日期", "日期", "日付", "날짜"),
      evKit.mName("officialCitation"),
      t("Attached URLs", "附带引用 URL", "附帶引用 URL", "添付引用 URL", "첨부 인용 URL"),
      t("Distinct Attached URLs", "附带去重 URL", "附帶去重 URL", "添付ユニーク URL", "첨부 고유 URL"),
      t("Top Attached Domain", "首位附带域名", "首位附帶網域", "最多添付ドメイン", "최다 첨부 도메인"),
      evKit.mName("search")
    ];
    const hRows = rounds.map((r, i) => {
      const p = i > 0 ? rounds[i - 1] : null;
      const rCit = evKit.safeMetric(r.metrics, "officialCitation");
      const rSea = evKit.safeMetric(r.metrics, "search");
      const rPp = evKit.getDeltaPp(r, p, "officialCitation");
      const rCites = evKit.isNum(r.citations) ? r.citations : null;
      const rUrls = evKit.isNum(r.distinctUrls) ? r.distinctUrls : null;
      const rDoms = evKit.arr(r.domains)
        .filter((d) => d && d.domain)
        .slice()
        .sort((a, b) => ((evKit.isNum(b.count) ? b.count : -1) - (evKit.isNum(a.count) ? a.count : -1)));
      const rHasUrlRows = (rCites !== null && rCites > 0) || (rUrls !== null && rUrls > 0) || rDoms.length > 0;
      const rHasDistinctUrls = rUrls !== null && rUrls > 0;
      const topD = rDoms[0];
      return [
        `${i === idx ? `<span class="ev-badge ev-badge-lime">${esc(t("Selected", "当前", "目前", "選択中", "선택됨"))}</span> ` : ""}<strong>${esc(r.label || `#${i + 1}`)}</strong>`,
        `<span class="mono">${esc(r.date || "—")}</span>`,
        `${evKit.safeRatioHtml(rCit)}${rPp !== null ? `<div>${evKit.formatPp(rPp, "officialCitation", false)}</div>` : ""}`,
        `<span class="mono ev-num">${rHasUrlRows ? esc(fmt(rCites)) : "—"}</span>`,
        `<span class="mono ev-num">${rHasDistinctUrls ? esc(fmt(rUrls)) : "—"}</span>`,
        topD ? `<span class="mono">${esc(topD.domain)}</span> <span class="muted">(${esc(fmt(evKit.isNum(topD.count) ? topD.count : null))})</span>` : '<span class="muted">—</span>',
        evKit.safeRatioHtml(rSea)
      ];
    });
    const historyNote =
      `<p class="ev-footnote" style="margin-top:10px">${esc(t(
        "Attached URL and domain columns show — when no URL rows are attached for a round. URL details can be omitted in sanitized data and are separate from the reviewed official citation rate.",
        "若某轮次未附带任何引用 URL 行，附带 URL 与域名列显示为 —。脱敏数据可能省略 URL 明细，与人工审核的官方引用率分开统计。",
        "若某輪次未附帶任何引用 URL 列，附帶 URL 與網域欄顯示為 —。去識別資料可能省略 URL 明細，與人工審核的官方引用率分開統計。",
        "引用 URL 行が添付されていないラウンドでは、添付 URL・ドメイン列に — を表示します。サニタイズ済みデータでは URL 明細が省略される場合があり、レビュー済みの公式引用率とは別集計です。",
        "라운드에 첨부된 인용 URL 행이 없으면 첨부 URL 및 도메인 열에 —가 표시됩니다. 정제된 데이터에서는 URL 세부 정보가 생략될 수 있으며 검토된 공식 인용률과 별도로 집계됩니다."
      ))}</p>`;
    historyPanel = panel(
      t("Citation Trend Across Rounds", "跨轮次引用趋势", "跨輪次引用趨勢", "ラウンド間の引用推移", "라운드별 인용 추이"),
      table(
        hHeaders,
        hRows,
        t("Citation metrics and attached URL counts across rounds", "各轮次官方引用率与附带引用 URL 统计对比", "各輪次官方引用率與附帶引用 URL 統計對比", "ラウンド別の公式引用率と添付引用 URL 数の比較", "라운드별 공식 인용률 및 첨부 인용 URL 수 비교")
      ) + historyNote,
      `${fmt(rounds.length)} ${t("rounds", "轮", "輪", "ラウンド", "라운드")}`
    );
  }

  return `${evKit.STYLES}<div class="ev-stack">${kpis}${comparisonPanel}${domainsPanel}${historyPanel}</div>`;
}

function renderPrompts(project, roundIndex) {
  const { round } = evKit.resolveRound(project, roundIndex);
  if (!round) {
    return evKit.STYLES + evKit.noRoundsEmpty(
      t(
        "Configure at least one round CSV to inspect per-question mention, recommendation, and official citation performance.",
        "至少配置一个轮次 CSV 后，即可按单个问题查看提及、推荐与官方引用表现。",
        "至少設定一個輪次 CSV 後，即可按單一問題檢視提及、推薦與官方引用表現。",
        "少なくとも 1 つのラウンド CSV を設定すると、質問ごとの言及・推奨・公式引用の内訳を確認できます。",
        "최소 1개의 라운드 CSV를 설정하면 질문별 언급, 추천 및 공식 인용 성과를 확인할 수 있습니다."
      )
    );
  }

  const prompts = evKit.arr(round.prompts);
  if (prompts.length === 0) {
    return evKit.STYLES + empty(
      t("No prompt rows in this round", "本轮次暂无问题明细", "本輪次暫無問題明細", "このラウンドに質問データがありません", "이 라운드에 프롬프트 데이터가 없습니다"),
      t(
        "No per-prompt breakdown was generated for this round.",
        "该轮次未生成逐题拆解数据。",
        "此輪次未產生逐題拆解資料。",
        "このラウンドでは質問別の集計データが生成されていません。",
        "이 라운드에서는 질문별 집계 데이터가 생성되지 않았습니다."
      )
    );
  }

  let nonNegWithValid = 0;
  let missedCount = 0;
  let mentionNoRec = 0;
  let uncitedCount = 0;
  let negativeCount = 0;
  let validSum = 0;

  const byType = new Map();
  for (const p of prompts) {
    if (!p || typeof p !== "object") continue;
    const v = evKit.isNum(p.valid) ? p.valid : 0;
    const m = evKit.isNum(p.mentioned) ? p.mentioned : 0;
    const r = evKit.isNum(p.recommended) ? p.recommended : 0;
    const c = evKit.isNum(p.cited) ? p.cited : 0;
    const isNegative = evKit.isNegativePrompt(p);
    if (isNegative) {
      negativeCount += 1;
    }
    validSum += v;
    if (!isNegative && v > 0) {
      nonNegWithValid += 1;
      if (m === 0) missedCount += 1;
      if (m > 0 && r === 0) mentionNoRec += 1;
      if (c === 0) uncitedCount += 1;
    }
    const typeKey = p.type ? String(p.type) : t("Uncategorized", "未分类", "未分類", "未分類", "미분류");
    const bucket = byType.get(typeKey) || { type: typeKey, count: 0, valid: 0, mentioned: 0, recommended: 0, cited: 0 };
    bucket.count += 1;
    bucket.valid += v;
    bucket.mentioned += m;
    bucket.recommended += r;
    bucket.cited += c;
    byType.set(typeKey, bucket);
  }

  const nonNegScope = t(
    "non-negative with valid runs",
    "非负向题（有有效回答）",
    "非負向題（有有效回答）",
    "非ネガティブ（有効回答あり）",
    "비부정 프롬프트 (유효 응답)"
  );
  const negControlUnit = negativeCount === 1
    ? t("negative control", "道负向对照题", "道負向對照題", "件のネガティブ対照", "개 부정 대조")
    : t("negative controls", "道负向对照题", "道負向對照題", "件のネガティブ対照", "개 부정 대조");
  const evalNote =
    `<span class="mono ev-num">${esc(fmt(validSum))}</span> ${esc(t("valid answers", "条有效回答", "則有效回答", "件の有効回答", "건의 유효 응답"))}` +
    (negativeCount > 0 ? ` · <span class="mono ev-num">${esc(fmt(negativeCount))}</span> ${esc(negControlUnit)}` : "");

  const kpis =
    `<section class="grid-4" aria-label="${esc(t("Prompt diagnostics", "问题诊断摘要", "問題診斷摘要", "質問診断サマリー", "프롬프트 진단 요약"))}">` +
    kpi(
      t("Prompts Evaluated", "评测问题数", "評測問題數", "評価質問数", "평가 프롬프트 수"),
      `<span class="mono ev-num">${esc(fmt(prompts.length))}</span>`,
      evalNote
    ) +
    kpi(
      t("Zero-Mention Prompts", "零提及问题", "零提及問題", "言及ゼロの質問", "미언급 프롬프트"),
      `<span class="mono ev-num ${nonNegWithValid === 0 ? "muted" : (missedCount > 0 ? "negative" : "positive")}">${esc(fmt(missedCount))}</span>`,
      `<span class="mono">${esc(fmt(missedCount))} / ${esc(fmt(nonNegWithValid))}</span> ${esc(nonNegScope)}`
    ) +
    kpi(
      t("Mentioned, Not Rec.", "仅提及未推荐", "僅提及未推薦", "言及のみ・未推奨", "언급만 되고 미추천"),
      `<span class="mono ev-num${nonNegWithValid === 0 ? " muted" : ""}">${esc(fmt(mentionNoRec))}</span>`,
      `<span class="mono">${esc(fmt(mentionNoRec))} / ${esc(fmt(nonNegWithValid))}</span> ${esc(nonNegScope)}`
    ) +
    kpi(
      t("Uncited Prompts", "无官方引用问题", "無官方引用問題", "公式引用なしの質問", "공식 인용 없는 프롬프트"),
      `<span class="mono ev-num ${nonNegWithValid === 0 ? "muted" : (uncitedCount > 0 ? "warning" : "positive")}">${esc(fmt(uncitedCount))}</span>`,
      `<span class="mono">${esc(fmt(uncitedCount))} / ${esc(fmt(nonNegWithValid))}</span> ${esc(nonNegScope)}`
    ) +
    `</section>`;

  const negativeNote =
    `<p class="ev-footnote">${esc(t(
      "Negative prompts are out-of-scope control questions where the project should not be recommended: no recommendation is expected, explicit recommendation is marked as a wrong recommendation, and negative prompts are excluded from the opportunity counts above.",
      "负向问题（negative）是超出适用范围的对照题，预期不应推荐本项目：未推荐属于正常结果，明确推荐会标记为错误推荐，且负向题不计入上方优化机会统计。",
      "負向問題（negative）是超出適用範圍的對照題，預期不應推薦本專案：未推薦屬於正常結果，明確推薦會標記為錯誤推薦，且負向題不計入上方優化機會統計。",
      "ネガティブ質問（negative）は推奨すべきでない範囲外の対照質問です。推奨なしが期待値であり、明示的な推奨は誤推奨として表示され、上記の改善機会カウントからは除外されます。",
      "부정 프롬프트(negative)는 프로젝트를 추천하지 않아야 하는 범위 외 대조 질문입니다. 미추천이 정상이며 명시적 추천은 오추천으로 표시되고, 상단 개선 기회 집계에서는 제외됩니다."
    ))}</p>`;

  // Optional prompt-type summary when multiple types exist.
  let typePanel = "";
  if (byType.size > 1) {
    const typeHeaders = [
      t("Prompt Type", "问题类型", "問題類型", "質問タイプ", "프롬프트 유형"),
      t("Prompts", "题数", "題數", "質問数", "프롬프트 수"),
      t("Valid", "有效回答", "有效回答", "有効回答", "유효 응답"),
      evKit.mName("mention"),
      evKit.mName("recommendation"),
      evKit.mName("officialCitation")
    ];
    const typeRows = Array.from(byType.values()).map((b) => {
      const mObj = { numerator: b.mentioned, denominator: b.valid, rate: b.valid > 0 ? b.mentioned / b.valid : null };
      const rObj = { numerator: b.recommended, denominator: b.valid, rate: b.valid > 0 ? b.recommended / b.valid : null };
      const cObj = { numerator: b.cited, denominator: b.valid, rate: b.valid > 0 ? b.cited / b.valid : null };
      return [
        `<span class="chip">${esc(b.type)}</span>`,
        `<span class="mono ev-num">${esc(fmt(b.count))}</span>`,
        `<span class="mono ev-num">${esc(fmt(b.valid))}</span>`,
        evKit.safeRatioHtml(mObj),
        evKit.safeRatioHtml(rObj),
        evKit.safeRatioHtml(cObj)
      ];
    });
    typePanel = panel(
      t("Breakdown by Prompt Type", "按问题类型拆解", "按問題類型拆解", "質問タイプ別の内訳", "프롬프트 유형별 분석"),
      table(
        typeHeaders,
        typeRows,
        t("Prompt performance grouped by prompt type", "按问题类型分组的可见度表现", "按問題類型分組的可見度表現", "質問タイプ別の可視性集計", "프롬프트 유형별 가시성 집계")
      ),
      `${fmt(byType.size)} ${t("types", "类", "類", "種類", "유형")}`
    );
  }

  // Per-question breakdown table; filtering is managed by app.js.
  const pHeaders = [
    t("ID", "编号", "編號", "ID", "ID"),
    t("Prompt", "问题内容", "問題內容", "質問テキスト", "프롬프트"),
    t("Type", "类型", "類型", "タイプ", "유형"),
    t("Valid", "有效数", "有效數", "有効数", "유효 수"),
    t("Mentioned", "提及", "提及", "言及", "언급"),
    t("Recommended", "推荐", "推薦", "推奨", "추천"),
    t("Official Cited", "官方引用", "官方引用", "公式引用", "공식 인용"),
    t("Signal", "状态", "狀態", "状態", "상태")
  ];

  const pRows = prompts.map((p) => {
    const v = evKit.isNum(p && p.valid) ? p.valid : null;
    const m = evKit.isNum(p && p.mentioned) ? p.mentioned : null;
    const r = evKit.isNum(p && p.recommended) ? p.recommended : null;
    const c = evKit.isNum(p && p.cited) ? p.cited : null;
    const mObj = { numerator: m, denominator: v, rate: v !== null && v > 0 && m !== null ? m / v : null };
    const rObj = { numerator: r, denominator: v, rate: v !== null && v > 0 && r !== null ? r / v : null };
    const cObj = { numerator: c, denominator: v, rate: v !== null && v > 0 && c !== null ? c / v : null };
    return [
      `<span class="mono">${esc((p && p.id) || "—")}</span>`,
      `<div class="ev-prompt-text">${esc((p && p.text) || "—")}</div>`,
      `<span class="chip">${esc((p && p.type) || "—")}</span>`,
      `<span class="mono ev-num">${esc(fmt(v))}</span>`,
      `<div class="ev-stack" style="gap:4px"><div>${evKit.safeRatioHtml(mObj)}</div><div class="ev-bar-cell">${evKit.barHtml(mObj.rate, 1, "ev-bar-fill-blue")}</div></div>`,
      `<div class="ev-stack" style="gap:4px"><div>${evKit.safeRatioHtml(rObj)}</div><div class="ev-bar-cell">${evKit.barHtml(rObj.rate, 1, "")}</div></div>`,
      `<div class="ev-stack" style="gap:4px"><div>${evKit.safeRatioHtml(cObj)}</div><div class="ev-bar-cell">${evKit.barHtml(cObj.rate, 1, "ev-bar-fill-ink")}</div></div>`,
      evKit.promptGapBadge(p)
    ];
  });

  const mainPanel = panel(
    t("Per-Question Breakdown", "逐题结果明细", "逐題結果明細", "質問別ブレークダウン", "질문별 상세 분석"),
    table(
      pHeaders,
      pRows,
      t("Per-question visibility and citation breakdown", "逐题可见度与官方引用明细", "逐題可見度與官方引用明細", "質問ごとの可視性と公式引用内訳", "질문별 가시성 및 공식 인용 세부 내역")
    ),
    `${round.label || ""} · ${round.date || ""}`
  );

  return `${evKit.STYLES}<div class="ev-stack">${kpis}${negativeNote}${typePanel}${mainPanel}</div>`;
}

function renderTechnical(project) {
  const audits = evKit.arr(project && project.audits);
  if (audits.length === 0) {
    return evKit.STYLES + empty(
      t("No technical audits configured", "尚未配置技术审计记录", "尚未設定技術稽核記錄", "テクニカル監査が未設定です", "기술 감사가 설정되지 않았습니다"),
      t(
        "Run a batch audit with JSON output (-f json), add it under this project's audits array (file, label, date) in config, and rebuild to inspect page-level check findings.",
        "运行 batch 审计并导出 JSON（-f json），在配置文件的项目 audits 字段中添加 file、label 与 YYYY-MM-DD 日期并重新构建，即可查看逐页检查项与修复建议。",
        "執行 batch 稽核並匯出 JSON（-f json），在設定檔的專案 audits 欄位中新增 file、label 與 YYYY-MM-DD 日期並重新建置，即可檢視逐頁檢查項與修復建議。",
        "batch 監査を JSON 出力（-f json）で実行し、設定の audits に file・label・YYYY-MM-DD 日付を追加して再ビルドすると、ページ別の検出結果と改善提案を確認できます。",
        "JSON 형식(-f json)으로 배치 감사를 실행하고 설정의 audits 배열에 file, label, YYYY-MM-DD 날짜를 추가해 다시 빌드하면 페이지별 점검 결과와 개선 제안을 볼 수 있습니다."
      )
    );
  }

  const latest = audits[audits.length - 1];
  const prev = audits.length > 1 ? audits[audits.length - 2] : null;
  const pages = evKit.arr(latest.pages);
  const cleanPages = pages.filter((p) => p && p.status === "ok" && p.fail === 0 && p.warn === 0).length;
  const failedPages = evKit.isNum(latest.failed) ? latest.failed : null;

  const kpis =
    `<section class="grid-4" aria-label="${esc(t("Latest technical audit summary", "最新技术审计摘要", "最新技術稽核摘要", "最新テクニカル監査サマリー", "최신 기술 감사 요약"))}">` +
    kpi(
      t("Pages Audited", "审计页面数", "稽核頁面數", "監査ページ数", "감사 페이지 수"),
      `<span class="mono ev-num">${esc(fmt(evKit.isNum(latest.succeeded) ? latest.succeeded : null))} / ${esc(fmt(evKit.isNum(latest.total) ? latest.total : null))}</span>`,
      `<span class="${failedPages !== null && failedPages > 0 ? "negative" : "positive"}">${esc(fmt(failedPages))} ${esc(t("page errors", "页面抓取失败", "頁面抓取失敗", "ページエラー", "페이지 오류"))}</span>`
    ) +
    kpi(
      t("Failed Checks", "失败检查项", "失敗檢查項", "失敗チェック数", "실패 점검 수"),
      `<span class="mono ev-num ${evKit.isNum(latest.fail) ? (latest.fail > 0 ? "negative" : "positive") : ""}">${esc(fmt(evKit.isNum(latest.fail) ? latest.fail : null))}</span>`,
      (prev ? `${esc(t("vs prior", "较上次", "較上次", "前回比", "이전 대비"))}: ${evKit.formatCountDelta(latest.fail, prev.fail, true)}` : esc(t("Check count (lower is better)", "按检查项计数（越低越好）", "按檢查項計數（越低越好）", "チェック件数（低いほど良好）", "점검 건수 (낮을수록 좋음)")))
    ) +
    kpi(
      t("Warning Checks", "警告检查项", "警告檢查項", "警告チェック数", "경고 점검 수"),
      `<span class="mono ev-num ${evKit.isNum(latest.warn) ? (latest.warn > 0 ? "warning" : "positive") : ""}">${esc(fmt(evKit.isNum(latest.warn) ? latest.warn : null))}</span>`,
      (prev ? `${esc(t("vs prior", "较上次", "較上次", "前回比", "이전 대비"))}: ${evKit.formatCountDelta(latest.warn, prev.warn, true)}` : esc(t("Check count across pages", "跨页面警告检查总数", "跨頁面警告檢查總數", "全ページの警告チェック合計", "전체 페이지 경고 점검 합계")))
    ) +
    kpi(
      t("Clean Pages", "零问题页面", "零問題頁面", "問題なしページ", "정상 통과 페이지"),
      `<span class="mono ev-num">${esc(fmt(cleanPages))} / ${esc(fmt(pages.length))}</span>`,
      pages.length > 0
        ? `<span class="mono">${esc(pct(cleanPages / pages.length))}</span> ${esc(t("without fail/warn", "无失败与警告", "無失敗與警告", "失敗・警告なし", "실패/경고 없음"))}`
        : `<span class="muted">—</span>`
    ) +
    `</section>`;

  // Aggregate recurring actionable issues (fail/error/warn) across latest audit pages.
  const issueMap = new Map();
  for (const page of pages) {
    const seenOnPage = new Set();
    for (const f of evKit.arr(page && page.findings)) {
      const info = evKit.statusLabel(f && f.status);
      if (info.rank > 1) continue;
      const key = `${info.rank}|${f.id || ""}|${f.title || ""}`;
      let entry = issueMap.get(key);
      if (!entry) {
        entry = {
          id: f.id || "—",
          status: f.status || "",
          rank: info.rank,
          title: f.title || "—",
          suggestion: f.suggestion || "",
          pages: 0
        };
        issueMap.set(key, entry);
      }
      if (!seenOnPage.has(key)) {
        entry.pages += 1;
        seenOnPage.add(key);
      }
      if (!entry.suggestion && f.suggestion) {
        entry.suggestion = f.suggestion;
      }
    }
  }

  const topIssues = Array.from(issueMap.values()).sort(
    (a, b) => (a.rank - b.rank) || (b.pages - a.pages) || String(a.id).localeCompare(String(b.id))
  );

  let actionPanel = "";
  if (topIssues.length > 0) {
    const aHeaders = [
      t("Severity", "级别", "級別", "重要度", "심각도"),
      t("Check", "检查项", "檢查項", "チェック", "점검 항목"),
      t("Affected Pages", "影响页数", "影響頁數", "影響ページ数", "영향 페이지"),
      t("Suggested Fix", "修复建议", "修復建議", "改善提案", "개선 제안")
    ];
    const aRows = topIssues.map((it) => {
      const st = evKit.statusLabel(it.status);
      return [
        `<span class="ev-badge ${st.badge}">${esc(st.text)}</span>`,
        `<div><span class="mono">${esc(it.id)}</span></div><div>${esc(it.title)}</div>`,
        `<span class="mono ev-num">${esc(fmt(it.pages))} / ${esc(fmt(pages.length))}</span>`,
        `<div class="ev-prompt-text">${esc(it.suggestion || "—")}</div>`
      ];
    });
    actionPanel = panel(
      t("Priority Remediation Queue", "优先修复清单", "優先修復清單", "優先対応キュー", "우선 개선 목록"),
      table(
        aHeaders,
        aRows,
        t("Aggregated fail and warning findings across latest audit pages", "最新一次审计汇总的失败与警告检查项", "最新一次稽核彙總的失敗與警告檢查項", "最新監査における失敗・警告チェックの集計", "최신 감사에서 집계된 실패 및 경고 항목")
      ),
      `${latest.label || ""} · ${latest.date || ""}`
    );
  } else {
    actionPanel = panel(
      t("Priority Remediation Queue", "优先修复清单", "優先修復清單", "優先対応キュー", "우선 개선 목록"),
      `<p class="ev-footnote positive">${esc(t(
        "No fail or warning check findings were reported in the latest audit.",
        "最新一次审计未报告任何失败或警告检查项。",
        "最新一次稽核未報告任何失敗或警告檢查項。",
        "最新の監査で失敗または警告のチェック項目は検出されませんでした。",
        "최신 감사에서 실패 또는 경고 점검 항목이 발견되지 않았습니다."
      ))}</p>`,
      `${latest.label || ""} · ${latest.date || ""}`
    );
  }

  // Per-page expandable findings list, sorted by highest urgency first.
  const sortedPages = pages.slice().sort((a, b) => {
    const errA = a && a.status === "error" ? 1 : 0;
    const errB = b && b.status === "error" ? 1 : 0;
    if (errA !== errB) return errB - errA;
    if ((b.fail || 0) !== (a.fail || 0)) return (b.fail || 0) - (a.fail || 0);
    if ((b.warn || 0) !== (a.warn || 0)) return (b.warn || 0) - (a.warn || 0);
    return String((a && a.url) || "").localeCompare(String((b && b.url) || ""));
  });

  let openedCount = 0;
  const pageCards = sortedPages.map((p) => {
    const pStatus = evKit.statusLabel(p && p.status);
    const findings = evKit.arr(p && p.findings)
      .slice()
      .sort((a, b) => evKit.statusLabel(a && a.status).rank - evKit.statusLabel(b && b.status).rank);
    const hasUrgent = (p && p.status === "error") || (p && (p.fail || 0) > 0);
    const shouldOpen = hasUrgent && openedCount < 5;
    if (shouldOpen) openedCount += 1;

    const countsHtml =
      `<span class="ev-badge ${pStatus.badge}">${esc(pStatus.text)}</span>` +
      (evKit.isNum(p && p.fail) ? `<span class="ev-badge ${p.fail > 0 ? "ev-badge-neg" : "ev-badge-muted"} mono">${esc(t("Fail", "失败", "失敗", "失敗", "실패"))}: ${esc(fmt(p.fail))}</span>` : "") +
      (evKit.isNum(p && p.warn) ? `<span class="ev-badge ${p.warn > 0 ? "ev-badge-warn" : "ev-badge-muted"} mono">${esc(t("Warn", "警告", "警告", "警告", "경고"))}: ${esc(fmt(p.warn))}</span>` : "") +
      (evKit.isNum(p && p.pass) ? `<span class="ev-badge ev-badge-pos mono">${esc(t("Pass", "通过", "通過", "合格", "통과"))}: ${esc(fmt(p.pass))}</span>` : "") +
      (evKit.isNum(p && p.info) && p.info > 0 ? `<span class="ev-badge ev-badge-info mono">${esc(t("Info", "提示", "提示", "情報", "정보"))}: ${esc(fmt(p.info))}</span>` : "");

    let bodyHtml = "";
    if (findings.length > 0) {
      bodyHtml = `<div class="ev-finding-list">` + findings.map((f) => {
        const st = evKit.statusLabel(f && f.status);
        return (
          `<div class="ev-finding ${st.box}">` +
          `<div class="ev-finding-head">` +
          `<span class="ev-badge ${st.badge}">${esc(st.text)}</span>` +
          `<span class="mono">${esc((f && f.id) || "—")}</span>` +
          `<span>${esc((f && f.title) || "—")}</span>` +
          `</div>` +
          (f && f.suggestion ? `<p class="ev-finding-sug">${esc(f.suggestion)}</p>` : "") +
          `</div>`
        );
      }).join("") + `</div>`;
    } else if (p && p.status === "error") {
      bodyHtml = `<p class="ev-footnote negative">${esc(t(
        "Page could not be audited successfully. Check reachability, status code, or robots/timeout settings.",
        "该页面未能完成审计，请检查可访问性、HTTP 状态码或超时配置。",
        "此頁面未能完成稽核，請檢查可存取性、HTTP 狀態碼或逾時設定。",
        "このページの監査に失敗しました。到達性、HTTP ステータス、タイムアウト設定を確認してください。",
        "이 페이지 감사에 실패했습니다. 접근성, HTTP 상태 코드 또는 시간 초과 설정을 확인하세요."
      ))}</p>`;
    } else {
      bodyHtml = `<p class="ev-footnote positive">${esc(t(
        "No actionable findings recorded on this page.",
        "该页面未记录需处理的检查项。",
        "此頁面未記錄需處理的檢查項。",
        "このページに要対応の検出項目はありません。",
        "이 페이지에는 조치가 필요한 점검 항목이 없습니다."
      ))}</p>`;
    }

    return (
      `<details class="ev-details"${shouldOpen ? " open" : ""}>` +
      `<summary class="ev-summary">` +
      `<span class="ev-summary-left"><span class="mono ev-url">${esc((p && p.url) || "—")}</span></span>` +
      `<span class="ev-summary-counts">${countsHtml}</span>` +
      `</summary>` +
      `<div class="ev-details-body">${bodyHtml}</div>` +
      `</details>`
    );
  }).join("");

  const pagesPanel = panel(
    t("Per-Page Check Findings", "逐页检查明细", "逐頁檢查明細", "ページ別チェック結果", "페이지별 점검 결과"),
    pages.length > 0
      ? pageCards
      : empty(
        t("No pages recorded", "暂无页面明细", "暫無頁面明細", "ページ記録なし", "기록된 페이지 없음"),
        t("The latest audit file did not contain page entries.", "最新审计文件未包含逐页记录。", "最新稽核檔案未包含逐頁記錄。", "最新の監査ファイルにページ項目が含まれていません。", "최신 감사 파일에 페이지 항목이 없습니다.")
      ),
    `${fmt(pages.length)} ${t("pages", "页", "頁", "ページ", "페이지")}`
  );

  // Audit history panel (with trend SVG when multiple audits exist).
  const histHeaders = [
    t("Audit", "审计批次", "稽核批次", "監査", "감사"),
    t("Date", "日期", "日期", "日付", "날짜"),
    t("Pages (OK / Total)", "页面（成功 / 总数）", "頁面（成功 / 總數）", "ページ（成功 / 合計）", "페이지 (성공 / 전체)"),
    t("Page Errors", "页面错误", "頁面錯誤", "ページエラー", "페이지 오류"),
    t("Failed Checks", "失败检查数", "失敗檢查數", "失敗チェック", "실패 점검"),
    t("Warning Checks", "警告检查数", "警告檢查數", "警告チェック", "경고 점검")
  ];
  const histRows = audits.map((a, i) => {
    const isLatest = i === audits.length - 1;
    return [
      `${isLatest ? `<span class="ev-badge ev-badge-lime">${esc(t("Latest", "最新", "最新", "最新", "최신"))}</span> ` : ""}<strong>${esc(a.label || `#${i + 1}`)}</strong>`,
      `<span class="mono">${esc(a.date || "—")}</span>`,
      `<span class="mono ev-num">${esc(fmt(evKit.isNum(a.succeeded) ? a.succeeded : null))} / ${esc(fmt(evKit.isNum(a.total) ? a.total : null))}</span>`,
      `<span class="mono ev-num ${evKit.isNum(a.failed) && a.failed > 0 ? "negative" : ""}">${esc(fmt(evKit.isNum(a.failed) ? a.failed : null))}</span>`,
      `<span class="mono ev-num ${evKit.isNum(a.fail) ? (a.fail > 0 ? "negative" : "positive") : ""}">${esc(fmt(evKit.isNum(a.fail) ? a.fail : null))}</span>`,
      `<span class="mono ev-num ${evKit.isNum(a.warn) && a.warn > 0 ? "warning" : ""}">${esc(fmt(evKit.isNum(a.warn) ? a.warn : null))}</span>`
    ];
  });

  const historyPanel = panel(
    t("Audit History", "历史审计记录", "歷史稽核記錄", "監査履歴", "감사 이력"),
    `<div class="ev-stack">` +
    (audits.length > 1 ? evKit.auditTrendSvg(audits) : "") +
    table(
      histHeaders,
      histRows,
      t("Chronological technical audit history", "按时间顺序排列的技术审计历史", "按時間順序排列的技術稽核歷史", "時系列のテクニカル監査履歴", "시간순 기술 감사 이력")
    ) +
    `</div>`,
    `${fmt(audits.length)} ${t("audits", "次审计", "次稽核", "回", "회")}`
  );

  return `${evKit.STYLES}<div class="ev-stack">${kpis}${actionPanel}${pagesPanel}${historyPanel}</div>`;
}

function renderTimeline(project) {
  const rounds = evKit.arr(project && project.rounds);
  const audits = evKit.arr(project && project.audits);
  const events = evKit.arr(project && project.events);

  // Always surface correlation vs causation distinction clearly.
  const methodologyNotice =
    `<div class="notice" role="note">` +
    `<strong>${esc(t("Correlation vs. Causation", "相关性与因果性说明", "相關性與因果性說明", "相関関係と因果関係の区別", "상관관계와 인과관계 구분"))}</strong>` +
    `<p class="ev-footnote" style="margin-top:4px">${esc(t(
      "This timeline aligns editorial dates of visibility rounds, technical audits, and project events for context. A metric change after an event shows temporal correlation only—not proof of causation. Verify hypotheses with comparable follow-up rounds and separate rolling metric windows (as-of UTC).",
      "此时间线按编辑日期并列展示可见度轮次、技术审计与项目变更事件。事件之后出现的指标变化仅代表时间相关性，并不等同于因果证明；需结合可比复测轮次与独立滚动窗口指标审慎验证。",
      "此時間線按編輯日期並列展示可見度輪次、技術稽核與專案變更事件。事件之後出現的指標變化僅代表時間相關性，並不等同於因果證明；需結合可比複測輪次與獨立滾動視窗指標審慎驗證。",
      "このタイムラインは可視性ラウンド・テクニカル監査・プロジェクトイベントの記録日を時系列で並べたものです。イベント後の数値変化は時間的相関を示すのみで、因果関係の証明ではありません。比較可能な追跡ラウンドと合わせて検証してください。",
      "이 타임라인은 가시성 라운드, 기술 감사, 프로젝트 이벤트의 편집 날짜를 시간순으로 정렬해 보여줍니다. 이벤트 이후의 지표 변화는 시간적 상관관계만 의미하며 인과관계의 증명이 아니므로 비교 가능한 후속 라운드로 검증해야 합니다."
    ))}</p>` +
    `</div>`;

  const items = [];
  // Tie-break order on identical dates: event (0) -> audit (1) -> round (2).
  events.forEach((ev, idx) => {
    items.push({
      kind: "event",
      order: 0,
      idx,
      date: (ev && ev.date) || "",
      raw: ev
    });
  });
  audits.forEach((au, idx) => {
    items.push({
      kind: "audit",
      order: 1,
      idx,
      date: (au && au.date) || "",
      raw: au
    });
  });
  rounds.forEach((rd, idx) => {
    items.push({
      kind: "round",
      order: 2,
      idx,
      date: (rd && rd.date) || "",
      raw: rd
    });
  });

  items.sort((a, b) => {
    if (a.date && !b.date) return -1;
    if (!a.date && b.date) return 1;
    const d = String(a.date).localeCompare(String(b.date));
    if (d !== 0) return d;
    if (a.order !== b.order) return a.order - b.order;
    return a.idx - b.idx;
  });

  const kpis =
    `<section class="grid-4" aria-label="${esc(t("Timeline counts", "时间线统计", "時間線統計", "タイムライン件数", "타임라인 요약"))}">` +
    kpi(
      t("Total Milestones", "总里程碑数", "總里程碑數", "総マイルストーン", "총 마일스톤"),
      `<span class="mono ev-num">${esc(fmt(items.length))}</span>`,
      data && data.asOf ? `${esc(t("Metrics as of", "指标截止", "指標截至", "指標基準日", "지표 기준일"))}: <span class="mono">${esc(data.asOf)}</span>` : ""
    ) +
    kpi(
      t("Visibility Rounds", "可见度轮次", "可見度輪次", "可視性ラウンド", "가시성 라운드"),
      `<span class="mono ev-num">${esc(fmt(rounds.length))}</span>`,
      esc(t("Editorial evaluation dates", "按评测日期排列", "按評測日期排列", "評価日ベース", "평가 날짜 기준"))
    ) +
    kpi(
      t("Technical Audits", "技术审计", "技術稽核", "テクニカル監査", "기술 감사"),
      `<span class="mono ev-num">${esc(fmt(audits.length))}</span>`,
      esc(t("Batch site checks", "批量页面检查", "批次頁面檢查", "一括サイト検査", "일괄 사이트 점검"))
    ) +
    kpi(
      t("Project Events", "项目事件", "專案事件", "プロジェクトイベント", "프로젝트 이벤트"),
      `<span class="mono ev-num">${esc(fmt(events.length))}</span>`,
      esc(t("Releases & content changes", "发布与内容变更记录", "發布與內容變更記錄", "リリース・変更記録", "릴리스 및 변경 기록"))
    ) +
    `</section>`;

  if (items.length === 0) {
    return (
      `${evKit.STYLES}<div class="ev-stack">${methodologyNotice}${kpis}` +
      empty(
        t("No timeline entries yet", "时间线暂无记录", "時間線暫無記錄", "タイムライン項目がありません", "타임라인 항목이 없습니다"),
        t(
          "Add rounds, audits, or manual events ({date, title, detail?}) in your dashboard config to build a chronological record of changes and evaluations.",
          "在仪表盘配置中添加 rounds、audits 或手动 events（{date, title, detail?}），即可构建变更与评测的完整时间线。",
          "在儀表板設定中新增 rounds、audits 或手動 events（{date, title, detail?}），即可建立變更與評測的完整時間線。",
          "設定ファイルに rounds・audits・手動 events（{date, title, detail?}）を追加すると、変更と評価の時系列記録が表示されます。",
          "대시보드 설정에 rounds, audits 또는 수동 events({date, title, detail?})를 추가하면 변경 사항과 평가의 시간순 타임라인이 생성됩니다."
        )
      ) +
      `</div>`
    );
  }

  const listHtml = `<ol class="timeline" style="list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:10px">` +
    items.map((item) => {
      if (item.kind === "round") {
        const r = item.raw || {};
        const prev = item.idx > 0 ? rounds[item.idx - 1] : null;
        const men = evKit.safeMetric(r.metrics, "mention");
        const rec = evKit.safeMetric(r.metrics, "recommendation");
        const cit = evKit.safeMetric(r.metrics, "officialCitation");
        const recPp = evKit.getDeltaPp(r, prev, "recommendation");
        const warnCount = evKit.arr(r.warnings).length;
        return (
          `<li class="timeline-item ev-tl-item ev-tl-round">` +
          `<div class="ev-tl-head">` +
          `<span class="mono muted">${esc(item.date || "—")}</span>` +
          `<span class="ev-badge ev-badge-ink">${esc(t("Visibility Round", "可见度轮次", "可見度輪次", "可視性ラウンド", "가시성 라운드"))}</span>` +
          evKit.compChipHtml(r, prev, false) +
          (warnCount > 0 ? `<span class="ev-badge ev-badge-warn">${esc(fmt(warnCount))} ${esc(t("warnings", "项警告", "項警告", "件の警告", "건 경고"))}</span>` : "") +
          `</div>` +
          `<h3 class="ev-tl-title">${esc(r.label || item.date || "—")}</h3>` +
          (r.campaign ? `<p class="ev-tl-detail">${esc(r.campaign)}</p>` : "") +
          `<div class="ev-tl-metrics">` +
          `<span>${esc(t("Valid", "有效", "有效", "有効", "유효"))}: <strong class="mono">${esc(fmt(evKit.isNum(r.valid) ? r.valid : null))}/${esc(fmt(evKit.isNum(r.total) ? r.total : null))}</strong></span>` +
          `<span>${esc(evKit.mName("mention"))}: <strong class="mono">${esc(pct(men.rate))}</strong></span>` +
          `<span>${esc(evKit.mName("recommendation"))}: <strong class="mono">${esc(pct(rec.rate))}</strong>${recPp !== null ? ` (${evKit.formatPp(recPp, "recommendation", false)})` : ""}</span>` +
          `<span>${esc(evKit.mName("officialCitation"))}: <strong class="mono">${esc(pct(cit.rate))}</strong></span>` +
          `</div>` +
          `</li>`
        );
      }
      if (item.kind === "audit") {
        const a = item.raw || {};
        return (
          `<li class="timeline-item ev-tl-item ev-tl-audit">` +
          `<div class="ev-tl-head">` +
          `<span class="mono muted">${esc(item.date || "—")}</span>` +
          `<span class="ev-badge ev-badge-pos">${esc(t("Technical Audit", "技术审计", "技術稽核", "テクニカル監査", "기술 감사"))}</span>` +
          ((a.fail || 0) > 0 ? `<span class="ev-badge ev-badge-neg mono">${esc(t("Fail", "失败", "失敗", "失敗", "실패"))}: ${esc(fmt(a.fail))}</span>` : "") +
          ((a.warn || 0) > 0 ? `<span class="ev-badge ev-badge-warn mono">${esc(t("Warn", "警告", "警告", "警告", "경고"))}: ${esc(fmt(a.warn))}</span>` : "") +
          `</div>` +
          `<h3 class="ev-tl-title">${esc(a.label || item.date || "—")}</h3>` +
          `<div class="ev-tl-metrics">` +
          `<span>${esc(t("Pages", "页面", "頁面", "ページ", "페이지"))}: <strong class="mono">${esc(fmt(evKit.isNum(a.succeeded) ? a.succeeded : null))}/${esc(fmt(evKit.isNum(a.total) ? a.total : null))}</strong></span>` +
          `<span>${esc(t("Failed checks", "失败检查", "失敗檢查", "失敗チェック", "실패 점검"))}: <strong class="mono">${esc(fmt(evKit.isNum(a.fail) ? a.fail : null))}</strong></span>` +
          `<span>${esc(t("Warning checks", "警告检查", "警告檢查", "警告チェック", "경고 점검"))}: <strong class="mono">${esc(fmt(evKit.isNum(a.warn) ? a.warn : null))}</strong></span>` +
          ((a.failed || 0) > 0 ? `<span class="negative">${esc(t("Page errors", "页面错误", "頁面錯誤", "ページエラー", "페이지 오류"))}: <strong class="mono">${esc(fmt(a.failed))}</strong></span>` : "") +
          `</div>` +
          `</li>`
        );
      }
      const ev = item.raw || {};
      return (
        `<li class="timeline-item ev-tl-item ev-tl-event">` +
        `<div class="ev-tl-head">` +
        `<span class="mono muted">${esc(item.date || "—")}</span>` +
        `<span class="ev-badge ev-badge-info">${esc(t("Event", "事件", "事件", "イベント", "이벤트"))}</span>` +
        `</div>` +
        `<h3 class="ev-tl-title">${esc(ev.title || "—")}</h3>` +
        (ev.detail ? `<p class="ev-tl-detail">${esc(ev.detail)}</p>` : "") +
        `</li>`
      );
    }).join("") + `</ol>`;

  const tlPanel = panel(
    t("Chronological Timeline", "按时间顺序排列的事件与评测", "按時間順序排列的事件與評測", "時系列タイムライン", "시간순 타임라인"),
    listHtml,
    `${fmt(items.length)} ${t("entries", "条记录", "筆記錄", "件", "개 항목")}`
  );

  return `${evKit.STYLES}<div class="ev-stack">${methodologyNotice}${kpis}${tlPanel}</div>`;
}

function renderCompetitors(project, roundIndex) {
  const allRows = evKit.arr(project && project.competitors);
  if (allRows.length === 0) {
    return evKit.STYLES + empty(
      t("No manual competitor tracking configured", "尚未配置手动竞品记录", "尚未設定手動競品記錄", "手動の競合記録が未設定です", "수동 경쟁사 추적이 설정되지 않았습니다"),
      t(
        "Competitor tracking is optional and off by default. Add a competitors CSV (columns: round, promptId, competitor, recommended as yes/no) where round matches a round label, then rebuild.",
        "竞品跟踪默认关闭且完全可选。如需启用，可在项目配置中指定 competitors CSV（列：round, promptId, competitor, recommended，其中 round 对应轮次 label，recommended 填 yes/no）并重新构建。",
        "競品追蹤預設關閉且完全可選。如需啟用，可在專案設定中指定 competitors CSV（欄位：round, promptId, competitor, recommended，其中 round 對應輪次 label，recommended 填 yes/no）並重新建置。",
        "競合トラッキングは任意であり既定では無効です。round（ラウンドの label と一致）、promptId、competitor、recommended（yes/no）列を持つ competitors CSV を設定して再ビルドしてください。",
        "경쟁사 추적은 선택 사항이며 기본값은 비활성입니다. round(라운드 label과 일치), promptId, competitor, recommended(yes/no) 열을 포함한 competitors CSV를 설정하고 다시 빌드하세요."
      )
    );
  }

  const { round, prev } = evKit.resolveRound(project, roundIndex);
  const availableLabels = [];
  const labelCounts = new Map();
  for (const row of allRows) {
    const lbl = row && row.round ? String(row.round) : "";
    if (!lbl) continue;
    if (!labelCounts.has(lbl)) {
      availableLabels.push(lbl);
      labelCounts.set(lbl, { assessed: 0, recommended: 0, competitors: new Set() });
    }
    const stat = labelCounts.get(lbl);
    stat.assessed += 1;
    if (row.recommended === true) stat.recommended += 1;
    if (row.competitor) stat.competitors.add(String(row.competitor));
  }

  const selectedLabel = round && round.label
    ? String(round.label)
    : (availableLabels.length > 0 ? availableLabels[availableLabels.length - 1] : "");

  const rows = allRows.filter((r) => r && String(r.round || "") === selectedLabel);

  if (rows.length === 0) {
    const availHeaders = [
      t("Round Label", "轮次标签", "輪次標籤", "ラウンド名", "라운드 레이블"),
      t("Competitors", "竞品数", "競品數", "競合数", "경쟁사 수"),
      t("Assessed Rows", "评估行数", "評估行數", "評価行数", "평가 행 수"),
      t("Recommended", "被推荐次数", "被推薦次數", "推奨回数", "추천 횟수")
    ];
    const availRows = availableLabels.map((lbl) => {
      const st = labelCounts.get(lbl);
      return [
        `<strong>${esc(lbl)}</strong>`,
        `<span class="mono ev-num">${esc(fmt(st.competitors.size))}</span>`,
        `<span class="mono ev-num">${esc(fmt(st.assessed))}</span>`,
        `<span class="mono ev-num">${esc(fmt(st.recommended))}</span>`
      ];
    });
    return (
      `${evKit.STYLES}<div class="ev-stack">` +
      empty(
        t("No competitor entries for selected round", "所选轮次暂无竞品评估记录", "所選輪次暫無競品評估記錄", "選択ラウンドの競合データがありません", "선택한 라운드의 경쟁사 데이터가 없습니다"),
        `${t("Selected round", "当前所选轮次", "目前所選輪次", "選択中のラウンド", "선택된 라운드")}: ${selectedLabel || "—"}. ` +
        t(
          "Select one of the rounds listed below or add rows matching this round label in your competitors CSV.",
          "可切换至下方已有数据的轮次，或在 competitors CSV 中补充对应轮次 label 的评估行。",
          "可切換至下方已有資料的輪次，或在 competitors CSV 中補充對應輪次 label 的評估行。",
          "下記にデータがあるラウンドを選択するか、competitors CSV にこのラウンド名の行を追加してください。",
          "아래에 데이터가 있는 라운드를 선택하거나 competitors CSV에 이 라운드 레이블의 행을 추가하세요."
        )
      ) +
      (availRows.length > 0
        ? panel(
          t("Rounds With Competitor Data", "包含竞品数据的轮次", "包含競品資料的輪次", "競合データがあるラウンド", "경쟁사 데이터가 있는 라운드"),
          table(
            availHeaders,
            availRows,
            t("Available rounds in competitors dataset", "竞品数据集中包含的轮次列表", "競品資料集中包含的輪次列表", "競合データセット内のラウンド一覧", "경쟁사 데이터셋에 포함된 라운드 목록")
          )
        )
        : "") +
      `</div>`
    );
  }

  function aggregateCompetitors(list) {
    const map = new Map();
    for (const r of list) {
      const name = r && r.competitor ? String(r.competitor) : "";
      if (!name) continue;
      let entry = map.get(name);
      if (!entry) {
        entry = { competitor: name, assessed: 0, recommended: 0, prompts: new Set() };
        map.set(name, entry);
      }
      entry.assessed += 1;
      if (r.recommended === true) entry.recommended += 1;
      if (r.promptId) entry.prompts.add(String(r.promptId));
    }
    return map;
  }

  const currMap = aggregateCompetitors(rows);
  const prevLabel = prev && prev.label ? String(prev.label) : "";
  const prevRows = prevLabel ? allRows.filter((r) => r && String(r.round || "") === prevLabel) : [];
  const prevMap = prevRows.length > 0 ? aggregateCompetitors(prevRows) : null;
  const canComparePrior = Boolean(round && round.comparable === true && prevMap && prevMap.size > 0);

  const leaderboard = Array.from(currMap.values()).map((e) => {
    const rate = e.assessed > 0 ? e.recommended / e.assessed : null;
    let deltaPpVal = null;
    if (canComparePrior && prevMap.has(e.competitor)) {
      const pe = prevMap.get(e.competitor);
      const pRate = pe.assessed > 0 ? pe.recommended / pe.assessed : null;
      if (rate !== null && pRate !== null) {
        deltaPpVal = (rate - pRate) * 100;
      }
    }
    return {
      competitor: e.competitor,
      assessed: e.assessed,
      recommended: e.recommended,
      prompts: e.prompts.size,
      rate,
      deltaPp: deltaPpVal
    };
  }).sort((a, b) => {
    const ra = a.rate === null ? -1 : a.rate;
    const rb = b.rate === null ? -1 : b.rate;
    if (rb !== ra) return rb - ra;
    if (b.recommended !== a.recommended) return b.recommended - a.recommended;
    if (b.assessed !== a.assessed) return b.assessed - a.assessed;
    return a.competitor.localeCompare(b.competitor);
  });

  const distinctPrompts = new Set(rows.map((r) => String(r.promptId || "")).filter(Boolean));
  const leader = leaderboard[0] || null;
  const ownRec = round ? evKit.safeMetric(round.metrics, "recommendation") : null;

  const kpis =
    `<section class="grid-4" aria-label="${esc(t("Competitor leaderboard summary", "竞品榜单摘要", "競品榜單摘要", "競合ランキング概要", "경쟁사 리더보드 요약"))}">` +
    kpi(
      t("Selected Round", "所选轮次", "所選輪次", "選択ラウンド", "선택 라운드"),
      `<span>${esc(selectedLabel)}</span>`,
      round && round.date ? `<span class="mono">${esc(round.date)}</span>` : `<span class="muted">${esc(t("Manual label", "手动轮次标签", "手動輪次標籤", "手動ラベル", "수동 레이블"))}</span>`
    ) +
    kpi(
      t("Competitors Tracked", "跟踪竞品数", "追蹤競品數", "対象競合数", "추적 경쟁사 수"),
      `<span class="mono ev-num">${esc(fmt(leaderboard.length))}</span>`,
      `<span class="mono ev-num">${esc(fmt(rows.length))}</span> ${esc(t("assessed rows", "条评估记录", "筆評估記錄", "件の評価行", "건의 평가 행"))}`
    ) +
    kpi(
      t("Top Recommended", "推荐率最高竞品", "推薦率最高競品", "最多推奨の競合", "최다 추천 경쟁사"),
      leader ? `<span>${esc(leader.competitor)}</span>` : '<span class="muted">—</span>',
      leader ? `<span class="mono ev-num">${esc(pct(leader.rate))} (${esc(fmt(leader.recommended))}/${esc(fmt(leader.assessed))})</span>` : ""
    ) +
    kpi(
      t("Project Reference", "本项目参考推荐率", "本專案參考推薦率", "自プロジェクト参考値", "자사 프로젝트 참고치"),
      ownRec && evKit.isNum(ownRec.rate) ? `<span class="mono ev-num">${esc(pct(ownRec.rate))}</span>` : '<span class="muted">—</span>',
      ownRec && evKit.isNum(ownRec.denominator)
        ? `<span class="mono">${esc(evKit.fracText(ownRec))}</span> · ${esc(t("round denominator", "轮次分母", "輪次分母", "ラウンド分母", "라운드 분모"))}`
        : `<span class="mono ev-num">${esc(fmt(distinctPrompts.size))}</span> ${esc(t("prompts covered", "个覆盖问题", "個覆蓋問題", "対象質問", "대상 프롬프트"))}`
    ) +
    `</section>`;

  const lbHeaders = [
    t("Rank", "排名", "排名", "順位", "순위"),
    t("Competitor", "竞品名称", "競品名稱", "競合", "경쟁사"),
    t("Recommendation Rate", "推荐率", "推薦率", "推奨率", "추천률"),
    t("Rec / Assessed", "推荐 / 评估数", "推薦 / 評估數", "推奨 / 評価数", "추천 / 평가 수"),
    t("Prompts", "涉及题数", "涉及題數", "対象質問数", "대상 질문 수"),
    t("vs Prior Round", "较上轮变化", "較上輪變化", "前回比", "이전 라운드 대비")
  ];

  const lbRows = leaderboard.map((c, i) => [
    `<span class="mono muted">#${i + 1}</span>`,
    `<strong>${esc(c.competitor)}</strong>`,
    `<div class="ev-bar-cell">${evKit.barHtml(c.rate, 1, i === 0 ? "ev-bar-fill-ink" : "ev-bar-fill-blue")}<span class="mono ev-num">${esc(pct(c.rate))}</span></div>`,
    `<span class="mono ev-num">${esc(fmt(c.recommended))} / ${esc(fmt(c.assessed))}</span>`,
    `<span class="mono ev-num">${esc(fmt(c.prompts))}</span>`,
    canComparePrior
      ? evKit.formatPp(c.deltaPp, "search", false)
      : `<span class="muted">—</span>`
  ]);

  const lbNote =
    `<p class="ev-footnote" style="margin-top:10px">${esc(t(
      "Rates are calculated from manually reviewed rows in the competitors CSV (one row per assessed answer/name). Denominators may differ from the full round valid count.",
      "推荐率基于 competitors CSV 中人工评估的条目计算（每条被评估回答/名称占一行），样本分母可能与整轮有效回答总数不同。",
      "推薦率基於 competitors CSV 中人工評估的條目計算（每則被評估回答/名稱佔一行），樣本分母可能與整輪有效回答總數不同。",
      "推奨率は competitors CSV の手動評価行（評価回答・名称ごとに 1 行）から算出されています。ラウンド全体の有効回答数とは分母が異なる場合があります。",
      "추천률은 competitors CSV의 수동 평가 행(평가된 응답/이름당 1행)을 기준으로 계산되며 전체 라운드 유효 응답 수와 분모가 다를 수 있습니다."
    ))}</p>`;

  const leaderboardPanel = panel(
    t("Competitor Leaderboard", "竞品推荐排行", "競品推薦排行", "競合リーダーボード", "경쟁사 리더보드"),
    table(
      lbHeaders,
      lbRows,
      t("Manual competitor recommendation leaderboard", "手动评估的竞品推荐排行榜", "手動評估的競品推薦排行榜", "手動評価による競合推奨ランキング", "수동 평가 기반 경쟁사 추천 리더보드")
    ) + lbNote,
    selectedLabel
  );

  // Per-prompt competitor breakdown enriched with prompt text when available.
  const promptTextMap = new Map();
  if (round) {
    for (const p of evKit.arr(round.prompts)) {
      if (p && p.id) promptTextMap.set(String(p.id), String(p.text || ""));
    }
  }

  const byPrompt = new Map();
  for (const r of rows) {
    const pid = String((r && r.promptId) || "—");
    let bucket = byPrompt.get(pid);
    if (!bucket) {
      bucket = { promptId: pid, rec: new Map(), notRec: new Map(), total: 0 };
      byPrompt.set(pid, bucket);
    }
    bucket.total += 1;
    const comp = String((r && r.competitor) || "");
    if (!comp) continue;
    const target = r.recommended === true ? bucket.rec : bucket.notRec;
    target.set(comp, (target.get(comp) || 0) + 1);
  }

  const prHeaders = [
    t("Prompt ID", "问题编号", "問題編號", "質問 ID", "프롬프트 ID"),
    t("Prompt", "问题内容", "問題內容", "質問テキスト", "프롬프트"),
    t("Recommended Competitors", "被推荐竞品", "被推薦競品", "推奨された競合", "추천된 경쟁사"),
    t("Assessed, Not Rec.", "已评估未推荐", "已評估未推薦", "評価済み・未推奨", "평가됨 · 미추천"),
    t("Rows", "评估行", "評估行", "評価数", "평가 행")
  ];

  const prRows = Array.from(byPrompt.values()).map((b) => {
    const pText = promptTextMap.get(b.promptId) || "";
    const recHtml = b.rec.size > 0
      ? `<div class="ev-pill-wrap">` + Array.from(b.rec.entries()).map(([name, cnt]) => (
        `<span class="ev-badge ev-badge-lime">${esc(name)}${cnt > 1 ? ` ×${esc(fmt(cnt))}` : ""}</span>`
      )).join("") + `</div>`
      : '<span class="muted">—</span>';
    const notRecHtml = b.notRec.size > 0
      ? `<div class="ev-pill-wrap">` + Array.from(b.notRec.entries()).map(([name, cnt]) => (
        `<span class="ev-badge ev-badge-muted">${esc(name)}${cnt > 1 ? ` ×${esc(fmt(cnt))}` : ""}</span>`
      )).join("") + `</div>`
      : '<span class="muted">—</span>';
    return [
      `<span class="mono">${esc(b.promptId)}</span>`,
      `<div class="ev-prompt-text">${pText ? esc(pText) : '<span class="muted">—</span>'}</div>`,
      recHtml,
      notRecHtml,
      `<span class="mono ev-num">${esc(fmt(b.total))}</span>`
    ];
  });

  const perPromptPanel = panel(
    t("Competitors by Prompt", "逐题竞品推荐分布", "逐題競品推薦分佈", "質問別の競合推奨状況", "질문별 경쟁사 추천 분포"),
    table(
      prHeaders,
      prRows,
      t("Manual competitor assessments grouped by prompt", "按问题分组的竞品推荐评估明细", "按問題分組的競品推薦評估明細", "質問ごとの競合評価内訳", "질문별 경쟁사 평가 내역")
    ),
    `${fmt(byPrompt.size)} ${t("prompts", "题", "題", "質問", "프롬프트")}`
  );

  return `${evKit.STYLES}<div class="ev-stack">${kpis}${leaderboardPanel}${perPromptPanel}</div>`;
}
