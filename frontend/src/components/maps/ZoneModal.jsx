import { useNavigate } from 'react-router-dom'
import { Camera, MapPin, ShieldAlert } from 'lucide-react'
import { Modal, SeverityBadge, StatusBadge } from '../common/ui'
import { useApp } from '../../context/AppContext'
import { timeAgo, cls } from '../../utils/format'

const statusTone = { Normal: 'bg-green-50 text-green-700', Attention: 'bg-amber-50 text-amber-700', Alert: 'bg-red-50 text-red-700' }

export default function ZoneModal({ zone, onClose, onEdit, onOpenIncident }) {
  const { cameras, incidents } = useApp()
  const nav = useNavigate()
  if (!zone) return <Modal open={false} onClose={onClose} />
  const zCams = cameras.filter((c) => zone.cameras.includes(c.id))
  const recent = incidents.filter((i) => zone.cameras.includes(i.cameraId)).slice(0, 4)
  return (
    <Modal open onClose={onClose} title={zone.name}
      footer={<>
        {onEdit && <button className="btn-outline" onClick={() => onEdit(zone)}>Edit zone</button>}
        <button className="btn-primary" onClick={() => { onClose(); nav('/live-monitoring', { state: { cameraIds: zone.cameras, label: zone.name } }) }}><Camera className="h-4 w-4" />View cameras</button>
      </>}>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-5">
        <Info label="Cameras" value={zone.cameras.length} />
        <Info label="Zone type" value={zone.zoneType} />
        <div className="rounded-xl border border-line p-3"><p className="text-xs text-muted">Current status</p><span className={cls('inline-block mt-1 rounded-lg px-2.5 py-1 text-sm font-semibold', statusTone[zone.status])}>{zone.status}</span></div>
      </div>
      {zone.notes && <p className="text-sm text-muted mb-4 flex gap-2"><MapPin className="h-4 w-4 mt-0.5 shrink-0" />{zone.notes}</p>}
      <h4 className="font-bold mb-2">Cameras in this zone</h4>
      <ul className="space-y-2 mb-5">{zCams.map((c) => (
        <li key={c.id} className="flex items-center justify-between rounded-xl border border-line px-3 py-2 text-sm"><span><b>{c.id}</b> · {c.location}</span><span className={c.online ? 'text-ok font-semibold' : 'text-critical font-semibold'}>{c.online ? 'Online' : 'Offline'}</span></li>
      ))}</ul>
      <h4 className="font-bold mb-2 flex items-center gap-2"><ShieldAlert className="h-4 w-4 text-brand" />Recent incidents</h4>
      {recent.length === 0 ? <p className="text-sm text-muted">No incidents for these cameras.</p> : (
        <ul className="space-y-2">{recent.map((i) => (
          <li key={i.id}><button onClick={() => onOpenIncident?.(i)} className="w-full flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-left hover:bg-slate-50">
            <span className="min-w-0"><span className="block text-sm font-semibold truncate">{i.title}</span><span className="block text-xs text-muted">{i.cameraId} · {timeAgo(i.at)}</span></span>
            <span className="flex gap-1.5 shrink-0"><SeverityBadge severity={i.severity} /><span className="hidden sm:block"><StatusBadge status={i.status} /></span></span>
          </button></li>
        ))}</ul>
      )}
    </Modal>
  )
}
const Info = ({ label, value }) => <div className="rounded-xl border border-line p-3"><p className="text-xs text-muted">{label}</p><p className="font-bold mt-1">{value}</p></div>
