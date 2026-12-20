/* Project Board — Hermes desktop plugin. Loaded uncompiled: no JSX, only '@hermes/plugin-sdk', 'react' and
   'react/jsx-runtime' can be imported. It looks like Hermes's own pages because it is built from the same pieces:
   the SDK's Button, Badge, Input, Textarea and SegmentedControl, and the host's page classes (portal-page-header)
   inside a [data-page-surface] .page-stage, the scope those classes need. Anything else is styled inline with the
   host's theme variables, because the host's Tailwind is compiled ahead of time.
   Data: ctx.rest('/…') → /api/plugins/project-board/… (dashboard/plugin_api.py beside this folder).
   Every word on the page exists in English and Bangla; the EN / বাং switch flips all of it at once. */
import { Badge, Button, Codicon, Input, ROUTES_AREA, SIDEBAR_NAV_AREA, SegmentedControl, Textarea } from '@hermes/plugin-sdk'
import { createElement as h, useCallback, useEffect, useState } from 'react'

const COLUMNS = [
  { key: 'focus', color: '#f43f5e' },
  { key: 'maintenance', color: '#0ea5e9' },
  { key: 'park', color: '#f59e0b' },
  { key: 'idea', color: '#8b5cf6' }
]
const AREA_KEYS = ['own', 'office', 'personal']
const STALE_DAYS = 14

const STRINGS = {
  en: {
    nav: 'Project Board', title: 'Project Board',
    subtitle: (n) => `All projects in one place. At most ${n} in Focus at a time — the rest wait safely.`,
    col: { focus: 'Focus', maintenance: 'Maintenance', park: 'Parked', idea: 'Ideas' },
    hint: { focus: 'Only these move this week (max 3)', maintenance: 'Only when urgent', park: 'Paused for now', idea: 'Later' },
    area: { own: 'Own', office: 'Office', personal: 'Personal' },
    all: 'All', newProject: '+ New project', newTitle: 'New project', dropHere: 'Drop here',
    goal: 'Goal: ', next: 'Next step: ', lastWork: 'Last worked: ', noWork: 'No work logged yet', stale: ' · idle for a long time',
    fName: 'Name', fEmoji: 'Emoji', fStatus: 'Status', fArea: 'Type', fGoal: "This month's goal", fNext: 'Next step', fNotes: 'Notes',
    phGoal: 'e.g. 20 leads a month', phNext: 'The nearest single task',
    save: 'Save', saving: 'Saving…', archive: 'Archive', close: 'Close',
    loading: 'Loading the board…', loadFail: 'Board did not load: ',
    tooMany: (n, l) => `${n} projects in Focus — with more than ${l}, none of them moves properly.`,
    justNow: 'just now', hours: (n) => `${n} h ago`, days: (n) => `${n} d ago`, months: (n) => `${n} mo ago`,
    unknown: 'Unknown problem'
  },
  bn: {
    nav: 'প্রজেক্ট বোর্ড', title: 'প্রজেক্ট বোর্ড',
    subtitle: (n) => `সব প্রজেক্ট এক জায়গায়। একসাথে সর্বোচ্চ ${n}টা ফোকাসে — বাকিগুলো নিরাপদে অপেক্ষা করে।`,
    col: { focus: 'ফোকাস', maintenance: 'রক্ষণাবেক্ষণ', park: 'পার্ক', idea: 'আইডিয়া' },
    hint: { focus: 'এই সপ্তাহে এগুলোই এগোবে (সর্বোচ্চ ৩টা)', maintenance: 'শুধু জরুরি হলে', park: 'আপাতত বন্ধ', idea: 'পরে করব' },
    area: { own: 'নিজের', office: 'অফিস', personal: 'ব্যক্তিগত' },
    all: 'সব', newProject: '+ নতুন প্রজেক্ট', newTitle: 'নতুন প্রজেক্ট', dropHere: 'এখানে টেনে আনুন',
    goal: 'লক্ষ্য: ', next: 'পরের ধাপ: ', lastWork: 'শেষ কাজ: ', noWork: 'এখনো কোনো কাজ লেখা হয়নি', stale: ' · অনেক দিন কাজ নেই',
    fName: 'নাম', fEmoji: 'ইমোজি', fStatus: 'অবস্থা', fArea: 'ধরন', fGoal: 'এই মাসের লক্ষ্য', fNext: 'পরের ধাপ', fNotes: 'নোট',
    phGoal: 'যেমন: মাসে ২০টা লিড', phNext: 'সবচেয়ে কাছের একটা কাজ',
    save: 'সেভ', saving: 'সেভ হচ্ছে…', archive: 'আর্কাইভ', close: 'বন্ধ',
    loading: 'বোর্ড লোড হচ্ছে…', loadFail: 'বোর্ড লোড হয়নি: ',
    tooMany: (n, l) => `ফোকাসে ${n}টা প্রজেক্ট — ${l}টার বেশি হলে কোনোটাই ঠিকমতো এগোয় না।`,
    justNow: 'এইমাত্র', hours: (n) => `${n} ঘণ্টা আগে`, days: (n) => `${n} দিন আগে`, months: (n) => `${n} মাস আগে`,
    unknown: 'অজানা সমস্যা'
  }
}

