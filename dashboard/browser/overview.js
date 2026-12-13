const __overviewModule = (() => {
  const DAILY_SERIES_KEYS = [
    "views",
    "clones",
    "pageviews",
    "sessions",
    "aiReferrals",
    "impressions",
    "clicks",
    "signups",
    "paid",
    "active"
  ];

  const ANALYTICS_KEYS = [
    "pageviews",
    "sessions",
    "aiReferrals",
    "impressions",
    "clicks",
    "signups",
    "paid"
  ];

  const WINDOW_KEYS = ["7", "28", "30"];

  function isNum(v) {
    return typeof v === "number" && Number.isFinite(v);
  }

  function normWindow(days) {
    const n = Number(days);
    if (n === 28) return 28;
    if (n === 30) return 30;
    return 7;
  }

  function getPeriod(project, days) {
    const key = String(normWindow(days));
    if (!project || !project.periods) return null;
    return project.periods[key] || null;
  }

  function getMetric(period, key) {
    if (!period || !period.metrics || !period.metrics[key]) {
      return { value: null, previous: null, days: 0, previousDays: 0 };
    }
    const m = period.metrics[key];
    return {
      value: isNum(m.value) ? m.value : null,
      previous: isNum(m.previous) ? m.previous : null,
      days: isNum(m.days) ? m.days : 0,
      previousDays: isNum(m.previousDays) ? m.previousDays : 0
    };
  }

  function seriesObserved(series, key) {
    if (!Array.isArray(series)) return [];
    const out = [];
    for (let i = 0; i < series.length; i++) {
      const row = series[i];
      if (row && isNum(row[key])) {
        out.push({ date: String(row.date || ""), value: row[key] });
      }
    }
    return out;
  }

  function hasAnySeriesData(project, key) {
    if (!project || !project.periods) return false;
    for (let i = 0; i < WINDOW_KEYS.length; i++) {
      const p = project.periods[WINDOW_KEYS[i]];
      if (!p) continue;
      const m = getMetric(p, key);
      if (m.days > 0 || m.value !== null) return true;
      if (seriesObserved(p.series, key).length > 0) return true;
    }
    return false;
  }

  function formatIsoDate(iso) {
    if (!iso || typeof iso !== "string") return "";
    return iso.slice(0, 10);
  }

  function formatSignedInt(n) {
    if (!isNum(n)) return "—";
    if (n > 0) return `+${fmt(n)}`;
    return fmt(n);
  }

  function windowLabel(winDays) {
    if (winDays === 7) {
      return t("7-day rolling", "近 7 天滚动", "近 7 天滾動", "直近7日間", "최근 7일");
    }
    if (winDays === 28) {
      return t("28-day rolling", "近 28 天滚动", "近 28 天滾動", "直近28日間", "최근 28일");
    }
    return t("30-day rolling", "近 30 天滚动", "近 30 天滾動", "直近30日間", "최근 30일");
  }

  function getRetention(period) {
    if (!period || !period.retention || typeof period.retention !== "object") {
      return null;
    }
    const r = period.retention;
    if (
      !isNum(r.retained) || r.retained < 0 ||
      !isNum(r.previousActive) || r.previousActive < 0 ||
      !isNum(r.currentActive) || r.currentActive < 0
    ) {
      return null;
    }
    const rate = r.previousActive === 0
      ? null
      : (isNum(r.rate) ? r.rate : r.retained / r.previousActive);
    return {
      retained: r.retained,
      previousActive: r.previousActive,
      currentActive: r.currentActive,
      currentOnly: Math.max(0, r.currentActive - r.retained),
      priorOnly: Math.max(0, r.previousActive - r.retained),
      rate
    };
  }

  function activeWindowTitle(winDays) {
    if (winDays === 7) {
      return t("Weekly Active (WAU)", "周活跃用户 (WAU)", "週活躍用戶 (WAU)", "週間アクティブ (WAU)", "주간 활성 (WAU)");
    }
    if (winDays === 28) {
      return t("28-Day Active", "28 天活跃用户", "28 天活躍用戶", "28日間アクティブ", "28일 활성");
    }
    return t("30-Day Active", "30 天活跃用户", "30 天活躍用戶", "30日間アクティブ", "30일 활성");
  }

  function retentionWindowTitle(winDays) {
    if (winDays === 7) {
      return t("7-Day Retention", "7 天留存率", "7 天留存率", "7日間継続率", "7일 유지율");
    }
    if (winDays === 28) {
      return t("28-Day Retention", "28 天留存率", "28 天留存率", "28日間継続率", "28일 유지율");
    }
    return t("30-Day Retention", "30 天留存率", "30 天留存率", "30日間継続率", "30일 유지율");
  }

  function retentionRangeMeta(period, winDays) {
    if (period && period.previousStart && period.previousEnd && period.start && period.end) {
      return `${period.previousStart}–${period.previousEnd} → ${period.start}–${period.end} UTC`;
    }
    return periodRangeText(period) || windowLabel(winDays);
  }

  function retentionIncompleteSub(activeMetric, winDays) {
    const curInc = activeMetric.days < winDays;
    const prevInc = activeMetric.previousDays < winDays;
    if (curInc || prevInc) {
      const curLbl = t("Cur", "本期", "本期", "今期", "현재");
      const prevLbl = t("Prior", "上期", "上期", "前期", "직전");
      return `<span class="muted">${esc(curLbl)}</span> ${coverageBadge(activeMetric.days, winDays)} <span class="muted">${esc(prevLbl)}</span> ${coverageBadge(activeMetric.previousDays, winDays)}`;
    }
    return `<span class="muted">${esc(t("Retention unavailable", "留存数据不可用", "留存資料不可用", "継続データなし", "유지율 데이터 없음"))}</span>`;
  }

  function covText(observed, total) {
    return t(
      `${observed}/${total}d`,
      `${observed}/${total} 天`,
      `${observed}/${total} 天`,
      `${observed}/${total}日`,
      `${observed}/${total}일`
    );
  }

  function coverageBadge(observed, total) {
    const complete = observed >= total && total > 0;
    const cls = complete ? "ov-cov-ok" : observed > 0 ? "ov-cov-part" : "ov-cov-none";
    return `<span class="ov-cov mono ${cls}">${esc(covText(observed, total))}</span>`;
  }

  function periodRangeText(period) {
    if (!period || !period.start || !period.end) return "";
    return `${period.start} – ${period.end} UTC`;
  }

  function priorRangeText(period) {
    if (!period || !period.previousStart || !period.previousEnd) return "";
    return `${period.previousStart} – ${period.previousEnd} UTC`;
  }

  function formatNetChange(metric, winDays) {
    if (isNum(metric.value)) {
      const cls = metric.value > 0 ? "positive" : metric.value < 0 ? "negative" : "muted";
      const lbl = t(
        `${winDays}d net`,
        `近 ${winDays} 天净增`,
        `近 ${winDays} 天淨增`,
        `${winDays}日純増`,
        `${winDays}일 순증`
      );
      return `<span class="${cls} mono">${esc(formatSignedInt(metric.value))}</span> <span class="muted">${esc(lbl)}</span>`;
    }
    if (metric.days > 0) {
      const lbl = t(
        `Snapshot coverage ${metric.days}/${winDays}d`,
        `快照覆盖 ${metric.days}/${winDays} 天`,
        `快照覆蓋 ${metric.days}/${winDays} 天`,
        `スナップショット ${metric.days}/${winDays}日`,
        `스냅샷 커버리지 ${metric.days}/${winDays}일`
      );
      return `<span class="muted">${esc(lbl)}</span>`;
    }
    const noSnap = t(
      `Need ${winDays}d snapshots for net change`,
      `需连续 ${winDays} 天快照以计算净变化`,
      `需連續 ${winDays} 天快照以計算淨變化`,
      `純増計算には${winDays}日分のスナップショットが必要`,
      `순증 계산에 ${winDays}일 스냅샷 필요`
    );
    return `<span class="muted">${esc(noSnap)}</span>`;
  }

  function formatDeltaPp(round, key) {
    if (!round || round.comparable !== true || !round.deltaPp || typeof round.deltaPp !== "object") {
      return "";
    }
    const v = round.deltaPp[key];
    if (!isNum(v)) return "";
    const sign = v > 0 ? "+" : "";
    const cls = v > 0 ? "ov-pp-up" : v < 0 ? "ov-pp-down" : "ov-pp-flat";
    return `<span class="ov-pp mono ${cls}">${esc(`${sign}${v.toFixed(1)} pp`)}</span>`;
  }

  function styleTag() {
    return `<style>
.ov-wrap{display:flex;flex-direction:column;gap:18px;min-width:0}
.ov-wrap .panel{min-width:0;max-width:100%}
.ov-wrap .empty{min-width:0;max-width:100%}
.ov-wrap .empty p{min-width:0;width:100%;max-width:min(62ch,100%);overflow-wrap:anywhere;word-break:break-word}
.ov-hero{background:#141c2b;color:#f5f6f8;border-radius:16px;padding:22px;border:1px solid rgba(255,255,255,.08);display:flex;flex-direction:column;gap:18px;position:relative;overflow:hidden}
.ov-hero-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding-bottom:14px;border-bottom:1px solid rgba(255,255,255,.1)}
.ov-hero-badges{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.ov-lime-pill{display:inline-flex;align-items:center;gap:6px;background:#c3f34c;color:#141c2b;font-weight:700;font-size:11px;letter-spacing:.06em;text-transform:uppercase;padding:3px 9px;border-radius:999px;line-height:1.4}
.ov-dark-pill{display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,.08);color:#dce4ef;font-size:12px;padding:3px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.12);line-height:1.4}
.ov-window-sep{font-size:12px;color:#aebbd0;display:inline-flex;align-items:center;gap:6px}
.ov-hero-body{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1.25fr);gap:20px;align-items:center}
.ov-hero-info{display:flex;flex-direction:column;gap:12px;min-width:0}
.ov-hero-title{margin:0;font-size:22px;line-height:1.25;letter-spacing:-.02em;color:#ffffff;font-weight:700}
.ov-hero-sub{margin:0;font-size:13px;line-height:1.55;color:#c2cedf}
.ov-scope-list{display:flex;flex-wrap:wrap;gap:6px;margin-top:2px}
.ov-scope-chip{font-size:11.5px;color:#dbe4f0;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);padding:3px 8px;border-radius:6px;max-width:100%;overflow-wrap:anywhere}
.ov-hero-warn{font-size:12px;color:#fde68a;background:rgba(245,158,11,.14);border:1px solid rgba(245,158,11,.35);padding:6px 10px;border-radius:8px;line-height:1.45}
.ov-submetrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;padding-top:10px;border-top:1px solid rgba(255,255,255,.1)}
.ov-submetric{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:8px;padding:8px 10px;min-width:0}
.ov-submetric-k{font-size:11px;color:#9fb0c7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ov-submetric-v{font-size:14px;font-weight:600;color:#f5f6f8;margin-top:2px;font-variant-numeric:tabular-nums}
.ov-rings-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;min-width:0}
.ov-ring-card{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:12px 10px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;min-width:0}
.ov-ring-svg{width:108px;height:108px;max-width:100%;display:block;flex-shrink:0}
.ov-ring-label{font-size:12.5px;font-weight:600;color:#f5f6f8;line-height:1.3}
.ov-ring-scope{font-size:11px;color:#9fb0c7;line-height:1.3}
.ov-pp{display:inline-block;font-size:11px;padding:1px 6px;border-radius:999px;font-variant-numeric:tabular-nums}
.ov-pp-up{background:rgba(195,243,76,.18);color:#d7f97a}
.ov-pp-down{background:rgba(248,113,113,.18);color:#fca5a5}
.ov-pp-flat{background:rgba(255,255,255,.08);color:#cbd5e1}
.ov-sec-head{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:10px}
.ov-sec-title{margin:0;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#334155}
.ov-sec-meta{font-size:12px;color:#526074}
.ov-cov{display:inline-flex;align-items:center;font-size:11px;padding:1px 7px;border-radius:999px;font-variant-numeric:tabular-nums;border:1px solid transparent}
.ov-cov-ok{background:#edf7f2;color:#14532d;border-color:#c6e7d4}
.ov-cov-part{background:#fef7e6;color:#7c4a03;border-color:#f4d58d}
.ov-cov-none{background:#f1f5f9;color:#475569;border-color:#cbd5e1}
.ov-kpi-sub{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:4px;font-size:12px}
.ov-chart-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.ov-select-wrap{display:inline-flex;align-items:center;gap:8px;font-size:13px;color:#334155}
.ov-select-wrap select{min-height:34px;padding:4px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#ffffff;color:#141c2b;font-size:13px;font-weight:500}
.ov-select-wrap select:focus-visible{outline:2px solid #141c2b;outline-offset:2px}
.ov-stat-pills{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.ov-stat-pill{font-size:12px;background:#f5f6f8;border:1px solid rgba(20,28,43,.1);border-radius:6px;padding:3px 8px;color:#1e293b;font-variant-numeric:tabular-nums}
.ov-audit-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:12px}
.ov-mini-box{background:#f5f6f8;border:1px solid rgba(20,28,43,.08);border-radius:8px;padding:8px 10px;min-width:0}
.ov-mini-k{font-size:11px;color:#526074}
.ov-mini-v{font-size:16px;font-weight:700;color:#141c2b;margin-top:2px;font-variant-numeric:tabular-nums}
.ov-finding-list{display:flex;flex-direction:column;gap:8px;margin:0;padding:0;list-style:none}
.ov-finding-item{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;background:#f8fafc;border:1px solid rgba(20,28,43,.08);border-radius:8px;font-size:12.5px;line-height:1.45}
.ov-badge{display:inline-flex;align-items:center;justify-content:center;font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;padding:2px 6px;border-radius:4px;flex-shrink:0}
.ov-badge-fail{background:#fee2e2;color:#991b1b}
.ov-badge-warn{background:#fef3c7;color:#92400e}
.ov-badge-ok{background:#dcfce7;color:#166534}
.ov-badge-zero{background:#e2e8f0;color:#334155}
.ov-badge-miss{background:#f1f5f9;color:#64748b;border:1px dashed #94a3b8}
.ov-badge-lime{background:#c3f34c;color:#141c2b}
.ov-bar-list{display:flex;flex-direction:column;gap:10px}
.ov-bar-row{display:flex;flex-direction:column;gap:4px;min-width:0}
.ov-bar-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:12.5px}
.ov-bar-name{color:#141c2b;font-weight:500;overflow-wrap:anywhere;min-width:0}
.ov-bar-nums{color:#475569;white-space:nowrap;font-variant-numeric:tabular-nums;font-size:12px}
.ov-bar-fill-teal{background:#2a8c82}
.ov-bar-fill-blue{background:#3b739c}
.ov-bar-fill-ink{background:#141c2b}
.ov-notice-card{background:#f8fafc;border:1px solid rgba(20,28,43,.12);border-left:4px solid #141c2b;border-radius:10px;padding:12px 14px;font-size:13px;line-height:1.55;color:#1e293b}
.ov-notice-warn{border-left-color:#d97706;background:#fffbeb;color:#451a03}
.ov-notice-title{font-weight:700;color:#141c2b;margin-bottom:4px;font-size:13px}
.ov-date-chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}
.ov-date-chip{font-size:11.5px;padding:2px 7px;background:#ffffff;border:1px solid rgba(20,28,43,.14);border-radius:5px;color:#334155;font-variant-numeric:tabular-nums}
.ov-tabnum{font-variant-numeric:tabular-nums}
.ov-code-line{display:inline-block;background:#eef2f6;color:#141c2b;padding:2px 6px;border-radius:4px;font-size:12px;overflow-wrap:anywhere}
.ov-ret-summary{font-size:12px;line-height:1.5;color:#475569}
.ov-def-box{background:#f8fafc;border:1px solid rgba(20,28,43,.09);border-radius:10px;padding:12px 14px;font-size:12.5px;line-height:1.5;color:#334155}
.ov-def-title{font-weight:700;color:#141c2b;font-size:12px;text-transform:uppercase;letter-spacing:.05em;margin-bottom:8px}
.ov-def-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 16px;margin:0}
.ov-def-item{margin:0;min-width:0}
.ov-def-item dt{font-weight:600;color:#141c2b;margin:0}
.ov-def-item dd{margin:2px 0 0;color:#475569;overflow-wrap:break-word}
@media (max-width:960px){
  .ov-hero-body{grid-template-columns:1fr}
}
@media (max-width:640px){
  .ov-hero{padding:16px}
  .ov-rings-grid{grid-template-columns:1fr}
  .ov-ring-card{flex-direction:row;text-align:left;justify-content:flex-start;gap:14px;padding:10px 12px}
  .ov-ring-svg{width:84px;height:84px}
  .ov-submetrics,.ov-audit-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .ov-def-list{grid-template-columns:1fr}
}
@media print{
  .ov-hero{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .ov-select-wrap select{border:1px solid #94a3b8}
}
</style>`;
  }

  function renderOrbitRing(opts) {
    const { label, scopeText, metric, accent, deltaHtml } = opts;
    const hasDen = metric && isNum(metric.denominator) && metric.denominator > 0;
    const hasNum = metric && isNum(metric.numerator);
    const hasRate = hasDen && isNum(metric.rate);
    const clampedRate = hasRate ? Math.max(0, Math.min(1, metric.rate)) : 0;

    const r = 42;
    const cx = 60;
    const cy = 60;
    const circ = 2 * Math.PI * r;
    const dashLen = hasRate && clampedRate > 0 ? Math.max(2, clampedRate * circ) : 0;
    const fractionText = hasDen && hasNum ? `${fmt(metric.numerator)}/${fmt(metric.denominator)}` : "—";
    const rateText = hasRate ? pct(metric.rate) : "—";

    const ariaText = hasDen && hasNum
      ? `${label}: ${metric.numerator}/${metric.denominator} (${rateText})`
      : `${label}: ${t("no data", "暂无数据", "暫無資料", "データなし", "데이터 없음")}`;

    let arcMarkup = "";
    if (!hasRate) {
      arcMarkup = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="5" stroke-dasharray="3 5" />`;
    } else if (clampedRate > 0) {
      arcMarkup = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${accent}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${dashLen.toFixed(2)} ${circ.toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" />`;
    } else {
      arcMarkup = `<circle cx="${cx}" cy="${cy - r}" r="3.2" fill="${accent}" />`;
    }

    const svg = `<svg class="ov-ring-svg" viewBox="0 0 120 120" role="img" aria-label="${esc(ariaText)}">
      <circle cx="${cx}" cy="${cy}" r="52" fill="none" stroke="rgba(255,255,255,0.10)" stroke-width="1" stroke-dasharray="2 4" />
      <line x1="60" y1="5" x2="60" y2="10" stroke="rgba(255,255,255,0.28)" stroke-width="1.2" />
      <line x1="115" y1="60" x2="110" y2="60" stroke="rgba(255,255,255,0.22)" stroke-width="1.2" />
      <line x1="60" y1="115" x2="60" y2="110" stroke="rgba(255,255,255,0.22)" stroke-width="1.2" />
      <line x1="5" y1="60" x2="10" y2="60" stroke="rgba(255,255,255,0.22)" stroke-width="1.2" />
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="7" />
      ${arcMarkup}
      <text x="${cx}" y="${cy - 1}" text-anchor="middle" fill="#ffffff" font-size="18" font-weight="700" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace">${esc(fractionText)}</text>
      <text x="${cx}" y="${cy + 16}" text-anchor="middle" fill="#b8c4d4" font-size="11.5" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace">${esc(rateText)}</text>
    </svg>`;

    return `<div class="ov-ring-card">
      ${svg}
      <div class="ov-ring-meta">
        <div class="ov-ring-label">${esc(label)}</div>
        <div class="ov-ring-scope">${esc(scopeText)}</div>
        ${deltaHtml || ""}
      </div>
    </div>`;
  }

  function renderHero(project, period, winDays) {
    const rounds = Array.isArray(project && project.rounds) ? project.rounds : [];
    const latest = rounds.length > 0 ? rounds[rounds.length - 1] : null;
    const winRange = periodRangeText(period);
    const asOfDate = data && data.asOf ? String(data.asOf) : "";

    const windowChipText = winRange
      ? `${windowLabel(winDays)} · ${winRange}`
      : asOfDate
        ? `${windowLabel(winDays)} · ${t("As of", "截至", "截至", "基準日", "기준일")} ${asOfDate}`
        : windowLabel(winDays);

    if (!latest) {
      const ringsHtml = [
        renderOrbitRing({
          label: t("Brand recognition", "品牌识别", "品牌識別", "ブランド認知", "브랜드 인식"),
          scopeText: t("Brand-only prompts", "仅品牌类提问", "僅品牌類提問", "ブランド指名プロンプト", "브랜드 전용 프롬프트"),
          metric: null,
          accent: "#c3f34c",
          deltaHtml: ""
        }),
        renderOrbitRing({
          label: t("Suitable discovery", "合适场景推荐", "合適場景推薦", "適合ディスカバリー", "적합 탐색 추천"),
          scopeText: t("Discovery prompts", "场景发现提问", "場景發現提問", "ディスカバリープロンプト", "탐색 프롬프트"),
          metric: null,
          accent: "#5ed4c6",
          deltaHtml: ""
        }),
        renderOrbitRing({
          label: t("Official citations", "官方引用", "官方引用", "公式引用", "공식 인용"),
          scopeText: t("All valid answers", "全部有效回答", "全部有效回答", "全有効回答", "전체 유효 답변"),
          metric: null,
          accent: "#7cc4fa",
          deltaHtml: ""
        })
      ].join("");

      const chips = [];
      if (project && project.repo) chips.push(`<span class="ov-scope-chip mono">${esc(project.repo)}</span>`);
      if (project && project.site) chips.push(`<span class="ov-scope-chip mono">${esc(project.site)}</span>`);

      return `<section class="hero ov-hero" aria-label="${esc(t("Latest GEO round", "最新 GEO 评测轮次", "最新 GEO 評測輪次", "最新 GEO ラウンド", "최신 GEO 라운드"))}">
        <div class="ov-hero-top">
          <div class="ov-hero-badges">
            <span class="ov-lime-pill">${esc(t("GEO Evidence", "GEO Evidence", "GEO Evidence", "GEO Evidence", "GEO Evidence"))}</span>
            <span class="ov-dark-pill">${esc(t("No reviewed round yet", "尚无已复核轮次", "尚無已覆核輪次", "レビュー済みラウンドなし", "검토된 라운드 없음"))}</span>
          </div>
          <div class="ov-window-sep mono">${esc(windowChipText)}</div>
        </div>
        <div class="ov-hero-body">
          <div class="hero-main ov-hero-info">
            <h2 class="ov-hero-title">${esc((project && project.name) || t("Project Overview", "项目概览", "專案概覽", "プロジェクト概要", "프로젝트 개요"))}</h2>
            <p class="ov-hero-sub">${esc(t(
              "No human-reviewed GEO round CSV is configured for this project yet. Add a reviewed round entry in config to track brand recognition, suitable discovery, and official citation denominators.",
              "该项目尚未配置人工复核的 GEO 评测轮次 CSV。请在配置中添加已复核的轮次文件，以追踪品牌识别、场景推荐与官方引用分母。",
              "該專案尚未設定人工覆核的 GEO 評測輪次 CSV。請在設定中加入已覆核的輪次檔案，以追蹤品牌識別、場景推薦與官方引用分母。",
              "このプロジェクトにはレビュー済みの GEO ラウンド CSV がまだ設定されていません。設定にラウンドを追加すると、ブランド認知・適合ディスカバリー・公式引用を実分母で追跡できます。",
              "이 프로젝트에는 아직 검토된 GEO 라운드 CSV가 설정되지 않았습니다. 설정에 검토된 라운드를 추가하면 브랜드 인식, 적합 탐색 추천, 공식 인용을 실제 분모 기준으로 추적할 수 있습니다."
            ))}</p>
            ${chips.length > 0 ? `<div class="ov-scope-list">${chips.join("")}</div>` : ""}
          </div>
          <div class="hero-side ov-rings-grid">${ringsHtml}</div>
        </div>
      </section>`;
    }

    const metrics = latest.metrics || {};
    const models = Array.isArray(latest.models) ? latest.models.filter(Boolean) : [];
    const latestModel = models.length > 0 ? models[models.length - 1] : "";
    const warnings = Array.isArray(latest.warnings) ? latest.warnings.filter(Boolean) : [];

    const scopeParts = [];
    if (latest.campaign) {
      scopeParts.push(`${t("Campaign", "测试集", "測試集", "キャンペーン", "캠페인")}: ${latest.campaign}`);
    }
    if (latest.version) {
      const vStr = String(latest.version).trim();
      if (vStr) scopeParts.push(vStr);
    }
    if (latest.surface) {
      scopeParts.push(`${t("Surface", "入口", "入口", "サーフェス", "서피스")}: ${latest.surface}`);
    }
    if (isNum(latest.valid) && isNum(latest.total)) {
      scopeParts.push(
        t(
          `${fmt(latest.valid)}/${fmt(latest.total)} valid human-reviewed`,
          `人工复核有效 ${fmt(latest.valid)}/${fmt(latest.total)} 条`,
          `人工覆核有效 ${fmt(latest.valid)}/${fmt(latest.total)} 筆`,
          `有効レビュー ${fmt(latest.valid)}/${fmt(latest.total)}件`,
          `검토 유효 ${fmt(latest.valid)}/${fmt(latest.total)}건`
        )
      );
    }

    const modelChips = [];
    if (models.length > 0) {
      const mLabel = models.length === 1
        ? t("Model", "模型", "模型", "モデル", "모델")
        : t("Latest model", "最新模型", "最新模型", "最新モデル", "최신 모델");
      modelChips.push(`<span class="ov-scope-chip mono">${esc(`${mLabel}: ${latestModel}`)}</span>`);
      if (models.length > 1) {
        modelChips.push(`<span class="ov-scope-chip">${esc(t(
          `${models.length} models in round`,
          `本轮共 ${models.length} 个模型`,
          `本輪共 ${models.length} 個模型`,
          `ラウンド内 ${models.length} モデル`,
          `라운드 내 ${models.length}개 모델`
        ))}</span>`);
      }
    }
    if (rounds.length > 1) {
      if (latest.comparable === true) {
        modelChips.push(`<span class="ov-scope-chip">${esc(t(
          `Comparable vs prior (${rounds.length} rounds)`,
          `可与上轮对比（共 ${rounds.length} 轮）`,
          `可與上輪對比（共 ${rounds.length} 輪）`,
          `前回比較可（全${rounds.length}回）`,
          `이전 라운드 비교 가능 (총 ${rounds.length}회)`
        ))}</span>`);
      } else if (latest.comparable === false) {
        modelChips.push(`<span class="ov-scope-chip">${esc(t(
          "Not directly comparable to prior round",
          "与上轮口径不可直接对比",
          "與上輪口徑不可直接對比",
          "前回ラウンドと直接比較不可",
          "이전 라운드와 직접 비교 불가"
        ))}</span>`);
      }
    }

    const ringsHtml = [
      renderOrbitRing({
        label: t("Brand recognition", "品牌识别", "品牌識別", "ブランド認知", "브랜드 인식"),
        scopeText: t("Brand-only prompts", "品牌定向提问", "品牌定向提問", "ブランド指名プロンプト", "브랜드 전용 프롬프트"),
        metric: metrics.recognition || null,
        accent: "#c3f34c",
        deltaHtml: formatDeltaPp(latest, "recognition")
      }),
      renderOrbitRing({
        label: t("Suitable discovery", "合适场景推荐", "合適場景推薦", "適合ディスカバリー", "적합 탐색 추천"),
        scopeText: t("Discovery prompts", "场景发现提问", "場景發現提問", "ディスカバリープロンプト", "탐색 프롬프트"),
        metric: metrics.recommendation || null,
        accent: "#5ed4c6",
        deltaHtml: formatDeltaPp(latest, "recommendation")
      }),
      renderOrbitRing({
        label: t("Official citations", "官方引用", "官方引用", "公式引用", "공식 인용"),
        scopeText: t("Valid answers citing official", "有效回答引用官方来源", "有效回答引用官方來源", "公式ソース引用回答", "공식 출처 인용 답변"),
        metric: metrics.officialCitation || null,
        accent: "#7cc4fa",
        deltaHtml: formatDeltaPp(latest, "officialCitation")
      })
    ].join("");

    const formatSubRatio = (m) => {
      if (!m || !isNum(m.denominator) || m.denominator <= 0 || !isNum(m.numerator)) return "—";
      const ratePart = isNum(m.rate) ? ` (${pct(m.rate)})` : "";
      return `${fmt(m.numerator)}/${fmt(m.denominator)}${ratePart}`;
    };

    const submetricsHtml = `<div class="ov-submetrics">
      <div class="ov-submetric">
        <div class="ov-submetric-k">${esc(t("Any mention", "总提及", "總提及", "言及あり", "전체 언급"))}</div>
        <div class="ov-submetric-v mono">${esc(formatSubRatio(metrics.mention))}</div>
      </div>
      <div class="ov-submetric">
        <div class="ov-submetric-k">${esc(t("Search triggered", "触发搜索", "觸發搜尋", "検索トリガー", "검색 트리거"))}</div>
        <div class="ov-submetric-v mono">${esc(formatSubRatio(metrics.search))}</div>
      </div>
      <div class="ov-submetric">
        <div class="ov-submetric-k">${esc(t("Wrong rec", "错误推荐", "錯誤推薦", "誤推薦", "오추천"))}</div>
        <div class="ov-submetric-v mono">${esc(formatSubRatio(metrics.wrongRecommendation))}</div>
      </div>
      <div class="ov-submetric">
        <div class="ov-submetric-k">${esc(t("Cited URLs", "引用链接数", "引用連結數", "引用URL数", "인용 URL 수"))}</div>
        <div class="ov-submetric-v mono">${esc(isNum(latest.distinctUrls) ? fmt(latest.distinctUrls) : "—")}</div>
      </div>
    </div>`;

    const warnHtml = warnings.length > 0
      ? `<div class="ov-hero-warn">${esc(t(
          `Round warning (${warnings.length}): ${warnings[0]}`,
          `本轮提示（${warnings.length} 条）：${warnings[0]}`,
          `本輪提示（${warnings.length} 筆）：${warnings[0]}`,
          `ラウンド警告 (${warnings.length}件): ${warnings[0]}`,
          `라운드 경고 (${warnings.length}건): ${warnings[0]}`
        ))}</div>`
      : "";

    const roundDateBadge = latest.date
      ? `<span class="ov-dark-pill mono">${esc(t(
          `Round date: ${latest.date}`,
          `评测日期：${latest.date}`,
          `評測日期：${latest.date}`,
          `実施日: ${latest.date}`,
          `평가일: ${latest.date}`
        ))}</span>`
      : "";

    return `<section class="hero ov-hero" aria-label="${esc(t("Latest GEO round", "最新 GEO 评测轮次", "最新 GEO 評測輪次", "最新 GEO ラウンド", "최신 GEO 라운드"))}">
      <div class="ov-hero-top">
        <div class="ov-hero-badges">
          <span class="ov-lime-pill">${esc(t("Latest GEO Round", "最新 GEO 轮次", "最新 GEO 輪次", "最新 GEO ラウンド", "최신 GEO 라운드"))}</span>
          ${roundDateBadge}
        </div>
        <div class="ov-window-sep mono" title="${esc(t("Separate rolling telemetry window", "独立的滚动遥测窗口", "獨立的滾動遙測視窗", "独立したローリング集計期間", "별도 롤링 집계 기간"))}">${esc(windowChipText)}</div>
      </div>
      <div class="ov-hero-body">
        <div class="hero-main ov-hero-info">
          <h2 class="ov-hero-title">${esc(latest.label || (project && project.name) || "")}</h2>
          ${scopeParts.length > 0 ? `<p class="ov-hero-sub">${esc(scopeParts.join(" · "))}</p>` : ""}
          ${modelChips.length > 0 ? `<div class="ov-scope-list">${modelChips.join("")}</div>` : ""}
          ${warnHtml}
          ${submetricsHtml}
        </div>
        <div class="hero-side ov-rings-grid">${ringsHtml}</div>
      </div>
    </section>`;
  }

  function renderPeriodKpiCard(key, period, winDays, opts) {
    const m = getMetric(period, key);
    const series = (period && Array.isArray(period.series)) ? period.series : [];
    const additive = !(opts && opts.additive === false);
    const label = (opts && opts.label) || metricName(key);

    if (isNum(m.value)) {
      const deltaHtml = isNum(m.previous)
        ? delta(m.value, m.previous)
        : `<span class="muted">${esc(t(
            `Prior ${m.previousDays}/${winDays}d`,
            `上期 ${m.previousDays}/${winDays} 天`,
            `上期 ${m.previousDays}/${winDays} 天`,
            `前期 ${m.previousDays}/${winDays}日`,
            `직전 ${m.previousDays}/${winDays}일`
          ))}</span>`;
      const noteHtml = `<div class="ov-kpi-sub">${deltaHtml} ${coverageBadge(m.days, winDays)}</div>`;
      return kpi(label, `<span class="mono ov-tabnum">${esc(fmt(m.value))}</span>`, noteHtml);
    }

    const obs = seriesObserved(series, key);
    let partialHint = "";
    if (m.days > 0 && additive && obs.length > 0) {
      let sum = 0;
      for (let i = 0; i < obs.length; i++) sum += obs[i].value;
      partialHint = `<span class="muted mono">${esc(t(
        `Partial: ${fmt(sum)}`,
        `已观测合计 ${fmt(sum)}`,
        `已觀測合計 ${fmt(sum)}`,
        `観測分計 ${fmt(sum)}`,
        `관측 합계 ${fmt(sum)}`
      ))}</span>`;
    } else if (m.days > 0 && !additive) {
      partialHint = `<span class="muted">${esc(t(
        "Full window needed",
        "需完整周期去重",
        "需完整週期去重",
        "全期間データが必要",
        "전체 기간 데이터 필요"
      ))}</span>`;
    } else {
      partialHint = `<span class="muted">${esc(t(
        "No data in window",
        "当前窗口无数据",
        "目前視窗無資料",
        "期間内データなし",
        "기간 내 데이터 없음"
      ))}</span>`;
    }
    const noteHtml = `<div class="ov-kpi-sub">${coverageBadge(m.days, winDays)} ${partialHint}</div>`;
    return kpi(label, `<span class="mono muted">—</span>`, noteHtml);
  }

  function renderGrowthSection(project, period, winDays) {
    const gh = project && project.github ? project.github : null;
    const blocks = [];

    if (gh) {
      const capDate = formatIsoDate(gh.capturedAt);
      const relCount = Array.isArray(gh.releases) ? gh.releases.length : 0;
      const cards = [
        kpi(
          t("Stars (Lifetime)", "累计 Stars", "累計 Stars", "累計 Stars", "누적 Stars"),
          `<span class="mono ov-tabnum">${esc(fmt(gh.stars))}</span>`,
          `<div class="ov-kpi-sub">${formatNetChange(getMetric(period, "stars"), winDays)}</div>`
        ),
        kpi(
          t("Forks (Lifetime)", "累计 Forks", "累計 Forks", "累計 Forks", "누적 Forks"),
          `<span class="mono ov-tabnum">${esc(fmt(gh.forks))}</span>`,
          `<div class="ov-kpi-sub">${formatNetChange(getMetric(period, "forks"), winDays)}</div>`
        ),
        kpi(
          t("Release Downloads (Lifetime)", "累计发布下载量", "累計發佈下載量", "累計リリースDL数", "누적 릴리스 다운로드"),
          `<span class="mono ov-tabnum">${esc(fmt(gh.downloads))}</span>`,
          `<div class="ov-kpi-sub">${formatNetChange(getMetric(period, "downloads"), winDays)}${relCount > 0 ? ` <span class="muted">· ${esc(t(`${relCount} rel`, `${relCount} 个版本`, `${relCount} 個版本`, `${relCount}件`, `${relCount}개`))}</span>` : ""}</div>`
        ),
        kpi(
          t("Open Issues (Current)", "当前开放 Issues", "目前開放 Issues", "現在のオープン Issues", "현재 오픈 Issues"),
          `<span class="mono ov-tabnum">${esc(fmt(gh.issues))}</span>`,
          `<div class="ov-kpi-sub"><span class="muted mono">${esc(capDate ? t(`Captured ${capDate}`, `采集于 ${capDate}`, `採集於 ${capDate}`, `取得日 ${capDate}`, `수집일 ${capDate}`) : (gh.repo || ""))}</span></div>`
        )
      ];

      blocks.push(`<div>
        <div class="ov-sec-head">
          <h3 class="ov-sec-title">${esc(t("GitHub Lifetime Totals", "GitHub 累计指标", "GitHub 累計指標", "GitHub 累計サマリー", "GitHub 누적 지표"))}</h3>
          <span class="ov-sec-meta mono">${esc(gh.repo || "")}${capDate ? ` · ${esc(t("Lifetime counters, not window sums", "累计总量，非周期汇总", "累計總量，非週期彙總", "累計値（期間合計ではありません）", "누적 총계 (기간 합계 아님)"))}` : ""}</span>
        </div>
        <div class="grid-4">${cards.join("")}</div>
      </div>`);
    }

    const windowKeys = [];
    if (gh || hasAnySeriesData(project, "views")) windowKeys.push("views");
    if (gh || hasAnySeriesData(project, "clones")) windowKeys.push("clones");
    if (hasAnySeriesData(project, "active")) windowKeys.push("active");
    for (let i = 0; i < ANALYTICS_KEYS.length; i++) {
      const k = ANALYTICS_KEYS[i];
      if (hasAnySeriesData(project, k)) windowKeys.push(k);
    }

    if (windowKeys.length > 0) {
      const cards = windowKeys.map((k) => {
        if (k === "active") {
          return renderPeriodKpiCard("active", period, winDays, {
            additive: false,
            label: activeWindowTitle(winDays)
          });
        }
        return renderPeriodKpiCard(k, period, winDays, { additive: true });
      });
      const gridClass = cards.length <= 2 ? "grid-2" : cards.length === 3 ? "grid-3" : "grid-4";
      blocks.push(`<div>
        <div class="ov-sec-head">
          <h3 class="ov-sec-title">${esc(t(
            `Rolling ${winDays}-Day Window`,
            `近 ${winDays} 天滚动窗口`,
            `近 ${winDays} 天滾動視窗`,
            `直近 ${winDays} 日間ウィンドウ`,
            `최근 ${winDays}일 롤링 윈도우`
          ))}</h3>
          <span class="ov-sec-meta mono">${esc(periodRangeText(period) || windowLabel(winDays))}</span>
        </div>
        <div class="${gridClass}">${cards.join("")}</div>
      </div>`);
    } else if (!gh) {
      blocks.push(panel(
        t("Growth & Telemetry", "增长与遥测", "成長與遙測", "グロース・テレメトリ", "성장 및 텔레메트리"),
        empty(
          t("No telemetry sources configured", "尚未配置遥测数据源", "尚未設定遙測資料來源", "テレメトリデータがありません", "설정된 텔레메트리 소스가 없습니다"),
          t(
            "Run geo-dashboard sync for GitHub traffic, or attach optional analytics.csv / activity.csv in your config file.",
            "运行 geo-dashboard sync 同步 GitHub 流量，或在配置中提供可选的 analytics.csv / activity.csv。",
            "執行 geo-dashboard sync 同步 GitHub 流量，或在設定中提供可選的 analytics.csv / activity.csv。",
            "geo-dashboard sync で GitHub トラフィックを取得するか、設定で analytics.csv / activity.csv を指定してください。",
            "geo-dashboard sync로 GitHub 트래픽을 동기화하거나 설정에 analytics.csv / activity.csv를 연결하세요."
          )
        )
      ));
    }

    return blocks.join("");
  }

  function renderSelectableChart(project, period, winDays, metricKey) {
    const series = (period && Array.isArray(period.series)) ? period.series : [];
    const available = DAILY_SERIES_KEYS.filter((k) => hasAnySeriesData(project, k));
    const hasOptions = available.length > 0;
    const activeKey = hasOptions
      ? (available.includes(metricKey) ? metricKey : available[0])
      : "";

    const selectLabel = t("Daily series", "日度序列", "日度序列", "日次系列", "일별 시계열");
    const selectOptions = hasOptions
      ? available.map((k) => {
          const sel = k === activeKey ? " selected" : "";
          return `<option value="${esc(k)}"${sel}>${esc(metricName(k))}</option>`;
        }).join("")
      : `<option value="">${esc(t("No daily series", "无日度序列", "無日度序列", "日次データなし", "일별 데이터 없음"))}</option>`;

    const selectHtml = `<label class="ov-select-wrap" for="chart-metric">
      <span>${esc(selectLabel)}</span>
      <select id="chart-metric" class="control"${hasOptions ? "" : " disabled"}>${selectOptions}</select>
    </label>`;

    let statsHtml = "";
    let bodyHtml = "";

    if (!hasOptions) {
      bodyHtml = empty(
        t("No daily time series available", "暂无日度时间序列数据", "暫無日度時間序列資料", "日次時系列データがありません", "일별 시계열 데이터가 없습니다"),
        t(
          "Daily charts only plot observed daily telemetry (GitHub views/clones, optional analytics, or daily active usage). Lifetime counters are never plotted as fake daily trends.",
          "日度折线图仅绘制真实观测到的日度遥测数据（GitHub 访问/克隆、可选网站分析或日活），不会将累计指标伪装为日度趋势。",
          "日度折線圖僅繪製真實觀測到的日度遙測資料（GitHub 造訪/複製、可選網站分析或日活），不會將累計指標偽裝為日度趨勢。",
          "日次チャートは実測の日次データ（GitHub 閲覧/クローン、分析、日次アクティブ）のみを描画します。累計値を日次推移として偽装しません。",
          "일별 차트는 실제 관측된 일별 텔레메트리(GitHub 조회/클론, 선택 분석, 일별 활성)만 표시합니다. 누적 지표는 일별 추세로 변환하지 않습니다."
        )
      );
    } else {
      const obs = seriesObserved(series, activeKey);
      if (obs.length === 0) {
        bodyHtml = empty(
          t(
            `No ${metricName(activeKey)} observations in this ${winDays}-day window`,
            `近 ${winDays} 天窗口内暂无${metricName(activeKey)}观测值`,
            `近 ${winDays} 天視窗內暫無${metricName(activeKey)}觀測值`,
            `直近${winDays}日間に${metricName(activeKey)}の観測データがありません`,
            `최근 ${winDays}일 기간에 ${metricName(activeKey)} 관측 데이터가 없습니다`
          ),
          t(
            "Switch to a longer window (28d / 30d) or select another observed metric.",
            "可切换至更长窗口（28 天 / 30 天）或选择其他已观测指标。",
            "可切換至更長視窗（28 天 / 30 天）或選擇其他已觀測指標。",
            "より長い期間（28日 / 30日）へ切り替えるか、他の指標を選択してください。",
            "더 긴 기간(28일 / 30일)으로 전환하거나 다른 관측 지표를 선택하세요."
          )
        );
      } else {
        let maxVal = obs[0].value;
        let maxDate = obs[0].date;
        for (let i = 1; i < obs.length; i++) {
          if (obs[i].value > maxVal) {
            maxVal = obs[i].value;
            maxDate = obs[i].date;
          }
        }
        const latestPt = obs[obs.length - 1];
        const m = getMetric(period, activeKey);

        const pills = [
          coverageBadge(obs.length, winDays),
          `<span class="ov-stat-pill mono">${esc(t("Latest", "最新", "最新", "最新", "최신"))}: ${esc(fmt(latestPt.value))} (${esc(latestPt.date)})</span>`,
          `<span class="ov-stat-pill mono">${esc(t("Peak", "峰值", "峰值", "最大", "최고"))}: ${esc(fmt(maxVal))} (${esc(maxDate)})</span>`
        ];
        if (isNum(m.value)) {
          const sumLabel = activeKey === "active"
            ? t("Dedup", "去重", "去重", "重複除外", "중복제외")
            : t("Window", "窗口合计", "視窗合計", "期間計", "기간 합계");
          pills.unshift(`<span class="ov-stat-pill mono">${esc(sumLabel)}: ${esc(fmt(m.value))}</span>`);
        }
        statsHtml = `<div class="ov-stat-pills">${pills.join("")}</div>`;

        const gapNote = obs.length < winDays
          ? `<div class="muted" style="font-size:12px;margin-top:8px">${esc(t(
              "Breaks in the line represent unobserved (null) UTC days — missing days are never zero-filled.",
              "折线断开处表示未观测（空值）的 UTC 日期，缺失天绝不补零。",
              "折線斷開處表示未觀測（空值）的 UTC 日期，缺失天絕不補零。",
              "線の途切れは未観測（null）の UTC 日を示します。欠測日を 0 で埋めません。",
              "선의 끊김은 미관측(null) UTC 날짜를 뜻하며, 누락일은 0으로 채우지 않습니다."
            ))}</div>`
          : "";

        bodyHtml = `${chart(series, activeKey, metricName(activeKey))}${gapNote}`;
      }
    }

    const panelBody = `<div class="ov-chart-bar">${selectHtml}${statsHtml}</div>${bodyHtml}`;
    const meta = periodRangeText(period) || windowLabel(winDays);
    return panel(
      t("Daily Trend", "日度趋势", "日度趨勢", "日次トレンド", "일별 추세"),
      panelBody,
      meta
    );
  }

  function renderAuditHighlight(project) {
    const audits = Array.isArray(project && project.audits) ? project.audits : [];
    const title = t("Latest Technical Audit", "最新技术审计", "最新技術稽核", "最新技術監査", "최신 기술 감사");

    if (audits.length === 0) {
      return panel(
        title,
        empty(
          t("No technical audit loaded", "尚未导入技术审计", "尚未匯入技術稽核", "技術監査データがありません", "불러온 기술 감사가 없습니다"),
          t(
            "Add an existing batch JSON audit file to project.audits in config to track crawlability and structured-data checks.",
            "在配置的 project.audits 中添加批量 JSON 审计结果，以跟踪页面可抓取性与结构化数据检查。",
            "在設定的 project.audits 中加入批次 JSON 稽核結果，以追蹤頁面可抓取性與結構化資料檢查。",
            "設定の project.audits にバッチ JSON 監査ファイルを追加すると、チェック結果の要点を表示できます。",
            "설정의 project.audits에 배치 JSON 감사 파일을 추가하면 점검 요약을 확인할 수 있습니다."
          )
        )
      );
    }

    const latest = audits[audits.length - 1];
    const pages = Array.isArray(latest.pages) ? latest.pages : [];
    let passChecks = 0;
    const issueMap = new Map();

    for (let i = 0; i < pages.length; i++) {
      const pg = pages[i];
      if (!pg) continue;
      if (isNum(pg.pass)) passChecks += pg.pass;
      const findings = Array.isArray(pg.findings) ? pg.findings : [];
      for (let j = 0; j < findings.length; j++) {
        const f = findings[j];
        if (!f || (f.status !== "fail" && f.status !== "warn")) continue;
        const key = `${f.status}::${f.id || f.title || ""}`;
        const prev = issueMap.get(key);
        if (prev) {
          prev.count += 1;
        } else {
          issueMap.set(key, {
            status: f.status,
            title: String(f.title || f.id || ""),
            count: 1
          });
        }
      }
    }

    const topIssues = Array.from(issueMap.values())
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === "fail" ? -1 : 1;
        return b.count - a.count;
      })
      .slice(0, 3);

    const summaryBoxes = `<div class="ov-audit-grid">
      <div class="ov-mini-box">
        <div class="ov-mini-k">${esc(t("Pages OK", "成功页面", "成功頁面", "成功ページ", "성공 페이지"))}</div>
        <div class="ov-mini-v mono">${esc(`${fmt(latest.succeeded)}/${fmt(latest.total)}`)}</div>
      </div>
      <div class="ov-mini-box">
        <div class="ov-mini-k">${esc(t("Fail checks", "失败检查", "失敗檢查", "失敗チェック", "실패 점검"))}</div>
        <div class="ov-mini-v mono ${latest.fail > 0 ? "negative" : ""}">${esc(fmt(latest.fail))}</div>
      </div>
      <div class="ov-mini-box">
        <div class="ov-mini-k">${esc(t("Warn checks", "警告检查", "警告檢查", "警告チェック", "경고 점검"))}</div>
        <div class="ov-mini-v mono ${latest.warn > 0 ? "warning" : ""}">${esc(fmt(latest.warn))}</div>
      </div>
      <div class="ov-mini-box">
        <div class="ov-mini-k">${esc(t("Pass checks", "通过检查", "通過檢查", "通過チェック", "통과 점검"))}</div>
        <div class="ov-mini-v mono">${esc(pages.length > 0 ? fmt(passChecks) : "—")}</div>
      </div>
    </div>`;

    let findingsHtml = "";
    if (topIssues.length > 0) {
      const items = topIssues.map((it) => {
        const badgeCls = it.status === "fail" ? "ov-badge-fail" : "ov-badge-warn";
        const badgeLbl = it.status === "fail"
          ? t("Fail", "失败", "失敗", "失敗", "실패")
          : t("Warn", "警告", "警告", "警告", "경고");
        const pgSuffix = it.count > 1
          ? ` <span class="muted mono">(${esc(t(`${it.count} pages`, `${it.count} 页`, `${it.count} 頁`, `${it.count}ページ`, `${it.count}페이지`))})</span>`
          : "";
        return `<li class="ov-finding-item">
          <span class="ov-badge ${badgeCls}">${esc(badgeLbl)}</span>
          <span>${esc(it.title)}${pgSuffix}</span>
        </li>`;
      }).join("");
      findingsHtml = `<ul class="ov-finding-list">${items}</ul>`;
    } else if (latest.failed > 0) {
      findingsHtml = `<div class="ov-notice-card ov-notice-warn">${esc(t(
        `${fmt(latest.failed)} page(s) failed to fetch during this audit.`,
        `本次审计有 ${fmt(latest.failed)} 个页面抓取失败。`,
        `本次稽核有 ${fmt(latest.failed)} 個頁面抓取失敗。`,
        `この監査で ${fmt(latest.failed)} ページの取得に失敗しました。`,
        `이 감사에서 ${fmt(latest.failed)}개 페이지를 가져오지 못했습니다.`
      ))}</div>`;
    } else {
      findingsHtml = `<div class="ov-notice-card">${esc(t(
        "No warning or failing checks recorded in the latest audit.",
        "最新技术审计未记录警告或失败检查项。",
        "最新技術稽核未記錄警告或失敗檢查項。",
        "最新監査で警告・失敗チェックはありません。",
        "최신 감사에서 경고 또는 실패 항목이 없습니다."
      ))}</div>`;
    }

    const metaParts = [latest.label, latest.date].filter(Boolean).join(" · ");
    return panel(title, `${summaryBoxes}${findingsHtml}`, metaParts);
  }

  function renderEventsHighlight(project) {
    const rawEvents = Array.isArray(project && project.events) ? project.events : [];
    const title = t("Recent Events", "近期事件", "近期事件", "最近のイベント", "최근 이벤트");

    if (rawEvents.length === 0) {
      return panel(
        title,
        empty(
          t("No editorial events logged", "暂无里程碑事件记录", "暫無里程碑事件記錄", "イベント履歴がありません", "기록된 이벤트가 없습니다"),
          t(
            "Record releases, docs overhauls, or launches under project.events to annotate shifts in visibility and traffic.",
            "可在配置的 project.events 中记录版本发布、文档改版或上线事件，便于对照可见度与流量变化。",
            "可在設定的 project.events 中記錄版本發佈、文件改版或上線事件，便於對照可見度與流量變化。",
            "リリースやドキュメント更新を project.events に記録すると、推移の背景を把握できます。",
            "릴리스나 문서 개편을 project.events에 기록하면 지표 변화의 맥락을 쉽게 파악할 수 있습니다."
          )
        )
      );
    }

    const sorted = rawEvents
      .map((ev, idx) => ({ ev, idx }))
      .sort((a, b) => {
        const da = String((a.ev && a.ev.date) || "");
        const db = String((b.ev && b.ev.date) || "");
        if (da !== db) return db.localeCompare(da);
        return b.idx - a.idx;
      })
      .map((x) => x.ev);

    const shown = sorted.slice(0, 5);
    const items = shown.map((ev) => {
      const d = ev && ev.date ? `<div class="muted mono" style="font-size:11.5px">${esc(ev.date)}</div>` : "";
      const tt = `<div style="font-weight:600;color:#141c2b;font-size:13.5px">${esc((ev && ev.title) || "")}</div>`;
      const det = ev && ev.detail ? `<div class="muted" style="font-size:12.5px;margin-top:2px;line-height:1.45">${esc(ev.detail)}</div>` : "";
      return `<div class="timeline-item">${d}${tt}${det}</div>`;
    }).join("");

    const footerNote = sorted.length > shown.length
      ? `<div class="muted" style="font-size:12px;margin-top:10px">${esc(t(
          `Showing latest ${shown.length} of ${sorted.length} events`,
          `显示最新 ${shown.length} 条，共 ${sorted.length} 条事件`,
          `顯示最新 ${shown.length} 筆，共 ${sorted.length} 筆事件`,
          `全${sorted.length}件中、最新${shown.length}件を表示`,
          `전체 ${sorted.length}건 중 최신 ${shown.length}건 표시`
        ))}</div>`
      : "";

    const meta = t(
      `${sorted.length} logged`,
      `共 ${sorted.length} 条`,
      `共 ${sorted.length} 筆`,
      `${sorted.length}件`,
      `${sorted.length}건`
    );
    return panel(title, `<div class="timeline">${items}</div>${footerNote}`, meta);
  }

  function renderOverview(project, days, metricKey) {
    const winDays = normWindow(days);
    const period = getPeriod(project, winDays);

    return `${styleTag()}<div class="ov-wrap">
      ${renderHero(project, period, winDays)}
      ${renderGrowthSection(project, period, winDays)}
      ${renderSelectableChart(project, period, winDays, metricKey)}
      <div class="grid-2">
        ${renderAuditHighlight(project)}
        ${renderEventsHighlight(project)}
      </div>
    </div>`;
  }

  function renderRankedBars(items, opts) {
    const { nameKey, countKey, uniquesKey, fillClass, emptyTitle, emptyDetail, isMonoName } = opts;
    const list = Array.isArray(items)
      ? items.filter((x) => x && isNum(x[countKey])).slice().sort((a, b) => b[countKey] - a[countKey])
      : [];

    if (list.length === 0) {
      return empty(emptyTitle, emptyDetail);
    }

    const maxCount = Math.max(1, list[0][countKey]);
    const rows = list.slice(0, 12).map((item) => {
      const count = item[countKey];
      const pctWidth = Math.max(0, Math.min(100, (count / maxCount) * 100));
      const uniquesPart = uniquesKey && isNum(item[uniquesKey])
        ? ` · ${fmt(item[uniquesKey])} ${t("uniques", "独立", "獨立", "ユニーク", "순방문")}`
        : "";
      const nameCls = isMonoName ? "ov-bar-name mono" : "ov-bar-name";
      return `<div class="ov-bar-row">
        <div class="ov-bar-head">
          <span class="${nameCls}">${esc(String(item[nameKey] || ""))}</span>
          <span class="ov-bar-nums mono">${esc(`${fmt(count)}${uniquesPart}`)}</span>
        </div>
        <div class="bar-track" aria-hidden="true">
          <div class="bar-fill ${fillClass}" style="width:${pctWidth.toFixed(1)}%"></div>
        </div>
      </div>`;
    }).join("");

    return `<div class="ov-bar-list">${rows}</div>`;
  }

  function renderTraffic(project, days) {
    const winDays = normWindow(days);
    const period = getPeriod(project, winDays);
    const gh = project && project.github ? project.github : null;
    const series = (period && Array.isArray(period.series)) ? period.series : [];
    const sections = [];

    if (!gh) {
      sections.push(panel(
        t("GitHub Repository Traffic", "GitHub 仓库流量", "GitHub 儲存庫流量", "GitHub リポジトリトラフィック", "GitHub 저장소 트래픽"),
        empty(
          t("No GitHub snapshot directory loaded", "尚未加载 GitHub 快照目录", "尚未載入 GitHub 快照目錄", "GitHub スナップショットがありません", "GitHub 스냅샷이 없습니다"),
          t(
            "Sync daily repository snapshots with geo-dashboard sync --repo owner/repo --dir DIR and set githubDir in config.",
            "请先运行 geo-dashboard sync --repo owner/repo --dir DIR 采集每日仓库快照，并在配置中设置 githubDir。",
            "請先執行 geo-dashboard sync --repo owner/repo --dir DIR 採集每日儲存庫快照，並在設定中指定 githubDir。",
            "geo-dashboard sync --repo owner/repo --dir DIR で日次スナップショットを取得し、設定に githubDir を指定してください。",
            "geo-dashboard sync --repo owner/repo --dir DIR로 일별 스냅샷을 수집하고 설정에 githubDir을 지정하세요."
          )
        )
      ));
    } else {
      const capDate = formatIsoDate(gh.capturedAt);
      const createdDate = formatIsoDate(gh.createdAt);
      const ghDaysMap = new Map();
      const ghDays = Array.isArray(gh.days) ? gh.days : [];
      for (let i = 0; i < ghDays.length; i++) {
        const d = ghDays[i];
        if (d && d.date) ghDaysMap.set(String(d.date), d);
      }

      let peakViewUniques = null;
      let peakCloneUniques = null;
      for (let i = 0; i < series.length; i++) {
        const d = ghDaysMap.get(String(series[i].date || ""));
        if (!d) continue;
        if (isNum(d.viewUniques) && (peakViewUniques === null || d.viewUniques > peakViewUniques)) {
          peakViewUniques = d.viewUniques;
        }
        if (isNum(d.cloneUniques) && (peakCloneUniques === null || d.cloneUniques > peakCloneUniques)) {
          peakCloneUniques = d.cloneUniques;
        }
      }

      const lifetimeCards = [
        kpi(
          t("Stars (Lifetime)", "累计 Stars", "累計 Stars", "累計 Stars", "누적 Stars"),
          `<span class="mono ov-tabnum">${esc(fmt(gh.stars))}</span>`,
          `<div class="ov-kpi-sub">${formatNetChange(getMetric(period, "stars"), winDays)}</div>`
        ),
        kpi(
          t("Forks (Lifetime)", "累计 Forks", "累計 Forks", "累計 Forks", "누적 Forks"),
          `<span class="mono ov-tabnum">${esc(fmt(gh.forks))}</span>`,
          `<div class="ov-kpi-sub">${formatNetChange(getMetric(period, "forks"), winDays)}</div>`
        ),
        kpi(
          t("Release Downloads (Lifetime)", "累计发布下载", "累計發佈下載", "累計リリースDL", "누적 릴리스 다운로드"),
          `<span class="mono ov-tabnum">${esc(fmt(gh.downloads))}</span>`,
          `<div class="ov-kpi-sub">${formatNetChange(getMetric(period, "downloads"), winDays)}</div>`
        ),
        kpi(
          t("Open Issues (Current)", "当前开放 Issues", "目前開放 Issues", "現在のオープン Issues", "현재 오픈 Issues"),
          `<span class="mono ov-tabnum">${esc(fmt(gh.issues))}</span>`,
          `<div class="ov-kpi-sub"><span class="muted mono">${esc(createdDate ? t(`Repo created ${createdDate}`, `创建于 ${createdDate}`, `建立於 ${createdDate}`, `作成日 ${createdDate}`, `생성일 ${createdDate}`) : "")}</span></div>`
        )
      ].join("");

      const trafficCards = [
        renderPeriodKpiCard("views", period, winDays, { additive: true }),
        renderPeriodKpiCard("clones", period, winDays, { additive: true }),
        kpi(
          t("Peak Daily Unique Viewers", "单日独立访客峰值", "單日獨立訪客峰值", "日次ユニーク閲覧ピーク", "일별 순 방문자 최고치"),
          `<span class="mono ov-tabnum">${esc(fmt(peakViewUniques))}</span>`,
          `<div class="ov-kpi-sub"><span class="muted">${esc(t("Daily uniques are never summed", "单日去重数不可直接相加", "單日去重數不可直接相加", "日次ユニーク値は合算不可", "일별 순 방문자는 합산하지 않음"))}</span></div>`
        ),
        kpi(
          t("Peak Daily Unique Cloners", "单日独立克隆者峰值", "單日獨立複製者峰值", "日次ユニーククローンピーク", "일별 순 클로너 최고치"),
          `<span class="mono ov-tabnum">${esc(fmt(peakCloneUniques))}</span>`,
          `<div class="ov-kpi-sub"><span class="muted">${esc(t("Max observed day in window", "当前窗口观测单日最高", "目前視窗觀測單日最高", "期間内観測日の最大値", "기간 내 관측일 최대치"))}</span></div>`
        )
      ].join("");

      const snapshots = Array.isArray(gh.snapshots) ? gh.snapshots : [];
      const snapNote = snapshots.length > 0 && snapshots[0] && snapshots[snapshots.length - 1]
        ? t(
            `${snapshots.length} snapshots (${snapshots[0].date} – ${snapshots[snapshots.length - 1].date})`,
            `${snapshots.length} 份快照（${snapshots[0].date} – ${snapshots[snapshots.length - 1].date}）`,
            `${snapshots.length} 份快照（${snapshots[0].date} – ${snapshots[snapshots.length - 1].date}）`,
            `スナップショット ${snapshots.length}件 (${snapshots[0].date} – ${snapshots[snapshots.length - 1].date})`,
            `스냅샷 ${snapshots.length}건 (${snapshots[0].date} – ${snapshots[snapshots.length - 1].date})`
          )
        : "";

      const summaryMeta = [
        gh.repo,
        capDate ? t(`Captured ${capDate}`, `采集于 ${capDate}`, `採集於 ${capDate}`, `取得 ${capDate}`, `수집 ${capDate}`) : "",
        snapNote
      ].filter(Boolean).join(" · ");

      sections.push(panel(
        t("GitHub Summary", "GitHub 概览", "GitHub 概覽", "GitHub サマリー", "GitHub 요약"),
        `<div class="stack">
          <div>
            <div class="ov-sec-head">
              <h3 class="ov-sec-title">${esc(t("Lifetime Repository Totals", "仓库累计总量", "儲存庫累計總量", "リポジトリ累計値", "저장소 누적 총계"))}</h3>
              <span class="ov-sec-meta">${esc(t("Snapshot boundary net deltas shown below each counter", "各项下方展示周期快照边界净变化", "各項下方顯示週期快照邊界淨變化", "各指標の下に期間スナップショット純増を表示", "각 지표 아래에 기간 스냅샷 순증 표시"))}</span>
            </div>
            <div class="grid-4">${lifetimeCards}</div>
          </div>
          <div>
            <div class="ov-sec-head">
              <h3 class="ov-sec-title">${esc(t(`Rolling ${winDays}-Day Traffic`, `近 ${winDays} 天滚动流量`, `近 ${winDays} 天滾動流量`, `直近${winDays}日間のトラフィック`, `최근 ${winDays}일 트래픽`))}</h3>
              <span class="ov-sec-meta mono">${esc(periodRangeText(period))}</span>
            </div>
            <div class="grid-4">${trafficCards}</div>
          </div>
        </div>`,
        summaryMeta
      ));

      const viewsObs = seriesObserved(series, "views");
      const clonesObs = seriesObserved(series, "clones");
      const viewsChartPanel = panel(
        metricName("views"),
        viewsObs.length > 0
          ? chart(series, "views", metricName("views"))
          : empty(
              t("No daily views in window", "当前窗口无日度访问记录", "目前視窗無日度造訪記錄", "期間内の日次閲覧なし", "기간 내 일별 조회 없음"),
              t("Sync GitHub traffic snapshots to populate daily views.", "同步 GitHub 流量快照后显示日度访问曲线。", "同步 GitHub 流量快照後顯示日度造訪曲線。", "GitHub スナップショット同期後に表示されます。", "GitHub 스냅샷을 동기화하면 일별 조회가 표시됩니다.")
            ),
        covText(viewsObs.length, winDays)
      );
      const clonesChartPanel = panel(
        metricName("clones"),
        clonesObs.length > 0
          ? chart(series, "clones", metricName("clones"))
          : empty(
              t("No daily clones in window", "当前窗口无日度克隆记录", "目前視窗無日度複製記錄", "期間内の日次クローンなし", "기간 내 일별 클론 없음"),
              t("Sync GitHub traffic snapshots to populate daily clones.", "同步 GitHub 流量快照后显示日度克隆曲线。", "同步 GitHub 流量快照後顯示日度複製曲線。", "GitHub スナップショット同期後に表示されます。", "GitHub 스냅샷을 동기화하면 일별 클론이 표시됩니다.")
            ),
        covText(clonesObs.length, winDays)
      );
      sections.push(`<div class="grid-2">${viewsChartPanel}${clonesChartPanel}</div>`);

      const dailyRows = series.slice().reverse().map((row) => {
        const dStr = String(row.date || "");
        const ghRow = ghDaysMap.get(dStr) || null;
        const v = isNum(row.views) ? row.views : (ghRow && isNum(ghRow.views) ? ghRow.views : null);
        const vu = ghRow && isNum(ghRow.viewUniques) ? ghRow.viewUniques : null;
        const c = isNum(row.clones) ? row.clones : (ghRow && isNum(ghRow.clones) ? ghRow.clones : null);
        const cu = ghRow && isNum(ghRow.cloneUniques) ? ghRow.cloneUniques : null;
        return [
          `<span class="mono">${esc(dStr)}</span>`,
          `<span class="mono ov-tabnum">${esc(fmt(v))}</span>`,
          `<span class="mono ov-tabnum">${esc(fmt(vu))}</span>`,
          `<span class="mono ov-tabnum">${esc(fmt(c))}</span>`,
          `<span class="mono ov-tabnum">${esc(fmt(cu))}</span>`
        ];
      });

      sections.push(panel(
        t("Daily GitHub Traffic", "GitHub 每日流量明细", "GitHub 每日流量明細", "GitHub 日次トラフィック明細", "GitHub 일별 트래픽 내역"),
        dailyRows.length > 0
          ? table(
              [
                t("Date (UTC)", "日期 (UTC)", "日期 (UTC)", "日付 (UTC)", "날짜 (UTC)"),
                t("Views", "访问量", "造訪量", "閲覧数", "조회수"),
                t("Unique Viewers", "独立访客", "獨立訪客", "ユニーク閲覧", "순 방문자"),
                t("Clones", "克隆数", "複製數", "クローン数", "클론수"),
                t("Unique Cloners", "独立克隆者", "獨立複製者", "ユニーククローン", "순 클로너")
              ],
              dailyRows,
              t("Daily GitHub views and clones (em dash indicates unobserved UTC day)", "GitHub 每日访问与克隆（破折号表示该 UTC 日未观测）", "GitHub 每日造訪與複製（破折號表示該 UTC 日未觀測）", "GitHub 日次閲覧・クローン（ダッシュは未観測日）", "GitHub 일별 조회 및 클론 (대시는 미관측일)")
            )
          : empty(
              t("No daily rows in window", "当前窗口无日度记录", "目前視窗無日度記錄", "期間内の日次行がありません", "기간 내 일별 행이 없습니다"),
              t("Run geo-dashboard sync regularly to build daily traffic history.", "定期运行 geo-dashboard sync 以累积每日流量历史。", "定期執行 geo-dashboard sync 以累積每日流量歷史。", "日次履歴を蓄積するには geo-dashboard sync を定期実行してください。", "일별 이력을 쌓으려면 geo-dashboard sync를 정기적으로 실행하세요.")
            ),
        periodRangeText(period)
      ));

      const fourteenDayMeta = t(
        "GitHub latest 14-day total",
        "GitHub 最新 14 天汇总",
        "GitHub 最新 14 天彙總",
        "GitHub 直近14日間合計",
        "GitHub 최근 14일 합계"
      );

      sections.push(`<div class="grid-2">
        ${panel(
          t("Top Referrers", "主要来源", "主要來源", "上位リファラー", "상위 유입 경로"),
          renderRankedBars(gh.referrers, {
            nameKey: "name",
            countKey: "count",
            uniquesKey: "uniques",
            fillClass: "ov-bar-fill-teal",
            isMonoName: false,
            emptyTitle: t("No referrer data", "暂无来源数据", "暫無來源資料", "リファラーデータなし", "유입 경로 데이터 없음"),
            emptyDetail: t("GitHub returns top referring domains over the latest 14 days when traffic is present.", "有访问流量时，GitHub 会返回最近 14 天的主要来源域名。", "有造訪流量時，GitHub 會回傳最近 14 天的主要來源網域。", "トラフィックがある場合、GitHub の直近14日間の参照元が表示されます。", "트래픽이 있으면 GitHub 최근 14일 상위 유입 도메인이 표시됩니다.")
          }),
          fourteenDayMeta
        )}
        ${panel(
          t("Top Paths", "热门页面路径", "熱門頁面路徑", "上位パス", "상위 경로"),
          renderRankedBars(gh.paths, {
            nameKey: "name",
            countKey: "count",
            uniquesKey: "uniques",
            fillClass: "ov-bar-fill-blue",
            isMonoName: true,
            emptyTitle: t("No popular paths", "暂无热门路径", "暫無熱門路徑", "上位パスデータなし", "상위 경로 데이터 없음"),
            emptyDetail: t("GitHub returns top repository paths over the latest 14 days when traffic is present.", "有访问流量时，GitHub 会返回最近 14 天的热门仓库路径。", "有造訪流量時，GitHub 會回傳最近 14 天的熱門儲存庫路徑。", "トラフィックがある場合、GitHub の直近14日間の上位パスが表示されます。", "트래픽이 있으면 GitHub 최근 14일 상위 저장소 경로가 표시됩니다.")
          }),
          fourteenDayMeta
        )}
      </div>`);

      const releases = Array.isArray(gh.releases)
        ? gh.releases.filter((r) => r && isNum(r.downloads)).slice().sort((a, b) => b.downloads - a.downloads)
        : [];
      const totalRelDl = isNum(gh.downloads) && gh.downloads > 0 ? gh.downloads : 0;

      const releaseBody = releases.length > 0
        ? table(
            [
              t("Release Tag", "发布标签", "發佈標籤", "リリースタグ", "릴리스 태그"),
              t("Lifetime Downloads", "累计下载量", "累計下載量", "累計ダウンロード数", "누적 다운로드"),
              t("Share", "占比", "佔比", "構成比", "비중")
            ],
            releases.map((rel) => {
              const share = totalRelDl > 0 ? rel.downloads / totalRelDl : null;
              const barPct = share !== null ? Math.max(0, Math.min(100, share * 100)) : 0;
              return [
                `<span class="mono">${esc(String(rel.tag || ""))}</span>`,
                `<span class="mono ov-tabnum">${esc(fmt(rel.downloads))}</span>`,
                `<div style="display:flex;align-items:center;gap:8px;min-width:110px">
                  <div class="bar-track" style="flex:1" aria-hidden="true"><div class="bar-fill ov-bar-fill-ink" style="width:${barPct.toFixed(1)}%"></div></div>
                  <span class="mono ov-tabnum" style="min-width:44px;text-align:right">${esc(pct(share))}</span>
                </div>`
              ];
            }),
            t("Lifetime asset downloads by GitHub release tag", "按 GitHub 发布标签统计的累计资产下载量", "按 GitHub 發佈標籤統計的累計資產下載量", "GitHub リリースタグ別の累計アセットダウンロード数", "GitHub 릴리스 태그별 누적 에셋 다운로드")
          )
        : empty(
            t("No GitHub releases", "暂无 GitHub 发布版本", "暫無 GitHub 發佈版本", "GitHub リリースがありません", "GitHub 릴리스가 없습니다"),
            t("Published GitHub release assets and their lifetime download totals appear here.", "已发布的 GitHub Release 资产及其累计下载量会显示于此。", "已發佈的 GitHub Release 資產及其累計下載量會顯示於此。", "公開された GitHub リリースの累計ダウンロード数がここに表示されます。", "게시된 GitHub 릴리스 에셋과 누적 다운로드 수가 여기에 표시됩니다.")
          );

      sections.push(panel(
        t("Releases", "版本发布下载", "版本發佈下載", "リリース", "릴리스"),
        releaseBody,
        t("Lifetime downloads per release", "各版本累计下载量", "各版本累計下載量", "リリース別累計DL", "릴리스별 누적 다운로드")
      ));
    }

    const observedAnalytics = ANALYTICS_KEYS.filter((k) => hasAnySeriesData(project, k));
    if (observedAnalytics.length === 0) {
      sections.push(panel(
        t("Organic, AI Referral & Conversion Analytics", "自然搜索、AI 引流与转化分析", "自然搜尋、AI 引流與轉換分析", "オーガニック・AI流入・コンバージョン", "오가닉·AI 유입 및 전환 분석"),
        empty(
          t("No optional analytics CSV configured", "未配置可选网站分析 CSV", "未設定可選網站分析 CSV", "オプション分析 CSV が未設定です", "선택 분석 CSV가 설정되지 않았습니다"),
          t(
            "GEO Evidence collects no default tracking. To view site traffic, AI referrals, search impressions/clicks, or signups/paid conversions, provide a daily UTF-8 CSV with columns: date,pageviews,sessions,aiReferrals,impressions,clicks,signups,paid (blank = unknown).",
            "GEO Evidence 默认不嵌入任何追踪代码。如需查看站点流量、AI 引流、搜索展示/点击或注册/付费转化，请在配置中提供每日 UTF-8 CSV（列：date,pageviews,sessions,aiReferrals,impressions,clicks,signups,paid，留空表示未知）。",
            "GEO Evidence 預設不嵌入任何追蹤程式碼。如需檢視站點流量、AI 引流、搜尋曝光/點擊或註冊/付費轉換，請在設定中提供每日 UTF-8 CSV（欄：date,pageviews,sessions,aiReferrals,impressions,clicks,signups,paid，留空表示未知）。",
            "GEO Evidence はデフォルトでトラッキングを行いません。サイト閲覧・AI流入・検索表示/クリック・登録/課金を見るには、日次 CSV（date,pageviews,sessions,aiReferrals,impressions,clicks,signups,paid、空欄=不明）を設定してください。",
            "GEO Evidence는 기본 추적을 수행하지 않습니다. 사이트 트래픽, AI 유입, 검색 노출/클릭, 가입/유료 전환을 보려면 일별 UTF-8 CSV(date,pageviews,sessions,aiReferrals,impressions,clicks,signups,paid, 빈값=미상)를 연결하세요."
          )
        ),
        t("Optional · No default tracking", "可选 · 无默认追踪", "可選 · 無預設追蹤", "任意 · デフォルト追跡なし", "선택 · 기본 추적 없음")
      ));
    } else {
      const kpiCards = observedAnalytics.map((k) => renderPeriodKpiCard(k, period, winDays, { additive: true }));

      const clicksM = getMetric(period, "clicks");
      const impM = getMetric(period, "impressions");
      if (isNum(clicksM.value) && isNum(impM.value) && impM.value > 0) {
        const ctr = clicksM.value / impM.value;
        kpiCards.push(kpi(
          t("Search CTR", "搜索点击率 (CTR)", "搜尋點擊率 (CTR)", "検索クリック率 (CTR)", "검색 클릭률 (CTR)"),
          `<span class="mono ov-tabnum">${esc(pct(ctr))}</span>`,
          `<div class="ov-kpi-sub"><span class="muted mono">${esc(`${fmt(clicksM.value)} / ${fmt(impM.value)}`)}</span></div>`
        ));
      }

      const aiM = getMetric(period, "aiReferrals");
      const sessM = getMetric(period, "sessions");
      if (isNum(aiM.value) && isNum(sessM.value) && sessM.value > 0) {
        const share = aiM.value / sessM.value;
        kpiCards.push(kpi(
          t("AI Referral Share", "AI 引流占比", "AI 引流佔比", "AI 流入比率", "AI 유입 비중"),
          `<span class="mono ov-tabnum">${esc(pct(share))}</span>`,
          `<div class="ov-kpi-sub"><span class="muted mono">${esc(`${fmt(aiM.value)} / ${fmt(sessM.value)}`)}</span></div>`
        ));
      }

      const gridCls = kpiCards.length <= 2 ? "grid-2" : kpiCards.length === 3 ? "grid-3" : "grid-4";

      const chartCards = observedAnalytics.map((k) => {
        const obs = seriesObserved(series, k);
        return panel(
          metricName(k),
          obs.length > 0
            ? chart(series, k, metricName(k))
            : empty(
                t(`No ${metricName(k)} in window`, `当前窗口无${metricName(k)}`, `目前視窗無${metricName(k)}`, `期間内に${metricName(k)}なし`, `기간 내 ${metricName(k)} 없음`),
                t("All days in this window are blank (unknown).", "当前窗口内各日均为空白（未知）。", "目前視窗內各日均為空白（未知）。", "この期間の値はすべて空欄（不明）です。", "이 기간의 모든 날짜가 빈값(미상)입니다.")
              ),
          covText(obs.length, winDays)
        );
      });

      const tableHeaders = [t("Date (UTC)", "日期 (UTC)", "日期 (UTC)", "日付 (UTC)", "날짜 (UTC)")].concat(
        observedAnalytics.map((k) => metricName(k))
      );
      const tableRows = series.slice().reverse().map((row) => {
        const cells = [`<span class="mono">${esc(String(row.date || ""))}</span>`];
        for (let i = 0; i < observedAnalytics.length; i++) {
          const v = row[observedAnalytics[i]];
          cells.push(`<span class="mono ov-tabnum">${esc(fmt(isNum(v) ? v : null))}</span>`);
        }
        return cells;
      });

      sections.push(panel(
        t("Organic, AI Referral & Conversion Analytics", "自然搜索、AI 引流与转化分析", "自然搜尋、AI 引流與轉換分析", "オーガニック・AI流入・コンバージョン", "오가닉·AI 유입 및 전환 분석"),
        `<div class="stack">
          <div class="${gridCls}">${kpiCards.join("")}</div>
          <div class="grid-2">${chartCards.join("")}</div>
          ${tableRows.length > 0
            ? table(
                tableHeaders,
                tableRows,
                t("Daily optional analytics metrics (em dash = blank/unknown)", "可选网站分析日度明细（破折号表示空白/未知）", "可選網站分析日度明細（破折號表示空白/未知）", "日次オプション分析明細（ダッシュは空欄/不明）", "일별 선택 분석 내역 (대시는 빈값/미상)")
              )
            : ""}
        </div>`,
        periodRangeText(period)
      ));
    }

    return `${styleTag()}<div class="ov-wrap">${sections.join("")}</div>`;
  }

  function renderActivity(project, days) {
    const winDays = normWindow(days);
    const period = getPeriod(project, winDays);
    const series = (period && Array.isArray(period.series)) ? period.series : [];
    const activeMetric = getMetric(period, "active");
    const retention = getRetention(period);
    const anyActivity = hasAnySeriesData(project, "active") || WINDOW_KEYS.some((wk) => {
      const p = getPeriod(project, Number(wk));
      if (!p) return false;
      const m = getMetric(p, "active");
      return m.previousDays > 0 || m.previous !== null || getRetention(p) !== null;
    });

    const methodologyNotice = `<div class="ov-notice-card">
      <div class="ov-notice-title">${esc(t(
        "Pseudonymized Core Usage · Never Inferred from Downloads",
        "去标识核心使用度量 · 绝不从下载量推算",
        "去識別核心使用度量 · 絕不從下載量推算",
        "仮名化コア利用計測 · ダウンロード数からの推定なし",
        "가명화 핵심 사용 측정 · 다운로드 수로 추정하지 않음"
      ))}</div>
      <div>${esc(t(
        "Active usage counts deduplicated pseudonyms with eligible core usage per UTC period. Multi-day totals (7d WAU, 28d, 30d) are deduplicated across the window and cannot be summed from daily counts. Period retention compares deduplicated pseudonyms across consecutive complete windows without exporting identifiers. GitHub stars, clones, and release downloads remain strictly separate on the Traffic page.",
        "活跃用户按 UTC 周期统计去重后的有效核心使用标识。多日活跃（7 天 WAU、28 天、30 天）在周期内整体去重，不能由日活相加得出。周期留存基于连续完整窗口的去重标识交集计算，绝不导出原始标识。GitHub Stars、克隆与发布下载量严格保留在流量页，绝不据此推算活跃度。",
        "活躍用戶按 UTC 週期統計去重後的有效核心使用識別。多日活躍（7 天 WAU、28 天、30 天）在週期內整體去重，不能由日活相加得出。週期留存基於連續完整視窗的去重識別交集計算，絕不匯出原始識別。GitHub Stars、複製與發佈下載量嚴格保留在流量頁，絕不據此推算活躍度。",
        "アクティブ数は UTC 期間ごとに有効なコア利用の仮名 ID を重複除外して集計します。7日 WAU・28日・30日の値は日次値の合算ではありません。期間継続率は連続する完全観測期間の仮名 ID 一致で算出し、識別子は出力しません。GitHub のスターやダウンロード数から利用を推定しません。",
        "활성 사용자는 UTC 기간별 적격 핵심 사용 가명을 중복 제거해 집계합니다. 다일 합계(7일 WAU, 28일, 30일)는 일별 수치를 합산할 수 없습니다. 기간 유지율은 연속된 완전 관측 기간의 가명 교집합으로 계산하며 식별자를 내보내지 않습니다. GitHub 스타·클론·다운로드 수로 활성도를 추정하지 않습니다."
      ))}</div>
    </div>`;

    if (!anyActivity) {
      const setupGuide = `<div class="ov-notice-card">
        <div class="ov-notice-title">${esc(t(
          "How to enable honest active-usage reporting",
          "如何启用可信的活跃度统计",
          "如何啟用可信的活躍度統計",
          "正確なアクティブ計測を有効にするには",
          "신뢰할 수 있는 활성 사용량 집계 설정 방법"
        ))}</div>
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:4px">
          <div>${esc(t(
            "1. Provide an optional UTF-8 CSV via project.activity with header:",
            "1. 在配置的 project.activity 指定可选 UTF-8 CSV，表头为：",
            "1. 在設定的 project.activity 指定可選 UTF-8 CSV，表頭為：",
            "1. 設定の project.activity に次のヘッダーを持つ UTF-8 CSV を指定します：",
            "1. 설정의 project.activity에 다음 헤더의 UTF-8 CSV를 연결하세요:"
          ))} <code class="ov-code-line mono">date,activeId</code></div>
          <div>${esc(t(
            "2. Emit one row per pseudonym per UTC day with eligible successful core usage. Pseudonyms are deduplicated at build time and never written to the dashboard HTML or JSON.",
            "2. 每个匿名标识在同一 UTC 日内记录一条有效成功核心使用记录。构建时仅保留去重计数，绝不将原始标识写入 HTML 或 JSON。",
            "2. 每個匿名識別在同一 UTC 日內記錄一筆有效成功核心使用記錄。建置時僅保留去重計數，絕不將原始識別寫入 HTML 或 JSON。",
            "2. 1 UTC 日あたり1仮名 ID の有効なコア利用を記録します。仮名 ID はビルド時に重複除外され、出力 HTML/JSON には一切含まれません。",
            "2. UTC 하루당 적격 핵심 사용이 있는 가명별로 한 행을 기록합니다. 가명은 빌드 시 중복 제거되며 출력 HTML/JSON에 포함되지 않습니다."
          ))}</div>
          <div>${esc(t(
            "3. Record an observed zero-usage UTC day with an empty activeId (e.g. 2026-12-10,). Omitted dates remain unknown (null), preventing silent zero-filling.",
            "3. 若某 UTC 日已观测但活跃为 0，写入空的 activeId（例如 2026-12-10,）。未出现的日期保持未知（null），避免把缺失误作 0。",
            "3. 若某 UTC 日已觀測但活躍為 0，寫入空的 activeId（例如 2026-12-10,）。未出現的日期維持未知（null），避免把缺失誤作 0。",
            "3. 利用 0 件を観測した UTC 日は空の activeId（例: 2026-12-10,）で記録します。未記載の日付は欠測（null）として扱われます。",
            "3. 사용이 0건으로 관측된 UTC 날짜는 빈 activeId(예: 2026-12-10,)로 기록하세요. 누락된 날짜는 미관측(null)으로 유지됩니다."
          ))}</div>
        </div>
      </div>`;

      return `${styleTag()}<div class="ov-wrap">
        ${panel(
          t("Core Activity & WAU", "核心活跃度与 WAU", "核心活躍度與 WAU", "コアアクティビティ・WAU", "핵심 활성도 및 WAU"),
          empty(
            t("No activity log configured", "尚未配置活跃度日志", "尚未設定活躍度日誌", "アクティビティログが未設定です", "활성 로그가 설정되지 않았습니다"),
            t(
              "No pseudonymized core-usage CSV is attached to this project. Activity is intentionally left blank rather than guessed from GitHub downloads.",
              "该项目尚未关联去标识核心使用 CSV。活跃度保持空白，绝不根据 GitHub 下载量臆测。",
              "該專案尚未關聯去識別核心使用 CSV。活躍度維持空白，絕不根據 GitHub 下載量臆測。",
              "このプロジェクトにはコア利用 CSV が設定されていません。ダウンロード数から推測せず空欄のまま表示します。",
              "이 프로젝트에는 핵심 사용 CSV가 연결되지 않았습니다. GitHub 다운로드 수로 추정하지 않고 비워 둡니다."
            )
          ),
          periodRangeText(period) || windowLabel(winDays)
        )}
        ${setupGuide}
        ${methodologyNotice}
      </div>`;
    }

    const obsDays = [];
    let zeroDays = 0;
    const missingDates = [];
    for (let i = 0; i < series.length; i++) {
      const row = series[i];
      const dStr = String((row && row.date) || "");
      if (row && isNum(row.active)) {
        obsDays.push({ date: dStr, value: row.active });
        if (row.active === 0) zeroDays += 1;
      } else if (dStr) {
        missingDates.push(dStr);
      }
    }

    const latestObs = obsDays.length > 0 ? obsDays[obsDays.length - 1] : null;
    let peakObs = null;
    let obsSum = 0;
    for (let i = 0; i < obsDays.length; i++) {
      obsSum += obsDays[i].value;
      if (!peakObs || obsDays[i].value > peakObs.value) peakObs = obsDays[i];
    }
    const avgObs = obsDays.length > 0 ? obsSum / obsDays.length : null;

    const primaryCard = renderPeriodKpiCard("active", period, winDays, {
      additive: false,
      label: activeWindowTitle(winDays)
    });

    const latestDauCard = kpi(
      t("Latest Observed Day (DAU)", "最新观测日活 (DAU)", "最新觀測日活 (DAU)", "最新観測日次 (DAU)", "최신 관측 일일 활성 (DAU)"),
      `<span class="mono ov-tabnum">${esc(latestObs ? fmt(latestObs.value) : "—")}</span>`,
      `<div class="ov-kpi-sub"><span class="muted mono">${esc(latestObs ? latestObs.date : t("No observed day in window", "当前窗口无观测日", "目前視窗無觀測日", "期間内観測なし", "기간 내 관측 없음"))}</span></div>`
    );

    const avgPeakCard = kpi(
      t("Observed Daily Avg / Peak", "观测日均值 / 峰值", "觀測日均值 / 峰值", "観測日平均 / ピーク", "관측 일평균 / 최고"),
      `<span class="mono ov-tabnum">${esc(avgObs !== null ? `${avgObs.toFixed(1)} / ${fmt(peakObs.value)}` : "—")}</span>`,
      `<div class="ov-kpi-sub"><span class="muted">${esc(obsDays.length > 0
        ? t(`Across ${obsDays.length} observed days`, `基于 ${obsDays.length} 个已观测日`, `基於 ${obsDays.length} 個已觀測日`, `観測${obsDays.length}日ベース`, `관측 ${obsDays.length}일 기준`)
        : t("No observed days", "无已观测日", "無已觀測日", "観測日なし", "관측일 없음"))}</span></div>`
    );

    const coverageCard = kpi(
      t("Observation Coverage", "观测覆盖度", "觀測覆蓋度", "観測カバレッジ", "관측 커버리지"),
      `<span class="mono ov-tabnum">${esc(`${activeMetric.days}/${winDays}`)}</span>`,
      `<div class="ov-kpi-sub">
        ${coverageBadge(activeMetric.days, winDays)}
        <span class="muted">${esc(t(
          `${zeroDays} zero · ${missingDates.length} missing`,
          `${zeroDays} 零日 · ${missingDates.length} 缺失`,
          `${zeroDays} 零日 · ${missingDates.length} 缺失`,
          `0件 ${zeroDays}日 · 欠測 ${missingDates.length}日`,
          `0건 ${zeroDays}일 · 누락 ${missingDates.length}일`
        ))}</span>
      </div>`
    );

    const incompleteCurrent = activeMetric.days < winDays;
    const incompletePrior = activeMetric.previousDays < winDays;

    const retentionRateCard = (() => {
      const label = retentionWindowTitle(winDays);
      if (retention !== null) {
        const fracText = `${fmt(retention.retained)}/${fmt(retention.previousActive)}`;
        if (retention.rate !== null) {
          return kpi(
            label,
            `<span class="mono ov-tabnum">${esc(pct(retention.rate))}</span>`,
            `<div class="ov-kpi-sub"><span class="mono ov-tabnum">${esc(fracText)}</span> <span class="muted">${esc(t(
              "retained / prior active",
              "留存 / 上期活跃",
              "留存 / 上期活躍",
              "継続 / 前期アクティブ",
              "유지 / 직전 활성"
            ))}</span></div>`
          );
        }
        return kpi(
          label,
          `<span class="mono muted">—</span>`,
          `<div class="ov-kpi-sub"><span class="mono ov-tabnum">${esc(fracText)}</span> <span class="muted">${esc(t(
            "Prior active is 0 (rate undefined)",
            "上期活跃为 0（留存率无定义）",
            "上期活躍為 0（留存率無定義）",
            "前期アクティブ 0（継続率未定義）",
            "직전 활성 0 (유지율 미정의)"
          ))}</span></div>`
        );
      }
      return kpi(
        label,
        `<span class="mono muted">—</span>`,
        `<div class="ov-kpi-sub">${retentionIncompleteSub(activeMetric, winDays)}</div>`
      );
    })();

    const retentionUnavailableText = t(
      "Retention unavailable",
      "留存数据不可用",
      "留存資料不可用",
      "継続データなし",
      "유지율 데이터 없음"
    );

    const retainedCountCard = kpi(
      t("Retained (Both Windows)", "留存活跃（两期均活跃）", "留存活躍（兩期均活躍）", "継続アクティブ（両期間）", "유지 활성 (양 기간)"),
      retention !== null
        ? `<span class="mono ov-tabnum">${esc(fmt(retention.retained))}</span>`
        : `<span class="mono muted">—</span>`,
      `<div class="ov-kpi-sub"><span class="muted">${esc(retention !== null
        ? t("Active in prior & current windows", "上期与本期均有有效使用", "上期與本期均有有效使用", "前期・今期ともにアクティブ", "직전·현재 기간 모두 활성")
        : (incompleteCurrent || incompletePrior
            ? t("Both windows must be complete", "需两期观测均完整", "需兩期觀測均完整", "両期間の完全観測が必要", "양 기간 모두 완전 관측 필요")
            : retentionUnavailableText))}</span></div>`
    );

    const currentOnlyCard = kpi(
      t("Current-Only (Not Necessarily New)", "仅本期活跃（未必为新增）", "僅本期活躍（未必為新增）", "今期のみ（新規とは限らない）", "현재 기간만 활성 (신규 아닐 수 있음)"),
      retention !== null
        ? `<span class="mono ov-tabnum">${esc(fmt(retention.currentOnly))}</span>`
        : `<span class="mono muted">—</span>`,
      retention !== null
        ? (retention.currentActive > 0
            ? `<div class="ov-kpi-sub"><span class="mono ov-tabnum">${esc(`${fmt(retention.currentOnly)}/${fmt(retention.currentActive)}`)}</span> <span class="muted">${esc(t(
                "of current active",
                "占本期活跃",
                "佔本期活躍",
                "今期アクティブ比",
                "현재 활성 중"
              ))}</span></div>`
            : `<div class="ov-kpi-sub"><span class="muted">${esc(t(
                "0 active in current window",
                "本期活跃为 0",
                "本期活躍為 0",
                "今期アクティブ 0",
                "현재 기간 활성 0"
              ))}</span></div>`)
        : `<div class="ov-kpi-sub"><span class="muted">${esc(incompleteCurrent || incompletePrior
            ? t(
                "Withheld on partial coverage",
                "覆盖不完整时暂不输出",
                "覆蓋不完整時暫不輸出",
                "不完全カバレッジのため保留",
                "부분 커버리지로 보류"
              )
            : retentionUnavailableText)}</span></div>`
    );

    const priorOnlyCard = kpi(
      t("Prior-Only (Not in Current)", "仅上期活跃（本期未出现）", "僅上期活躍（本期未出現）", "前期のみ（今期未観測）", "직전 기간만 활성 (현재 미관측)"),
      retention !== null
        ? `<span class="mono ov-tabnum">${esc(fmt(retention.priorOnly))}</span>`
        : `<span class="mono muted">—</span>`,
      retention !== null
        ? (retention.previousActive > 0
            ? `<div class="ov-kpi-sub"><span class="mono ov-tabnum">${esc(`${fmt(retention.priorOnly)}/${fmt(retention.previousActive)}`)}</span> <span class="muted">${esc(t(
                "of prior active",
                "占上期活跃",
                "佔上期活躍",
                "前期アクティブ比",
                "직전 활성 중"
              ))}</span></div>`
            : `<div class="ov-kpi-sub"><span class="muted">${esc(t(
                "0 active in prior window",
                "上期活跃为 0",
                "上期活躍為 0",
                "前期アクティブ 0",
                "직전 기간 활성 0"
              ))}</span></div>`)
        : `<div class="ov-kpi-sub"><span class="muted">${esc(incompleteCurrent || incompletePrior
            ? t(
                "Withheld on partial coverage",
                "覆盖不完整时暂不输出",
                "覆蓋不完整時暫不輸出",
                "不完全カバレッジのため保留",
                "부분 커버리지로 보류"
              )
            : retentionUnavailableText)}</span></div>`
    );

    const retentionSummaryNote = retention !== null
      ? `<div class="ov-ret-summary mono">${esc(t(
          `Current active ${fmt(retention.currentActive)} = ${fmt(retention.retained)} retained + ${fmt(retention.currentOnly)} current-only · Prior active ${fmt(retention.previousActive)} = ${fmt(retention.retained)} retained + ${fmt(retention.priorOnly)} prior-only`,
          `本期活跃 ${fmt(retention.currentActive)} = ${fmt(retention.retained)} 留存 + ${fmt(retention.currentOnly)} 仅本期 · 上期活跃 ${fmt(retention.previousActive)} = ${fmt(retention.retained)} 留存 + ${fmt(retention.priorOnly)} 仅上期`,
          `本期活躍 ${fmt(retention.currentActive)} = ${fmt(retention.retained)} 留存 + ${fmt(retention.currentOnly)} 僅本期 · 上期活躍 ${fmt(retention.previousActive)} = ${fmt(retention.retained)} 留存 + ${fmt(retention.priorOnly)} 僅上期`,
          `今期アクティブ ${fmt(retention.currentActive)} = 継続 ${fmt(retention.retained)} + 今期のみ ${fmt(retention.currentOnly)} · 前期アクティブ ${fmt(retention.previousActive)} = 継続 ${fmt(retention.retained)} + 前期のみ ${fmt(retention.priorOnly)}`,
          `현재 활성 ${fmt(retention.currentActive)} = 유지 ${fmt(retention.retained)} + 현재만 ${fmt(retention.currentOnly)} · 직전 활성 ${fmt(retention.previousActive)} = 유지 ${fmt(retention.retained)} + 직전만 ${fmt(retention.priorOnly)}`
        ))}</div>`
      : `<div class="ov-ret-summary">${esc(
          incompleteCurrent || incompletePrior
            ? t(
                `Partial coverage: current ${activeMetric.days}/${winDays}d, prior ${activeMetric.previousDays}/${winDays}d. Retention, current-only, and prior-only counts require complete UTC coverage in both windows and are never estimated by summing daily counts.`,
                `数据覆盖不完整：本期 ${activeMetric.days}/${winDays} 天，上期 ${activeMetric.previousDays}/${winDays} 天。留存率、仅本期与仅上期计数均要求两期 UTC 观测完整，绝不通过日活相加估算。`,
                `資料覆蓋不完整：本期 ${activeMetric.days}/${winDays} 天，上期 ${activeMetric.previousDays}/${winDays} 天。留存率、僅本期與僅上期計數均要求兩期 UTC 觀測完整，絕不透過日活相加估算。`,
                `部分観測のため未算出：今期 ${activeMetric.days}/${winDays}日、前期 ${activeMetric.previousDays}/${winDays}日。継続率・今期のみ・前期のみは両期間の完全観測が必要で、日次値の合算による推定は行いません。`,
                `부분 커버리지: 현재 ${activeMetric.days}/${winDays}일, 직전 ${activeMetric.previousDays}/${winDays}일. 유지율·현재만·직전만 수치는 양 기간의 완전한 UTC 관측이 필요하며 일별 수치를 합산해 추정하지 않습니다.`
              )
            : t(
                "Retention breakdown is not present in this snapshot payload.",
                "当前数据快照中未包含留存明细。",
                "目前資料快照中未包含留存明細。",
                "このスナップショットには継続率データが含まれていません。",
                "이 스냅샷 데이터에는 유지율 내역이 포함되어 있지 않습니다."
              )
        )}</div>`;

    const retentionDefsHtml = `<div class="ov-def-box">
      <div class="ov-def-title">${esc(t(
        "Retention & Overlap Definitions",
        "留存与重叠口径定义",
        "留存與重疊口徑定義",
        "継続率・重複の定義",
        "유지율 및 중첩 정의"
      ))}</div>
      <dl class="ov-def-list">
        <div class="ov-def-item">
          <dt>${esc(t(
            "Retention rate (retained / prior active)",
            "留存率（留存数 / 上期活跃）",
            "留存率（留存數 / 上期活躍）",
            "継続率（継続数 / 前期アクティブ）",
            "유지율 (유지 수 / 직전 활성)"
          ))}</dt>
          <dd>${esc(t(
            "Share of distinct pseudonyms active in the prior window who were also active in the current window. Requires complete UTC coverage in both windows; undefined (—) when prior active is 0.",
            "上期活跃的去重标识中，在当前窗口继续活跃的占比。要求当前与上期窗口的 UTC 观测均完整；上期活跃为 0 时留存率无定义（—）。",
            "上期活躍的去重識別中，在目前視窗繼續活躍的佔比。要求目前與上期視窗的 UTC 觀測均完整；上期活躍為 0 時留存率無定義（—）。",
            "前期にアクティブだった重複除外仮名 ID のうち今期もアクティブだった割合。今期・前期ともに全 UTC 日の観測が必要で、前期アクティブが 0 の場合は未定義（—）です。",
            "직전 기간의 중복 제거 활성 가명 중 현재 기간에도 활성인 비율입니다. 양 기간 모두 전체 UTC 일 관측이 필요하며, 직전 활성이 0이면 미정의(—)입니다."
          ))}</dd>
        </div>
        <div class="ov-def-item">
          <dt>${esc(t(
            "Retained",
            "留存活跃",
            "留存活躍",
            "継続アクティブ",
            "유지 활성"
          ))}</dt>
          <dd>${esc(t(
            "Distinct pseudonyms active in both the prior window and the current window. Computed by pseudonym set intersection at build time, never by summing daily counts.",
            "同时在上期与当前窗口内有有效核心使用的去重标识数。构建时按标识集合交集计算，绝不由日活相加得出。",
            "同時在上期與目前視窗內有有效核心使用的去重識別數。建置時按識別集合交集計算，絕不由日活相加得出。",
            "前期と今期の両方で有効なコア利用があった重複除外仮名 ID 数。ビルド時の集合積で算出され、日次値の合算ではありません。",
            "직전 기간과 현재 기간 모두에서 적격 핵심 사용이 있는 중복 제거 가명 수입니다. 빌드 시 집합 교집합으로 계산하며 일별 수치를 합산하지 않습니다."
          ))}</dd>
        </div>
        <div class="ov-def-item">
          <dt>${esc(t(
            "Current-only (not necessarily new)",
            "仅本期活跃（未必为新增）",
            "僅本期活躍（未必為新增）",
            "今期のみ（新規とは限らない）",
            "현재 기간만 활성 (신규 아닐 수 있음)"
          ))}</dt>
          <dd>${esc(t(
            "Distinct pseudonyms active in the current window but not in the immediately preceding window (current active − retained). Not necessarily first-time/new users — they may have been active before the prior window.",
            "仅在当前窗口活跃、未在紧邻上期窗口活跃的去重标识数（当前活跃 − 留存数）。不一定代表首次新增用户，也可能曾在更早周期活跃过。",
            "僅在目前視窗活躍、未在緊鄰上期視窗活躍的去重識別數（目前活躍 − 留存數）。不一定代表首次新增用戶，也可能曾在更早週期活躍過。",
            "今期のみアクティブで直前の前期にはいなかった重複除外仮名 ID 数（今期アクティブ − 継続数）。必ずしも初回新規ユーザーとは限らず、前期より前に利用していた可能性があります。",
            "현재 기간에는 활성이지만 바로 직전 기간에는 없었던 중복 제거 가명 수(현재 활성 − 유지 수)입니다. 반드시 최초 신규 사용자는 아니며, 직전 기간 이전에 활동했을 수 있습니다."
          ))}</dd>
        </div>
        <div class="ov-def-item">
          <dt>${esc(t(
            "Prior-only",
            "仅上期活跃",
            "僅上期活躍",
            "前期のみ",
            "직전 기간만 활성"
          ))}</dt>
          <dd>${esc(t(
            "Distinct pseudonyms active in the prior window but not observed in the current window (prior active − retained).",
            "仅在上期窗口活跃、未在当前窗口出现的去重标识数（上期活跃 − 留存数）。",
            "僅在上期視窗活躍、未在目前視窗出現的去重識別數（上期活躍 − 留存數）。",
            "前期にアクティブだったが今期には観測されなかった重複除外仮名 ID 数（前期アクティブ − 継続数）。",
            "직전 기간에는 활성이었지만 현재 기간에는 관측되지 않은 중복 제거 가명 수(직전 활성 − 유지 수)입니다."
          ))}</dd>
        </div>
      </dl>
    </div>`;

    const retentionPanel = panel(
      t("Period Retention & Activity Overlap", "周期留存与活跃重叠", "週期留存與活躍重疊", "期間継続率・アクティブ重複", "기간 유지율 및 활성 중첩"),
      `<div class="stack">
        <div class="grid-4">
          ${retentionRateCard}
          ${retainedCountCard}
          ${currentOnlyCard}
          ${priorOnlyCard}
        </div>
        ${retentionSummaryNote}
        ${retentionDefsHtml}
      </div>`,
      retentionRangeMeta(period, winDays)
    );

    const chartBody = obsDays.length > 0
      ? `${chart(series, "active", metricName("active"))}
         <div class="muted" style="font-size:12px;margin-top:8px">${esc(t(
           "Line points show daily distinct active users (DAU). Zero points are observed zero days; gaps are unobserved (null) UTC days.",
           "折线各点为每日去重活跃用户数（DAU）。0 值点表示已观测为零日，折线断开表示未观测（null）的 UTC 日。",
           "折線各點為每日去重活躍用戶數（DAU）。0 值點表示已觀測為零日，折線斷開表示未觀測（null）的 UTC 日。",
           "各点は日次ユニークアクティブ数（DAU）です。0 は観測ゼロ日、途切れは未観測（null）の UTC 日を示します。",
           "각 점은 일별 중복 제거 활성 사용자(DAU)입니다. 0은 관측된 0건 날이며 끊김은 미관측(null) UTC 날짜입니다."
         ))}</div>`
      : empty(
          t(`No observed active days in this ${winDays}-day window`, `近 ${winDays} 天窗口内无活跃观测日`, `近 ${winDays} 天視窗內無活躍觀測日`, `直近${winDays}日間に観測日がありません`, `최근 ${winDays}일 기간에 관측일이 없습니다`),
          t("Switch to 28d or 30d to inspect earlier observed days, or record missing UTC days in activity.csv.", "可切换至 28 天或 30 天查看较早记录，或在 activity.csv 中补充缺失的 UTC 日期。", "可切換至 28 天或 30 天檢視較早記錄，或在 activity.csv 中補充缺失的 UTC 日期。", "28日・30日へ切り替えるか、activity.csv に欠測日を記録してください。", "28일 또는 30일로 전환하거나 activity.csv에 누락된 UTC 날짜를 기록하세요.")
        );

    const periodRows = WINDOW_KEYS.map((wk) => {
      const wd = Number(wk);
      const p = getPeriod(project, wd);
      const m = getMetric(p, "active");
      const r = getRetention(p);
      const isSelected = wd === winDays;
      const selTag = isSelected
        ? ` <span class="ov-badge ov-badge-lime">${esc(t("Selected", "当前", "目前", "選択中", "선택됨"))}</span>`
        : "";
      const incompleteLabel = t(
        "Incomplete coverage",
        "覆盖不完整",
        "覆蓋不完整",
        "カバレッジ不足",
        "커버리지 부족"
      );
      const changeCell = isNum(m.value) && isNum(m.previous)
        ? delta(m.value, m.previous)
        : `<span class="muted">${esc(incompleteLabel)}</span>`;
      const retentionCell = r !== null
        ? ratio({ numerator: r.retained, denominator: r.previousActive, rate: r.rate })
        : (m.days < wd || m.previousDays < wd
            ? `<span class="muted">${esc(incompleteLabel)}</span>`
            : `<span class="mono muted">—</span>`);
      const currentOnlyCell = r !== null
        ? `<span class="mono ov-tabnum">${esc(fmt(r.currentOnly))}</span>`
        : `<span class="mono muted">—</span>`;
      const priorOnlyCell = r !== null
        ? `<span class="mono ov-tabnum">${esc(fmt(r.priorOnly))}</span>`
        : `<span class="mono muted">—</span>`;
      return [
        `<span style="font-weight:600">${esc(activeWindowTitle(wd))}</span>${selTag}`,
        `<span class="mono" style="font-size:12px">${esc(periodRangeText(p) || "—")}</span>`,
        `<span class="mono ov-tabnum" style="font-weight:700">${esc(fmt(m.value))}</span>`,
        coverageBadge(m.days, wd),
        `<span class="mono" style="font-size:12px">${esc(priorRangeText(p) || "—")}</span>`,
        `<span class="mono ov-tabnum">${esc(fmt(m.previous))}</span>`,
        coverageBadge(m.previousDays, wd),
        changeCell,
        retentionCell,
        currentOnlyCell,
        priorOnlyCell
      ];
    });

    const periodComparePanel = panel(
      t("Deduplicated Period Comparisons", "多周期去重对比", "多週期去重對比", "期間別 重複除外比較", "기간별 중복 제거 비교"),
      `${table(
        [
          t("Window", "统计周期", "統計週期", "期間", "기간"),
          t("Current Range", "当前区间", "目前區間", "今期", "현재 기간"),
          t("Active (Dedup)", "去重活跃", "去重活躍", "アクティブ (重複除外)", "활성 (중복제외)"),
          t("Coverage", "覆盖", "覆蓋", "観測日数", "커버리지"),
          t("Prior Range", "上期区间", "上期區間", "前期", "직전 기간"),
          t("Prior Active", "上期活跃", "上期活躍", "前期アクティブ", "직전 활성"),
          t("Prior Cov.", "上期覆盖", "上期覆蓋", "前期観測", "직전 커버리지"),
          t("Period Change", "环比变化", "環比變化", "前期比", "전기 대비"),
          t("Retention", "留存率", "留存率", "継続率", "유지율"),
          t("Current-Only", "仅本期", "僅本期", "今期のみ", "현재만"),
          t("Prior-Only", "仅上期", "僅上期", "前期のみ", "직전만")
        ],
        periodRows,
        t("Deduplicated active users and period retention across 7-day WAU, 28-day, and 30-day rolling UTC windows", "7 天 WAU、28 天与 30 天滚动 UTC 窗口的去重活跃与留存对比", "7 天 WAU、28 天與 30 天滾動 UTC 視窗的去重活躍與留存對比", "7日 WAU・28日・30日ローリング UTC 期間の重複除外アクティブと継続率比較", "7일 WAU, 28일, 30일 롤링 UTC 기간의 중복 제거 활성 및 유지율 비교")
      )}
      <div class="muted" style="font-size:12px;margin-top:8px">${esc(t(
        "Complete daily coverage is required for period totals, period-over-period change, retention (retained / prior active), current-only (not necessarily new), and prior-only counts. Incomplete windows show an em dash instead of undercounting or summing daily counts.",
        "周期总值、环比变化、留存率（留存数 / 上期活跃）、仅本期（未必为新增）与仅上期计数均要求每日观测完整；观测不完整时显示破折号，绝不低估或以日活相加替代。",
        "週期總值、環比變化、留存率（留存數 / 上期活躍）、僅本期（未必為新增）與僅上期計數均要求每日觀測完整；觀測不完整時顯示破折號，絕不低估或以日活相加替代。",
        "期間合計・前期比・継続率（継続数 / 前期アクティブ）・今期のみ（新規とは限らない）・前期のみの算出には全日分の観測が必要です。欠測がある期間は日次合算せずダッシュ表示となります。",
        "기간 합계, 전기 대비, 유지율(유지 수 / 직전 활성), 현재만(신규 아닐 수 있음), 직전만 수치는 전체 일수 관측이 필요합니다. 미관측일이 있으면 일별 합산 대신 대시(—)로 표시됩니다."
      ))}</div>`,
      t("7d WAU · 28d · 30d", "7天 WAU · 28天 · 30天", "7天 WAU · 28天 · 30天", "7日 WAU・28日・30日", "7일 WAU · 28일 · 30일")
    );

    const dailyLogRows = series.slice().reverse().map((row) => {
      const dStr = String((row && row.date) || "");
      const v = row && isNum(row.active) ? row.active : null;
      let statusBadge = "";
      if (v === null) {
        statusBadge = `<span class="ov-badge ov-badge-miss">${esc(t("Missing", "缺失", "缺失", "欠測", "누락"))}</span>`;
      } else if (v === 0) {
        statusBadge = `<span class="ov-badge ov-badge-zero">${esc(t("Observed zero", "观测为零", "觀測為零", "観測ゼロ", "관측 0건"))}</span>`;
      } else {
        statusBadge = `<span class="ov-badge ov-badge-ok">${esc(t("Observed", "已观测", "已觀測", "観測済み", "관측됨"))}</span>`;
      }
      return [
        `<span class="mono">${esc(dStr)}</span>`,
        `<span class="mono ov-tabnum">${esc(fmt(v))}</span>`,
        statusBadge
      ];
    });

    let missingGuidanceHtml = "";
    if (incompleteCurrent || incompletePrior) {
      const shownMissing = missingDates.slice(0, 6);
      const extraMissing = missingDates.length - shownMissing.length;
      const dateChips = shownMissing.length > 0
        ? `<div class="ov-date-chips">${shownMissing.map((d) => `<span class="ov-date-chip mono">${esc(d)}</span>`).join("")}${extraMissing > 0 ? `<span class="ov-date-chip mono">+${extraMissing}</span>` : ""}</div>`
        : "";
      const msg = incompleteCurrent
        ? t(
            `${winDays - activeMetric.days} UTC day(s) in the current ${winDays}-day window are missing from activity.csv, so ${activeWindowTitle(winDays)}, period-over-period delta, and retention are withheld (—). To mark a day with zero active users, add a row with an empty activeId (YYYY-MM-DD,).`,
            `当前 ${winDays} 天窗口内有 ${winDays - activeMetric.days} 个 UTC 日在 activity.csv 中缺失，因此 ${activeWindowTitle(winDays)}、环比变化与留存均暂不输出（—）。若某天确实无活跃用户，请添加空 activeId 行（YYYY-MM-DD,）以标记已观测零日。`,
            `目前 ${winDays} 天視窗內有 ${winDays - activeMetric.days} 個 UTC 日在 activity.csv 中缺失，因此 ${activeWindowTitle(winDays)}、環比變化與留存均暫不輸出（—）。若某天確實無活躍用戶，請加入空 activeId 列（YYYY-MM-DD,）以標記已觀測零日。`,
            `直近${winDays}日間のうち ${winDays - activeMetric.days} 日分の UTC 日が activity.csv に未記載のため、${activeWindowTitle(winDays)}・前期比・継続率は保留（—）です。利用 0 件の日を確定するには空の activeId 行（YYYY-MM-DD,）を追加してください。`,
            `현재 ${winDays}일 기간 중 ${winDays - activeMetric.days}개 UTC 날짜가 activity.csv에 누락되어 ${activeWindowTitle(winDays)}, 전기 대비, 유지율을 보류(—)했습니다. 0건인 날을 기록하려면 빈 activeId 행(YYYY-MM-DD,)을 추가하세요.`
          )
        : t(
            `Current ${winDays}-day coverage is complete (${activeMetric.days}/${winDays}d), but the prior ${winDays}-day window has ${winDays - activeMetric.previousDays} missing UTC day(s), so period-over-period delta and retention are withheld (—).`,
            `当前 ${winDays} 天观测完整（${activeMetric.days}/${winDays} 天），但上期 ${winDays} 天缺少 ${winDays - activeMetric.previousDays} 个 UTC 日，因此环比变化与留存均暂不输出（—）。`,
            `目前 ${winDays} 天觀測完整（${activeMetric.days}/${winDays} 天），但上期 ${winDays} 天缺少 ${winDays - activeMetric.previousDays} 個 UTC 日，因此環比變化與留存均暫不輸出（—）。`,
            `今期${winDays}日間は完全観測（${activeMetric.days}/${winDays}日）ですが、前期に ${winDays - activeMetric.previousDays} 日分の欠測があるため前期比と継続率を保留（—）しています。`,
            `현재 ${winDays}일 관측은 완전(${activeMetric.days}/${winDays}일)하지만 직전 기간에 ${winDays - activeMetric.previousDays}일이 누락되어 전기 대비 변화와 유지율을 보류(—)했습니다.`
          );

      missingGuidanceHtml = `<div class="ov-notice-card ov-notice-warn">
        <div class="ov-notice-title">${esc(t(
          "Missing-Data Guidance",
          "缺失数据说明",
          "缺失資料說明",
          "欠測データガイド",
          "누락 데이터 안내"
        ))}</div>
        <div>${esc(msg)}</div>
        ${dateChips}
      </div>`;
    }

    return `${styleTag()}<div class="ov-wrap">
      <div class="grid-4">
        ${primaryCard}
        ${latestDauCard}
        ${avgPeakCard}
        ${coverageCard}
      </div>
      ${missingGuidanceHtml}
      ${retentionPanel}
      ${panel(
        t("Daily Distinct Active Users (DAU)", "每日去重活跃用户 (DAU)", "每日去重活躍用戶 (DAU)", "日次ユニークアクティブ (DAU)", "일별 중복 제거 활성 사용자 (DAU)"),
        chartBody,
        periodRangeText(period)
      )}
      ${periodComparePanel}
      ${panel(
        t("Daily Observation Log", "每日观测状态明细", "每日觀測狀態明細", "日次観測ログ", "일별 관측 로그"),
        dailyLogRows.length > 0
          ? table(
              [
                t("Date (UTC)", "日期 (UTC)", "日期 (UTC)", "日付 (UTC)", "날짜 (UTC)"),
                t("Daily Distinct Active", "日去重活跃", "日去重活躍", "日次アクティブ", "일별 활성"),
                t("Observation Status", "观测状态", "觀測狀態", "観測ステータス", "관측 상태")
              ],
              dailyLogRows,
              t("Daily active observation status distinguishing observed zero days from missing days", "每日活跃观测状态，区分已观测零日与缺失日", "每日活躍觀測狀態，區分已觀測零日與缺失日", "観測ゼロ日と欠測日を区別した日次ログ", "관측 0건 날과 누락일을 구분한 일별 로그")
            )
          : empty(
              t("No days in window", "窗口内无日期记录", "視窗內無日期記錄", "期間データなし", "기간 데이터 없음"),
              t("Select a configured project window to inspect daily activity status.", "选择有效窗口以查看每日活跃观测状态。", "選擇有效視窗以檢視每日活躍觀測狀態。", "有効な期間を選択して日次ログを確認してください。", "유효한 기간을 선택해 일별 관측 상태를 확인하세요.")
            ),
        covText(activeMetric.days, winDays)
      )}
      ${methodologyNotice}
    </div>`;
  }

  return {
    renderOverview,
    renderTraffic,
    renderActivity
  };
})();

function renderOverview(project, days, metricKey) {
  return __overviewModule.renderOverview(project, days, metricKey);
}

function renderTraffic(project, days) {
  return __overviewModule.renderTraffic(project, days);
}

function renderActivity(project, days) {
  return __overviewModule.renderActivity(project, days);
}
