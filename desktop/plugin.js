/* Project Board — Hermes desktop plugin (client v3). Loaded uncompiled: no JSX, only '@hermes/plugin-sdk',
   'react' and 'react/jsx-runtime' can be imported. Styling uses the host's theme variables inline, because the
   host's Tailwind is compiled ahead of time and would not contain classes that only this file uses.
   Data: ctx.rest('/…') → /api/plugins/project-board/… (dashboard/plugin_api.py beside this folder).
   Every word on the page exists in English and Bangla; the EN / বাং switch flips all of it at once. */
import { ROUTES_AREA, SIDEBAR_NAV_AREA } from '@hermes/plugin-sdk'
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

/* The chosen language lives in this browser (localStorage) and is shared by the page and the sidebar entry. */
const LANG_KEY = 'project-board.lang'
const langListeners = new Set()
let currentLang = (() => { try { return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'bn' } catch (e) { return 'bn' } })()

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
  stroke: 'var(--ui-stroke-secondary, rgba(255,255,255,.14))',
  strokeStrong: 'var(--ui-stroke-primary, rgba(255,255,255,.28))',
  card: 'var(--ui-bg-elevated, #15152a)',
  panel: 'var(--ui-bg-card, rgba(255,255,255,.03))',
  accent: 'var(--ui-accent, #8b5cf6)',
  danger: '#f43f5e'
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

/* ---------- small UI pieces ---------- */

function Btn(props) {
  const primary = !props.outline
  return h('button', {
    type: 'button',
    disabled: props.disabled,
    onClick: props.onClick,
    title: props.title,
    style: Object.assign({
      cursor: props.disabled ? 'default' : 'pointer',
      opacity: props.disabled ? 0.6 : 1,
      borderRadius: 8,
      padding: props.small ? '4px 10px' : '7px 14px',
      fontSize: 13,
      fontWeight: 600,
      border: '1px solid ' + (primary ? 'transparent' : V.strokeStrong),
      background: primary ? V.accent : 'transparent',
      color: primary ? '#fff' : V.text
    }, props.style)
  }, props.children)
}

function Pill(props) {
  return h('span', {
    style: {
      marginLeft: 'auto', borderRadius: 999, padding: '1px 8px', fontSize: 11, fontWeight: 600,
      background: props.warn ? 'rgba(244,63,94,.15)' : 'rgba(255,255,255,.06)',
      color: props.warn ? V.danger : V.text3
    }
  }, props.children)
}

function Segmented({ options, value, onChange, label, small }) {
  return h('div', { role: 'group', 'aria-label': label, style: { display: 'flex', gap: 2, borderRadius: 999, border: '1px solid ' + V.stroke, padding: small ? 3 : 4 } },
    options.map(([k, text]) => h('button', {
      key: k, type: 'button', onClick: () => onChange(k), 'aria-pressed': value === k,
      style: {
        borderRadius: 999, padding: small ? '3px 10px' : '4px 12px', fontSize: small ? 12 : 13, fontWeight: small ? 600 : 400,
        border: 0, cursor: 'pointer', background: value === k ? V.accent : 'transparent', color: value === k ? '#fff' : V.text3
      }
    }, text)))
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
      cursor: 'pointer', borderRadius: 12, padding: 12, background: V.card,
      border: '1px solid ' + (selected ? V.accent : hover ? V.strokeStrong : V.stroke),
      boxShadow: selected ? '0 0 0 2px ' + V.accent : hover ? '0 6px 18px rgba(0,0,0,.25)' : 'none',
      transform: hover ? 'translateY(-1px)' : 'none', transition: 'all .15s ease'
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
      h('span', { style: { color: V.accent, fontWeight: 600 } }, p.next_step)) : null,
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
      display: 'flex', flexDirection: 'column', minHeight: 320, borderRadius: 16, padding: 12,
      background: over ? 'rgba(139,92,246,.08)' : V.panel,
      border: '1px solid ' + (over ? V.accent : V.stroke), borderTop: '4px solid ' + col.color,
      transition: 'all .15s ease'
    }
  },
    h('header', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 } },
      h('span', { style: { width: 10, height: 10, borderRadius: 999, background: col.color } }),
      h('h2', { style: { margin: 0, fontSize: 15, fontWeight: 700, color: V.text } }, t.col[col.key]),
      col.key === 'focus'
        ? h(Pill, { warn: items.length > focusLimit }, num(items.length, lang) + '/' + num(focusLimit, lang))
        : h(Pill, null, num(items.length, lang))),
    h('p', { style: { margin: '0 0 12px', fontSize: 11, color: V.text3 } }, t.hint[col.key]),
    h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8, flex: 1 } },
      items.length
        ? items.map((p) => h(ProjectCard, { key: p.id, project: p, selected: selectedId === p.id, onOpen, lang }))
        : h('div', { style: { border: '1px dashed ' + V.stroke, borderRadius: 12, padding: 16, textAlign: 'center', fontSize: 11, color: V.text3 } },
            t.dropHere)),
    col.key === 'idea' ? h(Btn, { outline: true, small: true, onClick: onNew, style: { marginTop: 12, width: '100%' } }, t.newProject) : null
  )
}

