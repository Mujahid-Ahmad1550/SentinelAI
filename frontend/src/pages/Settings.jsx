import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { toast } from 'sonner'
import { Plus, Pencil, Lock, KeyRound, Trash2, Loader2 } from 'lucide-react'
import { PageHeader, Card, Tabs, Field, Toggle, Modal, Pill } from '../components/common/ui'
import { useApp } from '../context/AppContext'
import { api, API_BASE_URL, setToken } from '../services/api'
import { ROLES, PERMISSIONS, ZONE_TYPES, detectionCategories } from '../utils/constants'
import { fmtDateTime } from '../utils/format'

const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
const TZ = ['Asia/Kolkata', 'UTC', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'America/New_York']
const SCENES = ['room', 'gate', 'corridor', 'yard', 'shelves', 'factory']
const Actions = ({ onSave, busy, label = 'Save changes', disabled }) => <div className="mt-6 flex justify-end"><button className="btn-primary" onClick={onSave} disabled={busy || disabled}>{busy ? 'Saving…' : label}</button></div>
const ReadOnly = () => <p className="mb-4 rounded-xl bg-slate-100 p-3 text-sm text-muted flex items-center gap-2"><Lock className="h-4 w-4" />Your role can view this but not change it.</p>

function General() {
  const { settings, saveSetting, can } = useApp(); const ok = can('Change system settings')
  const [f, setF] = useState(null), [e, setE] = useState({}), [busy, setBusy] = useState(false)
  useEffect(() => { if (settings) setF({ ...settings.general, retention: String(settings.general.retention) }) }, [settings])
  if (!f) return <p className="text-muted">Loading…</p>
  const save = async () => {
    const er = {}; if (f.org.trim().length < 2) er.org = 'Enter an organisation name.'; if (!(+f.retention >= 1 && +f.retention <= 365)) er.retention = 'Enter a number from 1 to 365.'
    setE(er); if (Object.keys(er).length) return
    setBusy(true); await saveSetting('general', { ...f, org: f.org.trim(), retention: +f.retention }); setBusy(false)
  }
  return <div>{!ok && <ReadOnly />}<div className="grid sm:grid-cols-2 gap-4 max-w-3xl">
    <Field label="Organisation name" error={e.org}><input className="input" disabled={!ok} value={f.org} onChange={(x) => setF({ ...f, org: x.target.value })} /></Field>
    <Field label="Time zone" hint="Used for analytics and report days."><select className="input" disabled={!ok} value={f.tz} onChange={(x) => setF({ ...f, tz: x.target.value })}>{[...new Set([f.tz, ...TZ])].map((t) => <option key={t}>{t}</option>)}</select></Field>
    <Field label="Language"><select className="input" disabled={!ok} value={f.lang} onChange={(x) => setF({ ...f, lang: x.target.value })}><option>English</option><option>Hindi</option><option>Marathi</option></select></Field>
    <Field label="Default mode"><select className="input" disabled={!ok} value={f.mode} onChange={(x) => setF({ ...f, mode: x.target.value })}><option value="campus">Campus</option><option value="industry">Industry</option></select></Field>
    <Field label="Evidence retention (days)" error={e.retention}><input className="input" disabled={!ok} value={f.retention} onChange={(x) => setF({ ...f, retention: x.target.value })} /></Field>
    <div className="sm:col-span-2"><Actions onSave={save} busy={busy} disabled={!ok} /></div></div></div>
}

