import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Modal, Field } from '../common/ui'
import { useApp } from '../../context/AppContext'

export default function ZoneForm({ open, zone, env, onClose }) {
  const { saveZone, deleteZone, zones, cameras, can } = useApp()
  const [confirmDel, setConfirmDel] = useState(false)
  const [busy, setBusy] = useState(false)
  const blank = { name: '', zoneType: 'Public Zone', status: '', cameras: [], notes: '' }
  const [f, setF] = useState(blank); const [err, setErr] = useState({})
  useEffect(() => { if (open) { setF(zone ? { ...zone, status: '' } : blank); setErr({}); setConfirmDel(false) } }, [open, zone]) // eslint-disable-line
  const envCams = cameras.filter((c) => c.env === env)
  const submit = async () => {
    const e = {}
    if (f.name.trim().length < 3) e.name = 'Enter a zone name with at least 3 characters.'
    else if (zones.some((z) => z.env === env && z.id !== f.id && z.name.toLowerCase() === f.name.trim().toLowerCase())) e.name = 'A zone with this name already exists.'
    if (f.cameras.length === 0) e.cameras = 'Assign at least one camera.'
    setErr(e); if (Object.keys(e).length) return
    setBusy(true)
    const ok = await saveZone({ ...f, name: f.name.trim(), id: f.id || undefined, status: f.status || undefined, env })
    setBusy(false)
    if (ok) onClose()
  }
  const toggleCam = (id) => setF((p) => ({ ...p, cameras: p.cameras.includes(id) ? p.cameras.filter((c) => c !== id) : [...p.cameras, id] }))
  return (
    <Modal open={open} onClose={onClose} title={zone ? 'Edit zone' : 'Create zone'} footer={<>{zone && can('Manage zones') && <button className="btn-outline !text-critical mr-auto" onClick={async () => { if (!confirmDel) return setConfirmDel(true); if (await deleteZone(zone.id)) onClose() }}>{confirmDel ? 'Click again to delete' : 'Delete zone'}</button>}<button className="btn-outline" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy} onClick={submit}>{busy ? 'Saving…' : zone ? 'Save changes' : 'Create zone'}</button></>}>
      <div className="space-y-4">
        <Field label="Zone name" error={err.name}><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Zone category"><select className="input" value={f.zoneType} onChange={(e) => setF({ ...f, zoneType: e.target.value })}>{['Public Zone', 'Restricted Zone', 'High-Security Zone'].map((t) => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Status"><select className="input" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="">{zone ? `Keep current (${zone.status})` : 'Automatic (from incidents)'}</option>{['Normal', 'Attention', 'Alert'].map((t) => <option key={t} value={t}>Set manually: {t}</option>)}</select></Field>
        </div>
        <Field label="Cameras" error={err.cameras}>
          <div className="grid sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto scroll-thin">{envCams.map((c) => (
            <label key={c.id} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm cursor-pointer"><input type="checkbox" className="accent-brand" checked={f.cameras.includes(c.id)} onChange={() => toggleCam(c.id)} />{c.id} · {c.location}</label>))}</div>
        </Field>
        <Field label="Notes"><textarea rows={2} className="input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <p className="text-xs text-muted">Zone status is worked out from open incidents on its cameras. A status you pick here is a manual override.</p>
      </div>
    </Modal>
  )
}
