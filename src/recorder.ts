import { createHash } from "node:crypto";
import { manualRunHash, type RunRow } from "./runs.js";

// Only the fields an operator needs to reproduce a run are embedded in the page.
const EXPOSED_FIELDS = [
  "run_id",
  "prompt_id",
  "prompt_type",
  "prompt_text",
  "platform",
  "model",
  "product_surface",
  "locale",
  "location_setting",
  "search_mode",
  "personalization_condition",
  "new_session",
] as const;

// Hashed (never embedded) so drafts and backups from another campaign or prompt set cannot be mixed in.
const FINGERPRINT_FIELDS = ["campaign_id", "prompt_set_version", ...EXPOSED_FIELDS] as const;

function cell(row: RunRow, key: string): string {
  if (!Object.prototype.hasOwnProperty.call(row, key)) {
    return "";
  }
  const value = row[key];
  return typeof value === "string" ? value : "";
}

function sha256(text: string, encoding: "hex" | "base64"): string {
  return createHash("sha256").update(text, "utf8").digest(encoding);
}

// JSON for a non-executed <script type="application/json"> block; escaping keeps it inert inside HTML.
function safeJson(value: unknown): string {
  return JSON.stringify(value).replace(
    /[<>&\u2028\u2029]/g,
    (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`
  );
}

const STYLE = String.raw`
:root{--bg:#f6f3ec;--paper:#fffdf8;--ink:#1c1b19;--muted:#625d53;--line:#ddd6c8;--accent:#0f5c56;--accent-ink:#fff;--ok:#22693a;--warn:#8a5200;--bad:#a3271f;--soft:#ece7db;
--serif:"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;--sans:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
@media (prefers-color-scheme:dark){:root{--bg:#151412;--paper:#1d1c19;--ink:#ece8df;--muted:#a8a295;--line:#38352f;--accent:#6fc7bd;--accent-ink:#0c1f1d;--ok:#7fcf97;--warn:#e0b060;--bad:#f08a80;--soft:#26241f}}
*{box-sizing:border-box}
[hidden]{display:none!important}
html{color-scheme:light dark}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 var(--sans);-webkit-text-size-adjust:100%}
h1,h2,h3{font-family:var(--serif);font-weight:600;margin:0;line-height:1.2}
button,input,select,textarea{font:inherit;color:inherit}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.skip,.offscreen{position:absolute;left:-9999px;top:0}
.skip:focus{left:8px;top:8px;z-index:20;background:var(--paper);padding:8px 12px;border:1px solid var(--line)}
.btn{border:1px solid var(--line);background:var(--paper);border-radius:6px;padding:6px 12px;cursor:pointer;white-space:nowrap}
.btn:hover:not(:disabled){border-color:var(--accent)}
.btn:disabled{opacity:.45;cursor:not-allowed}
.btn.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-ink);font-weight:600}
.btn.small{padding:3px 9px;font-size:13px}
.top{position:sticky;top:0;z-index:10;display:flex;flex-wrap:wrap;align-items:center;gap:8px 20px;padding:10px 20px;background:var(--paper);border-bottom:1px solid var(--line)}
.top h1{font-size:19px;letter-spacing:-.01em}
.save-state{margin:0;font-size:12px;color:var(--muted)}
.progress{flex:1 1 220px;display:flex;align-items:center;gap:10px;font-size:13px;color:var(--muted);min-width:0}
progress{flex:1 1 80px;min-width:60px;height:6px;border:0;border-radius:3px;background:var(--soft);overflow:hidden;appearance:none;-webkit-appearance:none}
progress::-webkit-progress-bar{background:var(--soft)}
progress::-webkit-progress-value{background:var(--accent)}
progress::-moz-progress-bar{background:var(--accent)}
.tools{display:flex;flex-wrap:wrap;gap:6px}
.alert{margin:0;padding:10px 20px;background:var(--bad);color:#fff;font-weight:600}
@media (prefers-color-scheme:dark){.alert{color:#1d0f0d}}
.side{background:var(--paper);border-bottom:1px solid var(--line);display:none}
.side.open{display:block}
.filters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding:12px 16px 8px}
.filters label{font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:var(--muted);display:grid;gap:3px}
select,textarea,input[type=text]{width:100%;border:1px solid var(--line);border-radius:6px;background:var(--paper);padding:7px 9px}
select{padding:5px 6px;text-transform:none;letter-spacing:0;font-size:13px}
.count{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:0 16px 8px;font-size:12px;color:var(--muted)}
.list{list-style:none;margin:0;padding:0;border-top:1px solid var(--line);max-height:50vh;overflow:auto}
.list li{border-bottom:1px solid var(--line)}
.list .none{padding:14px 16px;color:var(--muted)}
.item{display:grid;grid-template-columns:2.2em minmax(0,1fr) auto;gap:8px;align-items:start;width:100%;text-align:left;border:0;border-left:3px solid transparent;background:none;padding:9px 14px 9px 11px;cursor:pointer}
.item:hover{background:var(--soft)}
.item[aria-current=true]{border-left-color:var(--accent);background:var(--soft)}
.item .num{font-family:var(--serif);color:var(--muted);font-variant-numeric:tabular-nums}
.item strong{display:block;font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.item .snip{display:block;font-size:12px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tag{display:inline-block;font-size:11px;line-height:1.5;padding:0 7px;border-radius:99px;border:1px solid var(--line);color:var(--muted);white-space:nowrap}
.tag[data-s=valid]{color:var(--ok);border-color:currentColor}
.tag[data-s=draft],.tag[data-s=skipped]{color:var(--warn);border-color:currentColor}
.tag[data-s=error],.tag[data-s=incomparable]{color:var(--bad);border-color:currentColor}
.main{padding:22px 20px 90px;min-width:0}
.sheet{max-width:780px;margin:0 auto}
.eyebrow{margin:0 0 4px;font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);display:flex;gap:10px;align-items:center}
.sheet h2{font-size:26px;letter-spacing:-.015em;overflow-wrap:anywhere}
.sheet h2:focus{outline:none}
.meta{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px 18px;margin:14px 0 18px;padding:12px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.meta div{min-width:0}
.meta dt{font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:var(--muted)}
.meta dd{margin:0;overflow-wrap:anywhere}
.row{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:6px}
.row h3,.field>label,legend{font-family:var(--serif);font-size:16px;font-weight:600;padding:0}
.prompt{margin:0 0 22px;padding:14px 16px;background:var(--paper);border:1px solid var(--line);border-left:3px solid var(--accent);border-radius:4px;font:16px/1.55 var(--serif);white-space:pre-wrap;overflow-wrap:anywhere;max-height:40vh;overflow:auto}
.field{margin:0 0 18px;padding:0;border:0;min-width:0}
.field>label,legend{display:block;margin-bottom:4px}
.hint{margin:0 0 6px;font-size:13px;color:var(--muted)}
.err{margin:5px 0 0;font-size:13px;font-weight:600;color:var(--bad);white-space:pre-wrap}
textarea{resize:vertical;line-height:1.5}
#f-urls,#f-run_at{font-family:var(--mono);font-size:13px}
[aria-invalid=true]{border-color:var(--bad)}
.seg{display:flex;flex-wrap:wrap;gap:6px}
.seg label{position:relative;cursor:pointer}
.seg input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}
.seg span{display:block;padding:5px 14px;border:1px solid var(--line);border-radius:99px;background:var(--paper)}
.seg input:checked+span{background:var(--accent);border-color:var(--accent);color:var(--accent-ink);font-weight:600}
.seg input:focus-visible+span{outline:2px solid var(--accent);outline-offset:2px}
.inline{display:flex;gap:8px}
.inline input{flex:1;min-width:0}
.actions{position:sticky;bottom:0;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:12px 0;background:var(--bg);border-top:1px solid var(--line)}
.actions .spacer{flex:1}
.actions kbd{font:11px var(--mono);color:var(--muted)}
.hints{margin-top:26px;font-size:13px;color:var(--muted)}
.hints summary{cursor:pointer;font-weight:600;color:var(--ink)}
.hints ul{margin:8px 0 0;padding-left:18px}
.hints li{margin-bottom:4px}
.toast{position:fixed;pointer-events:none;margin:0;left:50%;bottom:76px;width:max-content;transform:translateX(-50%);z-index:30;max-width:min(92vw,560px);padding:9px 16px;border-radius:8px;background:var(--ink);color:var(--bg);font-size:14px;box-shadow:0 6px 24px rgba(0,0,0,.25);overflow-wrap:anywhere}
.toast:empty{display:none}
.toast[data-kind=bad]{background:var(--bad);color:#fff}
@media (prefers-color-scheme:dark){.toast[data-kind=bad]{color:#1d0f0d}}
@media (min-width:900px){
body{display:grid;grid-template-rows:auto auto minmax(0,1fr);height:100vh;height:100dvh}
.top{position:static}
#menu{display:none}
.layout{grid-row:3;display:grid;grid-template-columns:330px minmax(0,1fr);min-height:0}
.side,.side.open{display:flex;flex-direction:column;min-height:0;border-bottom:0;border-right:1px solid var(--line)}
.list{flex:1;max-height:none}
.main{overflow:auto;padding:28px 36px 0;scroll-padding-bottom:76px}
}
@media (max-width:899px){.top{position:static}.actions kbd{display:none}.main{padding-bottom:0}}
@media (max-width:520px){.top{padding:8px 12px}.main{padding:16px 12px 0}.sheet h2{font-size:21px}.btn{padding:6px 9px;font-size:13px}}
@media (prefers-reduced-motion:reduce){*{scroll-behavior:auto!important}}
`;

const BODY = String.raw`
<a class="skip" href="#editor">Skip to recorder</a>
<header class="top">
  <div>
    <h1>Answer recorder</h1>
    <p class="save-state" id="save-state">Nothing saved yet</p>
  </div>
  <div class="progress">
    <progress id="bar" max="1" value="0" aria-labelledby="progress-text"></progress>
    <span id="progress-text"></span>
  </div>
  <div class="tools">
    <button type="button" class="btn" id="menu" aria-controls="sidebar" aria-expanded="false">Questions</button>
    <button type="button" class="btn primary" id="dl-answers">Download answers.json</button>
    <button type="button" class="btn" id="dl-backup">Download backup</button>
    <button type="button" class="btn" id="restore">Restore backup</button>
    <input type="file" id="restore-file" accept="application/json,.json" aria-label="Backup file to restore" hidden>
  </div>
</header>
<p class="alert" id="alert" role="alert" hidden></p>
<div class="layout">
  <nav class="side" id="sidebar" aria-label="Questions">
    <div class="filters">
      <label>Platform<select id="flt-platform"><option value="">All</option></select></label>
      <label>Locale<select id="flt-locale"><option value="">All</option></select></label>
      <label>Status<select id="flt-status">
        <option value="">All</option>
        <option value="open">Not completed</option>
        <option value="pending">To do</option>
        <option value="draft">Draft</option>
        <option value="skipped">Skipped</option>
        <option value="valid">Done (valid)</option>
        <option value="error">Error</option>
        <option value="incomparable">Incomparable</option>
      </select></label>
    </div>
    <div class="count"><span id="flt-count" role="status"></span><button type="button" class="btn small" id="flt-reset">Reset filters</button></div>
    <ol class="list" id="list"></ol>
  </nav>
  <main class="main" id="editor" tabindex="-1">
    <div class="sheet">
      <p id="empty" hidden>This plan contains no web or app runs to record.</p>
      <article id="sheet">
        <p class="eyebrow"><span id="q-pos"></span><span class="tag" id="q-tag"></span></p>
        <h2 id="q-title" tabindex="-1"></h2>
        <dl class="meta" id="q-meta"></dl>
        <div class="row"><h3 id="prompt-h">Prompt</h3><button type="button" class="btn small" id="copy">Copy prompt</button></div>
        <pre class="prompt" id="q-prompt" tabindex="0" aria-labelledby="prompt-h"></pre>
        <form id="form" novalidate autocomplete="off">
          <fieldset class="field">
            <legend>Outcome</legend>
            <p class="hint">Valid: the product answered under the planned conditions. Error: no usable answer (outage, login wall, blocked). Incomparable: it answered, but the conditions differed from the plan.</p>
            <div class="seg">
              <label><input type="radio" name="outcome" value="valid"><span>Valid</span></label>
              <label><input type="radio" name="outcome" value="error"><span>Error</span></label>
              <label><input type="radio" name="outcome" value="incomparable"><span>Incomparable</span></label>
            </div>
          </fieldset>
          <div class="field" id="box-reason">
            <label for="f-reason">Reason (required)</label>
            <textarea id="f-reason" name="reason" rows="2" aria-describedby="err-reason"></textarea>
            <p class="err" id="err-reason" hidden></p>
          </div>
          <div class="field">
            <label for="f-answer" id="lbl-answer">Answer</label>
            <p class="hint" id="hint-answer">Paste the full answer exactly as shown. It is stored as plain text.</p>
            <textarea id="f-answer" name="answer" rows="10" spellcheck="false" aria-describedby="hint-answer err-answer"></textarea>
            <p class="err" id="err-answer" hidden></p>
          </div>
          <div class="field">
            <label for="f-urls">Citation URLs (optional)</label>
            <p class="hint" id="hint-urls">One http(s) URL per line, in the order shown. No embedded credentials or "|" characters.</p>
            <textarea id="f-urls" name="urls" rows="4" spellcheck="false" wrap="off" aria-describedby="hint-urls err-urls"></textarea>
            <p class="err" id="err-urls" hidden></p>
          </div>
          <fieldset class="field" id="box-search" aria-describedby="err-search">
            <legend>Did the product search the web or trigger an AI answer?</legend>
            <div class="seg">
              <label><input type="radio" name="search" value="yes"><span>Yes</span></label>
              <label><input type="radio" name="search" value="no"><span>No</span></label>
              <label><input type="radio" name="search" value="unknown"><span>Unknown</span></label>
            </div>
            <p class="err" id="err-search" hidden></p>
          </fieldset>
          <div class="field">
            <label for="f-run_at">Run time</label>
            <p class="hint" id="hint-run_at">Filled in automatically when you start recording. Edit it if the run happened at another time (ISO 8601 with timezone).</p>
            <div class="inline">
              <input type="text" id="f-run_at" name="run_at" inputmode="text" spellcheck="false" placeholder="2026-01-31T14:05:00+01:00" aria-describedby="hint-run_at err-run_at">
              <button type="button" class="btn" id="now">Now</button>
            </div>
            <p class="err" id="err-run_at" hidden></p>
          </div>
          <div class="actions">
            <button type="button" class="btn" id="back">Back</button>
            <button type="button" class="btn" id="skip">Skip for now</button>
            <span class="spacer"></span>
            <kbd>Ctrl/⌘ + Enter</kbd>
            <button type="submit" class="btn primary" id="save">Save &amp; next</button>
          </div>
        </form>
      </article>
      <details class="hints">
        <summary>Privacy, resuming and importing</summary>
        <ul>
          <li>This page works offline and makes no network requests. Nothing you enter leaves this device unless you share a downloaded file.</li>
          <li>Drafts are saved automatically in this browser's local storage for this plan. Anyone using this browser profile can read them; clear this page's site data to remove them.</li>
          <li>To resume, reopen this same file in the same browser and profile. Private windows and cleared site data do not keep drafts.</li>
          <li>To move to another browser or keep a safety copy, download a backup and restore it in the recorder generated for the same plan. If the plan has changed since, only runs that are still identical are recovered, and you are told how many were ignored.</li>
          <li>answers.json contains completed runs only, never drafts or skipped runs. Import it with the CLI import command using --partial; download it again later for the cumulative file.</li>
          <li>A completed run that you edit afterwards must be saved again before answers.json can be downloaded.</li>
          <li>Answers can contain personal or sensitive text shown by the product. Handle downloaded files accordingly.</li>
        </ul>
      </details>
    </div>
  </main>
</div>
<p class="toast" id="toast" role="status" aria-live="polite"></p>
`;

// Client script: no template literals (String.raw source), DOM writes only through textContent/properties.
const SCRIPT = String.raw`
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var plan = JSON.parse($("plan-data").textContent);
  var runs = plan.runs;
  var KEY_PREFIX = "geo-recorder:v2:";
  var KEY = KEY_PREFIX + plan.fingerprint;
  // Names the plan last saved for this campaign, so drafts can be offered after the plan is regenerated.
  var POINTER = plan.campaign ? "geo-recorder:campaign:v1:" + plan.campaign : "";
  var KIND = "geo-recorder-backup";
  var FIELDS = ["answer", "urls", "search", "reason", "run_at"];
  var TEXT_FIELDS = ["answer", "urls", "reason", "run_at"];
  var OUTCOMES = ["valid", "error", "incomparable"];
  var SEARCH = ["yes", "no", "unknown"];
  var LABELS = { pending: "To do", draft: "Draft", skipped: "Skipped", valid: "Done", error: "Error", incomparable: "Incomparable" };
  var META = [["Platform", "platform"], ["Model", "model"], ["Surface", "product_surface"], ["Locale", "locale"],
    ["Location", "location_setting"], ["Search mode", "search_mode"], ["Personalization", "personalization_condition"],
    ["New session", "new_session"], ["Prompt ID", "prompt_id"], ["Type", "prompt_type"]];
  var CONTROL = /[\u0000-\u001F\u007F-\u009F]/;
  var ISO = /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(?:[Zz]|([+-])(\d{2}):(\d{2}))$/;

  var form = $("form");
  var indexById = new Map();
  runs.forEach(function (r, i) { indexById.set(r.run_id, i); });
  var entries = new Map();
  var current = 0;
  var saveTimer = 0;
  var toastTimer = 0;

  // ---------- model ----------
  function blank() {
    return { answer: "", urls: "", search: "", run_at: "", outcome: "valid", reason: "", done: false, skipped: false,
      needsResave: false };
  }
  function hashOf(runId) { return runs[indexById.get(runId)].run_hash; }
  function entryAt(i) {
    var id = runs[i].run_id;
    var e = entries.get(id);
    if (!e) { e = blank(); entries.set(id, e); }
    return e;
  }
  function hasContent(e) {
    return e.outcome !== "valid" || e.search !== "" || TEXT_FIELDS.some(function (k) { return e[k].trim() !== ""; });
  }
  function statusOf(e) {
    if (!e) return "pending";
    if (e.done) return e.outcome;
    if (e.skipped) return "skipped";
    return hasContent(e) || e.needsResave ? "draft" : "pending";
  }
  function labelOf(e) { return e && e.needsResave ? "Save again" : LABELS[statusOf(e)]; }
  function sameEntry(a, b) {
    return FIELDS.concat(["outcome", "done", "skipped", "needsResave"]).every(function (k) { return a[k] === b[k]; });
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function nowIso() {
    var d = new Date();
    var off = -d.getTimezoneOffset();
    var a = Math.abs(off);
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" +
      pad(d.getMinutes()) + ":" + pad(d.getSeconds()) + (off < 0 ? "-" : "+") + pad(Math.floor(a / 60)) + ":" + pad(a % 60);
  }

  // ---------- validation (mirrors the CLI import rules) ----------
  function timeError(value) {
    var hint = " Use ISO 8601 with a timezone, for example 2026-01-31T14:05:00+01:00.";
    if (value === "") return "Run time is required." + hint;
    var m = ISO.exec(value);
    if (!m || CONTROL.test(value)) return "Run time is not valid." + hint;
    var year = +m[1], month = +m[2], day = +m[3];
    var leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    var days = month === 2 ? (leap ? 29 : 28) : (month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31);
    if (month < 1 || month > 12 || day < 1 || day > days || +m[4] > 23 || +m[5] > 59 || +m[6] > 59 ||
        (m[9] !== undefined && +m[9] > 23) || (m[10] !== undefined && +m[10] > 59) ||
        !isFinite(Date.parse(value.replace("t", "T").replace("z", "Z")))) {
      return "Run time is not a real calendar date or time.";
    }
    return "";
  }
  function urlError(url) {
    if (CONTROL.test(url)) return "contains control characters";
    if (url.indexOf("|") >= 0) return "must not contain \"|\"";
    var scheme = url.indexOf("://");
    if (scheme > 0 && url.slice(scheme + 3).split(/[/?#\\]/, 1)[0].indexOf("@") >= 0) return "must not contain embedded credentials";
    var parsed;
    try { parsed = new URL(url); } catch (err) { return "is not a valid URL"; }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "must use http:// or https://";
    if (!parsed.hostname) return "must include a hostname";
    if (parsed.username !== "" || parsed.password !== "") return "must not contain embedded credentials";
    return "";
  }
  // Returns { errors: {field: message}, record } where record is the answers.json shape.
  function validate(e, runId) {
    var errors = {};
    var urls = [];
    var urlProblems = [];
    e.urls.split(/\r?\n/).forEach(function (line, i) {
      var url = line.trim();
      if (url === "") return;
      var problem = urlError(url);
      if (problem) urlProblems.push("Line " + (i + 1) + " " + problem + "."); else urls.push(url);
    });
    if (urlProblems.length) errors.urls = urlProblems.join("\n");
    var runAt = e.run_at.trim();
    var timeProblem = timeError(runAt);
    if (timeProblem) errors.run_at = timeProblem;
    var record = { run_id: runId, run_hash: hashOf(runId), run_status: e.outcome, run_at: runAt };
    if (e.outcome === "valid") {
      if (e.answer.trim() === "") errors.answer = "Paste the answer, or choose Error or Incomparable.";
      if (SEARCH.indexOf(e.search) < 0) errors.search = "Choose Yes, No or Unknown.";
      record.answer = e.answer;
      record.citation_urls = urls;
      record.search_or_ai_triggered = e.search;
    } else {
      if (e.reason.trim() === "") errors.reason = "Give a short reason for this outcome.";
      record.reason = e.reason.trim();
      if (e.answer.trim() !== "") record.answer = e.answer;
      if (urls.length) record.citation_urls = urls;
      if (e.search) record.search_or_ai_triggered = e.search;
    }
    return { errors: errors, record: record };
  }
  function isClean(e, runId) { return Object.keys(validate(e, runId).errors).length === 0; }

  // ---------- snapshots (shared by autosave and backup files) ----------
  function snapshot() {
    var list = [];
    runs.forEach(function (r) {
      var e = entries.get(r.run_id);
      if (!e || statusOf(e) === "pending") return;
      list.push({ run_id: r.run_id, run_hash: r.run_hash, answer: e.answer, urls: e.urls, search: e.search, run_at: e.run_at,
        outcome: e.outcome, reason: e.reason, done: e.done, skipped: e.skipped, needsResave: e.needsResave });
    });
    return { kind: KIND, version: 2, fingerprint: plan.fingerprint, saved_at: new Date().toISOString(),
      current: runs.length ? runs[current].run_id : "", entries: list };
  }
  function isObject(v) { return typeof v === "object" && v !== null && !Array.isArray(v); }
  // Validates untrusted snapshot data; throws Error with a user-facing message.
  // Version 1 has no per-run hashes, so it loads only for exactly this plan. Version 2 keeps the entries whose
  // run_id and run_hash both match this plan and counts the rest as ignored.
  function readSnapshot(data) {
    if (!isObject(data) || data.kind !== KIND || (data.version !== 1 && data.version !== 2) ||
        typeof data.fingerprint !== "string" || !Array.isArray(data.entries)) {
      throw new Error("This file is not a recorder backup.");
    }
    var v2 = data.version === 2;
    if (!v2 && data.fingerprint !== plan.fingerprint) {
      throw new Error("This backup belongs to a different plan and was not loaded.");
    }
    var map = new Map();
    var seen = new Set();
    var demoted = 0;
    var ignored = 0;
    data.entries.forEach(function (raw, i) {
      var bad = function (why) { throw new Error("Backup entry " + (i + 1) + " is invalid: " + why + "."); };
      if (!isObject(raw) || typeof raw.run_id !== "string") bad("missing run_id");
      if (seen.has(raw.run_id)) bad("duplicate run_id");
      seen.add(raw.run_id);
      if (v2) {
        if (typeof raw.run_hash !== "string" || raw.run_hash === "" || raw.run_hash.length > 128) bad("missing run_hash");
      } else if (!indexById.has(raw.run_id)) {
        bad("run_id is not in this plan");
      }
      var e = blank();
      TEXT_FIELDS.forEach(function (k) { if (typeof raw[k] !== "string") bad(k + " must be text"); e[k] = raw[k]; });
      if (raw.search !== "" && SEARCH.indexOf(raw.search) < 0) bad("unknown search value");
      if (OUTCOMES.indexOf(raw.outcome) < 0) bad("unknown outcome");
      if (typeof raw.done !== "boolean" || typeof raw.skipped !== "boolean") bad("bad status flags");
      if (v2 && typeof raw.needsResave !== "boolean") bad("bad status flags");
      e.search = raw.search;
      e.outcome = raw.outcome;
      if (v2 && (!indexById.has(raw.run_id) || hashOf(raw.run_id) !== raw.run_hash)) { ignored++; return; }
      var resave = v2 && raw.needsResave;
      // A record only counts as completed if it still passes validation and was not edited after saving.
      e.done = raw.done && !resave && isClean(e, raw.run_id);
      if (raw.done && !resave && !e.done) demoted++;
      e.needsResave = resave || (raw.done && !e.done);
      e.skipped = raw.skipped && !e.done;
      if (statusOf(e) === "pending") return;
      map.set(raw.run_id, e);
    });
    return { version: data.version, exact: data.fingerprint === plan.fingerprint && ignored === 0, entries: map,
      ignored: ignored, current: indexById.has(data.current) ? indexById.get(data.current) : -1, demoted: demoted };
  }
  function runsWord(n) { return n + (n === 1 ? " run" : " runs"); }
  function tally(map) {
    var t = { done: 0, draft: 0, skipped: 0 };
    map.forEach(function (e) {
      var s = statusOf(e);
      if (e.done) t.done++; else if (s === "draft") t.draft++; else if (s === "skipped") t.skipped++;
    });
    return t;
  }

  // ---------- storage ----------
  function alertUser(text) { $("alert").textContent = text; $("alert").hidden = false; }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    var snap = snapshot();
    try {
      window.localStorage.setItem(KEY, JSON.stringify(snap));
      $("save-state").textContent = "Draft saved in this browser at " + new Date().toLocaleTimeString();
    } catch (err) {
      $("save-state").textContent = "Autosave is not working";
      alertUser("Autosave failed: browser storage is full, blocked or unavailable. Your work exists only in this tab. Download a backup now and after each change.");
      return;
    }
    // Only a plan that holds work becomes the campaign's recovery source; an empty one must not hide older drafts.
    if (POINTER && snap.entries.length) {
      try { window.localStorage.setItem(POINTER, plan.fingerprint); } catch (ignored) { /* best effort */ }
    }
  }
  function scheduleSave() {
    if (!saveTimer) saveTimer = setTimeout(save, 400);
  }
  function loadStored() {
    var raw = null;
    try { raw = window.localStorage.getItem(KEY) || window.localStorage.getItem("geo-recorder:v1:" + plan.fingerprint); } catch (err) {
      alertUser("Browser storage is unavailable, so drafts cannot be autosaved. Download backups to keep your work.");
      return;
    }
    if (raw) {
      try {
        var snap = readSnapshot(JSON.parse(raw));
        entries = snap.entries;
        if (snap.current >= 0) current = snap.current;
        if (snap.ignored) {
          try { window.localStorage.setItem(KEY + ":unmatched", raw); } catch (ignored) { /* best effort */ }
        }
        var t = tally(entries);
        if (entries.size || snap.ignored) {
          say("Restored your saved work: " + t.done + " completed, " + (t.draft + t.skipped) + " in progress." +
            (snap.demoted ? " " + snap.demoted + " need saving again." : "") +
            (snap.ignored ? " " + runsWord(snap.ignored) + " no longer matched this plan and were set aside." : ""));
        }
      } catch (err) {
        try { window.localStorage.setItem(KEY + ":unreadable", raw); } catch (ignored) { /* best effort */ }
        alertUser("A saved draft was found but could not be read, so it was set aside. Restore a backup if you have one.");
        return;
      }
    }
    if (!entries.size) offerRecovery();
  }
  // No work is stored for this exact plan: offer the still-matching drafts of the plan last saved for the same
  // campaign. Only the pointer and the one snapshot it names are read, and that snapshot is never changed.
  function offerRecovery() {
    if (!POINTER) return;
    var raw = null;
    try {
      var from = window.localStorage.getItem(POINTER) || "";
      if (!/^[0-9a-f]{64}$/.test(from) || from === plan.fingerprint) return;
      raw = window.localStorage.getItem(KEY_PREFIX + from);
    } catch (err) { return; }
    if (!raw) return;
    var snap;
    try { snap = readSnapshot(JSON.parse(raw)); } catch (err) { return; }
    var matched = snap.entries.size;
    if (snap.version !== 2 || !matched) return;
    var t = tally(snap.entries);
    if (!window.confirm("No saved work was found for this plan, but this browser holds drafts from an earlier version of it.\n\n" +
        runsWord(matched) + " still match this plan and can be recovered (" + t.done + " completed, " + (matched - t.done) +
        " in progress). " + runsWord(snap.ignored) + " no longer match and will be ignored.\n\n" +
        "Recover the matching runs now? The earlier saved copy is kept either way.")) {
      say("Earlier drafts were not recovered. They stay in this browser and are offered again until you record work for this plan.");
      return;
    }
    entries = snap.entries;
    if (snap.current >= 0) current = snap.current;
    save();
    say("Recovered " + runsWord(matched) + " from the earlier plan: " + t.done + " completed, " + (matched - t.done) +
      " in progress. " + runsWord(snap.ignored) + " ignored." + (snap.demoted ? " " + snap.demoted + " need saving again." : ""));
  }

  // ---------- feedback ----------
  function say(text, kind) {
    var toast = $("toast");
    clearTimeout(toastTimer);
    toast.textContent = text;
    toast.dataset.kind = kind || "";
    if (kind !== "bad") toastTimer = setTimeout(function () { toast.textContent = ""; }, 9000);
  }
  function showError(name, message) {
    var box = $("err-" + name);
    if (!box) return;
    box.textContent = message;
    box.hidden = !message;
    var control = $("f-" + name);
    if (control) { if (message) control.setAttribute("aria-invalid", "true"); else control.removeAttribute("aria-invalid"); }
  }

  // ---------- filters and navigation ----------
  function matches(i) {
    var r = runs[i];
    var platform = $("flt-platform").value, locale = $("flt-locale").value, status = $("flt-status").value;
    if (platform && r.platform !== platform) return false;
    if (locale && r.locale !== locale) return false;
    if (!status) return true;
    var e = entries.get(r.run_id);
    return status === "open" ? !(e && e.done) : statusOf(e) === status;
  }
  function previous(from) {
    for (var i = from - 1; i >= 0; i--) if (matches(i)) return i;
    return -1;
  }
  // Next unfinished run after "from" within the filter; skipped runs come back last.
  function nextOpen(from) {
    var fallback = -1;
    for (var k = 1; k < runs.length; k++) {
      var i = (from + k) % runs.length;
      var e = entries.get(runs[i].run_id);
      if (!matches(i) || (e && e.done)) continue;
      if (!(e && e.skipped)) return i;
      if (fallback < 0) fallback = i;
    }
    return fallback;
  }

  // ---------- rendering ----------
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function fillSelect(id, field) {
    var seen = new Set();
    runs.forEach(function (r) { seen.add(r[field]); });
    Array.from(seen).sort().forEach(function (value) {
      var option = el("option", "", value);
      option.value = value;
      $(id).appendChild(option);
    });
  }
  function renderList() {
    var list = $("list");
    list.textContent = "";
    var shown = 0;
    var currentItem = null;
    runs.forEach(function (r, i) {
      if (!matches(i)) return;
      shown++;
      var status = statusOf(entries.get(r.run_id));
      var button = el("button", "item");
      button.type = "button";
      button.dataset.index = String(i);
      if (i === current) { button.setAttribute("aria-current", "true"); currentItem = button; }
      button.appendChild(el("span", "num", String(i + 1)));
      var body = el("span");
      body.appendChild(el("strong", "", r.platform + " · " + r.locale));
      body.appendChild(el("span", "snip", r.prompt_text.slice(0, 140)));
      button.appendChild(body);
      var tag = el("span", "tag", labelOf(entries.get(r.run_id)));
      tag.dataset.s = status;
      button.appendChild(tag);
      var li = el("li");
      li.appendChild(button);
      list.appendChild(li);
    });
    if (!shown) list.appendChild(el("li", "none", "No questions match these filters."));
    $("flt-count").textContent = "Showing " + shown + " of " + runs.length;
    $("back").disabled = previous(current) < 0;
    return currentItem;
  }
  function renderProgress() {
    var t = tally(entries);
    $("bar").max = runs.length || 1;
    $("bar").value = t.done;
    $("progress-text").textContent = t.done + " of " + runs.length + " completed" +
      (t.draft ? " · " + t.draft + " draft" + (t.draft === 1 ? "" : "s") : "") + (t.skipped ? " · " + t.skipped + " skipped" : "");
    var status = statusOf(entries.get(runs[current].run_id));
    $("q-tag").textContent = labelOf(entries.get(runs[current].run_id));
    $("q-tag").dataset.s = status;
  }
  function refresh() { renderProgress(); return renderList(); }
  function setRadio(name, value) {
    form.querySelectorAll("input[name=" + name + "]").forEach(function (input) { input.checked = input.value === value; });
  }
  function getRadio(name) {
    var input = form.querySelector("input[name=" + name + "]:checked");
    return input ? input.value : "";
  }
  function renderConditional(outcome) {
    var valid = outcome === "valid";
    $("box-reason").hidden = valid;
    $("lbl-answer").textContent = valid ? "Answer" : "Answer (optional, if any was shown)";
  }
  function renderEditor() {
    var r = runs[current];
    var e = entryAt(current);
    $("q-pos").textContent = "Question " + (current + 1) + " of " + runs.length;
    $("q-title").textContent = r.run_id;
    var meta = $("q-meta");
    meta.textContent = "";
    META.forEach(function (pair) {
      var box = el("div");
      box.appendChild(el("dt", "", pair[0]));
      box.appendChild(el("dd", "", r[pair[1]] || "—"));
      meta.appendChild(box);
    });
    $("q-prompt").textContent = r.prompt_text;
    TEXT_FIELDS.forEach(function (k) { $("f-" + k).value = e[k]; });
    setRadio("outcome", e.outcome);
    setRadio("search", e.search);
    renderConditional(e.outcome);
    FIELDS.forEach(function (k) { showError(k, ""); });
  }
  function select(i, focus) {
    current = i;
    renderEditor();
    var item = refresh();
    if (item) item.scrollIntoView({ block: "nearest" });
    setMenu(false);
    $("editor").scrollTop = 0;
    if (focus) {
      $("q-title").focus({ preventScroll: true });
      if (window.innerWidth < 900) $("editor").scrollIntoView();
    }
    scheduleSave();
  }
  function setMenu(open) {
    $("sidebar").classList.toggle("open", open);
    $("menu").setAttribute("aria-expanded", String(open));
  }

  // ---------- editing ----------
  function readForm(e) {
    TEXT_FIELDS.forEach(function (k) { e[k] = $("f-" + k).value; });
    e.outcome = getRadio("outcome") || "valid";
    e.search = getRadio("search");
  }
  function onEdit(event) {
    var e = entryAt(current);
    $("toast").textContent = "";
    var before = statusOf(e);
    var print = function () { return JSON.stringify([e.answer, e.urls, e.reason, e.run_at, e.outcome, e.search]); };
    var was = print();
    readForm(e);
    // Blur fires a late "change" after saving or navigating; without a real difference it must not reopen a record.
    if (print() === was) return;
    var name = event.target && event.target.name;
    if (name !== "run_at" && e.run_at.trim() === "") { e.run_at = nowIso(); $("f-run_at").value = e.run_at; showError("run_at", ""); }
    if (name) showError(name, "");
    var reopened = e.done;
    if (reopened) {
      e.needsResave = true;
      say("Edited after saving. Save again to count this run as completed; answers.json cannot be downloaded until you do.");
    }
    e.done = false;
    e.skipped = false;
    renderConditional(e.outcome);
    scheduleSave();
    if (reopened || statusOf(e) !== before) refresh();
  }
  function onSave() {
    var id = runs[current].run_id;
    var e = entryAt(current);
    readForm(e);
    var errors = validate(e, id).errors;
    var invalid = FIELDS.filter(function (k) { showError(k, errors[k] || ""); return errors[k]; });
    if (invalid.length) {
      var first = $("f-" + invalid[0]) || form.querySelector("input[name=" + invalid[0] + "]");
      if (first) first.focus();
      say("Not saved as completed. Fix " + invalid.length + (invalid.length === 1 ? " field" : " fields") + " first; your draft is kept.", "bad");
      return;
    }
    e.run_at = e.run_at.trim();
    e.done = true;
    e.skipped = false;
    e.needsResave = false;
    save();
    var next = nextOpen(current);
    var left = runs.length - tally(entries).done;
    if (next >= 0) {
      select(next, true);
      say("Saved " + id + ". " + left + " left.");
    } else {
      $("f-run_at").value = e.run_at;
      refresh();
      say(left ? "Saved " + id + ". No unfinished questions match these filters; " + left + " remain in total."
        : "All " + runs.length + " runs are completed. Download answers.json to import them.");
    }
  }
  function onSkip() {
    var e = entryAt(current);
    readForm(e);
    if (!e.done) e.skipped = true;
    var next = nextOpen(current);
    if (next >= 0) { select(next, true); say(e.done ? "Moved on." : "Skipped for now. It will come back after the other open questions."); }
    else { refresh(); scheduleSave(); say("No other unfinished questions match these filters."); }
  }

  // ---------- clipboard and files ----------
  function copyFallback(text) {
    var area = el("textarea", "offscreen");
    area.value = text;
    area.setAttribute("readonly", "");
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
    area.remove();
    return ok;
  }
  function copyPrompt() {
    var text = runs[current].prompt_text;
    var report = function (ok) {
      if (ok) say("Prompt copied."); else say("Could not copy automatically. Select the prompt text and copy it manually.", "bad");
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { report(true); }, function () { report(copyFallback(text)); });
    } else {
      report(copyFallback(text));
    }
  }
  function download(name, value) {
    var url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2) + "\n"], { type: "application/json" }));
    var link = el("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function downloadAnswers() {
    readForm(entryAt(current));
    // A run completed and then edited has no trustworthy saved answer; exporting without it would silently drop it.
    var stale = [];
    runs.forEach(function (r, i) {
      var e = entries.get(r.run_id);
      if (e && e.needsResave) stale.push(i);
    });
    if (stale.length) {
      if (!matches(stale[0])) ["flt-platform", "flt-locale", "flt-status"].forEach(function (id) { $(id).value = ""; });
      select(stale[0], true);
      say("answers.json was not downloaded. " + runs[stale[0]].run_id + " was completed and then edited, so it must be saved again. " +
        "Check it and press Save & next" + (stale.length > 1 ? " (" + runsWord(stale.length - 1) + " more need the same)" : "") +
        ", then download again.", "bad");
      return;
    }
    var records = [];
    runs.forEach(function (r) {
      var e = entries.get(r.run_id);
      if (!e || !e.done) return;
      var result = validate(e, r.run_id);
      if (Object.keys(result.errors).length === 0) records.push(result.record);
    });
    if (!records.length) { say("Nothing to download yet. Complete a run with Save & next first.", "bad"); return; }
    download("answers.json", records);
    var open = runs.length - records.length;
    say("Downloaded answers.json with " + records.length + " completed " + (records.length === 1 ? "run" : "runs") + "." +
      (open ? " " + open + " unfinished " + (open === 1 ? "run is" : "runs are") + " not included; import with --partial." : ""));
  }
  function downloadBackup() {
    readForm(entryAt(current));
    save();
    download("recorder-backup-" + plan.fingerprint.slice(0, 8) + ".json", snapshot());
    say("Backup downloaded. It includes drafts, so keep it private.");
  }
  function restoreBackup(file) {
    if (file.size > 64 * 1024 * 1024) { say("That file is too large to be a recorder backup.", "bad"); return; }
    var reader = new FileReader();
    reader.onerror = function () { say("The backup file could not be read.", "bad"); };
    reader.onload = function () {
      var snap;
      try {
        var data;
        try { data = JSON.parse(String(reader.result)); } catch (err) { throw new Error("This file is not valid JSON."); }
        snap = readSnapshot(data);
      } catch (err) {
        say("Backup not restored. " + err.message, "bad");
        return;
      }
      var matched = snap.entries.size;
      if (!matched) {
        say("Backup not restored. It contains no saved runs that match this plan" +
          (snap.ignored ? " (" + runsWord(snap.ignored) + " did not match)." : "."), "bad");
        return;
      }
      var mine = tally(entries);
      var theirs = tally(snap.entries);
      var hadWork = mine.done + mine.draft + mine.skipped > 0;
      var resaveNote = snap.demoted ? " " + snap.demoted + " failed validation and need saving again." : "";
      if (!snap.exact) {
        // Backup of a changed plan: merge only, and never overwrite current work without asking.
        var added = [];
        var conflicts = [];
        snap.entries.forEach(function (e, id) {
          var own = entries.get(id);
          if (!own || statusOf(own) === "pending") added.push(id);
          else if (!sameEntry(own, e)) conflicts.push(id);
        });
        if (!window.confirm("This backup was made for a different version of this plan.\n\n" +
            runsWord(matched) + " in it match this plan and can be recovered; " + runsWord(snap.ignored) +
            " do not match and will be ignored.\n\n" + added.length + " will be added. " + conflicts.length +
            " differ from work already in this recorder" + (conflicts.length ? "; you will be asked before any of it is overwritten" : "") +
            ". The rest of your current work is not changed.\n\nContinue?")) {
          say("Restore cancelled. Your current work is unchanged.");
          return;
        }
        var overwrite = conflicts.length > 0 && window.confirm(
          runsWord(conflicts.length) + " in this recorder already hold different work, starting with " + conflicts[0] + ".\n\n" +
          "OK: overwrite them with the backup copy. This cannot be undone.\nCancel: keep your current work for them.");
        var take = overwrite ? added.concat(conflicts) : added;
        var counts = matched + " matched, " + snap.ignored + " ignored";
        if (!take.length) {
          say("Nothing restored (" + counts + "): " + (conflicts.length ? "your current work was kept for all " + conflicts.length + " that differ."
            : "the matching runs are already identical in this recorder."));
          return;
        }
        take.forEach(function (id) { entries.set(id, snap.entries.get(id)); });
        select(!hadWork && snap.current >= 0 ? snap.current : current, true);
        save();
        say("Backup merged (" + counts + "): " + added.length + " added, " + (overwrite ? conflicts.length + " overwritten."
          : conflicts.length + " kept as they were.") + resaveNote);
        return;
      }
      if (hadWork && !window.confirm(
        "Replace your current work (" + mine.done + " completed, " + (mine.draft + mine.skipped) + " in progress) with this backup (" +
        theirs.done + " completed, " + (theirs.draft + theirs.skipped) + " in progress)? This cannot be undone.")) {
        say("Restore cancelled. Your current work is unchanged.");
        return;
      }
      entries = snap.entries;
      select(snap.current >= 0 ? snap.current : 0, true);
      save();
      say("Backup restored: " + theirs.done + " completed, " + (theirs.draft + theirs.skipped) + " in progress." + resaveNote);
    };
    reader.readAsText(file);
  }

  // ---------- start ----------
  if (!runs.length) {
    $("sheet").hidden = true;
    $("empty").hidden = false;
    ["menu", "dl-answers", "dl-backup", "restore", "flt-reset"].forEach(function (id) { $(id).disabled = true; });
    $("progress-text").textContent = "0 of 0 completed";
    return;
  }
  fillSelect("flt-platform", "platform");
  fillSelect("flt-locale", "locale");
  loadStored();
  if (entryAt(current).done) { var start = nextOpen(current); if (start >= 0) current = start; }
  renderEditor();
  refresh();

  form.addEventListener("input", onEdit);
  form.addEventListener("change", onEdit);
  form.addEventListener("submit", function (event) { event.preventDefault(); onSave(); });
  form.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); onSave(); }
  });
  $("now").addEventListener("click", function () {
    $("f-run_at").value = nowIso();
    onEdit({ target: $("f-run_at") });
  });
  $("skip").addEventListener("click", onSkip);
  $("back").addEventListener("click", function () {
    readForm(entryAt(current));
    var i = previous(current);
    if (i >= 0) select(i, true);
  });
  $("copy").addEventListener("click", copyPrompt);
  $("list").addEventListener("click", function (event) {
    var button = event.target.closest ? event.target.closest("button.item") : null;
    if (button) select(Number(button.dataset.index), true);
  });
  ["flt-platform", "flt-locale", "flt-status"].forEach(function (id) {
    $(id).addEventListener("change", function () { renderList(); });
  });
  $("flt-reset").addEventListener("click", function () {
    ["flt-platform", "flt-locale", "flt-status"].forEach(function (id) { $(id).value = ""; });
    var item = renderList();
    if (item) item.scrollIntoView({ block: "nearest" });
  });
  $("menu").addEventListener("click", function () { setMenu(!$("sidebar").classList.contains("open")); });
  $("dl-answers").addEventListener("click", downloadAnswers);
  $("dl-backup").addEventListener("click", downloadBackup);
  $("restore").addEventListener("click", function () { $("restore-file").click(); });
  $("restore-file").addEventListener("change", function (event) {
    var file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (file) restoreBackup(file);
  });
  window.addEventListener("pagehide", function () { if (saveTimer) save(); });
  document.addEventListener("visibilitychange", function () { if (document.hidden && saveTimer) save(); });
  window.addEventListener("storage", function (event) {
    if (event.key === KEY) alertUser("This recorder is also open in another tab or window. Work in one tab only, or the tabs will overwrite each other's drafts.");
  });
})();
`;

export function renderRecorder(rows: RunRow[]): string {
  const runs = rows.map((row) => {
    const run: Record<string, string> = {};
    for (const field of EXPOSED_FIELDS) {
      run[field] = cell(row, field);
    }
    run.run_hash = manualRunHash(row);
    return run;
  });
  // Hashed campaign identity: lets the page find drafts of an earlier plan in the same campaign without embedding the id.
  const campaigns = Array.from(
    new Set(rows.map((row) => cell(row, "campaign_id")).filter((id) => id !== ""))
  ).sort();
  const campaign = campaigns.length
    ? sha256(JSON.stringify(["geo-recorder-campaign-v1", campaigns]), "hex")
    : "";
  const fingerprint = sha256(
    JSON.stringify([
      "geo-recorder-plan-v1",
      rows.map((row) => FINGERPRINT_FIELDS.map((field) => cell(row, field))),
    ]),
    "hex"
  );

  // Hash-pinned inline style/script and no other sources: the page cannot load or contact anything remote.
  const csp = [
    "default-src 'none'",
    `style-src 'sha256-${sha256(STYLE, "base64")}'`,
    `script-src 'sha256-${sha256(SCRIPT, "base64")}'`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex">
<title>Answer recorder</title>
<style>${STYLE}</style>
</head>
<body>${BODY}<script type="application/json" id="plan-data">${safeJson({ fingerprint, campaign, runs })}</script>
<script>${SCRIPT}</script>
</body>
</html>
`;
}