function Profile() {
  const { user, updateProfile } = useApp()
  const [f, setF] = useState({ name: user.name, email: user.email || '', phone: user.phone || '' }), [e, setE] = useState({}), [busy, setBusy] = useState(false)
  const [pw, setPw] = useState({ cur: '', next: '', again: '' }), [pe, setPe] = useState({}), [pbusy, setPbusy] = useState(false)
  const save = async () => {
    const er = {}; if (f.name.trim().length < 2) er.name = 'Enter your name.'; if (!emailOk(f.email)) er.email = 'Enter a valid email.'; if (f.phone && !/^[+\d][\d\s-]{7,14}$/.test(f.phone)) er.phone = 'Enter a valid phone number.'
    setE(er); if (Object.keys(er).length) return
    setBusy(true); try { await updateProfile({ name: f.name.trim(), email: f.email.trim(), phone: f.phone.trim() }); toast.success('Profile updated') } catch (x) { toast.error(x.message) } finally { setBusy(false) }
  }
  const change = async () => {
    const er = {}; if (!pw.cur) er.cur = 'Enter your current password.'; if (pw.next.length < 8) er.next = 'At least 8 characters.'; if (pw.next !== pw.again) er.again = 'The two passwords do not match.'
    setPe(er); if (Object.keys(er).length) return
    setPbusy(true)
    try { const r = await api.changePassword(pw.cur, pw.next); if (r.token) setToken(r.token, true); setPw({ cur: '', next: '', again: '' }); toast.success('Password changed. Other devices were signed out.') } catch (x) { toast.error(x.message) } finally { setPbusy(false) }
  }
  return <div className="space-y-8">
    <div className="grid sm:grid-cols-2 gap-4 max-w-3xl">
      <Field label="Full name" error={e.name}><input className="input" value={f.name} onChange={(x) => setF({ ...f, name: x.target.value })} /></Field>
      <Field label="Email" error={e.email}><input className="input" value={f.email} onChange={(x) => setF({ ...f, email: x.target.value })} /></Field>
      <Field label="Phone" error={e.phone}><input className="input" value={f.phone} onChange={(x) => setF({ ...f, phone: x.target.value })} /></Field>
      <Field label="Role" hint="Only a user manager can change roles."><input className="input bg-slate-50" value={user.role} readOnly /></Field>
      <div className="sm:col-span-2"><Actions onSave={save} busy={busy} /></div></div>
    <div className="max-w-3xl border-t border-line pt-6"><h3 className="font-bold mb-3 flex items-center gap-2"><KeyRound className="h-4 w-4 text-brand" />Change password</h3>
      <div className="grid sm:grid-cols-3 gap-4">
        <Field label="Current password" error={pe.cur}><input type="password" autoComplete="current-password" className="input" value={pw.cur} onChange={(x) => setPw({ ...pw, cur: x.target.value })} /></Field>
        <Field label="New password" error={pe.next} hint="8+ chars, upper & lower case, a number."><input type="password" autoComplete="new-password" className="input" value={pw.next} onChange={(x) => setPw({ ...pw, next: x.target.value })} /></Field>
        <Field label="Repeat new password" error={pe.again}><input type="password" autoComplete="new-password" className="input" value={pw.again} onChange={(x) => setPw({ ...pw, again: x.target.value })} /></Field></div>
      <Actions onSave={change} busy={pbusy} label="Change password" /></div></div>
}

