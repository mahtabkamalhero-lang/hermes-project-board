/* প্রজেক্ট বোর্ড — Hermes desktop plugin (client v3). Loaded uncompiled: no JSX, only '@hermes/plugin-sdk',
   'react' and 'react/jsx-runtime' can be imported. Styling uses the host's theme variables inline, because the
   host's Tailwind is compiled ahead of time and would not contain classes that only this file uses.
   Data: ctx.rest('/…') → /api/plugins/project-board/… (dashboard/plugin_api.py beside this folder). */
import { ROUTES_AREA, SIDEBAR_NAV_AREA } from '@hermes/plugin-sdk'
import { createElement as h, useCallback, useEffect, useState } from 'react'

const COLUMNS = [
  { key: 'focus', title: 'ফোকাস', hint: 'এই সপ্তাহে এগুলোই এগোবে (সর্বোচ্চ ৩টা)', color: '#f43f5e' },
  { key: 'maintenance', title: 'রক্ষণাবেক্ষণ', hint: 'শুধু জরুরি হলে', color: '#0ea5e9' },
  { key: 'park', title: 'পার্ক', hint: 'আপাতত বন্ধ', color: '#f59e0b' },
  { key: 'idea', title: 'আইডিয়া', hint: 'পরে করব', color: '#8b5cf6' }
]
const AREAS = { own: 'নিজের', office: 'অফিস', personal: 'ব্যক্তিগত' }
const STALE_DAYS = 14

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

const bn = (n) => String(n).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[d])

function ago(iso) {
  if (!iso) return null
  const secs = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (secs < 3600) return 'এইমাত্র'
  if (secs < 86400) return bn(Math.floor(secs / 3600)) + ' ঘণ্টা আগে'
  const days = Math.floor(secs / 86400)
  if (days < 30) return bn(days) + ' দিন আগে'
  return bn(Math.floor(days / 30)) + ' মাস আগে'
}

const daysSince = (iso) => (iso ? (Date.now() - new Date(iso).getTime()) / 86400000 : Infinity)

/* The SDK documents ctx.rest(path, { method, body }) → Promise<T> but not whether it parses JSON or how errors
   look, so accept a parsed value or a Response, and dig the server's `detail` out of whatever error comes back. */
function makeApi(ctx) {
  return async function api(path, body) {
    const res = body === undefined ? await ctx.rest(path) : await ctx.rest(path, { method: 'POST', body })
    if (res && typeof res === 'object' && typeof res.json === 'function' && 'ok' in res) {
      if (!res.ok) {
        let msg = res.statusText
        try { const j = await res.json(); msg = j.detail || j.error || msg } catch (e) { /* keep statusText */ }
        throw new Error(msg)
      }
      return res.json()
    }
    return typeof res === 'string' ? JSON.parse(res) : res
  }
}

function errText(err) {
  if (!err) return 'অজানা সমস্যা'
  const d = err.detail || (err.body && err.body.detail) || (err.data && err.data.detail)
  if (d) return String(d)
  const msg = String(err.message || err)
  /* ctx.rest rejects with "<status>: <body>"; the board's own messages are the `detail` of that body */
  const m = msg.match(/^\d{3}:\s*(\{[\s\S]*\})\s*$/)
  if (m) {
    try { const j = JSON.parse(m[1]); if (j.detail) return String(j.detail) } catch (e) { /* not JSON: show as is */ }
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

/* ---------- card ---------- */

function ProjectCard({ project: p, selected, onOpen }) {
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
        h('div', { style: { fontSize: 11, color: V.text3, marginTop: 2 } }, AREAS[p.area] || ''))),
    p.goal ? h('div', { style: { marginTop: 8, fontSize: 13, color: V.text2 } },
      h('span', { style: { color: V.text3 } }, 'লক্ষ্য: '), p.goal) : null,
    p.next_step ? h('div', { style: { marginTop: 4, fontSize: 13 } },
      h('span', { style: { color: V.text3 } }, 'পরের ধাপ: '),
      h('span', { style: { color: V.accent, fontWeight: 600 } }, p.next_step)) : null,
    h('div', { style: { marginTop: 8, fontSize: 11, color: stale ? V.danger : V.text3 } },
      p.last_activity ? 'শেষ কাজ: ' + ago(p.last_activity) : 'এখনো কোনো কাজ লেখা হয়নি',
      stale ? ' · অনেক দিন কাজ নেই' : '')
  )
}

/* ---------- column ---------- */

