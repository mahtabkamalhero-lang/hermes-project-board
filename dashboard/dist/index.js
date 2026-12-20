/* প্রজেক্ট বোর্ড — Hermes dashboard plugin. Plain IIFE, no build step: React and UI pieces come from the
   Hermes plugin SDK (window.__HERMES_PLUGIN_SDK__). Data: /api/plugins/project-board/ (dashboard/plugin_api.py). */
(function () {
  "use strict";

  var SDK = window.__HERMES_PLUGIN_SDK__;
  var React = SDK.React;
  var h = React.createElement;
  var hooks = SDK.hooks;
  var useState = hooks.useState, useEffect = hooks.useEffect, useCallback = hooks.useCallback;
  var C = SDK.components || {};
  var Button = C.Button || "button";
  var Input = C.Input || "input";

  var BASE = "/api/plugins/project-board";

  var COLUMNS = [
    { key: "focus", title: "ফোকাস", hint: "এই সপ্তাহে এগুলোই এগোবে (সর্বোচ্চ ৩টা)", accent: "border-t-rose-500", dot: "bg-rose-500" },
    { key: "maintenance", title: "রক্ষণাবেক্ষণ", hint: "শুধু জরুরি হলে", accent: "border-t-sky-500", dot: "bg-sky-500" },
    { key: "park", title: "পার্ক", hint: "আপাতত বন্ধ", accent: "border-t-amber-500", dot: "bg-amber-500" },
    { key: "idea", title: "আইডিয়া", hint: "পরে করব", accent: "border-t-violet-500", dot: "bg-violet-500" }
  ];
  var AREAS = { own: "নিজের", office: "অফিস", personal: "ব্যক্তিগত" };
  var STALE_DAYS = 14;

  /* ---------- helpers ---------- */

  function bn(n) {
    return String(n).replace(/[0-9]/g, function (d) { return "০১২৩৪৫৬৭৮৯"[d]; });
  }

  function ago(iso) {
    if (!iso) return null;
    var secs = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (secs < 3600) return "এইমাত্র";
    if (secs < 86400) return bn(Math.floor(secs / 3600)) + " ঘণ্টা আগে";
    var days = Math.floor(secs / 86400);
    if (days < 30) return bn(days) + " দিন আগে";
    return bn(Math.floor(days / 30)) + " মাস আগে";
  }

  function daysSince(iso) {
    return iso ? (Date.now() - new Date(iso).getTime()) / 86400000 : Infinity;
  }

  function cx() {
    return Array.prototype.filter.call(arguments, Boolean).join(" ");
  }

  async function readError(res) {
    try { var j = await res.json(); var d = j.detail; return (d && d.bn) || d || j.error || res.statusText; } catch (e) { return res.statusText; }
  }

  /* GET through the SDK (it carries the dashboard's auth). POST: the SDK's fetchJSON with an init object when it
     takes one, else a same-origin fetch with the session cookie. */
  async function api(path, body) {
    var url = BASE + path;
    if (body === undefined) return SDK.fetchJSON(url);
    var init = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
    if (SDK.fetchJSON && SDK.fetchJSON.length >= 2) return SDK.fetchJSON(url, init);
    init.credentials = "same-origin";
    var res = await fetch(url, init);
    if (!res.ok) throw new Error(await readError(res));
    return res.json();
  }

  /* ---------- card ---------- */

  function ProjectCard(props) {
    var p = props.project;
    var stale = p.status === "focus" && p.last_activity && daysSince(p.last_activity) > STALE_DAYS;
    return h("div", {
      draggable: true,
      onDragStart: function (e) { e.dataTransfer.setData("text/plain", p.id); e.dataTransfer.effectAllowed = "move"; },
      onClick: function () { props.onOpen(p); },
      className: cx(
        "group cursor-pointer rounded-xl border border-border bg-card p-3 shadow-sm transition",
        "hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md",
        props.selected && "ring-2 ring-primary"
      )
    },
      h("div", { className: "flex items-start gap-2" },
        h("span", { className: "text-xl leading-none" }, p.emoji || "📁"),
        h("div", { className: "min-w-0 flex-1" },
          h("div", { className: "truncate font-semibold text-foreground" }, p.name),
          h("div", { className: "mt-0.5 text-xs text-muted-foreground" }, AREAS[p.area] || "")
        )
      ),
      p.goal ? h("div", { className: "mt-2 text-sm text-foreground/90" },
        h("span", { className: "text-muted-foreground" }, "লক্ষ্য: "), p.goal) : null,
      p.next_step ? h("div", { className: "mt-1 text-sm" },
        h("span", { className: "text-muted-foreground" }, "পরের ধাপ: "),
        h("span", { className: "font-medium text-primary" }, p.next_step)) : null,
      h("div", { className: cx("mt-2 text-xs", stale ? "text-rose-500" : "text-muted-foreground") },
        p.last_activity ? "শেষ কাজ: " + ago(p.last_activity) : "এখনো কোনো কাজ লেখা হয়নি",
        stale ? " · অনেক দিন কাজ নেই" : "")
    );
  }

  /* ---------- column ---------- */

  function Column(props) {
    var col = props.col;
    var over = useState(false);
    var isOver = over[0], setOver = over[1];
    var limitNote = col.key === "focus"
      ? h("span", { className: cx("ml-auto rounded-full px-2 py-0.5 text-xs font-semibold",
          props.items.length > props.focusLimit ? "bg-rose-500/15 text-rose-500" : "bg-muted text-muted-foreground") },
          bn(props.items.length) + "/" + bn(props.focusLimit))
      : h("span", { className: "ml-auto rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground" }, bn(props.items.length));

    return h("section", {
      onDragOver: function (e) { e.preventDefault(); setOver(true); },
      onDragLeave: function () { setOver(false); },
      onDrop: function (e) { e.preventDefault(); setOver(false); var id = e.dataTransfer.getData("text/plain"); if (id) props.onDropTo(id, col.key); },
      className: cx("flex min-h-[320px] flex-col rounded-2xl border border-border border-t-4 bg-muted/30 p-3 transition",
        col.accent, isOver && "bg-primary/5 ring-2 ring-primary/40")
    },
      h("header", { className: "mb-1 flex items-center gap-2" },
        h("span", { className: cx("h-2.5 w-2.5 rounded-full", col.dot) }),
        h("h2", { className: "text-base font-bold text-foreground" }, col.title),
        limitNote),
      h("p", { className: "mb-3 text-xs text-muted-foreground" }, col.hint),
      h("div", { className: "flex flex-1 flex-col gap-2" },
        props.items.length ? props.items.map(function (p) {
          return h(ProjectCard, { key: p.id, project: p, selected: props.selectedId === p.id, onOpen: props.onOpen });
        }) : h("div", { className: "rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground" },
          "এখানে টেনে আনুন")),
      col.key === "idea" ? h(Button, {
        className: "mt-3 w-full", variant: "outline", size: "sm", onClick: props.onNew
      }, "+ নতুন প্রজেক্ট") : null
    );
  }

  /* ---------- editor ---------- */

  function Field(props) {
    var common = {
      value: props.value || "",
      onChange: function (e) { props.onChange(e.target.value); },
      className: "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/40",
      placeholder: props.placeholder || ""
    };
    return h("label", { className: "block" },
      h("span", { className: "mb-1 block text-xs font-medium text-muted-foreground" }, props.label),
      props.multiline ? h("textarea", Object.assign({ rows: props.rows || 3 }, common))
        : props.options ? h("select", common, Object.keys(props.options).map(function (k) {
            return h("option", { key: k, value: k }, props.options[k]);
          }))
        : h("input", common));
  }

  function Editor(props) {
    var draftState = useState(props.project);
    var draft = draftState[0], setDraft = draftState[1];
    useEffect(function () { setDraft(props.project); }, [props.project]);
    function set(k) { return function (v) { var n = Object.assign({}, draft); n[k] = v; setDraft(n); }; }
    var statusOptions = {};
    COLUMNS.forEach(function (c) { statusOptions[c.key] = c.title; });
    var isNew = !draft.id;

    return h("aside", { className: "flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-lg" },
      h("div", { className: "flex items-center gap-2" },
        h("span", { className: "text-2xl" }, draft.emoji || "📁"),
        h("h3", { className: "flex-1 text-lg font-bold" }, isNew ? "নতুন প্রজেক্ট" : draft.name),
        h("button", { className: "text-muted-foreground hover:text-foreground", onClick: props.onClose, title: "বন্ধ" }, "✕")),
      h("div", { className: "grid grid-cols-[1fr_5rem] gap-2" },
        h(Field, { label: "নাম", value: draft.name, onChange: set("name") }),
        h(Field, { label: "ইমোজি", value: draft.emoji, onChange: set("emoji") })),
      h("div", { className: "grid grid-cols-2 gap-2" },
        h(Field, { label: "অবস্থা", value: draft.status || "idea", onChange: set("status"), options: statusOptions }),
        h(Field, { label: "ধরন", value: draft.area || "own", onChange: set("area"), options: AREAS })),
      h(Field, { label: "এই মাসের লক্ষ্য", value: draft.goal, onChange: set("goal"), placeholder: "যেমন: মাসে ২০টা লিড" }),
      h(Field, { label: "পরের ধাপ", value: draft.next_step, onChange: set("next_step"), placeholder: "সবচেয়ে কাছের একটা কাজ" }),
      h(Field, { label: "নোট", value: draft.notes, onChange: set("notes"), multiline: true, rows: 4 }),
      props.error ? h("div", { className: "rounded-lg bg-rose-500/10 p-2 text-sm text-rose-500" }, props.error) : null,
      h("div", { className: "flex gap-2" },
        h(Button, { className: "flex-1", disabled: props.saving, onClick: function () { props.onSave(draft); } },
          props.saving ? "সেভ হচ্ছে…" : "সেভ"),
        isNew ? null : h(Button, { variant: "outline", disabled: props.saving, onClick: function () { props.onArchive(draft); } }, "আর্কাইভ"))
    );
  }

  /* ---------- page ---------- */

  function ProjectBoardPage() {
    var s = useState(null), board = s[0], setBoard = s[1];
    var e = useState(null), error = e[0], setError = e[1];
    var o = useState(null), open = o[0], setOpen = o[1];
    var sv = useState(false), saving = sv[0], setSaving = sv[1];
    var f = useState("all"), area = f[0], setArea = f[1];

    var reload = useCallback(function () {
      return api("/board").then(function (b) { setBoard(b); setError(null); })
        .catch(function (err) { setError("বোর্ড লোড হয়নি: " + (err && err.message ? err.message : err)); });
    }, []);
    useEffect(function () { reload(); }, [reload]);

    function save(draft) {
      setSaving(true); setError(null);
      var fields = { name: draft.name, emoji: draft.emoji, status: draft.status, area: draft.area,
                     goal: draft.goal, next_step: draft.next_step, notes: draft.notes };
      var call = draft.id ? api("/projects/" + encodeURIComponent(draft.id), fields) : api("/projects", fields);
      call.then(function () { setOpen(null); return reload(); })
        .catch(function (err) { setError(err && err.message ? err.message : String(err)); })
        .finally(function () { setSaving(false); });
    }

    function move(id, status) {
      var p = board.projects.find(function (x) { return x.id === id; });
      if (!p || p.status === status) return;
      setError(null);
      api("/projects/" + encodeURIComponent(id), { status: status }).then(reload)
        .catch(function (err) { setError(err && err.message ? err.message : String(err)); });
    }

    function archive(draft) {
      setSaving(true); /* no confirm dialog: an archived project stays in board.json and can be brought back */
      api("/projects/" + encodeURIComponent(draft.id) + "/archive", {}).then(function () { setOpen(null); return reload(); })
        .catch(function (err) { setError(err && err.message ? err.message : String(err)); })
        .finally(function () { setSaving(false); });
    }

    if (!board) {
      return h("div", { className: "p-8 text-muted-foreground" }, error || "বোর্ড লোড হচ্ছে…");
    }

    var projects = board.projects.filter(function (p) { return area === "all" || p.area === area; });
    var focusCount = board.projects.filter(function (p) { return p.status === "focus"; }).length;
    var limit = board.focus_limit || 3;

    return h("div", { className: "flex flex-col gap-5 p-6" },
      h("div", { className: "flex flex-wrap items-end gap-4" },
        h("div", { className: "flex-1" },
          h("h1", { className: "text-2xl font-bold tracking-tight" }, "প্রজেক্ট বোর্ড"),
          h("p", { className: "text-sm text-muted-foreground" },
            "সব প্রজেক্ট এক জায়গায়। একসাথে সর্বোচ্চ " + bn(limit) + "টা ফোকাসে — বাকিগুলো নিরাপদে অপেক্ষা করে।")),
        h("div", { className: "flex gap-1 rounded-full border border-border bg-muted/40 p-1" },
          [["all", "সব"], ["own", AREAS.own], ["office", AREAS.office], ["personal", AREAS.personal]].map(function (a) {
            return h("button", {
              key: a[0], onClick: function () { setArea(a[0]); },
              className: cx("rounded-full px-3 py-1 text-sm transition",
                area === a[0] ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")
            }, a[1]);
          })),
        h(Button, { onClick: function () { setOpen({ status: "idea", area: "own", emoji: "📁", name: "" }); } }, "+ নতুন প্রজেক্ট")),
      focusCount > limit ? h("div", { className: "rounded-xl bg-rose-500/10 p-3 text-sm text-rose-500" },
        "ফোকাসে " + bn(focusCount) + "টা প্রজেক্ট — " + bn(limit) + "টার বেশি হলে কোনোটাই ঠিকমতো এগোয় না।") : null,
      error && !open ? h("div", { className: "rounded-xl bg-rose-500/10 p-3 text-sm text-rose-500" }, error) : null,
      h("div", { className: cx("grid gap-4", open ? "lg:grid-cols-[1fr_22rem]" : "") },
        h("div", { className: "grid gap-4 md:grid-cols-2 xl:grid-cols-4" },
          COLUMNS.map(function (col) {
            return h(Column, {
              key: col.key, col: col, focusLimit: limit,
              items: projects.filter(function (p) { return p.status === col.key; }),
              selectedId: open && open.id, onOpen: setOpen, onDropTo: move,
              onNew: function () { setOpen({ status: "idea", area: "own", emoji: "📁", name: "" }); }
            });
          })),
        open ? h(Editor, { project: open, saving: saving, error: error, onClose: function () { setOpen(null); setError(null); },
                           onSave: save, onArchive: archive }) : null)
    );
  }

  window.__HERMES_PLUGINS__.register("project-board", ProjectBoardPage);
})();
