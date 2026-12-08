import { useEffect, useState } from 'react'
import { Plus, Pencil, Camera, ShieldAlert } from 'lucide-react'
import { api } from '../../services/api'
import { PageHeader, Card, CardHeader, SeverityBadge, StatusBadge, Toggle, Pill } from '../common/ui'
import IsoMap from './IsoMap'
import ZoneModal from './ZoneModal'
import ZoneForm from './ZoneForm'
import CameraModal from '../monitoring/CameraModal'
import IncidentModal from '../alerts/IncidentModal'
import { useApp } from '../../context/AppContext'
import { detectionCategories, ZONE_TYPES } from '../../utils/constants'
import { cls, timeAgo } from '../../utils/format'

const tone = { Normal: 'bg-green-50 text-green-700', Attention: 'bg-amber-50 text-amber-700', Alert: 'bg-red-50 text-red-700' }
const swatch = { 'Public Zone': 'bg-blue-200', 'Restricted Zone': 'bg-red-300', 'High-Security Zone': 'bg-amber-400' }

export default function SecurityZones({ env }) {
  const { zones, cameras, incidents, settings, saveSetting, can } = useApp()
  const [info, setInfo] = useState(null)
  useEffect(() => { api.getSystemInfo().then(setInfo).catch(() => {}) }, [])
  const ez = zones.filter((z) => z.env === env), ec = cameras.filter((c) => c.env === env), ei = incidents.filter((i) => i.env === env)
  const [zone, setZone] = useState(null), [cam, setCam] = useState(null), [inc, setInc] = useState(null), [form, setForm] = useState({ open: false, zone: null })
  const toggleCat = (id, v) => { const d = settings?.detection; if (!d) return; saveSetting('detection', { ...d, [env]: { ...d[env], enabled: { ...d[env].enabled, [id]: v } } }) }
  const campus = env === 'campus'
  const placed = ez.filter((z) => z.gx != null)
  const cats = detectionCategories[env]

  return (
    <div>
      <PageHeader title={campus ? 'Campus Security' : 'Industry Security'} sub={campus ? 'Buildings, zones and cameras across the campus.' : 'Factory areas, worker safety and cameras across the site.'}
        actions={can('Manage zones') && <button className="btn-primary" onClick={() => setForm({ open: true, zone: null })}><Plus className="h-4 w-4" />Create zone</button>} />
      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Card className="p-5">
          <CardHeader title={campus ? 'Campus map' : 'Factory map'} />
          <IsoMap env={env} zones={placed} cameras={ec} selectedId={zone?.id} onSelectZone={setZone} onSelectCamera={setCam} height="h-[300px] sm:h-[420px]" />
          <div className="flex flex-wrap gap-4 text-xs mt-2">{ZONE_TYPES.map((t) => <span key={t} className="flex items-center gap-1.5"><span className={cls('h-3 w-3 rounded', swatch[t])} />{t}</span>)}<span className="text-muted">Dot colour on each building = status</span></div>
        </Card>
        <Card className="p-5">
          <CardHeader icon={ShieldAlert} title="Recent incidents" />
          <ul className="space-y-2.5">{ei.slice(0, 6).map((i) => (
            <li key={i.id}><button onClick={() => setInc(i)} className="w-full flex items-center justify-between gap-2 rounded-xl border border-line p-3 text-left hover:bg-slate-50">
              <span className="min-w-0"><span className="block text-sm font-semibold truncate">{i.title}</span><span className="block text-xs text-muted">{i.cameraId} · {i.location} · {timeAgo(i.at)}</span></span><SeverityBadge severity={i.severity} /></button></li>))}</ul>
        </Card>
      </div>

      <Card className="p-5 mt-5">
        <CardHeader title={campus ? 'Detection categories' : 'Worker safety monitoring'} action={<span className="text-xs text-muted">Threshold {settings?.detection?.[env]?.threshold ?? 70}%</span>} />
        <p className="text-sm text-muted mb-4">Switch a category on to include it when analysing footage for this environment. Categories marked “manual” have no automatic detector on this server.</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{cats.map((c) => {
          const ready = c.auto || (['helmet', 'vest'].includes(c.id) && info?.ai?.ppeModel) || (c.id === 'fire' && (info?.ai?.fireModel || info?.ai?.fireHeuristic))
          return (
          <div key={c.id} className="rounded-xl border border-line p-4 flex items-start justify-between gap-3">
            <div><p className="font-bold text-sm">{c.name}</p><p className="text-xs text-muted mt-0.5">{c.desc}</p>
              <span className={cls('inline-block mt-2 rounded-md px-2 py-0.5 text-[11px] font-bold', ready ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-muted')}>{ready ? 'Automatic' : 'Manual reporting only'}</span></div>
            <Toggle label={`Enable ${c.name}`} disabled={!can('Change system settings')} checked={!!settings?.detection?.[env]?.enabled?.[c.id]} onChange={(v) => toggleCat(c.id, v)} />
          </div>) })}</div>
      </Card>

      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr] mt-5">
        <Card className="overflow-hidden">
          <div className="p-5 pb-3"><CardHeader title="Zones" sub={`(${ez.length})`} /></div>
          <div className="overflow-x-auto scroll-thin"><table className="w-full min-w-[640px]">
            <thead className="bg-slate-50 border-y border-line"><tr>{['Zone', 'Category', 'Cameras', 'Status', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody>{ez.map((z) => (
              <tr key={z.id} className="border-b border-line last:border-0 hover:bg-slate-50">
                <td className="td font-semibold"><button className="text-left hover:text-brand" onClick={() => setZone(z)}>{z.name}</button>{z.gx == null && <span className="ml-2 text-[11px] text-muted">not on map</span>}</td>
                <td className="td">{z.zoneType}</td><td className="td">{z.cameras.length}</td>
                <td className="td"><span className={cls('rounded-lg px-2.5 py-1 text-xs font-semibold', tone[z.status])}>{z.status}</span></td>
                <td className="td">{can('Manage zones') && <button className="btn-ghost !py-1.5" onClick={() => setForm({ open: true, zone: z })}><Pencil className="h-4 w-4" />Edit</button>}</td></tr>))}</tbody></table></div>
        </Card>
        <Card className="p-5">
          <CardHeader icon={Camera} title="Camera status" />
          <ul className="space-y-2 max-h-[340px] overflow-y-auto scroll-thin">{ec.map((c) => (
            <li key={c.id}><button onClick={() => setCam(c)} className="w-full flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-left hover:bg-slate-50">
              <span className="text-sm min-w-0"><b>{c.id}</b> <span className="text-muted truncate">· {c.location}</span></span><Pill online={c.online} /></button></li>))}</ul>
        </Card>
      </div>
      <ZoneModal zone={zone} onClose={() => setZone(null)} onEdit={(z) => { setZone(null); setForm({ open: true, zone: z }) }} onOpenIncident={(i) => { setZone(null); setInc(i) }} />
      <CameraModal camera={cam} onClose={() => setCam(null)} />
      <IncidentModal incident={inc} onClose={() => setInc(null)} />
      <ZoneForm open={form.open} zone={form.zone} env={env} onClose={() => setForm({ open: false, zone: null })} />
    </div>
  )
}
