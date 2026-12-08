import { useEffect, useState } from 'react'
import { Modal, Field } from '../common/ui'
import { useApp } from '../../context/AppContext'
import { SEVERITIES, TYPES } from '../../utils/constants'

// Manual reporting: "Unauthorized access" and "unsafe activity" have no automatic detector, so a person raises them here.
export default function ReportIncidentModal({ open, onClose }) {
  const { cameras, addIncident } = useApp()
  const blank = { type: 'Unauthorized Access', cameraId: '', severity: '', title: '', notes: '' }
  const [f, setF] = useState(blank), [err, setErr] = useState({}), [busy, setBusy] = useState(false)
  useEffect(() => { if (open) { setF({ ...blank, cameraId: cameras[0]?.id || '' }); setErr({}) } }, [open]) // eslint-disable-line
  const submit = async () => {
    const e = {}
    if (!f.cameraId) e.cameraId = 'Choose the camera nearest to the event.'
    if (f.notes.trim().length < 5) e.notes = 'Describe what was seen (at least 5 characters).'
    setErr(e); if (Object.keys(e).length) return
    setBusy(true)
    const r = await addIncident({ type: f.type, cameraId: f.cameraId, severity: f.severity || undefined, title: f.title.trim() || undefined, notes: f.notes.trim() })
    setBusy(false)
    if (r) onClose()
  }
  return (
    <Modal open={open} onClose={onClose} title="Report an incident"
      footer={<><button className="btn-outline" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy} onClick={submit}>{busy ? 'Saving…' : 'Report incident'}</button></>}>
      <div className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Type"><select className="input" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Severity" hint="Leave on automatic to use the default for this type."><select className="input" value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value })}><option value="">Automatic</option>{SEVERITIES.map((t) => <option key={t}>{t}</option>)}</select></Field>
        </div>
        <Field label="Camera" error={err.cameraId}><select className="input" value={f.cameraId} onChange={(e) => setF({ ...f, cameraId: e.target.value })}>{cameras.map((c) => <option key={c.id} value={c.id}>{c.id} · {c.location}</option>)}</select></Field>
        <Field label="Title (optional)"><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={120} /></Field>
        <Field label="What happened" error={err.notes}><textarea rows={3} className="input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      </div>
    </Modal>
  )
}