function Column({ col, items, focusLimit, selectedId, onOpen, onDropTo, onNew }) {
  const [over, setOver] = useState(false)
  return h('section', {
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
      h('h2', { style: { margin: 0, fontSize: 15, fontWeight: 700, color: V.text } }, col.title),
      col.key === 'focus'
        ? h(Pill, { warn: items.length > focusLimit }, bn(items.length) + '/' + bn(focusLimit))
        : h(Pill, null, bn(items.length))),
    h('p', { style: { margin: '0 0 12px', fontSize: 11, color: V.text3 } }, col.hint),
    h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8, flex: 1 } },
      items.length
        ? items.map((p) => h(ProjectCard, { key: p.id, project: p, selected: selectedId === p.id, onOpen }))
        : h('div', { style: { border: '1px dashed ' + V.stroke, borderRadius: 12, padding: 16, textAlign: 'center', fontSize: 11, color: V.text3 } },
            'এখানে টেনে আনুন')),
    col.key === 'idea' ? h(Btn, { outline: true, small: true, onClick: onNew, style: { marginTop: 12, width: '100%' } }, '+ নতুন প্রজেক্ট') : null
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

function Editor({ project, saving, error, onClose, onSave, onArchive }) {
  const [draft, setDraft] = useState(project)
  useEffect(() => { setDraft(project) }, [project])
  const set = (k) => (v) => setDraft(Object.assign({}, draft, { [k]: v }))
  const statusOptions = {}
  COLUMNS.forEach((c) => { statusOptions[c.key] = c.title })
  const isNew = !draft.id

  return h('aside', {
    style: { display: 'flex', flexDirection: 'column', gap: 12, borderRadius: 16, padding: 16, background: V.card, border: '1px solid ' + V.stroke, alignSelf: 'start' }
  },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
      h('span', { style: { fontSize: 24 } }, draft.emoji || '📁'),
      h('h3', { style: { flex: 1, margin: 0, fontSize: 17, fontWeight: 700, color: V.text } }, isNew ? 'নতুন প্রজেক্ট' : draft.name),
      h('button', { type: 'button', onClick: onClose, title: 'বন্ধ', style: { background: 'none', border: 0, color: V.text3, cursor: 'pointer', fontSize: 16 } }, '✕')),
    h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 5rem', gap: 8 } },
      h(Field, { label: 'নাম', value: draft.name, onChange: set('name') }),
      h(Field, { label: 'ইমোজি', value: draft.emoji, onChange: set('emoji') })),
    h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 } },
      h(Field, { label: 'অবস্থা', value: draft.status || 'idea', onChange: set('status'), options: statusOptions }),
      h(Field, { label: 'ধরন', value: draft.area || 'own', onChange: set('area'), options: AREAS })),
    h(Field, { label: 'এই মাসের লক্ষ্য', value: draft.goal, onChange: set('goal'), placeholder: 'যেমন: মাসে ২০টা লিড' }),
    h(Field, { label: 'পরের ধাপ', value: draft.next_step, onChange: set('next_step'), placeholder: 'সবচেয়ে কাছের একটা কাজ' }),
    h(Field, { label: 'নোট', value: draft.notes, onChange: set('notes'), multiline: true, rows: 4 }),
    error ? h('div', { style: { borderRadius: 8, padding: 8, fontSize: 13, background: 'rgba(244,63,94,.1)', color: V.danger } }, error) : null,
    h('div', { style: { display: 'flex', gap: 8 } },
      h(Btn, { disabled: saving, onClick: () => onSave(draft), style: { flex: 1 } }, saving ? 'সেভ হচ্ছে…' : 'সেভ'),
      isNew ? null : h(Btn, { outline: true, disabled: saving, onClick: () => onArchive(draft) }, 'আর্কাইভ'))
  )
}

/* ---------- page ---------- */

