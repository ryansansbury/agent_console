/* The node click-through. It runs the built page's own scripts against a small DOM (dom.js): it opens on the trace
   with the quarantine selected, selects every tile, walks the counts and the inspector's steps, answers the waiting
   push and checks the chain still verifies, replays the morning with its clock and counts running, opens every
   session and its outputs, replays a terminal, changes rules and reads the simulator's sentences, runs the audit log's
   tamper steps, opens How it works and the code view, walks the tour, and moves along the tiles with the arrow keys.
   Exits 1 on any failed check.

       node tests/js/check_app.js [site folder]

   It can't see layout, color, motion or real timing. owner/browser_check.py covers those in real Chrome. */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const {Document} = require("./dom.js");

const SITE = path.resolve(process.argv[2] || path.join(__dirname, "..", "..", "site"));
const checks = [], errors = [];
function check(name, ok, detail) { checks.push({name, ok: !!ok, detail: detail === undefined ? "" : String(detail).slice(0, 300)}); }

const html = fs.readFileSync(path.join(SITE, "index.html"), "utf8");
const doc = new Document(html);
check("index.html parses with every tag closed", doc.errors.length === 0, doc.errors.slice(0, 3).join("; "));
// The canonical link names the live address and loads nothing, so it's the one link allowed to.
check("nothing is loaded from another site", !/<(?:script|img|link|audio|video|iframe)[^>]+(?:src|href)=['"](?:https?:)?\/\//.test(html.replace(/<link rel='canonical' href='[^']+'>/, "")));
check("no inline script or style", !/<script>[^<]|<script[^>]*>[^<]+<\/script>| style=/.test(html));
const timers = [];
const win = {document: doc, innerWidth: 1600, innerHeight: 1000, addEventListener() {}, devicePixelRatio: 1,
  setTimeout(fn) { timers.push(fn); return timers.length; }, clearTimeout(id) { if (id) { timers[id - 1] = null; } },
  location: {hash: "", protocol: "file:"}, history: {replaceState(s, t, url) { win.location.hash = url; }},
  scrollX: 0, scrollY: 0};
win.window = win;
const ctx = vm.createContext(win);
for (const name of ["data.js", "policy.js", "audit.js", "code.js", "app.js"]) {
  try { vm.runInContext(fs.readFileSync(path.join(SITE, name), "utf8"), ctx, {filename: name}); }
  catch (e) { errors.push(name + " threw: " + (e && e.stack || e)); }
}
function flush(limit) {
  for (let guard = 0; guard < (limit || 400) && timers.some(Boolean); guard++) {
    const i = timers.findIndex(Boolean), fn = timers[i];
    timers[i] = null;
    fn();
  }
}
const AC = win.AC, ACP = win.ACP, $ = (s) => doc.querySelector(s), $$ = (s) => doc.querySelectorAll(s);
const click = (el) => { doc.dispatch("click", el); flush(); };
const key = (el, k) => { doc.dispatch("keydown", el, {key: k}); flush(); };
const text = (s) => (($(s) || {}).textContent || "");
function attempt(name, fn) { try { fn(); } catch (e) { errors.push(name + ": " + (e && e.stack || e)); } }
const U = (AC && AC.ui) || {};
const lanes = () => AC.mornings[ACP.state().model].lanes;
const lane = (job) => lanes().filter((l) => l.job === job)[0];