/* The chosen language lives in this browser (localStorage), shared by every plugin page (the Lifexa Queue reads the
   same key) and by the sidebar entries. 'project-board.lang' is the older key, still read once. */
const LANG_KEY = 'hermes-plugins.lang'
const langListeners = new Set()
let currentLang = (() => { try { return (localStorage.getItem(LANG_KEY) || localStorage.getItem('project-board.lang')) === 'en' ? 'en' : 'bn' } catch (e) { return 'bn' } })()

function setLang(lang) {
  currentLang = lang
  try { localStorage.setItem(LANG_KEY, lang) } catch (e) { /* storage blocked: keep it for this session only */ }
  langListeners.forEach((fn) => fn(lang))
}

function useLang() {
  const [lang, set] = useState(currentLang)
  useEffect(() => { langListeners.add(set); return () => { langListeners.delete(set) } }, [])
  return lang
}

const V = {
  text: 'var(--ui-text-primary, #f2f2f2)',
  text2: 'var(--ui-text-secondary, #bbb)',
  text3: 'var(--ui-text-tertiary, #999)',
  stroke: 'var(--portal-stroke-divider, var(--ui-stroke-secondary, rgba(255,255,255,.14)))',
  strokeStrong: 'var(--ui-stroke-primary, rgba(255,255,255,.28))',
  card: 'var(--ui-bg-elevated, #15152a)',
  panel: 'var(--ui-bg-card, rgba(255,255,255,.03))',
  hover: 'var(--portal-surface-row-hover, rgba(255,255,255,.04))',
  accent: 'var(--ui-accent, #8b5cf6)',
  danger: 'var(--ui-text-danger, #e11d48)',
  radius: 'var(--portal-radius-settings-card, 12px)'
}

/* ---------- helpers ---------- */

const num = (n, lang) => (lang === 'bn' ? String(n).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[d]) : String(n))

function ago(iso, lang) {
  if (!iso) return null
  const t = STRINGS[lang]
  const secs = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (secs < 3600) return t.justNow
  if (secs < 86400) return t.hours(num(Math.floor(secs / 3600), lang))
  const days = Math.floor(secs / 86400)
  if (days < 30) return t.days(num(days, lang))
  return t.months(num(Math.floor(days / 30), lang))
}

const daysSince = (iso) => (iso ? (Date.now() - new Date(iso).getTime()) / 86400000 : Infinity)

/* The SDK documents ctx.rest(path, { method, body }) → Promise<T> but not whether it parses JSON or how errors
   look, so accept a parsed value or a Response, and keep the server's `detail` on whatever error comes back. */
function makeApi(ctx) {
  return async function api(path, body) {
    const res = body === undefined ? await ctx.rest(path) : await ctx.rest(path, { method: 'POST', body })
    if (res && typeof res === 'object' && typeof res.json === 'function' && 'ok' in res) {
      if (!res.ok) {
        let msg = res.statusText
        let detail = null
        try { const j = await res.json(); detail = j.detail; msg = j.error || msg } catch (e) { /* keep statusText */ }
        const err = new Error(msg)
        err.detail = detail
        throw err
      }
      return res.json()
    }
    return typeof res === 'string' ? JSON.parse(res) : res
  }
}

/* The board answers errors with detail = { bn, en }; an older backend sends a plain string. */
function pickDetail(d, lang) {
  if (!d) return null
  if (typeof d === 'object') return String(d[lang] || d.bn || d.en || JSON.stringify(d))
  return String(d)
}

function errText(err, lang) {
  if (!err) return STRINGS[lang].unknown
  const d = pickDetail(err.detail || (err.body && err.body.detail) || (err.data && err.data.detail), lang)
  if (d) return d
  const msg = String(err.message || err)
  /* ctx.rest rejects with "<status>: <body>"; the board's own messages are the `detail` of that body */
  const m = msg.match(/^\d{3}:\s*(\{[\s\S]*\})\s*$/)
  if (m) {
    try { const j = JSON.parse(m[1]); const text = pickDetail(j.detail, lang); if (text) return text } catch (e) { /* not JSON: show as is */ }
  }
  return msg
}