function Users() {
  const { users, saveUser, user: me, refetch } = useApp(); const [m, setM] = useState(null), [e, setE] = useState({}), [busy, setBusy] = useState(false), [secret, setSecret] = useState(null)
  const save = async () => {
    const er = {}; if (m.name.trim().length < 2) er.name = 'Enter a name.'; if (!emailOk(m.email)) er.email = 'Enter a valid email.'; else if (users.some((u) => u.id !== m.id && u.email.toLowerCase() === m.email.toLowerCase())) er.email = 'This email is already in use.'
    setE(er); if (Object.keys(er).length) return
    setBusy(true); const r = await saveUser({ ...m, name: m.name.trim(), email: m.email.trim() }); setBusy(false)
    if (r) { setM(null); if (r.temporaryPassword) setSecret({ title: `Account created for ${r.email}`, pw: r.temporaryPassword }) }
  }
  const toggle = async (u, v) => { const r = await saveUser({ ...u, active: v }); if (r) toast.success(`${u.name} ${v ? 'activated' : 'deactivated'}`) }
  const reset = async (u) => { try { const r = await api.resetUserPassword(u.id); setSecret({ title: `Temporary password for ${u.email}`, pw: r.temporaryPassword }) } catch (x) { toast.error(x.message) } }
  return <div>
    <div className="flex justify-between mb-4"><p className="text-sm text-muted">{users.length} account{users.length === 1 ? '' : 's'}. Deactivating a user signs them out immediately.</p><button className="btn-primary" onClick={() => { setE({}); setM({ name: '', email: '', role: 'Viewer', active: true }) }}><Plus className="h-4 w-4" />Add user</button></div>
    <div className="overflow-x-auto scroll-thin border border-line rounded-xl"><table className="w-full min-w-[760px]"><thead className="bg-slate-50"><tr>{['Name', 'Email', 'Role', 'Last login', 'Active', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
      <tbody>{users.map((u) => <tr key={u.id} className="border-t border-line"><td className="td font-semibold">{u.name}{u.id === me.id && <span className="ml-2 text-[11px] text-muted">you</span>}</td><td className="td">{u.email}</td><td className="td">{u.role}</td><td className="td text-muted">{u.lastLogin ? fmtDateTime(new Date(u.lastLogin)) : 'never'}</td>
        <td className="td"><Toggle label={`Active: ${u.name}`} disabled={u.id === me.id} checked={u.active} onChange={(v) => toggle(u, v)} /></td>
        <td className="td whitespace-nowrap"><button className="btn-ghost !py-1.5" onClick={() => { setE({}); setM({ ...u }) }}><Pencil className="h-4 w-4" />Edit</button><button className="btn-ghost !py-1.5" onClick={() => reset(u)}><KeyRound className="h-4 w-4" />Reset password</button></td></tr>)}</tbody></table></div>
    <Modal open={!!m} onClose={() => setM(null)} title={m?.id ? 'Edit user' : 'Add user'} footer={<><button className="btn-outline" onClick={() => setM(null)}>Cancel</button><button className="btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button></>}>
      {m && <div className="space-y-4"><Field label="Name" error={e.name}><input className="input" value={m.name} onChange={(x) => setM({ ...m, name: x.target.value })} /></Field>
        <Field label="Email" error={e.email}><input className="input" value={m.email} onChange={(x) => setM({ ...m, email: x.target.value })} /></Field>
        <Field label="Role"><select className="input" value={m.role} onChange={(x) => setM({ ...m, role: x.target.value })}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select></Field>
        {!m.id && <Field label="Initial password (optional)" hint="Leave empty and a temporary password is generated for you to hand over."><input type="password" autoComplete="new-password" className="input" value={m.password || ''} onChange={(x) => setM({ ...m, password: x.target.value })} /></Field>}</div>}</Modal>
    <Modal open={!!secret} onClose={() => { setSecret(null); refetch({ silent: true }) }} title={secret?.title} footer={<button className="btn-primary" onClick={() => setSecret(null)}>Done</button>}>
      <p className="text-sm mb-2">Share this once. It is not shown again, and the user should change it after signing in.</p>
      <p className="rounded-xl bg-slate-100 p-3 font-mono text-center select-all break-all">{secret?.pw}</p></Modal></div>
}

function Roles() {
  const { matrix, saveRolePermissions } = useApp(); const [role, setRole] = useState('Security Admin'); const locked = role === 'Super Admin'; const [busy, setBusy] = useState(false)
  const list = matrix.matrix?.[role] || PERMISSIONS.map(() => false)
  const flip = async (i, v) => { setBusy(true); const next = list.map((x, k) => (k === i ? v : x)); const ok = await saveRolePermissions(role, next); setBusy(false); if (ok) toast.success(`${PERMISSIONS[i]} ${v ? 'granted to' : 'removed from'} ${role}`) }
  return <div className="max-w-2xl"><p className="text-sm text-muted mb-3">These permissions are enforced by the server on every request. Changes apply the next time that person's page loads.</p>
    <select className="input mb-4 max-w-xs" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role">{ROLES.map((r) => <option key={r}>{r}</option>)}</select>
    <ul className="divide-y divide-line border border-line rounded-xl">{PERMISSIONS.map((p, i) => <li key={p} className="flex items-center justify-between px-4 py-3 text-sm"><span>{p}</span>{locked ? <Lock className="h-4 w-4 text-muted" aria-label="Locked" /> : <Toggle label={`${role}: ${p}`} disabled={busy} checked={!!list[i]} onChange={(v) => flip(i, v)} />}</li>)}</ul>
    {locked && <p className="text-xs text-muted mt-2">Super Admin always has every permission.</p>}</div>
}

function Cameras() {
  const { cameras, patchCamera, addCamera, removeCamera, can } = useApp(); const ok = can('Change system settings')
  const [m, setM] = useState(null), [e, setE] = useState(''), [busy, setBusy] = useState(false), [test, setTest] = useState(''), [confirmDel, setConfirmDel] = useState(false)
  const open = (c) => { setE(''); setTest(''); setConfirmDel(false); setM(c ? { ...c, streamUrl: '' } : { isNew: true, id: '', env: 'campus', location: '', scene: 'room', zone: 'Public Zone', ip: '', streamUrl: '', resolution: '1920×1080', fps: 25 }) }
  const save = async () => {
    if (m.isNew && !/^[A-Za-z0-9_-]{2,20}$/.test(m.id)) return setE('Camera ID: 2–20 letters, numbers, - or _.')
    if (m.location.trim().length < 3) return setE('Enter a location name.')
    if (m.ip && !/^(\d{1,3}\.){3}\d{1,3}$/.test(m.ip)) return setE('Enter a valid IPv4 address.')
    setBusy(true)
    const done = m.isNew
      ? await addCamera({ id: m.id.trim(), env: m.env, location: m.location.trim(), scene: m.scene, zone: m.zone, ip: m.ip, streamUrl: m.streamUrl.trim(), resolution: m.resolution, fps: +m.fps || 25 })
      : await patchCamera(m.id, { location: m.location.trim(), ip: m.ip, zone: m.zone, scene: m.scene, ...(m.streamUrl.trim() ? { streamUrl: m.streamUrl.trim() } : {}) })
    setBusy(false); if (done) { toast.success(`${m.id} saved`); setM(null) }
  }
  const probe = async () => { if (m.streamUrl.trim()) { setTest('Save the new stream URL first, then test it.'); return } setTest('Testing…'); try { const r = await api.testCamera(m.id); setTest(r.message); toast[r.ok ? 'success' : 'error'](r.message) } catch (x) { setTest(x.message) } }
  return <div>{!ok && <ReadOnly />}
    {ok && <div className="flex justify-end mb-4"><button className="btn-primary" onClick={() => open(null)}><Plus className="h-4 w-4" />Add camera</button></div>}
    <div className="overflow-x-auto scroll-thin border border-line rounded-xl"><table className="w-full min-w-[820px]"><thead className="bg-slate-50"><tr>{['Camera', 'Location', 'Environment', 'IP', 'Stream', 'Status', 'Enabled', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
      <tbody>{cameras.map((c) => <tr key={c.id} className="border-t border-line"><td className="td font-semibold">{c.id}</td><td className="td">{c.location}</td><td className="td capitalize">{c.env}</td><td className="td">{c.ip || '—'}</td><td className="td text-xs">{c.hasStream ? 'configured' : 'none'}</td><td className="td"><Pill online={c.online} /></td>
        <td className="td"><Toggle label={`Enable ${c.id}`} disabled={!ok} checked={c.enabled} onChange={(v) => patchCamera(c.id, { enabled: v })} /></td><td className="td">{ok && <button className="btn-ghost !py-1.5" onClick={() => open(c)}><Pencil className="h-4 w-4" />Edit</button>}</td></tr>)}</tbody></table></div>
    <Modal open={!!m} onClose={() => setM(null)} title={m?.isNew ? 'Add camera' : `Edit ${m?.id}`}
      footer={<>{m && !m.isNew && <button className="btn-outline !text-critical mr-auto" onClick={async () => { if (!confirmDel) return setConfirmDel(true); if (await removeCamera(m.id)) setM(null) }}><Trash2 className="h-4 w-4" />{confirmDel ? 'Click again to delete' : 'Delete'}</button>}
        {m && !m.isNew && <button className="btn-outline" onClick={probe}>Test connection</button>}<button className="btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button></>}>
      {m && <div className="space-y-4">
        {m.isNew && <div className="grid sm:grid-cols-2 gap-4"><Field label="Camera ID"><input className="input" value={m.id} onChange={(x) => setM({ ...m, id: x.target.value })} placeholder="CAM-31" /></Field>
          <Field label="Environment"><select className="input" value={m.env} onChange={(x) => setM({ ...m, env: x.target.value })}><option value="campus">Campus</option><option value="industry">Industry</option></select></Field></div>}
        <Field label="Location" error={e}><input className="input" value={m.location} onChange={(x) => setM({ ...m, location: x.target.value })} /></Field>
        <div className="grid sm:grid-cols-2 gap-4"><Field label="Zone type"><select className="input" value={m.zone} onChange={(x) => setM({ ...m, zone: x.target.value })}>{ZONE_TYPES.map((z) => <option key={z}>{z}</option>)}</select></Field>
          <Field label="Demo clip / placeholder scene"><select className="input" value={m.scene} onChange={(x) => setM({ ...m, scene: x.target.value })}>{SCENES.map((z) => <option key={z}>{z}</option>)}</select></Field></div>
        <Field label="IP address"><input className="input" value={m.ip} onChange={(x) => setM({ ...m, ip: x.target.value })} /></Field>
        <Field label="Stream URL" hint={m.isNew ? 'RTSP / HTTP / file path. The server uses it for snapshots and Online/Offline checks.' : m.hasStream ? 'A stream is configured (hidden). Type a new URL to replace it.' : 'RTSP / HTTP / file path. Leave empty for none.'}><input className="input font-mono text-xs" value={m.streamUrl} onChange={(x) => setM({ ...m, streamUrl: x.target.value })} placeholder="rtsp://user:pass@192.168.1.20:554/stream1" autoComplete="off" /></Field>
        {test && <p role="status" className="text-sm rounded-xl bg-slate-100 p-3">{test}</p>}</div>}</Modal></div>
}

function Detection() {
  const { settings, saveSetting, can } = useApp(); const ok = can('Change system settings'); const [d, setD] = useState(null), [h, setH] = useState(null), [busy, setBusy] = useState(false)
  useEffect(() => { if (settings) { setD(JSON.parse(JSON.stringify(settings.detection))); setH(JSON.parse(JSON.stringify(settings.access_hours))) } }, [settings])
  if (!d) return <p className="text-muted">Loading…</p>
  const save = async () => { setBusy(true); await saveSetting('detection', d); await saveSetting('access_hours', h); setBusy(false) }
  return <div className="space-y-6 max-w-3xl">{!ok && <ReadOnly />}
    <p className="rounded-xl bg-blue-50 text-blue-900 p-3 text-sm">The confidence threshold is used when you start a video analysis. Detections below it are dropped.</p>
    {['campus', 'industry'].map((env) => <div key={env}><h3 className="font-bold capitalize mb-2">{env}</h3>
      <div className="border border-line rounded-xl divide-y divide-line">{detectionCategories[env].map((c) => <div key={c.id} className="flex items-center justify-between gap-3 px-4 py-3"><div><p className="text-sm font-semibold">{c.name}</p><p className="text-xs text-muted">{c.desc}</p></div>
        <Toggle label={`${env} ${c.name}`} disabled={!ok} checked={!!d[env].enabled[c.id]} onChange={(v) => setD({ ...d, [env]: { ...d[env], enabled: { ...d[env].enabled, [c.id]: v } } })} /></div>)}</div>
      <label className="label mt-3" htmlFor={`th-${env}`}>Minimum confidence: {d[env].threshold}%</label><input id={`th-${env}`} disabled={!ok} type="range" min="40" max="99" value={d[env].threshold} onChange={(x) => setD({ ...d, [env]: { ...d[env], threshold: +x.target.value } })} className="w-full accent-brand" /></div>)}
    <div><h3 className="font-bold mb-2">Permitted access hours</h3><div className="border border-line rounded-xl divide-y divide-line">{Object.entries(h).map(([zone, v]) => <div key={zone} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"><span className="font-semibold">{zone}</span>
      <span className="flex items-center gap-2"><input type="time" disabled={!ok} className="input !w-auto" value={v.start} onChange={(x) => setH({ ...h, [zone]: { ...v, start: x.target.value } })} />to<input type="time" disabled={!ok} className="input !w-auto" value={v.end} onChange={(x) => setH({ ...h, [zone]: { ...v, end: x.target.value } })} /></span></div>)}</div></div>
    <Actions onSave={save} busy={busy} disabled={!ok} label="Save detection configuration" /></div>
}

function Notifications() {
  const [p, setP] = useState(null), [email, setEmail] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { api.getNotificationPrefs().then((r) => { setP(r.prefs); setEmail(r.email) }).catch((x) => toast.error(x.message)) }, [])
  const rows = [['critical', 'Critical alerts'], ['high', 'High-priority alerts'], ['medium', 'Medium and low alerts'], ['offline', 'Camera goes offline'], ['report', 'Reports ready']]
  if (!p) return <p className="text-muted">Loading…</p>
  const save = async () => { if (!emailOk(email)) return setErr('Enter a valid email.'); setErr(''); setBusy(true); try { await api.setNotificationPrefs(p, email.trim()); toast.success('Preferences saved') } catch (x) { toast.error(x.message) } finally { setBusy(false) } }
  return <div className="max-w-2xl"><Field label="Notification email" error={err} hint="Critical and high alerts are e-mailed here only when the server has SMTP configured (see System Information)."><input className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
    <ul className="divide-y divide-line border border-line rounded-xl mt-4">{rows.map(([k, l]) => <li key={k} className="flex items-center justify-between px-4 py-3 text-sm">{l}<Toggle label={l} checked={!!p[k]} onChange={(v) => setP({ ...p, [k]: v })} /></li>)}</ul>
    <Actions onSave={save} busy={busy} /></div>
}

function System() {
  const [info, setInfo] = useState(null), [err, setErr] = useState(''), [health, setHealth] = useState(null)
  const load = () => { setErr(''); Promise.all([api.getSystemInfo(), api.health()]).then(([i, h]) => { setInfo(i); setHealth(h) }).catch((x) => setErr(x.message)) }
  useEffect(load, [])
  if (err) return <div><p className="rounded-xl bg-red-50 text-critical p-3 text-sm">{err}</p><button className="btn-outline mt-3" onClick={load}>Retry</button></div>
  if (!info) return <p className="text-muted flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Loading…</p>
  const rows = [['Application', info.application], ['Environment', info.environment], ['API base URL', API_BASE_URL], ['Database', `${info.database.type} · ${info.database.ok ? 'connected' : 'NOT reachable'}`],
    ['Stored records', `${info.counts.cameras} cameras · ${info.counts.incidents} incidents · ${info.counts.users} users · ${info.counts.videos} videos`],
    ['Sample incidents loaded', String(info.demoIncidents)], ['Person detection engine', info.ai.mlEnabled ? info.ai.personEngine : 'Switched off (ML_ENABLED=false)'],
    ['PPE model (helmet / vest)', info.ai.ppeModel ? 'Loaded' : 'Not configured'], ['Fire / smoke model', info.ai.fireModel ? 'Loaded' : info.ai.fireHeuristic ? 'Colour heuristic only (low reliability)' : 'Not configured'],
    ['E-mail (SMTP)', info.emailConfigured ? 'Configured' : 'Not configured: no e-mail is sent'], ['Live camera workers', info.liveWorkers ? 'Running' : 'Off'], ['Time zone', info.timezone], ['Upload limit', `${info.maxUploadMb} MB`]]
  return <div className="max-w-2xl"><dl className="border border-line rounded-xl divide-y divide-line">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-4 py-3 text-sm"><dt className="text-muted">{k}</dt><dd className="font-semibold text-right break-all">{v}</dd></div>)}</dl>
    <p className="text-sm mt-3" role="status">Health check: <b>{health?.status === 'ok' ? 'OK' : 'Problem'}</b></p><button className="btn-outline mt-3" onClick={load}>Refresh</button></div>
}

export default function Settings() {
  const loc = useLocation(); const { can } = useApp()
  const all = [['general', 'General Settings'], ['profile', 'User Profile'], ['users', 'User Management', 'Manage users'], ['roles', 'Roles & Permissions', 'Manage users'], ['cameras', 'Camera Configuration'], ['detection', 'Detection Configuration'], ['notifications', 'Notification Preferences'], ['system', 'System Information']]
  const TABS = all.filter(([, , need]) => !need || can(need))
  const [tab, setTab] = useState(loc.state?.tab || 'general')
  const C = { general: General, profile: Profile, users: Users, roles: Roles, cameras: Cameras, detection: Detection, notifications: Notifications, system: System }[TABS.some(([id]) => id === tab) ? tab : 'general']
  return <div><PageHeader title="Settings" sub="Everything here is saved on the server." />
    <Card><div className="px-4 pt-2"><Tabs value={tab} onChange={setTab} tabs={TABS.map(([id, label]) => ({ id, label }))} /></div><div className="p-5 sm:p-6"><C /></div></Card></div>
}
