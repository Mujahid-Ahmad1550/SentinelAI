import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { BadgeCheck, Bot } from 'lucide-react'
import { Modal, SeverityBadge, StatusBadge } from '../common/ui'
import CameraThumb from '../common/CameraThumb'
import { useApp } from '../../context/AppContext'
import { api, mediaUrl } from '../../services/api'
import { STATUSES } from '../../utils/constants'
import { fmtDateTime } from '../../utils/format'

export default function IncidentModal({ incident, onClose }) {
  const { updateIncident, cameras, incidents, can } = useApp()
  const live = incident && incidents.find((i) => i.id === incident.id)
  const [status, setStatus] = useState(''), [notes, setNotes] = useState(''), [saving, setSaving] = useState(false)
  const [detail, setDetail] = useState(null)
  const editable = can('Update incident status')
  useEffect(() => {
    if (!live) return
    setStatus(live.status); setNotes(live.notes || ''); setDetail(null)
    let on = true
    api.getIncident(live.id).then((d) => on && setDetail(d)).catch(() => {})
    return () => { on = false }
  }, [incident?.id]) // eslint-disable-line
  if (!live) return <Modal open={false} onClose={onClose} />
  const cam = cameras.find((c) => c.id === live.cameraId)
  const save = async () => {
    setSaving(true)
    const ok = await updateIncident(live.id, { status, notes })
    setSaving(false)
    if (ok) { toast.success(`${live.id} updated`); api.getIncident(live.id).then(setDetail).catch(() => {}) }
  }
  return (
    <Modal open onClose={onClose} wide title={live.title}
      footer={<><button className="btn-outline" onClick={onClose}>Close</button>{editable && <button className="btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>}</>}>
      <div className="grid md:grid-cols-2 gap-5">
        <div>
          <div className="relative aspect-video rounded-xl overflow-hidden bg-slate-900">
            {detail?.evidenceUrl ? <img src={mediaUrl(detail.evidenceUrl)} alt="Evidence frame" className="w-full h-full object-contain" />
              : <><CameraThumb scene={live.scene} /><span className="absolute top-2 left-2 rounded-md bg-white/90 px-2 py-0.5 text-[11px] font-bold">No evidence image stored</span></>}
          </div>
          <div className={`mt-3 flex items-start gap-2 rounded-xl p-3 text-sm ${live.verifiedBy ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-800'}`}>
            {live.verifiedBy ? <BadgeCheck className="h-5 w-5 shrink-0" /> : <Bot className="h-5 w-5 shrink-0" />}
            <p>{live.verifiedBy ? <>Human-verified by <b>{live.verifiedBy}</b>.</> : <>Not yet verified by a person. <b>Review the evidence before acting.</b></>}</p>
          </div>
          {live.isDemo && <p className="mt-2 rounded-xl bg-slate-100 p-2.5 text-xs text-muted">This is a sample incident loaded for demonstration. It is not a real event.</p>}
        </div>
        <dl className="text-sm space-y-2.5">
          {[['Incident ID', live.id], ['Type', live.type], ['Environment', live.env === 'campus' ? 'Campus' : 'Industry'], ['Location', live.location],
            ['Camera', cam ? `${cam.id} · ${cam.location} (${cam.online ? 'online' : 'offline'})` : live.cameraId || '—'], ['Detected at', fmtDateTime(live.at)],
            ['Source', live.source], ['Model confidence', live.confidence ? `${live.confidence}%` : 'n/a (manual)']].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-line pb-2"><dt className="text-muted">{k}</dt><dd className="font-semibold text-right">{v}</dd></div>
          ))}
          <div className="flex justify-between items-center"><dt className="text-muted">Severity</dt><dd><SeverityBadge severity={live.severity} /></dd></div>
          <div className="flex justify-between items-center"><dt className="text-muted">Current status</dt><dd><StatusBadge status={live.status} /></dd></div>
        </dl>
      </div>
      {editable ? (
        <div className="grid sm:grid-cols-2 gap-4 mt-5">
          <div><label className="label" htmlFor="st">Update status</label>
            <select id="st" className="input" value={status} onChange={(e) => setStatus(e.target.value)}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="nt">Admin notes</label>
            <textarea id="nt" rows={3} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Add what you checked and what was decided…" /></div>
        </div>
      ) : <p className="mt-5 text-sm text-muted">Your role can view incidents but not change them.{live.notes && <><br />Notes: {live.notes}</>}</p>}
      {detail?.history?.length > 0 && (
        <div className="mt-5"><h4 className="font-bold text-sm mb-2">History</h4>
          <ul className="space-y-1.5 text-sm max-h-40 overflow-y-auto scroll-thin">{detail.history.map((h, k) => (
            <li key={k} className="flex justify-between gap-3 border-b border-line pb-1.5"><span>{h.action}{h.from ? `: ${h.from} → ${h.to}` : h.to ? `: ${h.to}` : ''}{h.note ? ` · ${h.note}` : ''}</span><span className="text-muted shrink-0">{h.by} · {fmtDateTime(new Date(h.at))}</span></li>))}</ul></div>
      )}
    </Modal>
  )
}