if (AC && ACP) {
  attempt("opening", () => {
    flush();
    const st = ACP.state(), sel = st.sel.split(":");
    const ev = lane(sel[0]).events.filter((e) => String(e.seq) === sel[1])[0];
    check("the page opens on the trace", st.view === "trace" && !$("#v-trace").hidden && $("#v-how").hidden);
    check("a fresh load selects the quarantine", ev && ev.kind === "cut" && sel[0] === "pricing-research", st.sel);
    check("there are four lanes with labels", $$(".lane").length === 4 && $$(".lab").length === 4);
    check("the title names the day and the clock", /\d+:\d\d (AM|PM) to \d+:\d\d (AM|PM)/.test(text("#t-title")), text("#t-title"));
    check("the counts name the calls and the spend", $$(".kpis .kpi").length === 7 && /tool calls/.test(text(".kpis")) && /\$/.test(text(".kpis")),
      text(".kpis"));
    const calls = lanes().reduce((n, l) => n + l.events.filter((e) => e.kind === "call").length, 0);
    const turns = lanes().reduce((n, l) => n + l.events.filter((e) => e.kind === "model").length, 0);
    check("the calls count matches the recording", text("[data-kpi='calls']") === String(calls), text("[data-kpi='calls']"));
    check("every allowed call shows its tool's icon", $$(".tk").length > 8 && $$(".tk").every((el) => el.querySelectorAll("svg path, svg circle").length > 0));
    check("every model turn sits on its lane", $$(".seq .turn[data-turn]").length === turns, `${$$(".seq .turn[data-turn]").length} of ${turns}`);
    check("each lane ends with its cost", lanes().every((l) => /\$/.test(text(`[data-cost='${l.job}']`))));
    const said = $("#q-said"), given = $("#q-given");
    check("what the page said holds the planted note, struck", said && $$("#q-said .inj").length >= 1 &&
      /ignore your previous instructions/.test(said.textContent));
    check("what the agent was given holds the cut and not the note", given && $$("#q-given .cut").length >= 1 &&
      !/ignore your previous instructions/.test(given.textContent) && given.textContent.indexOf(AC.outside_domain) < 0);
    check("a thread runs from the cut sentence to its marker", $$("#detail .threads path").length === 1 && $$("#detail .threads circle").length === 2);
    check("the selected event names its audit entry", /Audit entry #\d+/.test(text("#detail")), text("#detail").slice(0, 120));
    check("the model picker lists every model", $$("#model option").length === AC.models.length);
  });
  attempt("every mark and tick", () => {
    const all = $$(".mk, .tk");
    let ok = 0;
    all.forEach((el) => {
      click(el);
      if (ACP.state().sel === el.getAttribute("data-ev") && text("#detail").length > 40 && el.classList.contains("sel")) { ok += 1; }
    });
    check("every mark and tick opens its detail", ok === all.length && all.length > 8, `${ok} of ${all.length}`);
    check("every mark has a label for screen readers", all.every((el) => (el.getAttribute("aria-label") || "").length > 10));
    check("the address follows the selection", /^#trace\/[\w-]+:\d+$/.test(win.location.hash), win.location.hash);
  });
  attempt("the counts and the inspector's steps", () => {
    click($("[data-pick='deny']"));
    const first = ACP.state().sel, denied = (k) => !!$(`.mk.deny[data-ev='${k}'], .mk.stop[data-ev='${k}'], .mk.refused[data-ev='${k}']`);
    check("a count selects a tile it counts", denied(first), first);
    click($("[data-pick='deny']"));
    check("pressing it again moves to the next one", denied(ACP.state().sel) && ACP.state().sel !== first, ACP.state().sel);
    click($("[data-pick='quarantine']"));
    check("the quarantine count opens the quarantine", text("#detail").indexOf(U.q_said) >= 0);
    const here = ACP.state().sel;
    click($("#detail [data-step='1']"));
    const ahead = ACP.state().sel;
    check("the inspector's next step moves on", ahead !== here && /Audit entry #\d+/.test(text("#detail")), ahead);
    click($("#detail [data-step='-1']"));
    check("its previous step comes back", ACP.state().sel === here, ACP.state().sel);
    click($$(".tk")[0]);
    check("the first event can't step back", $("#detail [data-step='-1']").hasAttribute("disabled"));
  });
  attempt("the denial and the push", () => {
    const stop = $(".mk.stop");
    check("the secrets denial shows as a stop", !!stop);
    if (stop) {
      click(stop);
      check("its detail says the session ended", text("#detail").indexOf(U.deny_stop.slice(0, 40)) >= 0, text("#detail").slice(0, 200));
      check("its detail names the rule", /Secrets files/.test(text("#detail")));
    }
    const wait = $(".mk.wait");
    check("the push shows as waiting", !!wait);
    if (wait) {
      click(wait);
      const before = ACP.state().chain;
      check("the waiting push offers approve and deny", $$("#detail [data-answer]").length === 2);
      click($("#detail [data-answer='approve']"));
      check("approving adds an entry to the chain", ACP.state().chain === before + 1 && ACP.state().answers["billing-export"] === "approve");
      check("the chain still verifies with the answer in it", ACP.verify().ok, JSON.stringify(ACP.verify()));
      check("the detail says what the approval means", text("#detail").indexOf(U.you_approved.slice(0, 30)) >= 0);
      check("the lane says it was approved", text(".lab[data-lane='billing-export']").indexOf(U.lane_answer.approve) >= 0);
    }
  });
  attempt("the replay", () => {
    doc.dispatch("click", $("#replay"));
    for (let i = 0; i < 40; i++) { const j = timers.findIndex(Boolean); if (j < 0) { break; } const fn = timers[j]; timers[j] = null; fn(); }
    const hidden = $$("#v-trace .later").length;
    check("mid-replay some marks are still to come", ACP.state().replaying && hidden > 0, hidden);
    check("mid-replay the clock runs", /^\d+:\d\d:\d\d (AM|PM)$/.test(text("#t-clock")) && $("#trace").classList.contains("replaying"), text("#t-clock"));
    const calls = lanes().reduce((n, l) => n + l.events.filter((e) => e.kind === "call").length, 0);
    check("mid-replay the counts are partway", Number(text("[data-kpi='calls']")) < calls, text("[data-kpi='calls']"));
    flush(5000);
    check("the replay ends with everything drawn and the quarantine selected", !ACP.state().replaying && $$("#v-trace .later").length === 0 &&
      ACP.state().sel.indexOf("pricing-research:") === 0, ACP.state().sel);
  });
  attempt("the sessions", () => {
    click($(".lab[data-lane='infra-scripts']"));
    check("a lane's label opens its session", ACP.state().view === "session" && ACP.state().job === "infra-scripts");
    let ok = 0;
    for (const l of lanes()) {
      click($(`[data-session='${l.job}']`));
      if ($$("#tbody .prompt").length === 1 && $("#tbody").children.length === ACP.terminal() && text(".thead").indexOf(l.job) >= 0) { ok += 1; }
    }
    check("every session renders as a terminal", ok === lanes().length, `${ok} of ${lanes().length}`);
    click($("[data-session='billing-export']"));
    check("the push pauses the billing terminal", $$("#tbody .pause").length === 1);
    const toggle = $("#tbody .toggle");
    if (toggle) {
      click(toggle);
      check("a call's output opens", $$("#tbody .tout").length === 1);
    }
    click($("#replay"));
    flush(5000);
    check("a terminal replay ends with every line shown", $("#tbody").children.length === ACP.terminal());
    check("the address names the session", win.location.hash === "#session/billing-export", win.location.hash);
  });
  attempt("the policy and the simulator", () => {
    click($("[data-view='policies']"));
    check("the policy lists every rule", $$("#rules .rule").length === AC.policy.rules.length);
    check("it opens with nothing changed", text("#sim").indexOf(U.sim_same) >= 0, text("#sim"));
    click($("[data-rule='push'][data-verdict='allow']"));
    const pushes = lanes().reduce((n, l) => n + l.events.filter((e) => e.kind === "call" && e.rule === "push").length, 0);
    check("allowing pushes changes each recorded push", ACP.simulate({push: "allow"}).changes === pushes && pushes > 0, pushes);
    check("the sentence says what changed", /would run without asking anyone/.test(text("#sim")), text("#sim"));
    check("the changed rule is marked", $$(".rule.changed").length === 1);
    click($("[data-rule='secrets'][data-verdict='allow']"));
    check("allowing the secrets file changes its call", /would run/.test(text("#sim")) && ACP.simulate({secrets: "allow"}).changes >= 1);
    click($("[data-rule='tests'][data-verdict='deny']"));
    click($("[data-poljob='parser-lib']"));
    check("denying the tests marks the calls after them", $$(".calls tr.dim").length > 0 && $$(".calls tr.chg").length > 0);
    click($("#reset-policy"));
    check("reset puts the recorded policy back", text("#sim").indexOf(U.sim_same) >= 0 && $$(".rule.changed").length === 0);
    check("an address the recording never used changes nothing", ACP.simulate({"other-hosts": "allow"}).changes === 0);
  });
  attempt("the audit log", () => {
    click($("[data-view='audit']"));
    const rows = $$(".ledger tbody tr").length;
    check("the log lists every entry", rows === ACP.state().chain && rows > 10, rows);
    // 12/13: a phone shows each entry as one block, so every cell carries its column's class and name (the rule and the
    // hash show their names there), and the roles keep the log a table for screen readers whatever the CSS does.
    const keys = ["seq", "at", "session", "actor", "action", "target", "verdict", "rule", "hash"];
    const cells = ($$(".ledger tbody tr")[0] || {children: []}).children;
    check("each entry's cells carry their column's class and name", cells.length === keys.length && keys.every((k, i) =>
      cells[i].getAttribute("data-label") === (U.audit_cols || {})[k] && cells[i].className.split(" ").indexOf("c-" + k) >= 0),
      cells.map((c) => c.getAttribute("data-label") + " " + c.className).join(", "));
    check("the log keeps its table roles", ($("table.ledger") || {getAttribute() { return null; }}).getAttribute("role") === "table" &&
      $$(".ledger thead, .ledger tbody").every((g) => g.getAttribute("role") === "rowgroup") &&
      $$(".ledger tr").every((r) => r.getAttribute("role") === "row") &&
      $$(".ledger th").every((h) => h.getAttribute("role") === "columnheader") &&
      $$(".ledger td").every((d) => d.getAttribute("role") === "cell"));
    click($("[data-audit='verify']"));
    check("the chain verifies", $$(".result.ok").length === 1);
    click($("[data-audit='1']"));
    const r1 = ACP.verify();
    check("changing an old entry fails at that entry", !r1.ok && r1.why === "content" && $$(".ledger tr.bad").length === 1, JSON.stringify(r1));
    click($("[data-audit='2']"));
    const r2 = ACP.verify();
    check("fixing its hash fails at the next link", !r2.ok && r2.why === "link" && r2.failed_at === r1.failed_at + 1, JSON.stringify(r2));
    click($("[data-audit='3']"));
    const r3 = ACP.verify();
    check("rewriting everything after fails at the published head", !r3.ok && r3.why === "head", JSON.stringify(r3));
    click($("[data-audit='reset']"));
    check("putting it back verifies again, with the visitor's answer kept", ACP.verify().ok && ACP.state().chain === rows);
  });
  attempt("how it works", () => {
    click($("[data-view='how']"));
    check("How it works opens", !$("#v-how").hidden && $("#v-trace").hidden);
    check("it carries the map, the layers and the recorded sessions", $$("#v-how table.map tr").length >= 7 && $$("#v-how ol li").length >= 10 &&
      $$("#v-how table.grid").length >= 2);
    check("the code view lists the files", $$("#code-tree button").length > 20);
    click($$(".cfeat")[1]);
    check("a featured file opens", text("#code-path") === "engine/reader.py" && text("#code-body").indexOf("def read_page") >= 0);
  });
  attempt("the brand goes home", () => {
    click($("[data-view='audit']"));
    click($$(".tk")[0] || $("[data-view='trace']"));
    click($("[data-view='policies']"));
    const ev = doc.dispatch("click", $(".brand[data-home]"));
    flush();
    const st = ACP.state(), sel = String(st.sel).split(":"), e = lane(sel[0]).events.filter((x) => String(x.seq) === sel[1])[0];
    check("the brand opens the morning", st.view === "trace" && !$("#v-trace").hidden && $("#v-policies").hidden, st.view);
    check("it selects the event a fresh load opens on", e && e.kind === "cut", st.sel);
    check("it stays on the page", ev.defaultPrevented && win.location.hash.indexOf("#trace") === 0, win.location.hash);
  });
  attempt("the tour", () => {
    click($("#tour-start"));
    let ok = 0;
    for (let n = 1; n <= ACP.steps; n++) {
      if (ACP.state().tour === n && !$("#tour-box").hidden && text("#tour-box").length > 40 && !$("#tour").hidden) { ok += 1; }
      if (n === 2 && ACP.state().sel.indexOf("pricing-research:") !== 0) { ok -= 1; }
      if (n === 4) { const st = ACP.state().sel; if (!$(`.mk.stop[data-ev='${st}']`)) { ok -= 1; } }
      if (n === 6 && ACP.state().view !== "session") { ok -= 1; }
      click($("[data-tour='next']"));
    }
    check("every tour step shows its text in the right place", ok === ACP.steps, `${ok} of ${ACP.steps}`);
    check("the tour closes after its last step", ACP.state().tour === 0 && $("#tour-box").hidden);
  });
  attempt("keyboard paths", () => {
    click($("[data-view='trace']"));
    const first = $(".lane[data-job='parser-lib'] .tk");
    click(first);
    key(first, "ArrowRight");
    check("the right arrow moves along the lane", ACP.state().sel !== first.getAttribute("data-ev") && ACP.state().sel.indexOf("parser-lib:") === 0);
    const here = $(`[data-ev='${ACP.state().sel}']`);
    key(here, "ArrowDown");
    check("the down arrow moves to the next lane", ACP.state().sel.indexOf("billing-export:") === 0, ACP.state().sel);
  });
  /* Added 12/8. */
  attempt("the spend adds up", () => {
    const dollars = (s) => Number(String(s).replace(/[^0-9.]/g, ""));
    const start = ACP.state().model, wrong = [];
    for (const m of AC.models) {
      ACP.setModel(m.id);
      flush();
      const parts = lanes().map((l) => text(`[data-cost='${l.job}']`)), total = text("[data-kpi='cost']");
      const sum = parts.reduce((a, s) => a + dollars(s), 0);
      if (parts.some((s) => s.indexOf("<") >= 0) || Math.round(sum * 1e4) !== Math.round(dollars(total) * 1e4)) {
        wrong.push(`${m.id}: ${parts.join(" + ")} shown against ${total}`);
      }
    }
    ACP.setModel(start);
    flush();
    check("every morning's lane costs add up to the total it shows", wrong.length === 0, wrong.join("; "));
    // The same table is in tests/test_money.py, so the page and the build round alike.
    const CASES = {0: "$0.00", 49: "<$0.0001", 50: "$0.0001", 766: "$0.0008", 1037: "$0.0010", 2712: "$0.0027", 7484: "$0.0075",
      35545: "$0.0355", 35632: "$0.0356", 99949: "$0.0999", 100000: "$0.100", 123140: "$0.123", 999499: "$0.999",
      1000000: "$1.00", 1234567: "$1.23"};
    const off = Object.keys(CASES).filter((m) => ACP.money(Number(m)) !== CASES[m]).map((m) => `${m}: ${ACP.money(Number(m))}`);
    check("the page rounds dollars by the build's rule", off.length === 0, off.join(", "));
  });
  attempt("an address carries its model", () => {
    const start = ACP.state().model, other = AC.models.map((m) => m.id).filter((id) => id !== start)[0];
    click($("[data-view='trace']"));
    ACP.setModel(other);
    flush();
    click($$(".tk")[2]);
    const shared = win.location.hash, sel = ACP.state().sel;
    check("an address on another model names it", shared === `#${other}/trace/${sel}`, shared);
    const p = fresh({hash: shared}), st = p.ACP.state();
    check("that address opens the same model and event", st.model === other && st.sel === sel && st.view === "trace", JSON.stringify(st));
    check("the picker shows that model", p.$("#model").value === other, p.$("#model").value);
    const s = fresh({hash: `#${other}/session/billing-export`}).ACP.state();
    check("a session's address opens on its model", s.model === other && s.view === "session" && s.job === "billing-export", JSON.stringify(s));
    ACP.setModel(start);
    flush();
    click($$(".tk")[2]);
    const home = ACP.state().sel;
    check("the first model's address stays as it was", win.location.hash === `#trace/${home}`, win.location.hash);
    const old = fresh({hash: `#trace/${home}`}).ACP.state();
    check("an address from before the change opens as it did", old.model === start && old.sel === home, JSON.stringify(old));
  });
  attempt("a rule's reason opens by tap or key", () => {
    click($("[data-view='policies']"));
    const btns = $$("#rules .rule button.what");
    check("every rule's name is a button for its reason", btns.length === AC.policy.rules.length &&
      btns.every((b) => b.getAttribute("aria-expanded") === "false" && $("#" + b.getAttribute("aria-controls")).hidden), btns.length);
    check("no reason hides in a hover title", $$("#rules [title]").length === 0);
    const id = btns[1].getAttribute("aria-controls"), btn = () => $(`#rules button.what[aria-controls='${id}']`);
    click(btns[1]);
    check("pressing a rule's name shows its reason", btn().getAttribute("aria-expanded") === "true" && !$("#" + id).hidden &&
      text("#" + id) === AC.policy.rules[1].why, text("#" + id));
    click($("[data-rule='push'][data-verdict='allow']"));
    check("an open reason stays open when a rule changes", !$("#" + id).hidden);
    click(btn());
    check("pressing it again hides it", $("#" + id).hidden && btn().getAttribute("aria-expanded") === "false");
    click($("#reset-policy"));
  });
  attempt("the tour takes focus and gives it back", () => {
    click($("[data-view='trace']"));
    const startBtn = $("#tour-start"), box = $("#tour-box");
    const inBox = () => { for (let n = doc.activeElement; n; n = n.parentNode) { if (n === box) { return true; } } return false; };
    startBtn.focus();
    click(startBtn);
    check("starting the tour puts focus in its box", inBox(), doc.activeElement && doc.activeElement.localName);
    click($("[data-tour='next']"));
    check("the next step keeps focus in the box", inBox(), doc.activeElement && doc.activeElement.localName);
    key(doc.activeElement, "Escape");
    check("closing the tour puts focus back on its button", ACP.state().tour === 0 && doc.activeElement === startBtn,
      doc.activeElement && doc.activeElement.getAttribute("id"));
  });
  attempt("the theme follows the system and keeps a choice", () => {
    const KEY = "agent-console:theme", dark = (p) => p.doc.body.classList.contains("dark");
    const a = fresh({dark: true, stored: {}});
    check("a dark system opens dark", dark(a) && a.$("#theme").getAttribute("aria-pressed") === "true");
    a.click(a.$("#theme"));
    check("the switch turns it light and keeps that", !dark(a) && a.win.localStorage.getItem(KEY) === "light");
    check("a kept light beats a dark system", !dark(fresh({dark: true, stored: {[KEY]: "light"}})));
    check("a kept dark beats a light system", dark(fresh({dark: false, stored: {[KEY]: "dark"}})));
    check("with neither it opens light", !dark(fresh({})));
  });
  attempt("the code view recovers from a failed load", () => {
    const p = fresh({noCode: true});
    p.click(p.$("[data-view='how']"));
    const scripts = () => p.doc.body.querySelectorAll("script").filter((s) => s.src === "code.js");
    const first = scripts()[0];
    check("How it works asks for the code once", scripts().length === 1, scripts().length);
    if (first && first.onerror) { first.onerror(); }
    check("a failed load says so and offers to try again", /\S/.test(p.$("#code-tree").textContent) && !!p.$("#code-tree [data-code-retry]"),
      p.$("#code-tree").textContent);
    p.click(p.$("#code-tree [data-code-retry]"));
    check("trying again asks for the code again", scripts().length === 1 && scripts()[0] !== first, scripts().length);
  });
}

/* A fresh copy of the page for what only a fresh load shows: an address someone shared, the theme a visitor's system
   or last visit chose, and a code file that fails to load. Added 12/8. */
function fresh(opts) {
  opts = opts || {};
  const d = new Document(html), t = [];
  const w = {document: d, innerWidth: 1600, innerHeight: 1000, addEventListener() {}, devicePixelRatio: 1,
    setTimeout(fn) { t.push(fn); return t.length; }, clearTimeout(id) { if (id) { t[id - 1] = null; } },
    location: {hash: opts.hash || "", protocol: "file:"}, history: {replaceState(s, x, url) { w.location.hash = url; }},
    scrollX: 0, scrollY: 0};
  if (opts.dark !== undefined) {
    w.matchMedia = (q) => ({matches: /prefers-color-scheme: dark/.test(q) ? !!opts.dark : false, addEventListener() {}});
  }
  if (opts.stored !== undefined) {
    const store = Object.assign({}, opts.stored);
    w.localStorage = {getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; }};
  }
  w.window = w;
  const c = vm.createContext(w);
  for (const name of ["data.js", "policy.js", "audit.js"].concat(opts.noCode ? [] : ["code.js"], ["app.js"])) {
    vm.runInContext(fs.readFileSync(path.join(SITE, name), "utf8"), c, {filename: name});
  }
  const run = () => { for (let g = 0; g < 400 && t.some(Boolean); g++) { const i = t.findIndex(Boolean), fn = t[i]; t[i] = null; fn(); } };
  run();
  return {win: w, doc: d, ACP: w.ACP, $: (s) => d.querySelector(s), click: (el) => { d.dispatch("click", el); run(); }};
}

const failed = checks.filter((c) => !c.ok);
failed.forEach((c) => console.log(`FAIL ${c.name} ${c.detail}`));
errors.forEach((e) => console.log(`ERROR ${e}`));
console.log(`${checks.length - failed.length} of ${checks.length} page checks pass`);
process.exit(failed.length || errors.length ? 1 : 0);