/* ---------- editor ---------- */

function Field({ label, value, onChange, placeholder, multiline, rows, options }) {
  const common = {
    value: value || '',
    onChange: (e) => onChange(e.target.value),
    placeholder: placeholder || '',
    style: {
      width: '100%', boxSizing: 'border-box', borderRadius: 8, border: '1px solid ' + V.stroke,
      background: 'rgba(0,0,0,.2)', color: V.text, padding: '7px 10px', fontSize: 13, outline: 'none',
      fontFamily: 'inherit', resize: multiline ? 'vertical' : undefined
    }
  }
  return h('label', { style: { display: 'block' } },
    h('span', { style: { display: 'block', marginBottom: 4, fontSize: 11, fontWeight: 500, color: V.text3 } }, label),
    multiline ? h('textarea', Object.assign({ rows: rows || 3 }, common))
      : options ? h('select', common, Object.keys(options).map((k) => h('option', { key: k, value: k }, options[k])))
      : h('input', common))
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
    style: { display: 'flex', flexDirection: 'column', gap: 12, borderRadius: 16, padding: 16, background: V.card, border: '1px solid ' + V.stroke, alignSelf: 'start' }
  },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
      h('span', { style: { fontSize: 24 } }, draft.emoji || '📁'),
      h('h3', { style: { flex: 1, margin: 0, fontSize: 17, fontWeight: 700, color: V.text } }, isNew ? t.newTitle : draft.name),
      h('button', { type: 'button', onClick: onClose, title: t.close, style: { background: 'none', border: 0, color: V.text3, cursor: 'pointer', fontSize: 16 } }, '✕')),
    h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 5rem', gap: 8 } },
      h(Field, { label: t.fName, value: draft.name, onChange: set('name') }),
      h(Field, { label: t.fEmoji, value: draft.emoji, onChange: set('emoji') })),
    h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 } },
      h(Field, { label: t.fStatus, value: draft.status || 'idea', onChange: set('status'), options: statusOptions }),
      h(Field, { label: t.fArea, value: draft.area || 'own', onChange: set('area'), options: t.area })),
    h(Field, { label: t.fGoal, value: draft.goal, onChange: set('goal'), placeholder: t.phGoal }),
    h(Field, { label: t.fNext, value: draft.next_step, onChange: set('next_step'), placeholder: t.phNext }),
    h(Field, { label: t.fNotes, value: draft.notes, onChange: set('notes'), multiline: true, rows: 4 }),
    error ? h('div', { style: { borderRadius: 8, padding: 8, fontSize: 13, background: 'rgba(244,63,94,.1)', color: V.danger } }, error) : null,
    h('div', { style: { display: 'flex', gap: 8 } },
      h(Btn, { disabled: saving, onClick: () => onSave(draft), style: { flex: 1 } }, saving ? t.saving : t.save),
      isNew ? null : h(Btn, { outline: true, disabled: saving, onClick: () => onArchive(draft) }, t.archive))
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

  const pageStyle = { height: '100%', overflow: 'auto', boxSizing: 'border-box', padding: 24, color: V.text, display: 'flex', flexDirection: 'column', gap: 20 }

  if (!board) return h('div', { style: pageStyle }, h('div', { style: { color: error ? V.danger : V.text3 } }, error || t.loading))

  const projects = board.projects.filter((p) => area === 'all' || p.area === area)
  const focusCount = board.projects.filter((p) => p.status === 'focus').length
  const limit = board.focus_limit || 3
  const newProject = () => setOpen({ status: 'idea', area: 'own', emoji: '📁', name: '' })

  return h('div', { style: pageStyle },
    h('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 } },
      h('div', { style: { flex: 1, minWidth: 240 } },
        h('h1', { style: { margin: 0, fontSize: 24, fontWeight: 700 } }, t.title),
        h('p', { style: { margin: '4px 0 0', fontSize: 13, color: V.text3 } }, t.subtitle(num(limit, lang)))),
      h(Segmented, { label: 'Language', small: true, value: lang, onChange: setLang, options: [['en', 'EN'], ['bn', 'বাং']] }),
      h(Segmented, { label: 'Filter', value: area, onChange: setArea, options: [['all', t.all]].concat(AREA_KEYS.map((k) => [k, t.area[k]])) }),
      h(Btn, { onClick: newProject }, t.newProject)),
    focusCount > limit ? h('div', { style: { borderRadius: 12, padding: 12, fontSize: 13, background: 'rgba(244,63,94,.1)', color: V.danger } },
      t.tooMany(num(focusCount, lang), num(limit, lang))) : null,
    error && !open ? h('div', { style: { borderRadius: 12, padding: 12, fontSize: 13, background: 'rgba(244,63,94,.1)', color: V.danger } }, error) : null,
    h('div', { style: { display: 'grid', gap: 16, gridTemplateColumns: open ? 'minmax(0,1fr) 22rem' : 'minmax(0,1fr)' } },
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
