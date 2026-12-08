import { useMemo } from 'react'
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { Card, CardHeader } from '../common/ui'
import { useApp } from '../../context/AppContext'

export function useTrend7(incidents) {
  return useMemo(() => Array.from({ length: 7 }, (_, k) => {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (6 - k))
    const next = new Date(d); next.setDate(d.getDate() + 1)
    return { day: d.toLocaleDateString('en-IN', { weekday: 'short' }), incidents: incidents.filter((i) => i.at >= d && i.at < next).length }
  }), [incidents])
}

export default function IncidentTrend() {
  const { envIncidents } = useApp()
  const data = useTrend7(envIncidents)
  return (
    <Card className="p-5 h-full">
      <CardHeader title="Incident Trend" sub="(Last 7 days)" />
      <div className="h-[200px] overflow-x-auto scroll-thin"><div className="h-full min-w-[300px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
            <defs><linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#38BDF8" stopOpacity={0.35} /><stop offset="1" stopColor="#38BDF8" stopOpacity={0.02} /></linearGradient></defs>
            <CartesianGrid vertical={false} stroke="#E2E8F0" />
            <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#172033' }} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#172033' }} />
            <Tooltip formatter={(v) => [v, 'Incidents']} />
            <Area type="monotone" dataKey="incidents" stroke="#2563EB" strokeWidth={2.5} fill="url(#trendFill)" dot={{ r: 4, fill: '#fff', stroke: '#2563EB', strokeWidth: 2 }} activeDot={{ r: 6 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div></div>
    </Card>
  )
}