/* ---------- small UI pieces: the host's own components ---------- */

function Count({ warn, children }) {
  return h(Badge, { variant: warn ? 'destructive' : 'muted', size: 'xs', style: { marginLeft: 'auto' } }, children)
}

function Segmented({ options, value, onChange }) {
  return h(SegmentedControl, { options: options.map(([id, label]) => ({ id, label })), value, onChange, sizing: 'content' })
}

/* ---------- card ---------- */

function ProjectCard({ project: p, selected, onOpen, lang }) {
  const t = STRINGS[lang]
  const [hover, setHover] = useState(false)
  const stale = p.status === 'focus' && p.last_activity && daysSince(p.last_activity) > STALE_DAYS
  return h('div', {
    draggable: true,
    onDragStart: (e) => { e.dataTransfer.setData('text/plain', p.id); e.dataTransfer.effectAllowed = 'move' },
    onClick: () => onOpen(p),
    onMouseEnter: () => setHover(true),
    onMouseLeave: () => setHover(false),
    style: {
      cursor: 'pointer', borderRadius: 10, padding: 12, background: hover ? V.hover : V.card,
      border: '1px solid ' + (selected ? V.accent : V.stroke),
      boxShadow: selected ? '0 0 0 1px ' + V.accent : 'none', transition: 'background .12s ease, border-color .12s ease'
    }
  },
    h('div', { style: { display: 'flex', gap: 8, alignItems: 'flex-start' } },
      h('span', { style: { fontSize: 20, lineHeight: 1 } }, p.emoji || '📁'),
      h('div', { style: { minWidth: 0, flex: 1 } },
        h('div', { style: { fontWeight: 600, color: V.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, p.name),
        h('div', { style: { fontSize: 11, color: V.text3, marginTop: 2 } }, t.area[p.area] || ''))),
    p.goal ? h('div', { style: { marginTop: 8, fontSize: 13, color: V.text2 } },
      h('span', { style: { color: V.text3 } }, t.goal), p.goal) : null,
    p.next_step ? h('div', { style: { marginTop: 4, fontSize: 13 } },
      h('span', { style: { color: V.text3 } }, t.next),
      h('span', { style: { color: V.text, fontWeight: 500 } }, p.next_step)) : null,
    h('div', { style: { marginTop: 8, fontSize: 11, color: stale ? V.danger : V.text3 } },
      p.last_activity ? t.lastWork + ago(p.last_activity, lang) : t.noWork,
      stale ? t.stale : '')
  )
}

/* ---------- column ---------- */

function Column({ col, items, focusLimit, selectedId, onOpen, onDropTo, onNew, lang }) {
  const t = STRINGS[lang]
  const [over, setOver] = useState(false)
  return h('section', {
    'data-col': col.key,
    onDragOver: (e) => { e.preventDefault(); setOver(true) },
    onDragLeave: () => setOver(false),
    onDrop: (e) => { e.preventDefault(); setOver(false); const id = e.dataTransfer.getData('text/plain'); if (id) onDropTo(id, col.key) },
    style: {
      display: 'flex', flexDirection: 'column', minHeight: 320, borderRadius: V.radius, padding: 12,
      background: over ? V.hover : V.panel, outline: over ? '1px solid ' + V.accent : 'none',
      transition: 'background .12s ease'
    }
  },
    h('header', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 } },
      h('span', { style: { width: 8, height: 8, borderRadius: 999, background: col.color } }),
      h('h2', { style: { margin: 0, fontSize: 'var(--portal-type-section-size, 15px)', fontWeight: 'var(--portal-weight-semibold, 600)', color: V.text } }, t.col[col.key]),
      col.key === 'focus'
        ? h(Count, { warn: items.length > focusLimit }, num(items.length, lang) + '/' + num(focusLimit, lang))
        : h(Count, null, num(items.length, lang))),
    h('p', { style: { margin: '0 0 12px', fontSize: 11, color: V.text3 } }, t.hint[col.key]),
    h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8, flex: 1 } },
      items.length
        ? items.map((p) => h(ProjectCard, { key: p.id, project: p, selected: selectedId === p.id, onOpen, lang }))
        : h('div', { style: { border: '1px dashed ' + V.stroke, borderRadius: 12, padding: 16, textAlign: 'center', fontSize: 11, color: V.text3 } },
            t.dropHere)),
    col.key === 'idea' ? h(Button, { variant: 'ghost', size: 'sm', onClick: onNew, style: { marginTop: 12, width: '100%' } }, h(Codicon, { name: 'add' }), t.newProject.replace(/^\+\s*/, '')) : null
  )
}

