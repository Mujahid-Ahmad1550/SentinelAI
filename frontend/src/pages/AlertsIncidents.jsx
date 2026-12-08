import { useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Search, Download, Eye, Bot, BadgeCheck, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, Card, Tabs, SeverityBadge, StatusBadge, EmptyState, Skeleton, ErrorState } from '../components/common/ui'
import IncidentModal from '../components/alerts/IncidentModal'
import ReportIncidentModal from '../components/alerts/ReportIncidentModal'
import { useApp } from '../context/AppContext'
import { SEVERITIES, STATUSES } from '../utils/constants'
import { fmtDateTime } from '../utils/format'
import { downloadCSV } from '../utils/csv'

const SEV_RANK = { Critical: 0, High: 1, Medium: 2, Low: 3 }

export default function AlertsIncidents() {
  const { incidents, loading, error, refetch, can } = useApp()
  const loc = useLocation()
  const [tab, setTab] = useState('All')
  const [q, setQ] = useState(loc.state?.q || ''), [env, setEnv] = useState('all'), [status, setStatus] = useState('all'), [range, setRange] = useState('all')
  const [from, setFrom] = useState(''), [to, setTo] = useState(''), [sort, setSort] = useState('newest')
  const [sel, setSel] = useState(null), [reporting, setReporting] = useState(false)

  const base = useMemo(() => incidents.filter((i) => {
    const t = `${i.id} ${i.title} ${i.location} ${i.cameraId} ${i.type}`.toLowerCase()
    if (q && !t.includes(q.toLowerCase())) return false
    if (env !== 'all' && i.env !== env) return false
    if (status !== 'all' && i.status !== status) return false
    const age = Date.now() - i.at
    if (range === 'today' && i.at.toDateString() !== new Date().toDateString()) return false
    if (range === '7d' && age > 7 * 86400000) return false
    if (range === 'custom') {
      if (from && i.at < new Date(from)) return false
      if (to && i.at > new Date(new Date(to).getTime() + 86400000)) return false
    }
    return true
  }), [incidents, q, env, status, range, from, to])

  const counts = useMemo(() => Object.fromEntries(['All', ...SEVERITIES].map((s) => [s, s === 'All' ? base.length : base.filter((i) => i.severity === s).length])), [base])
  const rows = useMemo(() => {
    const r = base.filter((i) => tab === 'All' || i.severity === tab)
    const sorters = { newest: (a, b) => b.at - a.at, oldest: (a, b) => a.at - b.at, severity: (a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity] || b.at - a.at, status: (a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) }
    return [...r].sort(sorters[sort])
  }, [base, tab, sort])

  const exportCSV = () => {
    if (!rows.length) return toast.error('There are no incidents to export.')
    downloadCSV('sentinelai-incidents.csv', rows.map((i) => ({ id: i.id, type: i.type, location: i.location, camera: i.cameraId, time: fmtDateTime(i.at), severity: i.severity, status: i.status, verified_by: i.verifiedBy || '', source: i.source, sample_data: i.isDemo ? 'yes' : 'no' })))
    toast.success(`Exported ${rows.length} incidents`)
  }
  const reset = () => { setQ(''); setEnv('all'); setStatus('all'); setRange('all'); setFrom(''); setTo(''); setTab('All'); setSort('newest') }

  if (error) return <ErrorState message={error} onRetry={refetch} />
  return (
    <div>
      <PageHeader title="Alerts & Incidents" sub="AI alerts are suggestions. Only incidents marked “Human-verified” have been checked by a person."
        actions={<>{can('Update incident status') && <button className="btn-primary" onClick={() => setReporting(true)}><Plus className="h-4 w-4" />Report incident</button>}<button className="btn-outline" onClick={exportCSV}><Download className="h-4 w-4" />Export CSV</button></>} />
      <Card className="mb-5">
        <div className="px-4 pt-2"><Tabs value={tab} onChange={setTab} tabs={[{ id: 'All', label: 'All incidents', count: counts.All }, { id: 'Critical', label: 'Critical', count: counts.Critical }, { id: 'High', label: 'High priority', count: counts.High }, { id: 'Medium', label: 'Medium priority', count: counts.Medium }, { id: 'Low', label: 'Low priority', count: counts.Low }]} /></div>
        <div className="p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" /><input className="input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ID, type, camera, location" aria-label="Search incidents" /></div>
          <select className="input" value={env} onChange={(e) => setEnv(e.target.value)} aria-label="Environment"><option value="all">All environments</option><option value="campus">Campus</option><option value="industry">Industry</option></select>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="all">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
          <select className="input" value={range} onChange={(e) => setRange(e.target.value)} aria-label="Date range"><option value="all">Any date</option><option value="today">Today</option><option value="7d">Last 7 days</option><option value="custom">Custom range</option></select>
          <select className="input" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="severity">Severity</option><option value="status">Status</option></select>
          {range === 'custom' && <>
            <div><label className="label" htmlFor="df">From</label><input id="df" type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
            <div><label className="label" htmlFor="dt">To</label><input id="dt" type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></div></>}
        </div>
      </Card>
      <Card className="overflow-hidden">
        {loading ? <div className="p-4 space-y-3">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
          : rows.length === 0 ? <EmptyState title="No incidents match your filters" action={<button className="btn-primary" onClick={reset}>Clear filters</button>} />
          : <div className="overflow-x-auto scroll-thin"><table className="w-full min-w-[960px]">
            <thead className="bg-slate-50 border-b border-line"><tr>{['Incident ID', 'Incident type', 'Location', 'Camera', 'Date & time', 'Severity', 'Status', 'Source', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody>{rows.slice(0, 100).map((i) => (
              <tr key={i.id} className="border-b border-line last:border-0 hover:bg-slate-50 cursor-pointer" onClick={() => setSel(i)}>
                <td className="td font-semibold text-brand">{i.id}</td><td className="td">{i.title}</td><td className="td">{i.location}</td><td className="td">{i.cameraId}</td>
                <td className="td text-muted">{fmtDateTime(i.at)}</td><td className="td"><SeverityBadge severity={i.severity} /></td><td className="td"><StatusBadge status={i.status} /></td>
                <td className="td">{i.verifiedBy ? <span className="inline-flex items-center gap-1 text-ok text-xs font-semibold"><BadgeCheck className="h-4 w-4" />Human-verified</span> : <span className="inline-flex items-center gap-1 text-muted text-xs font-semibold"><Bot className="h-4 w-4" />Awaiting review</span>}{i.isDemo && <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-muted">SAMPLE</span>}</td>
                <td className="td"><button className="btn-ghost !py-1.5" onClick={(e) => { e.stopPropagation(); setSel(i) }} aria-label={`View ${i.id}`}><Eye className="h-4 w-4" />View</button></td>
              </tr>))}</tbody></table></div>}
        {rows.length > 100 && <p className="p-3 text-xs text-muted border-t border-line">Showing the first 100 of {rows.length}. Narrow the filters to see others.</p>}
      </Card>
      <IncidentModal incident={sel} onClose={() => setSel(null)} />
      <ReportIncidentModal open={reporting} onClose={() => setReporting(false)} />
    </div>
  )
}
