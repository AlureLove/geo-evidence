(() => {
  "use strict";

  const SUPPORTED_LANGS = [
    { code: "en", label: "English" },
    { code: "zh-CN", label: "简体中文" },
    { code: "zh-TW", label: "繁體中文" },
    { code: "ja", label: "日本語" },
    { code: "ko", label: "한국어" }
  ];

  const WINDOW_OPTIONS = [7, 28, 30];

  const METRIC_PRIORITY = [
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

  const BRAND_SVG = [
    '<svg class="geo-brand-mark" width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">',
    '<rect width="28" height="28" rx="7" fill="#141c2b"/>',
    '<circle cx="14" cy="14" r="7.25" stroke="#f5f6f8" stroke-width="1.5" stroke-opacity="0.9"/>',
    '<path d="M6.9 14h14.2M14 6.9c2.1 2 3.2 4.4 3.2 7.1s-1.1 5.1-3.2 7.1c-2.1-2-3.2-4.4-3.2-7.1s1.1-5.1 3.2-7.1Z" stroke="#f5f6f8" stroke-width="1.25" stroke-opacity="0.65"/>',
    '<circle cx="19.5" cy="8.5" r="3" fill="#c3f34c" stroke="#141c2b" stroke-width="1.4"/>',
    "</svg>"
  ].join("");

  function iconSvg(paths) {
    return (
      '<svg class="geo-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" ' +
      'stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      paths +
      "</svg>"
    );
  }

  const ICONS = {
    overview: iconSvg(
      '<rect x="2" y="2" width="5" height="5" rx="1"/>' +
      '<rect x="9" y="2" width="5" height="5" rx="1"/>' +
      '<rect x="2" y="9" width="5" height="5" rx="1"/>' +
      '<rect x="9" y="9" width="5" height="5" rx="1"/>'
    ),
    traffic: iconSvg(
      '<path d="M2 12.5 5.6 8.8l2.7 2.2 5.7-6.5"/>' +
      '<path d="M10.5 4.5H14V8"/>'
    ),
    activity: iconSvg(
      '<circle cx="6" cy="5.2" r="2.2"/>' +
      '<path d="M2.2 13c.4-2.1 1.9-3.3 3.8-3.3S9.4 10.9 9.8 13"/>' +
      '<circle cx="11.2" cy="6" r="1.6"/>' +
      '<path d="M10.4 9.8c1.5.2 2.7 1.2 3.2 3.2"/>'
    ),
    visibility: iconSvg(
      '<path d="M1.8 8s2.4-4 6.2-4 6.2 4 6.2 4-2.4 4-6.2 4-6.2-4-6.2-4Z"/>' +
      '<circle cx="8" cy="8" r="1.8"/>'
    ),
    prompts: iconSvg(
      '<path d="M2.5 3.5h11a1 1 0 0 1 1 1v6.2a1 1 0 0 1-1 1H6.2l-2.7 2v-2h-1a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z"/>' +
      '<path d="M5.2 6.8h5.6M5.2 9.2h3.6"/>'
    ),
    citations: iconSvg(
      '<path d="M6.4 9.6 9.6 6.4"/>' +
      '<path d="M8.8 4.4 10.2 3a2.4 2.4 0 0 1 3.4 3.4l-1.4 1.4"/>' +
      '<path d="M7.2 11.6 5.8 13a2.4 2.4 0 1 1-3.4-3.4l1.4-1.4"/>'
    ),
    competitors: iconSvg(
      '<path d="M2.5 13V8.2h2.8V13M6.6 13V4.5h2.8V13M10.7 13V6.6h2.8V13"/>' +
      '<path d="M1.8 13h12.4"/>'
    ),
    technical: iconSvg(
      '<path d="M8 1.8 13 3.8v4c0 3-2 5.2-5 6.4-3-1.2-5-3.4-5-6.4v-4L8 1.8Z"/>' +
      '<path d="m5.7 8 1.6 1.6 3.1-3.3"/>'
    ),
    timeline: iconSvg(
      '<path d="M4.5 2.5v11"/>' +
      '<circle cx="4.5" cy="4.2" r="1.4" fill="currentColor"/>' +
      '<circle cx="4.5" cy="8" r="1.4" fill="currentColor"/>' +
      '<circle cx="4.5" cy="11.8" r="1.4" fill="currentColor"/>' +
      '<path d="M8 4.2h5.5M8 8h4.2M8 11.8h5"/>'
    ),
    print: iconSvg(
      '<path d="M4.5 5.5V2.5h7v3"/>' +
      '<rect x="2.2" y="5.5" width="11.6" height="5.5" rx="1"/>' +
      '<path d="M4.5 9.2h7v4.3h-7z"/>'
    ),
    download: iconSvg(
      '<path d="M8 2.5v7.5"/>' +
      '<path d="m5 7.5 3 3 3-3"/>' +
      '<path d="M2.5 12.8h11"/>'
    ),
    search: iconSvg(
      '<circle cx="7.2" cy="7.2" r="4.5"/>' +
      '<path d="m10.7 10.7 2.8 2.8"/>'
    )
  };

  const VIEWS = [
    {
      id: "overview",
      group: "growth",
      needsWindow: true,
      needsRound: false,
      icon: ICONS.overview,
      label: () => t("Overview", "总览", "總覽", "概要", "개요"),
      render: (project, ctx) => safeCall("renderOverview", [project, ctx.days, ctx.metricKey])
    },
    {
      id: "traffic",
      group: "growth",
      needsWindow: true,
      needsRound: false,
      icon: ICONS.traffic,
      label: () => t("GitHub & traffic", "GitHub 与流量", "GitHub 與流量", "GitHub・トラフィック", "GitHub 및 트래픽"),
      render: (project, ctx) => safeCall("renderTraffic", [project, ctx.days])
    },
    {
      id: "activity",
      group: "growth",
      needsWindow: true,
      needsRound: false,
      icon: ICONS.activity,
      label: () => t("Active users", "活跃用户", "活躍用戶", "アクティブユーザー", "활성 사용자"),
      render: (project, ctx) => safeCall("renderActivity", [project, ctx.days])
    },
    {
      id: "visibility",
      group: "intelligence",
      needsWindow: false,
      needsRound: true,
      icon: ICONS.visibility,
      label: () => t("AI visibility", "AI 可见度", "AI 可見度", "AI 可視性", "AI 가시성"),
      render: (project, ctx) => safeCall("renderVisibility", [project, ctx.roundIndex])
    },
    {
      id: "prompts",
      group: "intelligence",
      needsWindow: false,
      needsRound: true,
      icon: ICONS.prompts,
      label: () => t("Prompts", "提示词", "提示詞", "プロンプト", "프롬프트"),
      render: (project, ctx) => safeCall("renderPrompts", [project, ctx.roundIndex])
    },
    {
      id: "citations",
      group: "intelligence",
      needsWindow: false,
      needsRound: true,
      icon: ICONS.citations,
      label: () => t("Citations", "引用来源", "引用來源", "引用ソース", "인용 출처"),
      render: (project, ctx) => safeCall("renderCitations", [project, ctx.roundIndex])
    },
    {
      id: "competitors",
      group: "intelligence",
      needsWindow: false,
      needsRound: true,
      icon: ICONS.competitors,
      label: () => t("Competitors", "竞品对比", "競品對比", "競合比較", "경쟁사 비교"),
      render: (project, ctx) => safeCall("renderCompetitors", [project, ctx.roundIndex])
    },
    {
      id: "technical",
      group: "intelligence",
      needsWindow: false,
      needsRound: false,
      icon: ICONS.technical,
      label: () => t("Page audits", "页面审计", "頁面稽核", "ページ監査", "페이지 감사"),
      render: (project) => safeCall("renderTechnical", [project])
    },
    {
      id: "timeline",
      group: "intelligence",
      needsWindow: false,
      needsRound: false,
      icon: ICONS.timeline,
      label: () => t("Timeline", "时间线", "時間線", "タイムライン", "타임라인"),
      render: (project) => safeCall("renderTimeline", [project])
    }
  ];

  const VIEW_MAP = new Map(VIEWS.map((v) => [v.id, v]));

  const APP_CSS = `
@property --geo-fade-start {
  syntax: "<length>";
  inherits: false;
  initial-value: 0px;
}
@property --geo-fade-end {
  syntax: "<length>";
  inherits: false;
  initial-value: 0px;
}

.geo-skip-link {
  position: fixed;
  top: -100px;
  left: 12px;
  z-index: 1000;
  padding: 8px 14px;
  border-radius: 8px;
  background: #141c2b;
  color: #f5f6f8;
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
}
.geo-skip-link:focus {
  top: 12px;
  outline: 2px solid #c3f34c;
  outline-offset: 2px;
}

.geo-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.shell {
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr);
  min-height: 100vh;
  background: #f5f6f8;
  color: #11161f;
}

.sidebar {
  position: sticky;
  top: 0;
  height: 100vh;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 18px 14px 16px;
  background: #ffffff;
  border-inline-end: 1px solid #e2e6ee;
  overflow-y: auto;
  z-index: 20;
}

.geo-sidebar-top {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-inline: 4px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.geo-brand-mark {
  flex: none;
  display: block;
}

.geo-brand-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.2;
}

.geo-brand-name {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: -0.015em;
  color: #11161f;
}

.geo-brand-sub {
  font-size: 11px;
  color: #556070;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 2px;
}

.geo-offline-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  align-self: flex-start;
  padding: 3px 8px;
  border-radius: 999px;
  background: #f0f3f7;
  border: 1px solid #dce2ec;
  color: #1c2536;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.01em;
}

.geo-offline-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #c3f34c;
  border: 1px solid #141c2b;
  flex: none;
}

.nav {
  display: flex;
  flex-direction: column;
  gap: 16px;
  flex: 1;
}

.geo-nav-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.geo-nav-label {
  padding: 0 10px 6px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #667285;
}

.shell .nav-btn {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 9px;
  width: 100%;
  padding: 8px 10px 8px 12px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: #364152;
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.3;
  text-align: start;
  cursor: pointer;
  white-space: normal;
  overflow-wrap: anywhere;
  transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
}

.shell .nav-btn > span {
  min-width: 0;
}

.shell .nav-btn:hover {
  background: #f3f5f9;
  color: #11161f;
  border-color: transparent;
}

.shell .nav-btn:focus-visible,
.geo-seg-btn:focus-visible,
.btn:focus-visible,
.control:focus-visible,
.geo-prompt-input:focus-visible {
  outline: 2px solid #141c2b;
  outline-offset: 2px;
}

.shell .nav-btn[aria-current="page"],
.shell .nav-btn[aria-current="page"]:hover,
.shell .nav-btn[aria-current="page"]:focus-visible {
  background: #141c2b;
  border-color: #141c2b;
  color: #ffffff;
  font-weight: 600;
}

.shell .nav-btn[aria-current="page"]::before {
  content: "";
  position: absolute;
  inset-block: 6px;
  inset-inline-start: 0;
  border-inline-start: 3px solid #c3f34c;
  border-radius: 0 2px 2px 0;
}

.shell .nav-btn[aria-current="page"] .geo-icon,
.shell .nav-btn[aria-current="page"]:hover .geo-icon,
.shell .nav-btn[aria-current="page"]:focus-visible .geo-icon {
  color: #c3f34c;
}

.geo-icon {
  flex: none;
  display: block;
}

.geo-nav-sep {
  display: none;
}

.geo-sidebar-foot {
  margin-top: auto;
  padding: 10px 10px 0;
  border-top: 1px solid #eceff5;
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 11px;
  color: #5b6678;
}

.geo-sidebar-foot .mono {
  font-size: 11px;
  color: #2c3647;
}

.main {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.topbar {
  position: sticky;
  top: 0;
  z-index: 15;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 14px;
  padding: 12px 24px;
  background: rgba(245, 246, 248, 0.92);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid #e2e6ee;
}

.toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
  min-width: 0;
}

.geo-field {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.geo-field-label {
  font-size: 11.5px;
  font-weight: 600;
  color: #556070;
  white-space: nowrap;
}

.topbar .control,
.page-head .control,
.geo-prompt-bar .control {
  min-height: 32px;
  padding: 4px 10px;
  border: 1px solid #d4dbe6;
  border-radius: 7px;
  background: #ffffff;
  color: #11161f;
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  max-width: 100%;
}

.geo-cutoff {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px;
  border-radius: 7px;
  background: #ffffff;
  border: 1px solid #e2e6ee;
  font-size: 12px;
  color: #4b5565;
  white-space: nowrap;
}

.geo-cutoff .mono {
  color: #11161f;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.actions .btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  padding: 5px 11px;
  border-radius: 7px;
  border: 1px solid #cfd7e3;
  background: #ffffff;
  color: #11161f;
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 120ms ease, border-color 120ms ease;
}

.actions .btn:hover:not(:disabled) {
  background: #eef1f6;
  border-color: #b7c2d4;
}

.actions .btn.geo-btn-primary {
  background: #c3f34c;
  border-color: #141c2b;
  color: #11161f;
}

.actions .btn.geo-btn-primary:hover:not(:disabled) {
  background: #b6ea38;
}

.actions .btn:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

.content {
  width: 100%;
  max-width: 1360px;
  margin: 0 auto;
  padding: 20px 24px 36px;
  flex: 1;
  min-width: 0;
}

.page-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px 16px;
  margin-bottom: 18px;
  padding-bottom: 12px;
  border-bottom: 1px solid #e2e6ee;
}

.geo-head-title-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.page-head h1 {
  margin: 0;
  font-size: 21px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: #11161f;
}

.geo-project-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
  font-size: 12px;
  color: #556070;
}

.geo-project-meta a {
  color: #1d4e89;
  text-decoration: none;
}

.geo-project-meta a:hover {
  text-decoration: underline;
}

.geo-head-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.geo-seg {
  display: inline-flex;
  align-items: center;
  padding: 2px;
  border-radius: 8px;
  background: #e9edf4;
  border: 1px solid #d7dee9;
  gap: 2px;
}

.geo-seg-btn {
  position: relative;
  min-height: 28px;
  padding: 3px 10px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: #3e4a5c;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.geo-seg-btn:hover {
  color: #11161f;
}

.geo-seg-btn[aria-pressed="true"] {
  background: #141c2b;
  color: #f5f6f8;
  border-color: #141c2b;
}

.geo-seg-btn[aria-pressed="true"]::after {
  content: "";
  position: absolute;
  inset: auto 8px 2px;
  border-block-end: 2px solid #c3f34c;
}

.geo-prompt-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
  margin-bottom: 14px;
  padding: 10px 12px;
  border-radius: 10px;
  background: #ffffff;
  border: 1px solid #e2e6ee;
}

.geo-search-wrap {
  position: relative;
  flex: 1 1 200px;
  min-width: 150px;
  display: flex;
  align-items: center;
}

.geo-search-wrap .geo-icon {
  position: absolute;
  inset-inline-start: 10px;
  color: #6b7688;
  pointer-events: none;
}

.geo-prompt-input {
  width: 100%;
  min-height: 32px;
  padding: 4px 10px 4px 32px;
  border: 1px solid #d4dbe6;
  border-radius: 7px;
  background: #f9fafb;
  color: #11161f;
  font: inherit;
  font-size: 12.5px;
}

.geo-prompt-input:focus {
  background: #ffffff;
}

.geo-filter-meta {
  margin-inline-start: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #556070;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.geo-reset-btn {
  min-height: 28px;
  padding: 3px 9px;
  border-radius: 6px;
  border: 1px solid #cfd7e3;
  background: #f5f6f8;
  color: #11161f;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.geo-reset-btn:hover {
  background: #e7ebf2;
}

.footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 16px;
  padding: 14px 24px;
  border-top: 1px solid #e2e6ee;
  background: #f5f6f8;
  font-size: 11.5px;
  color: #5b6678;
}

.footer .mono {
  font-variant-numeric: tabular-nums;
}

.print-only {
  display: none;
}

@media (max-width: 900px) {
  .shell {
    grid-template-columns: minmax(0, 1fr);
  }

  .sidebar {
    position: static;
    height: auto;
    padding: 12px 14px 8px;
    gap: 10px;
    border-inline-end: 0;
    border-bottom: 1px solid #e2e6ee;
    overflow: visible;
  }

  .geo-sidebar-top {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
    padding-inline: 0;
  }

  .geo-sidebar-foot {
    display: none;
  }

  .nav {
    flex-direction: row;
    align-items: center;
    flex-wrap: nowrap;
    gap: 4px;
    overflow-x: auto;
    overflow-y: hidden;
    padding-bottom: 4px;
    scrollbar-width: none;
    scroll-snap-type: inline proximity;
    scroll-padding-inline: 2.25rem;
    --geo-fade-size: 2.25rem;
    --geo-fade-dir: right;
    --geo-fade-start-pos: 0;
    --geo-fade-end-pos: 100%;
    mask:
      linear-gradient(black, black) no-clip subtract,
      linear-gradient(to var(--geo-fade-dir), black, transparent) var(--geo-fade-start-pos) 0 / var(--geo-fade-start) 100% no-repeat no-clip,
      linear-gradient(to var(--geo-fade-dir), transparent, black) var(--geo-fade-end-pos) 0 / var(--geo-fade-end) 100% no-repeat no-clip;
    animation: geo-reveal-fade-start linear both, geo-hide-fade-end linear both;
    animation-timeline: scroll(self inline);
    animation-range: 0 var(--geo-fade-size), calc(100% - var(--geo-fade-size)) 100%;
  }

  .nav:dir(rtl) {
    --geo-fade-dir: left;
    --geo-fade-start-pos: 100%;
    --geo-fade-end-pos: 0;
  }

  .nav::-webkit-scrollbar {
    display: none;
  }

  .nav.geo-io-fallback {
    animation: none;
    transition: --geo-fade-start 0.2s, --geo-fade-end 0.2s;
  }

  .nav.geo-io-fallback.geo-more-start {
    --geo-fade-start: var(--geo-fade-size);
  }

  .nav.geo-io-fallback.geo-more-end {
    --geo-fade-end: var(--geo-fade-size);
  }

  .geo-nav-group {
    display: contents;
  }

  .geo-nav-label {
    display: none;
  }

  .geo-nav-sep {
    display: block;
    flex: none;
    width: 1px;
    height: 18px;
    background: #d9dfe9;
    margin-inline: 4px;
  }

  .shell .nav-btn {
    flex: none;
    width: auto;
    padding: 7px 11px;
    white-space: nowrap;
    scroll-snap-align: start;
  }

  .shell .nav-btn[aria-current="page"],
  .shell .nav-btn[aria-current="page"]:hover,
  .shell .nav-btn[aria-current="page"]:focus-visible {
    background: #141c2b;
    border-color: #141c2b;
    color: #ffffff;
  }

  .shell .nav-btn[aria-current="page"] .geo-icon,
  .shell .nav-btn[aria-current="page"]:hover .geo-icon,
  .shell .nav-btn[aria-current="page"]:focus-visible .geo-icon {
    color: #c3f34c;
  }

  .shell .nav-btn[aria-current="page"]::before {
    inset: auto 8px 0;
    border-inline-start: 0;
    border-block-end: 3px solid #c3f34c;
    border-radius: 2px 2px 0 0;
  }

  .topbar {
    position: static;
    padding: 10px 14px;
  }

  .content {
    padding: 14px 14px 28px;
  }

  .footer {
    padding: 12px 14px;
  }
}

@media (max-width: 520px) {
  .topbar {
    flex-direction: column;
    align-items: stretch;
  }

  .toolbar,
  .actions {
    width: 100%;
  }

  .geo-field {
    flex: 1 1 auto;
  }

  .topbar .control {
    width: 100%;
  }

  .actions .btn {
    flex: 1 1 auto;
    justify-content: center;
  }

  .geo-filter-meta {
    margin-inline-start: 0;
    width: 100%;
    justify-content: space-between;
  }
}

@keyframes geo-reveal-fade-start {
  to {
    --geo-fade-start: var(--geo-fade-size);
  }
}

@keyframes geo-hide-fade-end {
  from {
    --geo-fade-end: var(--geo-fade-size);
  }
}

@media (prefers-reduced-motion: reduce) {
  .shell .nav-btn,
  .actions .btn,
  .nav.geo-io-fallback {
    transition: none;
  }
}

@media (forced-colors: active) {
  .shell .nav-btn[aria-current="page"],
  .geo-seg-btn[aria-pressed="true"] {
    outline: 2px solid CanvasText;
  }
}

@media print {
  @page {
    margin: 12mm;
  }

  body {
    background: #ffffff !important;
    color: #11161f !important;
  }

  .shell {
    display: block !important;
    background: #ffffff !important;
    min-height: 0 !important;
  }

  .sidebar,
  .topbar,
  .footer,
  .geo-skip-link,
  #geo-screen-stage {
    display: none !important;
  }

  .main {
    display: block !important;
  }

  .content {
    max-width: none !important;
    padding: 0 !important;
    margin: 0 !important;
  }

  .print-only {
    display: block !important;
  }

  .geo-print-cover {
    background: #141c2b !important;
    color: #f5f6f8 !important;
    padding: 18px 20px;
    border-radius: 10px;
    margin-bottom: 18px;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .geo-print-cover h1 {
    margin: 6px 0 4px;
    font-size: 20px;
    color: #ffffff;
  }

  .geo-print-kicker {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #c3f34c;
  }

  .geo-print-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
    margin-top: 10px;
    font-size: 11.5px;
    color: #d6dde8;
  }

  .geo-print-section {
    margin-top: 20px;
    padding-top: 12px;
    border-top: 1px solid #d5dbe6;
  }

  .geo-print-section-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    margin: 0 0 10px;
    break-after: avoid;
    page-break-after: avoid;
  }

  .geo-print-section-head h2 {
    margin: 0;
    font-size: 15px;
    font-weight: 700;
    color: #11161f;
  }

  .geo-print-group-tag {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.07em;
    text-transform: uppercase;
    color: #556070;
  }

  .kpi,
  .hero,
  .chart {
    break-inside: avoid;
    page-break-inside: avoid;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .panel {
    box-shadow: none !important;
  }

  .table-wrap {
    overflow: visible !important;
  }
}
`;

  const state = {
    view: "overview",
    projectIndex: 0,
    days: 7,
    roundByProject: new Map(),
    metricByProject: new Map(),
    promptSearch: "",
    promptType: "all",
    promptStatus: "all",
    navObserver: null
  };

  function normalizeLang(code) {
    if (SUPPORTED_LANGS.some((item) => item.code === code)) {
      return code;
    }
    return "en";
  }

  function normalizePeriod(period) {
    if (typeof period === "number" && WINDOW_OPTIONS.includes(period)) {
      return period;
    }
    return 7;
  }

  function safeData() {
    if (typeof data === "object" && data !== null) {
      return data;
    }
    return { schemaVersion: "0.12.0", title: "GEO Evidence", generatedAt: "", asOf: "", lang: "en", initialPeriod: 7, projects: [] };
  }

  function getProjects() {
    const d = safeData();
    return Array.isArray(d.projects) ? d.projects : [];
  }

  function getProject() {
    const projects = getProjects();
    if (!projects.length) return null;
    if (state.projectIndex < 0 || state.projectIndex >= projects.length) {
      state.projectIndex = 0;
    }
    return projects[state.projectIndex];
  }

  function getProjectKey(project) {
    if (!project) return "";
    return String(project.id || state.projectIndex);
  }

  function getRoundIndex(project) {
    if (!project || !Array.isArray(project.rounds) || project.rounds.length === 0) {
      return -1;
    }
    const key = getProjectKey(project);
    const saved = state.roundByProject.get(key);
    if (typeof saved === "number" && saved >= 0 && saved < project.rounds.length) {
      return saved;
    }
    const latest = project.rounds.length - 1;
    state.roundByProject.set(key, latest);
    return latest;
  }

  function pickDefaultMetric(project, days) {
    if (!project || !project.periods) return "views";
    const period = project.periods[String(days)] || project.periods["7"] || project.periods["28"] || project.periods["30"];
    if (!period) return "views";
    const series = Array.isArray(period.series) ? period.series : [];
    for (const key of METRIC_PRIORITY) {
      if (series.some((row) => row && row[key] !== null && row[key] !== undefined)) {
        return key;
      }
    }
    if (period.metrics && typeof period.metrics === "object") {
      for (const key of METRIC_PRIORITY) {
        const entry = period.metrics[key];
        if (entry && (entry.value !== null || entry.days > 0)) {
          return key;
        }
      }
    }
    return "views";
  }

  function getMetricKey(project, days) {
    if (!project) return "views";
    const key = getProjectKey(project);
    const saved = state.metricByProject.get(key);
    if (typeof saved === "string" && saved) {
      return saved;
    }
    const chosen = pickDefaultMetric(project, days);
    state.metricByProject.set(key, chosen);
    return chosen;
  }

  function safeCall(fnName, args) {
    const map = {
      renderOverview: typeof renderOverview === "function" ? renderOverview : null,
      renderTraffic: typeof renderTraffic === "function" ? renderTraffic : null,
      renderActivity: typeof renderActivity === "function" ? renderActivity : null,
      renderVisibility: typeof renderVisibility === "function" ? renderVisibility : null,
      renderCitations: typeof renderCitations === "function" ? renderCitations : null,
      renderPrompts: typeof renderPrompts === "function" ? renderPrompts : null,
      renderTechnical: typeof renderTechnical === "function" ? renderTechnical : null,
      renderTimeline: typeof renderTimeline === "function" ? renderTimeline : null,
      renderCompetitors: typeof renderCompetitors === "function" ? renderCompetitors : null
    };
    const fn = map[fnName];
    if (!fn) {
      return empty(
        t("View unavailable", "视图暂不可用", "檢視暫不可用", "ビューを利用できません", "보기를 사용할 수 없습니다"),
        t("This section module is not loaded.", "该模块未加载。", "此模組尚未載入。", "このセクションモジュールは読み込まれていません。", "이 섹션 모듈이 로드되지 않았습니다.")
      );
    }
    try {
      const html = fn.apply(null, args);
      return typeof html === "string" ? html : "";
    } catch (err) {
      return empty(
        t("Unable to render section", "无法渲染该视图", "無法呈現此檢視", "セクションを描画できません", "섹션을 렌더링할 수 없습니다"),
        esc(err && err.message ? err.message : String(err))
      );
    }
  }

  function formatUtcTimestamp(iso) {
    if (!iso || typeof iso !== "string") return "—";
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso;
    const yyyy = parsed.getUTCFullYear();
    const mm = String(parsed.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(parsed.getUTCDate()).padStart(2, "0");
    const hh = String(parsed.getUTCHours()).padStart(2, "0");
    const mi = String(parsed.getUTCMinutes()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd} ${hh}:${mi} UTC`;
  }

  function windowLabel(days) {
    if (days === 7) return t("7d", "7天", "7天", "7日", "7일");
    if (days === 28) return t("28d", "28天", "28天", "28日", "28일");
    return t("30d", "30天", "30天", "30日", "30일");
  }

  function groupLabel(group) {
    if (group === "growth") {
      return t("Growth", "增长", "成長", "成長", "성장");
    }
    return t("Intelligence", "情报", "情報", "インテリジェンス", "인텔리전스");
  }

  function safeHttpUrl(url) {
    if (typeof url !== "string") return null;
    const trimmed = url.trim();
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }
    return null;
  }

  function getPromptTypes(round) {
    if (!round || !Array.isArray(round.prompts)) return [];
    const seen = new Set();
    const out = [];
    for (const item of round.prompts) {
      if (item && typeof item.type === "string" && item.type.trim()) {
        const val = item.type.trim();
        if (!seen.has(val)) {
          seen.add(val);
          out.push(val);
        }
      }
    }
    return out;
  }

  function filterPromptsList(prompts) {
    const list = Array.isArray(prompts) ? prompts : [];
    const query = state.promptSearch.trim().toLowerCase();
    const type = state.promptType;
    const status = state.promptStatus;

    return list.filter((item) => {
      if (!item) return false;
      if (type !== "all" && String(item.type || "").trim() !== type) {
        return false;
      }
      if (status === "mentioned" && !item.mentioned) return false;
      if (status === "recommended" && !item.recommended) return false;
      if (status === "cited" && !item.cited) return false;
      if (status === "missed" && (!item.valid || item.mentioned)) return false;
      if (status === "invalid" && Boolean(item.valid)) return false;
      if (query) {
        const hay = `${item.id || ""} ${item.text || ""} ${item.type || ""}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }

  function isPromptFilterActive() {
    return Boolean(state.promptSearch.trim() || state.promptType !== "all" || state.promptStatus !== "all");
  }

  function renderPromptsFilterBar(round) {
    if (!round || !Array.isArray(round.prompts) || round.prompts.length === 0) {
      return "";
    }
    const types = getPromptTypes(round);
    if (state.promptType !== "all" && !types.includes(state.promptType)) {
      state.promptType = "all";
    }
    const filtered = filterPromptsList(round.prompts);
    const active = isPromptFilterActive();

    const typeOptions = [
      `<option value="all"${state.promptType === "all" ? " selected" : ""}>${esc(t("All types", "全部类型", "全部類型", "すべての種別", "모든 유형"))}</option>`,
      ...types.map(
        (tp) => `<option value="${esc(tp)}"${state.promptType === tp ? " selected" : ""}>${esc(tp)}</option>`
      )
    ].join("");

    const statuses = [
      { id: "all", label: t("All outcomes", "全部结果", "全部結果", "すべての結果", "모든 결과") },
      { id: "mentioned", label: t("Mentioned", "已提及", "已提及", "言及あり", "언급됨") },
      { id: "recommended", label: t("Recommended", "已推荐", "已推薦", "推奨あり", "추천됨") },
      { id: "cited", label: t("Cited", "已引用", "已引用", "引用あり", "인용됨") },
      { id: "missed", label: t("Not mentioned", "未提及", "未提及", "言及なし", "미언급") },
      { id: "invalid", label: t("Invalid", "无效回答", "無效回答", "無効", "무효") }
    ];

    const statusOptions = statuses
      .map(
        (st) => `<option value="${esc(st.id)}"${state.promptStatus === st.id ? " selected" : ""}>${esc(st.label)}</option>`
      )
      .join("");

    const searchPlaceholder = t(
      "Filter prompts...",
      "筛选提示词...",
      "篩選提示詞...",
      "プロンプトを検索...",
      "프롬프트 검색..."
    );

    return (
      `<div class="geo-prompt-bar" role="search" aria-label="${esc(t("Filter prompts", "筛选提示词", "篩選提示詞", "プロンプトフィルター", "프롬프트 필터"))}">` +
      `<div class="geo-search-wrap">` +
      ICONS.search +
      `<input id="geo-prompt-search" class="geo-prompt-input" type="search" value="${esc(state.promptSearch)}" placeholder="${esc(searchPlaceholder)}" aria-label="${esc(searchPlaceholder)}">` +
      `</div>` +
      (types.length > 0
        ? `<select id="geo-prompt-type" class="control" aria-label="${esc(t("Prompt type", "提示词类型", "提示詞類型", "プロンプト種別", "프롬프트 유형"))}">${typeOptions}</select>`
        : "") +
      `<select id="geo-prompt-status" class="control" aria-label="${esc(t("Outcome filter", "结果筛选", "結果篩選", "結果フィルター", "결과 필터"))}">${statusOptions}</select>` +
      `<div class="geo-filter-meta">` +
      `<span id="geo-prompt-count" class="mono" aria-live="polite">${esc(fmt(filtered.length))} / ${esc(fmt(round.prompts.length))}</span>` +
      `<button type="button" id="geo-prompt-reset" class="geo-reset-btn"${active ? "" : " hidden"}>${esc(t("Reset", "重置", "重設", "リセット", "초기화"))}</button>` +
      `</div>` +
      `</div>`
    );
  }

  function renderPromptsResultsHtml(project, roundIndex) {
    if (!project || roundIndex < 0 || !Array.isArray(project.rounds) || !project.rounds[roundIndex]) {
      return safeCall("renderPrompts", [project, roundIndex]);
    }
    const round = project.rounds[roundIndex];
    if (!Array.isArray(round.prompts) || round.prompts.length === 0 || !isPromptFilterActive()) {
      return safeCall("renderPrompts", [project, roundIndex]);
    }
    const filtered = filterPromptsList(round.prompts);
    if (filtered.length === 0) {
      return empty(
        t("No matching prompts", "没有匹配的提示词", "沒有符合條件的提示詞", "一致するプロンプトがありません", "일치하는 프롬프트가 없습니다"),
        t(
          "Adjust the search query or filters to view prompts in this round.",
          "请调整搜索关键词或筛选条件以查看本轮提示词。",
          "請調整搜尋關鍵字或篩選條件以檢視本輪提示詞。",
          "検索語またはフィルター条件を変更してください。",
          "검색어나 필터 조건을 조정하여 이 라운드의 프롬프트를 확인하세요."
        )
      );
    }
    const clonedRounds = project.rounds.slice();
    clonedRounds[roundIndex] = Object.assign({}, round, { prompts: filtered });
    const clonedProject = Object.assign({}, project, { rounds: clonedRounds });
    return safeCall("renderPrompts", [clonedProject, roundIndex]);
  }

  function updatePromptsResultsOnly() {
    const project = getProject();
    if (!project || state.view !== "prompts") return;
    const roundIndex = getRoundIndex(project);
    const round = roundIndex >= 0 ? project.rounds[roundIndex] : null;
    const resultsEl = document.getElementById("geo-prompt-results");
    const countEl = document.getElementById("geo-prompt-count");
    const resetBtn = document.getElementById("geo-prompt-reset");
    if (resultsEl) {
      resultsEl.innerHTML = renderPromptsResultsHtml(project, roundIndex);
    }
    if (countEl && round && Array.isArray(round.prompts)) {
      const filtered = filterPromptsList(round.prompts);
      countEl.textContent = `${fmt(filtered.length)} / ${fmt(round.prompts.length)}`;
    }
    if (resetBtn) {
      resetBtn.hidden = !isPromptFilterActive();
    }
  }

  function toPromptCount(value) {
    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }
    return value ? 1 : 0;
  }

  function sanitizePeriodRetention(rawRetention) {
    if (!rawRetention || typeof rawRetention !== "object" || Array.isArray(rawRetention)) {
      return null;
    }
    return {
      retained: typeof rawRetention.retained === "number" && Number.isFinite(rawRetention.retained) ? rawRetention.retained : 0,
      previousActive:
        typeof rawRetention.previousActive === "number" && Number.isFinite(rawRetention.previousActive)
          ? rawRetention.previousActive
          : 0,
      currentActive:
        typeof rawRetention.currentActive === "number" && Number.isFinite(rawRetention.currentActive)
          ? rawRetention.currentActive
          : 0,
      rate: typeof rawRetention.rate === "number" && Number.isFinite(rawRetention.rate) ? rawRetention.rate : null
    };
  }

  function buildSafeProjectExport(project) {
    const out = {
      id: project.id,
      name: project.name
    };
    if (typeof project.repo === "string" && project.repo) out.repo = project.repo;
    if (typeof project.site === "string" && project.site) out.site = project.site;

    if (project.github && typeof project.github === "object") {
      const g = project.github;
      out.github = {
        repo: g.repo,
        capturedAt: g.capturedAt,
        createdAt: g.createdAt,
        stars: g.stars,
        forks: g.forks,
        issues: g.issues,
        downloads: g.downloads,
        releases: Array.isArray(g.releases) ? g.releases.map((r) => ({ tag: r.tag, downloads: r.downloads })) : [],
        referrers: Array.isArray(g.referrers)
          ? g.referrers.map((r) => ({ name: r.name, count: r.count, uniques: r.uniques }))
          : [],
        paths: Array.isArray(g.paths)
          ? g.paths.map((p) => ({ name: p.name, count: p.count, uniques: p.uniques }))
          : [],
        days: Array.isArray(g.days)
          ? g.days.map((d) => ({
              date: d.date,
              views: d.views ?? null,
              viewUniques: d.viewUniques ?? null,
              clones: d.clones ?? null,
              cloneUniques: d.cloneUniques ?? null
            }))
          : [],
        snapshots: Array.isArray(g.snapshots)
          ? g.snapshots.map((s) => ({
              date: s.date,
              stars: s.stars,
              forks: s.forks,
              downloads: s.downloads
            }))
          : []
      };
    } else {
      out.github = null;
    }

    const periodsOut = {};
    for (const key of ["7", "28", "30"]) {
      const p = project.periods && project.periods[key];
      if (p && typeof p === "object") {
        periodsOut[key] = {
          start: p.start,
          end: p.end,
          previousStart: p.previousStart,
          previousEnd: p.previousEnd,
          series: Array.isArray(p.series) ? p.series : [],
          metrics: p.metrics && typeof p.metrics === "object" ? p.metrics : {},
          retention: sanitizePeriodRetention(p.retention)
        };
      }
    }
    out.periods = periodsOut;

    out.rounds = Array.isArray(project.rounds)
      ? project.rounds.map((r) => ({
          date: r.date,
          label: r.label,
          campaign: r.campaign,
          version: r.version,
          models: Array.isArray(r.models) ? r.models.slice() : [],
          surface: r.surface,
          total: r.total,
          valid: r.valid,
          comparable: r.comparable ?? null,
          deltaPp: r.deltaPp ?? null,
          warnings: Array.isArray(r.warnings) ? r.warnings.slice() : [],
          metrics: r.metrics && typeof r.metrics === "object" ? r.metrics : {},
          prompts: Array.isArray(r.prompts)
            ? r.prompts.map((pr) => ({
                id: pr.id,
                text: pr.text,
                type: pr.type,
                valid: toPromptCount(pr.valid),
                mentioned: toPromptCount(pr.mentioned),
                recommended: toPromptCount(pr.recommended),
                cited: toPromptCount(pr.cited)
              }))
            : [],
          domains: Array.isArray(r.domains) ? r.domains.map((dm) => ({ domain: dm.domain, count: dm.count })) : [],
          citations: r.citations,
          distinctUrls: r.distinctUrls,
          breakdown: Array.isArray(r.breakdown) ? r.breakdown : []
        }))
      : [];

    out.audits = Array.isArray(project.audits)
      ? project.audits.map((a) => ({
          date: a.date,
          label: a.label,
          total: a.total,
          succeeded: a.succeeded,
          failed: a.failed,
          warn: a.warn,
          fail: a.fail,
          pages: Array.isArray(a.pages) ? a.pages : []
        }))
      : [];

    out.events = Array.isArray(project.events)
      ? project.events.map((ev) => {
          const item = { date: ev.date, title: ev.title };
          if (typeof ev.detail === "string" && ev.detail) item.detail = ev.detail;
          return item;
        })
      : [];

    out.competitors = Array.isArray(project.competitors)
      ? project.competitors.map((c) => ({
          round: c.round,
          promptId: c.promptId,
          competitor: c.competitor,
          recommended: Boolean(c.recommended)
        }))
      : [];

    return out;
  }

  function exportProjectJson() {
    const project = getProject();
    if (!project) return;
    const d = safeData();
    const roundIndex = getRoundIndex(project);
    const payload = {
      schemaVersion: d.schemaVersion || "0.12.0",
      title: d.title || "GEO Evidence",
      generatedAt: d.generatedAt || "",
      asOf: d.asOf || "",
      lang,
      selection: {
        windowDays: state.days,
        roundIndex
      },
      project: buildSafeProjectExport(project)
    };

    const slug = String(project.id || project.name || "project")
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "project";
    const cutoff = String(d.asOf || "snapshot").replace(/[^0-9-]+/g, "") || "snapshot";
    const filename = `geo-evidence-${slug}-${cutoff}.json`;

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    announceStatus(
      t("Exported project JSON.", "已导出当前项目 JSON。", "已匯出目前專案 JSON。", "プロジェクトの JSON を書き出しました。", "프로젝트 JSON을 내보냈습니다.")
    );
  }

  function announceStatus(message) {
    const el = document.getElementById("geo-live-status");
    if (!el) return;
    el.textContent = "";
    window.requestAnimationFrame(() => {
      el.textContent = message;
    });
  }

  function sanitizePrintHtml(html) {
    return String(html || "")
      .replace(/\bid=(["'])chart-metric\1/g, 'data-print-id="chart-metric"')
      .replace(/<select\b/g, "<select disabled");
  }

  function buildPrintReportHtml() {
    const d = safeData();
    const project = getProject();
    if (!project) {
      return empty(
        t("No projects configured", "未配置项目", "尚未設定專案", "プロジェクトが未設定です", "구성된 프로젝트가 없습니다"),
        t("Build the dashboard with at least one project.", "请在配置中添加至少一个项目后重新构建。", "請在設定中新增至少一個專案後重新建置。", "設定に1つ以上のプロジェクトを追加して再ビルドしてください。", "설정에 프로젝트를 하나 이상 추가한 뒤 다시 빌드하세요.")
      );
    }

    const roundIndex = getRoundIndex(project);
    const round = roundIndex >= 0 ? project.rounds[roundIndex] : null;
    const metricKey = getMetricKey(project, state.days);
    const ctx = { days: state.days, roundIndex, metricKey };

    const cutoffText = d.asOf ? `${d.asOf} UTC` : "—";
    const metaItems = [
      `<span>${esc(t("Traffic through", "流量截至", "流量截至", "トラフィック終了日", "트래픽 종료일"))}: <strong class="mono">${esc(cutoffText)}</strong></span>`,
      `<span>${esc(t("Window", "时间窗口", "時間窗口", "期間", "기간"))}: <strong class="mono">${esc(windowLabel(state.days))}</strong></span>`
    ];
    if (round) {
      metaItems.push(
        `<span>${esc(t("Round", "轮次", "輪次", "ラウンド", "라운드"))}: <strong>${esc(round.label || "")}${round.date ? ` (${esc(round.date)})` : ""}</strong></span>`
      );
    }
    if (project.repo) {
      metaItems.push(
        `<span>${esc(t("Repository", "仓库", "儲存庫", "リポジトリ", "저장소"))}: <strong class="mono">${esc(project.repo)}</strong></span>`
      );
    }
    if (project.site) {
      metaItems.push(
        `<span>${esc(t("Site", "站点", "網站", "サイト", "사이트"))}: <strong class="mono">${esc(project.site)}</strong></span>`
      );
    }
    metaItems.push(
      `<span>${esc(t("Generated", "生成时间", "產生時間", "生成日時", "생성 시각"))}: <strong class="mono">${esc(formatUtcTimestamp(d.generatedAt))}</strong></span>`
    );

    const cover =
      `<header class="geo-print-cover">` +
      `<div class="geo-print-kicker">GEO Evidence · ${esc(d.title || t("Dashboard", "仪表盘", "儀表板", "ダッシュボード", "대시보드"))}</div>` +
      `<h1>${esc(project.name || project.id || "")}</h1>` +
      `<div class="geo-print-meta">${metaItems.join("")}</div>` +
      `</header>`;

    const sections = VIEWS.map((view) => {
      const body = sanitizePrintHtml(view.render(project, ctx));
      return (
        `<section class="geo-print-section">` +
        `<div class="geo-print-section-head">` +
        `<h2>${esc(view.label())}</h2>` +
        `<span class="geo-print-group-tag">${esc(groupLabel(view.group))}</span>` +
        `</div>` +
        body +
        `</section>`
      );
    }).join("");

    return cover + sections;
  }

  function preparePrintReport() {
    const container = document.getElementById("geo-print-report");
    if (!container) return;
    container.removeAttribute("aria-hidden");
    container.innerHTML = buildPrintReportHtml();
  }

  function clearPrintReport() {
    const container = document.getElementById("geo-print-report");
    if (container) {
      container.innerHTML = "";
      container.setAttribute("aria-hidden", "true");
    }
  }

  function triggerPrint() {
    preparePrintReport();
    window.print();
  }

  function renderSidebar() {
    const d = safeData();
    const showSub = d.title && d.title.trim() && d.title.trim() !== "GEO Evidence";
    const growthViews = VIEWS.filter((v) => v.group === "growth");
    const intelViews = VIEWS.filter((v) => v.group === "intelligence");

    function renderGroup(groupId, items) {
      const buttons = items
        .map((v) => {
          const isCurrent = state.view === v.id;
          return (
            `<button type="button" class="nav-btn" data-view="${esc(v.id)}"${isCurrent ? ' aria-current="page"' : ""}>` +
            v.icon +
            `<span>${esc(v.label())}</span>` +
            `</button>`
          );
        })
        .join("");

      return (
        `<div class="geo-nav-group" role="group" aria-label="${esc(groupLabel(groupId))}">` +
        `<div class="geo-nav-label">${esc(groupLabel(groupId))}</div>` +
        buttons +
        `</div>`
      );
    }

    return (
      `<aside class="sidebar">` +
      `<div class="geo-sidebar-top">` +
      `<div class="brand">` +
      BRAND_SVG +
      `<div class="geo-brand-text">` +
      `<span class="geo-brand-name">GEO Evidence</span>` +
      (showSub ? `<span class="geo-brand-sub" title="${esc(d.title)}">${esc(d.title)}</span>` : "") +
      `</div>` +
      `</div>` +
      `<span class="geo-offline-badge">` +
      `<span class="geo-offline-dot" aria-hidden="true"></span>` +
      `<span>${esc(t("Local offline", "本地离线", "本機離線", "ローカルオフライン", "로컬 오프라인"))}</span>` +
      `</span>` +
      `</div>` +
      `<nav class="nav" id="geo-primary-nav" aria-label="${esc(t("Dashboard navigation", "仪表盘导航", "儀表板導覽", "ダッシュボードナビゲーション", "대시보드 탐색"))}">` +
      renderGroup("growth", growthViews) +
      `<span class="geo-nav-sep" aria-hidden="true"></span>` +
      renderGroup("intelligence", intelViews) +
      `</nav>` +
      `<div class="geo-sidebar-foot">` +
      `<span>${esc(t("Generated", "生成于", "產生於", "生成", "생성"))}</span>` +
      `<span class="mono">${esc(formatUtcTimestamp(d.generatedAt))}</span>` +
      `</div>` +
      `</aside>`
    );
  }

  function renderTopbar(projects, project) {
    const d = safeData();
    const projectControl = projects.length > 0
      ? `<label class="geo-field">` +
        `<span class="geo-field-label">${esc(t("Project", "项目", "專案", "プロジェクト", "프로젝트"))}</span>` +
        `<select id="geo-project-select" class="control" aria-label="${esc(t("Project", "项目", "專案", "プロジェクト", "프로젝트"))}">` +
        projects
          .map(
            (p, idx) =>
              `<option value="${idx}"${idx === state.projectIndex ? " selected" : ""}>${esc(p.name || p.id || String(idx + 1))}</option>`
          )
          .join("") +
        `</select>` +
        `</label>`
      : "";

    const langControl =
      `<label class="geo-field">` +
      `<span class="geo-field-label">${esc(t("Language", "语言", "語言", "言語", "언어"))}</span>` +
      `<select id="geo-lang-select" class="control" aria-label="${esc(t("Language", "语言", "語言", "言語", "언어"))}">` +
      SUPPORTED_LANGS.map(
        (item) => `<option value="${esc(item.code)}"${lang === item.code ? " selected" : ""}>${esc(item.label)}</option>`
      ).join("") +
      `</select>` +
      `</label>`;

    const cutoffBadge =
      `<span class="geo-cutoff">` +
      `<span>${esc(t("Traffic through", "流量截至", "流量截至", "トラフィック終了日", "트래픽 종료일"))}</span>` +
      `<span class="mono">${esc(d.asOf ? `${d.asOf} UTC` : "—")}</span>` +
      `</span>`;

    return (
      `<header class="topbar">` +
      `<div class="toolbar">` +
      projectControl +
      cutoffBadge +
      langControl +
      `</div>` +
      `<div class="actions">` +
      `<button type="button" id="geo-export-btn" class="btn"${project ? "" : " disabled"}>` +
      ICONS.download +
      `<span>${esc(t("Export JSON", "导出 JSON", "匯出 JSON", "JSON 出力", "JSON 내보내기"))}</span>` +
      `</button>` +
      `<button type="button" id="geo-print-btn" class="btn geo-btn-primary"${project ? "" : " disabled"}>` +
      ICONS.print +
      `<span>${esc(t("Print / PDF", "打印 / PDF", "列印 / PDF", "印刷 / PDF", "인쇄 / PDF"))}</span>` +
      `</button>` +
      `</div>` +
      `</header>`
    );
  }

  function renderPageControls(view, project, roundIndex) {
    if (!project) return "";
    const parts = [];

    if (view.needsWindow) {
      const buttons = WINDOW_OPTIONS.map((days) => {
        const pressed = state.days === days;
        return (
          `<button type="button" class="geo-seg-btn" data-days="${days}" aria-pressed="${pressed ? "true" : "false"}">` +
          `${esc(windowLabel(days))}` +
          `</button>`
        );
      }).join("");
      parts.push(
        `<div class="geo-seg" role="group" aria-label="${esc(t("Time window", "时间窗口", "時間窗口", "集計期間", "기간 선택"))}">` +
        buttons +
        `</div>`
      );
    }

    if (view.needsRound) {
      const rounds = Array.isArray(project.rounds) ? project.rounds : [];
      if (rounds.length > 0) {
        const options = [];
        for (let i = rounds.length - 1; i >= 0; i--) {
          const r = rounds[i];
          const label = r.label ? `${r.label}${r.date ? ` (${r.date})` : ""}` : r.date || `#${i + 1}`;
          options.push(`<option value="${i}"${i === roundIndex ? " selected" : ""}>${esc(label)}</option>`);
        }
        parts.push(
          `<label class="geo-field">` +
          `<span class="geo-field-label">${esc(t("Round", "轮次", "輪次", "ラウンド", "라운드"))}</span>` +
          `<select id="geo-round-select" class="control" aria-label="${esc(t("Round", "轮次", "輪次", "ラウンド", "라운드"))}">${options.join("")}</select>` +
          `</label>`
        );
      } else {
        parts.push(
          `<span class="chip muted">${esc(t("No rounds", "暂无轮次", "尚無輪次", "ラウンドなし", "라운드 없음"))}</span>`
        );
      }
    }

    return parts.length ? `<div class="geo-head-controls">${parts.join("")}</div>` : "";
  }

  function renderProjectMeta(project) {
    if (!project) return "";
    const items = [];
    if (project.repo) {
      items.push(`<span class="mono">${esc(project.repo)}</span>`);
    }
    if (project.site) {
      const safeUrl = safeHttpUrl(project.site);
      if (safeUrl) {
        items.push(`<a href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">${esc(project.site)}</a>`);
      } else {
        items.push(`<span>${esc(project.site)}</span>`);
      }
    }
    return items.length ? `<div class="geo-project-meta">${items.join('<span aria-hidden="true">·</span>')}</div>` : "";
  }

  function renderMainContent(project) {
    const view = VIEW_MAP.get(state.view) || VIEWS[0];
    if (!project) {
      return (
        `<div class="page-head">` +
        `<div class="geo-head-title-wrap"><h1>${esc(view.label())}</h1></div>` +
        `</div>` +
        empty(
          t("No projects configured", "未配置项目", "尚未設定專案", "プロジェクトが未設定です", "구성된 프로젝트가 없습니다"),
          t(
            "Add at least one project to your dashboard configuration and rebuild.",
            "请在仪表盘配置文件中添加至少一个项目后重新构建。",
            "請在儀表板設定檔中新增至少一個專案後重新建置。",
            "ダッシュボード設定に1つ以上のプロジェクトを追加して再ビルドしてください。",
            "대시보드 구성 파일에 프로젝트를 하나 이상 추가한 뒤 다시 빌드하세요."
          )
        )
      );
    }

    const roundIndex = getRoundIndex(project);
    const metricKey = getMetricKey(project, state.days);
    const ctx = { days: state.days, roundIndex, metricKey };

    let bodyHtml;
    if (view.id === "prompts") {
      const round = roundIndex >= 0 ? project.rounds[roundIndex] : null;
      bodyHtml =
        renderPromptsFilterBar(round) +
        `<div id="geo-prompt-results">${renderPromptsResultsHtml(project, roundIndex)}</div>`;
    } else {
      bodyHtml = view.render(project, ctx);
    }

    return (
      `<div class="page-head">` +
      `<div class="geo-head-title-wrap">` +
      `<h1>${esc(view.label())}</h1>` +
      renderProjectMeta(project) +
      `</div>` +
      renderPageControls(view, project, roundIndex) +
      `</div>` +
      `<div id="geo-view-body">${bodyHtml}</div>`
    );
  }

  function renderFooter() {
    const d = safeData();
    const version = d.schemaVersion ? `v${d.schemaVersion}` : "v0.12.0";
    return (
      `<footer class="footer">` +
      `<span>GEO Evidence <span class="mono">${esc(version)}</span> · ${esc(t("Offline static report — no network requests or tracking", "离线静态报告 — 无网络请求与追踪", "離線靜態報告 — 無網路請求與追蹤", "オフライン静的レポート — 通信・追跡なし", "오프라인 정적 리포트 — 네트워크 요청 및 추적 없음"))}</span>` +
      `<span class="mono">${esc(t("Generated", "生成于", "產生於", "生成", "생성"))} ${esc(formatUtcTimestamp(d.generatedAt))}</span>` +
      `</footer>`
    );
  }

  function setupMobileNavScrollHints(navEl) {
    if (state.navObserver) {
      state.navObserver.disconnect();
      state.navObserver = null;
    }
    if (!navEl) return;
    if (typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("animation-timeline", "scroll()")) {
      return;
    }
    if (typeof IntersectionObserver !== "function") return;

    const buttons = navEl.querySelectorAll(".nav-btn");
    if (buttons.length < 2) return;
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    navEl.classList.add("geo-io-fallback");

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === first) {
            navEl.classList.toggle("geo-more-start", entry.intersectionRatio < 1);
          } else if (entry.target === last) {
            navEl.classList.toggle("geo-more-end", entry.intersectionRatio < 1);
          }
        }
      },
      { root: navEl, threshold: 1, rootMargin: "1px" }
    );
    observer.observe(first);
    observer.observe(last);
    state.navObserver = observer;
  }

  function scrollCurrentNavIntoView(root) {
    const activeBtn = root.querySelector('.nav-btn[aria-current="page"]');
    if (!activeBtn || typeof activeBtn.scrollIntoView !== "function") return;
    try {
      activeBtn.scrollIntoView({ block: "nearest", inline: "nearest", container: "nearest" });
    } catch {
      try {
        activeBtn.scrollIntoView({ block: "nearest", inline: "nearest" });
      } catch {
        // Ignore unsupported scrollIntoView options.
      }
    }
  }

  function syncOverviewMetricSelect(root, project) {
    if (!project || state.view !== "overview") return;
    const select = root.querySelector("#chart-metric");
    if (!select) return;
    const current = getMetricKey(project, state.days);
    if (select.value && select.value !== current) {
      state.metricByProject.set(getProjectKey(project), select.value);
    }
  }

  function render(focusSelector) {
    const root = document.getElementById("app");
    if (!root) return;

    const d = safeData();
    document.documentElement.lang = lang;
    document.title = d.title ? `${d.title} — GEO Evidence` : "GEO Evidence";

    const projects = getProjects();
    const project = getProject();

    root.innerHTML =
      `<a class="geo-skip-link" href="#main-content">${esc(t("Skip to content", "跳至正文", "跳至正文", "本文へスキップ", "본문으로 건너뛰기"))}</a>` +
      `<div class="shell">` +
      renderSidebar() +
      `<div class="main">` +
      renderTopbar(projects, project) +
      `<main id="main-content" class="content" tabindex="-1">` +
      `<div id="geo-screen-stage">${renderMainContent(project)}</div>` +
      `<div id="geo-print-report" class="print-only" aria-hidden="true"></div>` +
      `</main>` +
      renderFooter() +
      `</div>` +
      `</div>` +
      `<div id="geo-live-status" class="geo-sr-only" role="status" aria-live="polite"></div>`;

    setupMobileNavScrollHints(root.querySelector("#geo-primary-nav"));
    scrollCurrentNavIntoView(root);
    syncOverviewMetricSelect(root, project);

    if (focusSelector) {
      const target = root.querySelector(focusSelector);
      if (target && typeof target.focus === "function") {
        target.focus({ preventScroll: true });
      }
    }
  }

  function injectStyles() {
    if (document.getElementById("geo-app-shell-styles")) return;
    const styleEl = document.createElement("style");
    styleEl.id = "geo-app-shell-styles";
    styleEl.textContent = APP_CSS;
    document.head.appendChild(styleEl);
  }

  function bindEvents(root) {
    root.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      const navBtn = target.closest(".nav-btn[data-view]");
      if (navBtn) {
        const nextView = navBtn.getAttribute("data-view");
        if (nextView && VIEW_MAP.has(nextView)) {
          state.view = nextView;
          render(`.nav-btn[data-view="${nextView}"]`);
        }
        return;
      }

      const dayBtn = target.closest("[data-days]");
      if (dayBtn) {
        const nextDays = Number(dayBtn.getAttribute("data-days"));
        if (WINDOW_OPTIONS.includes(nextDays) && nextDays !== state.days) {
          state.days = nextDays;
          render(`[data-days="${nextDays}"]`);
        }
        return;
      }

      if (target.closest("#geo-print-btn")) {
        triggerPrint();
        return;
      }

      if (target.closest("#geo-export-btn")) {
        exportProjectJson();
        return;
      }

      if (target.closest("#geo-prompt-reset")) {
        state.promptSearch = "";
        state.promptType = "all";
        state.promptStatus = "all";
        const searchEl = document.getElementById("geo-prompt-search");
        const typeEl = document.getElementById("geo-prompt-type");
        const statusEl = document.getElementById("geo-prompt-status");
        if (searchEl) searchEl.value = "";
        if (typeEl) typeEl.value = "all";
        if (statusEl) statusEl.value = "all";
        updatePromptsResultsOnly();
        if (searchEl) searchEl.focus({ preventScroll: true });
      }
    });

    root.addEventListener("change", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;

      if (target.id === "geo-project-select") {
        const idx = Number(target.value);
        if (!Number.isNaN(idx)) {
          state.projectIndex = idx;
          state.promptSearch = "";
          state.promptType = "all";
          state.promptStatus = "all";
          render("#geo-project-select");
        }
        return;
      }

      if (target.id === "geo-lang-select") {
        lang = normalizeLang(target.value);
        render("#geo-lang-select");
        return;
      }

      if (target.id === "geo-round-select") {
        const project = getProject();
        const idx = Number(target.value);
        if (project && !Number.isNaN(idx)) {
          state.roundByProject.set(getProjectKey(project), idx);
          state.promptType = "all";
          render("#geo-round-select");
        }
        return;
      }

      if (target.id === "chart-metric") {
        const project = getProject();
        if (project && typeof target.value === "string") {
          state.metricByProject.set(getProjectKey(project), target.value);
          const viewBody = document.getElementById("geo-view-body");
          if (viewBody && state.view === "overview") {
            viewBody.innerHTML = safeCall("renderOverview", [project, state.days, target.value]);
            const nextSelect = document.getElementById("chart-metric");
            if (nextSelect) nextSelect.focus({ preventScroll: true });
          } else {
            render("#chart-metric");
          }
        }
        return;
      }

      if (target.id === "geo-prompt-type") {
        state.promptType = target.value;
        updatePromptsResultsOnly();
        return;
      }

      if (target.id === "geo-prompt-status") {
        state.promptStatus = target.value;
        updatePromptsResultsOnly();
      }
    });

    root.addEventListener("input", (event) => {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.id === "geo-prompt-search") {
        state.promptSearch = target.value;
        updatePromptsResultsOnly();
      }
    });

    root.addEventListener("keydown", (event) => {
      const target = event.target;
      if (
        event.key === "Escape" &&
        target instanceof HTMLInputElement &&
        target.id === "geo-prompt-search" &&
        target.value
      ) {
        event.preventDefault();
        target.value = "";
        state.promptSearch = "";
        updatePromptsResultsOnly();
      }
    });

    window.addEventListener("beforeprint", preparePrintReport);
    window.addEventListener("afterprint", clearPrintReport);
  }

  function init() {
    const d = safeData();
    lang = normalizeLang(typeof lang === "string" ? lang : d.lang);
    state.days = normalizePeriod(d.initialPeriod);
    injectStyles();
    const root = document.getElementById("app");
    if (!root) return;
    bindEvents(root);
    render(null);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