/* ---------- editor ---------- */

function Field({ label, value, onChange, placeholder, multiline, rows, options }) {
  const common = { value: value || '', onChange: (e) => onChange(e.target.value), placeholder: placeholder || '' }
  return h('label', { style: { display: 'block' } },
    h('span', { style: { display: 'block', marginBottom: 4, fontSize: 'var(--portal-type-meta-size, 12px)', fontWeight: 500, color: V.text3 } }, label),
    multiline ? h(Textarea, Object.assign({ rows: rows || 3, size: 'sm' }, common))
      : options ? h('select', Object.assign({}, common, {
          style: { width: '100%', height: 32, boxSizing: 'border-box', borderRadius: 8, border: '1px solid var(--ui-stroke-tertiary, ' + V.stroke + ')',
                   background: 'var(--ui-bg-quinary, transparent)', color: V.text, padding: '0 8px', fontSize: 13, fontFamily: 'inherit' }
        }), Object.keys(options).map((k) => h('option', { key: k, value: k }, options[k])))
      : h(Input, Object.assign({ size: 'sm' }, common)))
}

function Editor({ project, saving, error, onClose, onSave, onArchive, lang }) {
  const t = STRINGS[lang]
  const [draft, setDraft] = useState(project)
  useEffect(() => { setDraft(project) }, [project])
  const set = (k) => (v) => setDraft(Object.assign({}, draft, { [k]: v }))
  const statusOptions = {}
  COLUMNS.forEach((c) => { statusOptions[c.key] = t.col[c.key] })
  const isNew = !draft.id

  return h('aside', {
    style: { display: 'flex', flexDirection: 'column', gap: 12, borderRadius: V.radius, padding: 16, background: V.panel, alignSelf: 'start' }
  },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
      h('span', { style: { fontSize: 24 } }, draft.emoji || '📁'),
      h('h3', { style: { flex: 1, margin: 0, fontSize: 'var(--portal-type-section-size, 15px)', fontWeight: 600, color: V.text } }, isNew ? t.newTitle : draft.name),
      h(Button, { variant: 'ghost', size: 'icon-sm', onClick: onClose, title: t.close, 'aria-label': t.close }, h(Codicon, { name: 'close' }))),
    h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 5rem', gap: 8 } },
      h(Field, { label: t.fName, value: draft.name, onChange: set('name') }),
      h(Field, { label: t.fEmoji, value: draft.emoji, onChange: set('emoji') })),
    h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 } },
      h(Field, { label: t.fStatus, value: draft.status || 'idea', onChange: set('status'), options: statusOptions }),
      h(Field, { label: t.fArea, value: draft.area || 'own', onChange: set('area'), options: t.area })),
    h(Field, { label: t.fGoal, value: draft.goal, onChange: set('goal'), placeholder: t.phGoal }),
    h(Field, { label: t.fNext, value: draft.next_step, onChange: set('next_step'), placeholder: t.phNext }),
    h(Field, { label: t.fNotes, value: draft.notes, onChange: set('notes'), multiline: true, rows: 4 }),
    error ? h('div', { style: { fontSize: 13, color: V.danger } }, error) : null,
    h('div', { style: { display: 'flex', gap: 8 } },
      h(Button, { disabled: saving, loading: saving, onClick: () => onSave(draft), style: { flex: 1 } }, saving ? t.saving : t.save),
      isNew ? null : h(Button, { variant: 'outline', disabled: saving, onClick: () => onArchive(draft) }, h(Codicon, { name: 'archive' }), t.archive))
  )
}

/* ---------- page ---------- */