function ProjectBoardPage({ api }) {
  const [board, setBoard] = useState(null)
  const [error, setError] = useState(null)
  const [open, setOpen] = useState(null)
  const [saving, setSaving] = useState(false)
  const [area, setArea] = useState('all')

  const reload = useCallback(() =>
    api('/board').then((b) => { setBoard(b); setError(null) })
      .catch((err) => setError('বোর্ড লোড হয়নি: ' + errText(err))), [api])
  useEffect(() => { reload() }, [reload])

  function save(draft) {
    setSaving(true); setError(null)
    const fields = { name: draft.name, emoji: draft.emoji, status: draft.status, area: draft.area,
                     goal: draft.goal, next_step: draft.next_step, notes: draft.notes }
    const call = draft.id ? api('/projects/' + encodeURIComponent(draft.id), fields) : api('/projects', fields)
    call.then(() => { setOpen(null); return reload() })
      .catch((err) => setError(errText(err)))
      .finally(() => setSaving(false))
  }

  function move(id, status) {
    const p = board.projects.find((x) => x.id === id)
    if (!p || p.status === status) return
    setError(null)
    api('/projects/' + encodeURIComponent(id), { status }).then(reload).catch((err) => setError(errText(err)))
  }

  function archive(draft) {
    setSaving(true) /* no confirm: an archived project stays in board.json and can be brought back */
    api('/projects/' + encodeURIComponent(draft.id) + '/archive', {})
      .then(() => { setOpen(null); return reload() })
      .catch((err) => setError(errText(err)))
      .finally(() => setSaving(false))
  }

  const pageStyle = { height: '100%', overflow: 'auto', boxSizing: 'border-box', padding: 24, color: V.text, display: 'flex', flexDirection: 'column', gap: 20 }

  if (!board) return h('div', { style: pageStyle }, h('div', { style: { color: error ? V.danger : V.text3 } }, error || 'বোর্ড লোড হচ্ছে…'))

  const projects = board.projects.filter((p) => area === 'all' || p.area === area)
  const focusCount = board.projects.filter((p) => p.status === 'focus').length
  const limit = board.focus_limit || 3
  const newProject = () => setOpen({ status: 'idea', area: 'own', emoji: '📁', name: '' })

  return h('div', { style: pageStyle },
    h('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 16 } },
      h('div', { style: { flex: 1, minWidth: 240 } },
        h('h1', { style: { margin: 0, fontSize: 24, fontWeight: 700 } }, 'প্রজেক্ট বোর্ড'),
        h('p', { style: { margin: '4px 0 0', fontSize: 13, color: V.text3 } },
          'সব প্রজেক্ট এক জায়গায়। একসাথে সর্বোচ্চ ' + bn(limit) + 'টা ফোকাসে — বাকিগুলো নিরাপদে অপেক্ষা করে।')),
      h('div', { style: { display: 'flex', gap: 4, borderRadius: 999, border: '1px solid ' + V.stroke, padding: 4 } },
        [['all', 'সব'], ['own', AREAS.own], ['office', AREAS.office], ['personal', AREAS.personal]].map(([k, label]) =>
          h('button', {
            key: k, type: 'button', onClick: () => setArea(k),
            style: { borderRadius: 999, padding: '4px 12px', fontSize: 13, border: 0, cursor: 'pointer',
                     background: area === k ? V.accent : 'transparent', color: area === k ? '#fff' : V.text3 }
          }, label))),
      h(Btn, { onClick: newProject }, '+ নতুন প্রজেক্ট')),
    focusCount > limit ? h('div', { style: { borderRadius: 12, padding: 12, fontSize: 13, background: 'rgba(244,63,94,.1)', color: V.danger } },
      'ফোকাসে ' + bn(focusCount) + 'টা প্রজেক্ট — ' + bn(limit) + 'টার বেশি হলে কোনোটাই ঠিকমতো এগোয় না।') : null,
    error && !open ? h('div', { style: { borderRadius: 12, padding: 12, fontSize: 13, background: 'rgba(244,63,94,.1)', color: V.danger } }, error) : null,
    h('div', { style: { display: 'grid', gap: 16, gridTemplateColumns: open ? 'minmax(0,1fr) 22rem' : 'minmax(0,1fr)' } },
      h('div', { style: { display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' } },
        COLUMNS.map((col) => h(Column, {
          key: col.key, col, focusLimit: limit,
          items: projects.filter((p) => p.status === col.key),
          selectedId: open && open.id, onOpen: setOpen, onDropTo: move, onNew: newProject
        }))),
      open ? h(Editor, { project: open, saving, error, onClose: () => { setOpen(null); setError(null) }, onSave: save, onArchive: archive }) : null)
  )
}

export default {
  id: 'project-board',
  name: 'প্রজেক্ট বোর্ড',
  register(ctx) {
    const api = makeApi(ctx)
    ctx.registerMany([
      { id: 'page', area: ROUTES_AREA, data: { path: '/project-board' }, render: () => h(ProjectBoardPage, { api }) },
      { id: 'nav', area: SIDEBAR_NAV_AREA, data: { path: '/project-board', label: 'প্রজেক্ট বোর্ড', codicon: 'project' } }
    ])
  }
}
