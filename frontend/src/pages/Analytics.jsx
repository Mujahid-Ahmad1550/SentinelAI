import { useEffect, useMemo, useState } from 'react'
import { LineChart, Line, BarChart, Bar, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { PageHeader, Card, CardHeader, Skeleton, ErrorState } from '../components/common/ui'
import DonutChart from '../components/charts/DonutChart'
import { useApp } from '../context/AppContext'
import { api } from '../services/api'
import { SEVERITIES, TYPES, TYPE_COLORS } from '../utils/constants'
import { cls } from '../utils/format'

const SEV_COLORS = { Critical: '#DC2626', High: '#F97316', Medium: '#F59E0B', Low: '#38BDF8' }
const axis = { tickLine: false, axisLine: false, tick: { fontSize: 12, fill: '#64748B' } }
const Chart = ({ children, min = 520 }) => <div className="overflow-x-auto scroll-thin"><div style={{ minWidth: min }} className="h-[260px]"><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div></div>

export default function Analytics() {
  const { incidents, loading } = useApp()
  const [range, setRange] = useState('weekly'), [data, setData] = useState(null), [err, setErr] = useState(null)
  useEffect(() => { setData(null); api.getAnalytics(range).then(setData).catch((e) => setErr(e.message)) }, [range])

  const days = range === 'weekly' ? 7 : 30
  const scoped = useMemo(() => incidents.filter((i) => Date.now() - i.at <= days * 86400000), [incidents, days])
  const sev = SEVERITIES.map((s) => ({ name: s, campus: scoped.filter((i) => i.severity === s && i.env === 'campus').length, industry: scoped.filter((i) => i.severity === s && i.env === 'industry').length }))
  const types = TYPES.map((t) => ({ name: t, value: scoped.filter((i) => i.type === t).length, color: TYPE_COLORS[t] }))
  const compare = TYPES.map((t) => ({ name: t.replace(' / ', '/'), Campus: scoped.filter((i) => i.type === t && i.env === 'campus').length, Industry: scoped.filter((i) => i.type === t && i.env === 'industry').length }))
  const verified = scoped.filter((i) => i.verifiedBy).length

  if (err) return <ErrorState message={err} />
  return (
    <div>
      <PageHeader title="Analytics" sub={data?.hasDemoData ? 'Includes sample incidents loaded for demonstration. Everything is computed from stored incidents.' : 'Computed from stored incidents and the camera status log.'}
        actions={<div className="inline-flex rounded-xl border border-line bg-white p-1">{['weekly', 'monthly'].map((r) => <button key={r} onClick={() => setRange(r)} aria-pressed={range === r} className={cls('px-4 py-2 rounded-lg text-sm font-semibold capitalize', range === r ? 'bg-brand text-white' : 'text-ink')}>{r}</button>)}</div>} />
      {loading || !data ? <div className="grid gap-4 md:grid-cols-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-72" />)}</div> : <>
        <div className="grid gap-4 grid-cols-2 xl:grid-cols-4 mb-5">
          {[['Total incidents', scoped.length], ['Average per day', (scoped.length / days).toFixed(1)], ['Critical + High', scoped.filter((i) => ['Critical', 'High'].includes(i.severity)).length], ['Human-verified', `${scoped.length ? Math.round((verified / scoped.length) * 100) : 0}%`]].map(([l, v]) => (
            <Card key={l} className="p-4"><p className="text-sm text-muted">{l}</p><p className="text-3xl font-extrabold mt-1">{v}</p></Card>))}
        </div>
        <div className="grid gap-5 xl:grid-cols-2">
          <Card className="p-5"><CardHeader title="Incident trend" sub={range === 'weekly' ? '(7 days)' : '(30 days)'} />
            <Chart><LineChart data={data[range]} margin={{ left: -16, right: 8 }}><CartesianGrid vertical={false} stroke="#E2E8F0" /><XAxis dataKey="label" interval={range === 'monthly' ? 4 : 0} {...axis} /><YAxis allowDecimals={false} {...axis} /><Tooltip /><Legend />
              <Line type="monotone" dataKey="campus" name="Campus" stroke="#2563EB" strokeWidth={2.5} dot={range === 'weekly'} /><Line type="monotone" dataKey="industry" name="Industry" stroke="#38BDF8" strokeWidth={2.5} dot={range === 'weekly'} /></LineChart></Chart></Card>
          <Card className="p-5"><CardHeader title="Severity breakdown" />
            <Chart min={380}><BarChart data={sev} margin={{ left: -16 }}><CartesianGrid vertical={false} stroke="#E2E8F0" /><XAxis dataKey="name" {...axis} /><YAxis allowDecimals={false} {...axis} /><Tooltip /><Legend />
              <Bar dataKey="campus" name="Campus" stackId="a" fill="#2563EB" /><Bar dataKey="industry" name="Industry" stackId="a" fill="#38BDF8" radius={[6, 6, 0, 0]} /></BarChart></Chart></Card>
          <Card className="p-5"><CardHeader title="Incident distribution" />
            <div className="flex flex-col sm:flex-row items-center gap-5"><div className="w-48"><DonutChart data={types} total={scoped.length} height={190} /></div>
              <ul className="flex-1 w-full space-y-2">{types.map((t) => <li key={t.name} className="flex items-center gap-2 text-sm"><span className="h-3 w-3 rounded-full" style={{ background: t.color }} /><span className="flex-1">{t.name}</span><b>{t.value}</b></li>)}</ul></div></Card>
          <Card className="p-5"><CardHeader title="Alerts by time of day" />
            <Chart min={420}><AreaChart data={data.hourly} margin={{ left: -16 }}><defs><linearGradient id="hr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2563EB" stopOpacity={0.3} /><stop offset="1" stopColor="#2563EB" stopOpacity={0.02} /></linearGradient></defs>
              <CartesianGrid vertical={false} stroke="#E2E8F0" /><XAxis dataKey="label" {...axis} /><YAxis {...axis} /><Tooltip /><Area type="monotone" dataKey="alerts" name="Alerts" stroke="#2563EB" strokeWidth={2.5} fill="url(#hr)" /></AreaChart></Chart></Card>
          <Card className="p-5"><CardHeader title="Campus vs Industry" />
            <Chart><BarChart data={compare} margin={{ left: -16 }}><CartesianGrid vertical={false} stroke="#E2E8F0" /><XAxis dataKey="name" {...axis} /><YAxis allowDecimals={false} {...axis} /><Tooltip /><Legend />
              <Bar dataKey="Campus" fill="#2563EB" radius={[6, 6, 0, 0]} /><Bar dataKey="Industry" fill="#38BDF8" radius={[6, 6, 0, 0]} /></BarChart></Chart></Card>
          <Card className="p-5"><CardHeader title="Camera performance" sub="(uptime % from status log, busiest cameras)" />
            <Chart min={420}><BarChart data={data.cameraPerformance} layout="vertical" margin={{ left: 10, right: 16 }}><CartesianGrid horizontal={false} stroke="#E2E8F0" /><XAxis type="number" domain={[50, 100]} {...axis} /><YAxis type="category" dataKey="id" width={64} {...axis} />
              <Tooltip formatter={(v, n, p) => [`${Number(v).toFixed(1)}%`, p.payload.location]} /><Bar dataKey="uptime" name="Uptime" fill="#3B82F6" radius={[0, 6, 6, 0]} /></BarChart></Chart></Card>
        </div></>}
    </div>
  )
}
