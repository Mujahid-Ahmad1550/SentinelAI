import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Play, Square, Info, Check, X, Loader2, UserRound, ShieldAlert, AlertTriangle, FilePlus2 } from 'lucide-react'
import { PageHeader, Card, CardHeader, EmptyState } from '../components/common/ui'
import UploadZone from '../components/video-analysis/UploadZone'
import { useApp } from '../context/AppContext'
import { api, mediaUrl } from '../services/api'
import { detectionCategories } from '../utils/constants'
import { fmtClock, fmtDateTime, cls } from '../utils/format'

const STATUS_TEXT = { idle: 'Ready', uploading: 'Uploading video…', queued: 'Queued on the server…', running: 'Analysing…', done: 'Finished', cancelled: 'Cancelled', failed: 'Failed' }

export default function VideoAnalysis() {
  const { mode, cameras, settings, can, refetch } = useApp()
  const cats = detectionCategories[mode]
  const envCams = cameras.filter((c) => c.env === mode)
  const [file, setFile] = useState(null), [url, setUrl] = useState(null)
  const [picked, setPicked] = useState(() => cats.filter((c) => c.auto).map((c) => c.id))
  const [camId, setCamId] = useState(''), [conf, setConf] = useState(null)
  const [state, setState] = useState('idle'), [progress, setProgress] = useState(0), [job, setJob] = useState(null), [msg, setMsg] = useState('')
  const [results, setResults] = useState([]), [jobs, setJobs] = useState([])
  const poll = useRef(null), jobId = useRef(null)
  const allowed = can('Run video analysis')

  const loadJobs = () => api.getJobs().then(setJobs).catch(() => {})
  useEffect(() => { if (allowed) loadJobs() }, [allowed]) // eslint-disable-line
  useEffect(() => { setPicked(cats.filter((c) => c.auto).map((c) => c.id)); setCamId('') }, [mode]) // eslint-disable-line
  useEffect(() => { if (settings && conf === null) setConf(settings.detection?.[mode]?.threshold ?? 70) }, [settings]) // eslint-disable-line
  useEffect(() => { if (settings) setConf(settings.detection?.[mode]?.threshold ?? 70) }, [mode]) // eslint-disable-line
  useEffect(() => () => { clearInterval(poll.current); if (url) URL.revokeObjectURL(url) }, []) // eslint-disable-line

  const onFile = (f) => { if (url) URL.revokeObjectURL(url); setFile(f); setUrl(URL.createObjectURL(f)); reset(); toast.success(`${f.name} selected`) }
  const reset = () => { clearInterval(poll.current); jobId.current = null; setResults([]); setJob(null); setState('idle'); setProgress(0); setMsg('') }
  const onRemove = () => { if (url) URL.revokeObjectURL(url); setFile(null); setUrl(null); reset() }
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  const apply = (j) => {
    setJob(j); setProgress(j.progress || 0); setState(j.status)
    if (j.status === 'done') { setResults(j.detections || []); clearInterval(poll.current); loadJobs(); toast.success(`Analysis finished: ${(j.detections || []).length} detections to review`) }
    if (j.status === 'failed') { clearInterval(poll.current); setMsg(j.error || 'Analysis failed.'); toast.error(j.error || 'Analysis failed'); loadJobs() }
    if (j.status === 'cancelled') { clearInterval(poll.current); loadJobs() }
  }
  const watch = (id) => {
    jobId.current = id; clearInterval(poll.current)
    poll.current = setInterval(async () => { try { const j = await api.getJob(id); if (jobId.current === id) apply(j) } catch (e) { clearInterval(poll.current); setState('failed'); setMsg(e.message) } }, 1200)
  }

  const start = async () => {
    if (!file) return toast.error('Choose a video first.')
    if (!picked.length) return toast.error('Select at least one detection category.')
    reset(); setState('uploading'); setProgress(3)
    try {
      const v = await api.uploadVideo(file)
      const j = await api.analyzeVideo({ videoId: v.videoId, environment: mode, categories: picked, confidence: conf / 100, ...(camId ? { cameraId: camId } : {}) })
      apply(j); watch(j.jobId)
    } catch (e) { setState('failed'); setProgress(0); setMsg(e.message); toast.error(e.message) }
  }
  const cancel = async () => { if (!jobId.current) return; try { await api.cancelJob(jobId.current); toast.info('Cancelling…') } catch (e) { toast.error(e.message) } }
  const openJob = async (id) => { reset(); try { const j = await api.getJob(id); apply(j); if (j.status === 'queued' || j.status === 'running') watch(id) } catch (e) { toast.error(e.message) } }

  const review = async (d, r) => { try { const u = await api.reviewDetection(d.id, r); setResults((l) => l.map((x) => (x.id === d.id ? { ...x, ...u } : x))); toast.success(`Marked “${r}”`) } catch (e) { toast.error(e.message) } }
  const raise = async (d) => { try { const inc = await api.detectionToIncident(d.id); setResults((l) => l.map((x) => (x.id === d.id ? { ...x, incidentId: inc.id, review: 'Confirmed by reviewer' } : x))); toast.success(`Raised as ${inc.id}`); refetch({ silent: true }) } catch (e) { toast.error(e.message) } }

  const busy = ['uploading', 'queued', 'running'].includes(state)
  const persons = results.filter((r) => r.cat === 'Person Detected').reduce((n, r) => n + (r.objects || 1), 0), viol = results.filter((r) => r.cat === 'Potential Zone Violation').length
  const pending = results.filter((r) => r.review === 'Requires Human Review').length
  const camPoly = envCams.find((c) => c.id === camId)?.polygons?.length

  if (!allowed) return <div><PageHeader title="Video Analysis" /><Card><EmptyState title="Your role cannot run video analysis" text="Ask an administrator for the “Run video analysis” permission." /></Card></div>
  return (
    <div>
      <PageHeader title="Video Analysis" sub="Upload footage and review what the system flags. A detection is a prompt for a person to check, not a finding of wrongdoing." />
      <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
        <Card className="p-5"><CardHeader title="1. Upload video" /><UploadZone file={file} previewUrl={url} onFile={onFile} onRemove={onRemove} disabled={busy} /></Card>
        <Card className="p-5">
          <CardHeader title="2. Analysis settings" />
          <p className="label">Environment</p><p className="mb-4 text-sm rounded-xl bg-blue-50 text-blue-900 px-3 py-2">{mode === 'campus' ? 'Campus' : 'Industry'} (change it with the mode selector at the top)</p>
          <p className="label">Detection categories</p>
          <div className="space-y-2 mb-4">{cats.map((c) => (
            <label key={c.id} className="flex items-start gap-3 rounded-xl border border-line p-3 cursor-pointer hover:bg-slate-50"><input type="checkbox" className="mt-1 h-4 w-4 accent-brand" checked={picked.includes(c.id)} onChange={() => toggle(c.id)} disabled={busy} />
              <span><span className="block text-sm font-semibold">{c.name}</span><span className="block text-xs text-muted">{c.desc}</span></span></label>))}</div>
          <div className="grid sm:grid-cols-2 gap-3 mb-4">
            <div><label className="label" htmlFor="va-cam">Restricted area from camera</label>
              <select id="va-cam" className="input" value={camId} onChange={(e) => setCamId(e.target.value)} disabled={busy}><option value="">None / site default</option>{envCams.map((c) => <option key={c.id} value={c.id}>{c.id} · {c.location}{c.polygons?.length ? ' ✓' : ''}</option>)}</select>
              {picked.includes('zone') && !camPoly && <p className="text-xs text-amber-700 mt-1">No restricted area is drawn for this choice, so zone violations can’t be judged.</p>}</div>
            <div><label className="label" htmlFor="va-conf">Minimum confidence: {conf ?? 70}%</label><input id="va-conf" type="range" min="40" max="99" value={conf ?? 70} onChange={(e) => setConf(+e.target.value)} className="w-full accent-brand mt-3" disabled={busy} /></div>
          </div>
          <div className="flex gap-2">
            <button className="btn-primary flex-1" onClick={start} disabled={busy || !file}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}Start Analysis</button>
            <button className="btn-outline" onClick={cancel} disabled={!['queued', 'running'].includes(state)}><Square className="h-4 w-4" />Cancel</button>
          </div>
          <div className="mt-4"><div className="flex justify-between text-sm mb-1.5"><span className="font-semibold">{STATUS_TEXT[state]}</span><span className="text-muted">{progress}%</span></div>
            <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><div className="h-full bg-brand transition-all" style={{ width: `${progress}%` }} /></div></div>
          {state === 'failed' && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-critical">{msg}</p>}
        </Card>
      </div>

      <Card className="p-5 mt-5">
        <CardHeader title="3. Results" action={job?.filename && <span className="text-xs text-muted truncate max-w-[220px]">{job.filename}</span>} />
        {job?.warnings?.length > 0 && <ul className="mb-4 space-y-1.5">{job.warnings.map((w, k) => <li key={k} className="flex gap-2 rounded-xl bg-amber-50 text-amber-900 p-3 text-sm"><AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />{w}</li>)}</ul>}
        {state === 'done' && results.length === 0 && <EmptyState title="Nothing was flagged" text="The analysis finished and found no detections above your confidence threshold in the selected categories." />}
        {results.length === 0 && state !== 'done' && <EmptyState title={busy ? 'Analysing…' : 'No results yet'} text="Upload a video and start the analysis. Nothing is detected until you do." />}
        {results.length > 0 && <>
          <div className="grid sm:grid-cols-3 gap-3 mb-4">
            <Sum icon={UserRound} label="People detected" v={persons} /><Sum icon={ShieldAlert} label="Potential zone violations" v={viol} /><Sum icon={Info} label="Awaiting human review" v={pending} />
          </div>
          <p className="flex gap-2 rounded-xl bg-amber-50 text-amber-900 p-3 text-sm mb-4"><Info className="h-4 w-4 mt-0.5 shrink-0" />Real detector output. It can miss people and flag the wrong ones. Check each frame, then confirm, dismiss, or raise it as an incident.</p>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{results.map((r) => (
            <div key={r.id} className="rounded-xl border border-line overflow-hidden">
              <div className="aspect-video bg-slate-800 relative">{r.frame ? <img src={mediaUrl(r.frame)} alt={`${r.cat} at ${fmtClock(r.t)}`} className="w-full h-full object-cover" /> : <div className="h-full flex items-center justify-center text-xs text-slate-300">Frame unavailable</div>}
                <span className="absolute bottom-2 left-2 rounded bg-black/70 text-white text-xs px-2 py-0.5">{fmtClock(r.t)}</span></div>
              <div className="p-3"><div className="flex items-center justify-between gap-2"><p className="font-bold text-sm">{r.cat}</p><span className="text-xs font-semibold text-muted">{r.conf}%</span></div>
                <p className={cls('mt-1 text-xs font-semibold', r.review === 'Requires Human Review' ? 'text-amber-700' : r.review === 'Confirmed by reviewer' ? 'text-ok' : 'text-muted')}>{r.review}{r.incidentId ? ` · ${r.incidentId}` : ''}</p>
                <div className="mt-3 flex gap-2"><button className="btn-outline !py-1.5 flex-1" onClick={() => review(r, 'Confirmed by reviewer')}><Check className="h-4 w-4" />Confirm</button><button className="btn-outline !py-1.5 flex-1" onClick={() => review(r, 'Dismissed by reviewer')}><X className="h-4 w-4" />Dismiss</button></div>
                {can('Update incident status') && !r.incidentId && <button className="btn-ghost w-full mt-2 !py-1.5" onClick={() => raise(r)}><FilePlus2 className="h-4 w-4" />Raise as incident</button>}</div>
            </div>))}</div></>}
      </Card>

      {jobs.length > 0 && <Card className="p-5 mt-5"><CardHeader title="Recent analyses" />
        <div className="overflow-x-auto scroll-thin"><table className="w-full min-w-[560px]"><thead className="bg-slate-50"><tr>{['Video', 'Environment', 'Status', 'When', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody>{jobs.slice(0, 8).map((j) => <tr key={j.id} className="border-t border-line"><td className="td font-semibold truncate max-w-[220px]">{j.filename}</td><td className="td capitalize">{j.env}</td><td className="td">{j.status}{j.status === 'running' ? ` ${j.progress}%` : ''}</td><td className="td text-muted">{fmtDateTime(new Date(j.createdAt))}</td>
            <td className="td"><button className="btn-ghost !py-1.5" onClick={() => openJob(j.id)}>Open</button></td></tr>)}</tbody></table></div></Card>}
    </div>
  )
}
const Sum = ({ icon: I, label, v }) => <div className="rounded-xl border border-line p-3 flex items-center gap-3"><I className="h-6 w-6 text-brand" /><div><p className="text-2xl font-extrabold leading-none">{v}</p><p className="text-xs text-muted mt-1">{label}</p></div></div>
