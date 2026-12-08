import { useEffect, useState } from 'react'
import { CalendarDays, CalendarRange, CalendarClock, GraduationCap, Factory, Download, Printer, FileText, FileSpreadsheet, FileType } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, Card, CardHeader, EmptyState, SeverityBadge, StatusBadge } from '../components/common/ui'
import { useApp } from '../context/AppContext'
import { api, saveBlob } from '../services/api'
import { fmtDateTime, cls } from '../utils/format'

const REPORTS = [
  { id: 'daily', title: 'Daily incident report', desc: 'Incidents recorded today.', icon: CalendarDays, days: 0 },
  { id: 'weekly', title: 'Weekly security report', desc: 'Last 7 days across both environments.', icon: CalendarRange, days: 7 },
  { id: 'monthly', title: 'Monthly security report', desc: 'Last 30 days across both environments.', icon: CalendarClock, days: 30 },
  { id: 'campus', title: 'Campus security report', desc: 'Campus incidents in the selected range.', icon: GraduationCap, days: 7 },
  { id: 'industry', title: 'Industry safety report', desc: 'Industry incidents in the selected range.', icon: Factory, days: 7 },
]
const iso = (d) => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10) }
const daysAgo = (n) => iso(new Date(Date.now() - n * 86400000))

export default function Reports() {
  const { can } = useApp()
  const [sel, setSel] = useState(REPORTS[1])
  const [from, setFrom] = useState(daysAgo(7)), [to, setTo] = useState(daysAgo(0))
  const [gen, setGen] = useState(null), [busy, setBusy] = useState(false), [history, setHistory] = useState([]), [dl, setDl] = useState('')
  const allowed = can('Generate reports')

  const loadHistory = () => api.getReports().then(setHistory).catch(() => {})
  useEffect(() => { if (allowed) loadHistory() }, [allowed])
  const pick = (r) => { setSel(r); setFrom(daysAgo(r.days)); setTo(daysAgo(0)); setGen(null) }
  const generate = async () => {
    if (!from || !to) return toast.error('Choose both a start and an end date.')
    if (from > to) return toast.error('The start date must be before the end date.')
    setBusy(true)
    try { const r = await api.generateReport(sel.id, from, to); setGen(r); loadHistory(); toast.success(r.rowCount ? `${r.title} generated (${r.rowCount} incidents)` : 'Report generated, but no incidents fall in this range') }
    catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }
  const openOld = async (id) => { try { setGen(await api.getReport(id)) } catch (e) { toast.error(e.message) } }
  const download = async (format) => {
    setDl(format)
    try { saveBlob(await api.downloadReport(gen.id, format), `sentinelai-report.${format}`); toast.success(`${format.toUpperCase()} downloaded`) } catch (e) { toast.error(e.message) } finally { setDl('') }
  }
  const sum = gen?.summary || {}
  const bySev = ['Critical', 'High', 'Medium', 'Low'].map((s) => [s, sum.severity?.[s] ?? gen?.rows?.filter((r) => r.severity === s).length ?? 0])

  if (!allowed) return <div><PageHeader title="Reports" /><Card><EmptyState title="Your role cannot generate reports" text="Ask an administrator for the “Generate reports” permission." /></Card></div>
  return (
    <div>
      <PageHeader title="Reports" sub="Reports are built on the server from stored incidents. Each one is saved in the history below." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5 mb-5">
        {REPORTS.map((r) => (
          <button key={r.id} onClick={() => pick(r)} aria-pressed={sel.id === r.id} className={cls('card p-4 text-left transition-colors', sel.id === r.id ? '!border-brand ring-2 ring-brand/20' : 'hover:border-brand/50')}>
            <r.icon className="h-7 w-7 text-brand" /><p className="font-bold mt-3">{r.title}</p><p className="text-xs text-muted mt-1">{r.desc}</p></button>))}
      </div>
      <Card className="p-5 mb-5">
        <CardHeader title={sel.title} />
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] items-end">
          <div><label className="label" htmlFor="rf">From</label><input id="rf" type="date" className="input" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></div>
          <div><label className="label" htmlFor="rt">To</label><input id="rt" type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          <button className="btn-primary" onClick={generate} disabled={busy}><FileText className="h-4 w-4" />{busy ? 'Generating…' : 'Generate Report'}</button>
        </div>
      </Card>
      {!gen ? <Card><EmptyState title="No report open" text="Pick a report type and date range, then choose Generate Report, or open one from the history." /></Card> : (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div><h2 className="text-lg font-bold">{gen.title}</h2><p className="text-sm text-muted">{gen.from} to {gen.to} · {gen.rowCount} incidents · generated {fmtDateTime(new Date(gen.generatedAt))} by {gen.createdBy}</p></div>
            <div className="flex flex-wrap gap-2">
              {[['csv', 'CSV', Download], ['xlsx', 'Excel', FileSpreadsheet], ['pdf', 'PDF', FileType]].map(([f, l, I]) => <button key={f} className="btn-outline" disabled={!gen.rowCount || !!dl} onClick={() => download(f)}><I className="h-4 w-4" />{dl === f ? 'Preparing…' : l}</button>)}
              <button className="btn-outline" disabled={!gen.rowCount} onClick={() => window.print()}><Printer className="h-4 w-4" />Print</button></div>
          </div>
          {gen.hasDemoData && <p className="mb-4 rounded-xl bg-amber-50 text-amber-900 p-3 text-sm">This report includes sample incidents loaded for demonstration. They are marked “sample” in the downloads.</p>}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">{bySev.map(([s, n]) => <div key={s} className="rounded-xl border border-line p-3"><SeverityBadge severity={s} /><p className="text-2xl font-extrabold mt-2">{n}</p></div>)}</div>
          {gen.rows.length === 0 ? <EmptyState title="No incidents in this range" text="Try a wider date range." /> : (
            <div className="overflow-x-auto scroll-thin"><table className="w-full min-w-[760px]"><thead className="bg-slate-50 border-b border-line"><tr>{['ID', 'Type', 'Location', 'Camera', 'Time', 'Severity', 'Status'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
              <tbody>{gen.rows.slice(0, 60).map((i) => <tr key={i.id} className="border-b border-line last:border-0"><td className="td font-semibold">{i.id}</td><td className="td">{i.type}</td><td className="td">{i.location}</td><td className="td">{i.cameraId}</td><td className="td text-muted">{fmtDateTime(new Date(i.at))}</td><td className="td"><SeverityBadge severity={i.severity} /></td><td className="td"><StatusBadge status={i.status} /></td></tr>)}</tbody></table>
              {gen.rows.length > 60 && <p className="text-xs text-muted p-3">Showing 60 of {gen.rows.length} here. Downloads contain every row{gen.truncated ? ' (the on-screen list is capped at 500)' : ''}.</p>}</div>)}
        </Card>)}
      {history.length > 0 && <Card className="p-5 mt-5"><CardHeader title="Report history" />
        <div className="overflow-x-auto scroll-thin"><table className="w-full min-w-[640px]"><thead className="bg-slate-50"><tr>{['Report', 'Range', 'Incidents', 'Generated', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody>{history.slice(0, 10).map((h) => <tr key={h.id} className="border-t border-line"><td className="td font-semibold">{h.title}</td><td className="td">{h.from} → {h.to}</td><td className="td">{h.rowCount}</td><td className="td text-muted">{fmtDateTime(new Date(h.generatedAt))} · {h.createdBy}</td><td className="td"><button className="btn-ghost !py-1.5" onClick={() => openOld(h.id)}>Open</button></td></tr>)}</tbody></table></div></Card>}
      {gen && (
        <div id="print-area">
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>SentinelAI · {gen.title}</h1>
          <p>{gen.from} to {gen.to} · generated {fmtDateTime(new Date(gen.generatedAt))} by {gen.createdBy}</p>
          {gen.hasDemoData && <p style={{ color: '#b45309', fontWeight: 700, margin: '8px 0' }}>Includes sample incidents loaded for demonstration.</p>}
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}><thead><tr>{['ID', 'Type', 'Location', 'Camera', 'Time', 'Severity', 'Status'].map((h) => <th key={h} style={{ border: '1px solid #ccc', padding: 6, textAlign: 'left' }}>{h}</th>)}</tr></thead>
            <tbody>{gen.rows.map((i) => <tr key={i.id}>{[i.id, i.type, i.location, i.cameraId, fmtDateTime(new Date(i.at)), i.severity, i.status].map((v, k) => <td key={k} style={{ border: '1px solid #ccc', padding: 6 }}>{v}</td>)}</tr>)}</tbody></table>
        </div>)}
    </div>
  )
}