function ProjectBoardPage({ api }) {
  const lang = useLang()
  const t = STRINGS[lang]
  const [board, setBoard] = useState(null)
  const [failure, setFailure] = useState(null) /* { err, load? } — worded at render time, so it follows the switch */
  const [open, setOpen] = useState(null)
  const [saving, setSaving] = useState(false)
  const [area, setArea] = useState('all')
  const error = failure ? (failure.load ? t.loadFail : '') + errText(failure.err, lang) : null
  const fail = (err) => setFailure({ err })

  const reload = useCallback(() =>
    api('/board').then((b) => { setBoard(b); setFailure(null) })
      .catch((err) => setFailure({ err, load: true })), [api])
  useEffect(() => { reload() }, [reload])

  function save(draft) {
    setSaving(true); setFailure(null)
    const fields = { name: draft.name, emoji: draft.emoji, status: draft.status, area: draft.area,
                     goal: draft.goal, next_step: draft.next_step, notes: draft.notes }
    const call = draft.id ? api('/projects/' + encodeURIComponent(draft.id), fields) : api('/projects', fields)
    call.then(() => { setOpen(null); return reload() })
      .catch(fail)
      .finally(() => setSaving(false))
  }

  function move(id, status) {
    const p = board.projects.find((x) => x.id === id)
    if (!p || p.status === status) return
    setFailure(null)
    api('/projects/' + encodeURIComponent(id), { status }).then(reload).catch(fail)
  }

  function archive(draft) {
    setSaving(true) /* no confirm: an archived project stays in board.json and can be brought back */
    api('/projects/' + encodeURIComponent(draft.id) + '/archive', {})
      .then(() => { setOpen(null); return reload() })
      .catch(fail)
      .finally(() => setSaving(false))
  }

  /* The host's page scope: [data-page-surface] turns on its page styles, .page-stage is its scrolling column. */
  const shell = (...children) => h('section', { 'data-page-surface': '', style: { height: '100%' } },
    h('div', { className: 'page-stage', 'data-scrolls': '' }, ...children))
  const header = (actions) => h('header', { className: 'portal-page-header' },
    h('div', { className: 'portal-page-header-block' },
      h('div', { className: 'portal-page-header-title' },
        h('h1', null, t.title),
        h('div', { className: 'portal-page-header-description' }, t.subtitle(num((board && board.focus_limit) || 3, lang))),
        actions ? h('div', { className: 'portal-page-header-actions' }, actions) : null)))

  if (!board) return shell(header(null), h('div', { style: { color: error ? V.danger : V.text3, fontSize: 13 } }, error || t.loading))

  const projects = board.projects.filter((p) => area === 'all' || p.area === area)
  const focusCount = board.projects.filter((p) => p.status === 'focus').length
  const limit = board.focus_limit || 3
  const newProject = () => setOpen({ status: 'idea', area: 'own', emoji: '📁', name: '' })

  return shell(
    header([
      h(Segmented, { key: 'lang', value: lang, onChange: setLang, options: [['en', 'EN'], ['bn', 'বাং']] }),
      h(Segmented, { key: 'area', value: area, onChange: setArea, options: [['all', t.all]].concat(AREA_KEYS.map((k) => [k, t.area[k]])) }),
      h(Button, { key: 'new', onClick: newProject }, h(Codicon, { name: 'add' }), t.newProject.replace(/^\+\s*/, ''))
    ]),
    focusCount > limit ? h('div', { style: { borderRadius: V.radius, padding: 12, fontSize: 13, background: V.panel, color: V.danger } },
      t.tooMany(num(focusCount, lang), num(limit, lang))) : null,
    error && !open ? h('div', { style: { borderRadius: V.radius, padding: 12, fontSize: 13, background: V.panel, color: V.danger } }, error) : null,
    h('div', { style: { display: 'grid', gap: 16, paddingBottom: 32, gridTemplateColumns: open ? 'minmax(0,1fr) 22rem' : 'minmax(0,1fr)' } },
      h('div', { style: { display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' } },
        COLUMNS.map((col) => h(Column, {
          key: col.key, col, focusLimit: limit, lang,
          items: projects.filter((p) => p.status === col.key),
          selectedId: open && open.id, onOpen: setOpen, onDropTo: move, onNew: newProject
        }))),
      open ? h(Editor, { project: open, saving, error, lang, onClose: () => { setOpen(null); setFailure(null) }, onSave: save, onArchive: archive }) : null)
  )
}

export default {
  id: 'project-board',
  name: 'Project Board',
  register(ctx) {
    const api = makeApi(ctx)
    ctx.register({ id: 'page', area: ROUTES_AREA, data: { path: '/project-board' }, render: () => h(ProjectBoardPage, { api }) })
    /* The sidebar label is plain data, so swap the entry when the language changes. */
    let dropNav = null
    const showNav = (lang) => {
      if (dropNav) dropNav()
      dropNav = ctx.register({ id: 'nav', area: SIDEBAR_NAV_AREA, data: { path: '/project-board', label: STRINGS[lang].nav, codicon: 'project' } })
    }
    showNav(currentLang)
    langListeners.add(showNav)
    ctx.onDispose(() => { langListeners.delete(showNav); if (dropNav) dropNav() })
  }
}
