import { useMemo } from 'react'
import { Card, CardHeader, EmptyState } from '../common/ui'
import DonutChart from '../charts/DonutChart'
import { TYPES, TYPE_COLORS } from '../../utils/constants'
import { useApp } from '../../context/AppContext'

export default function IncidentDistribution() {
  const { envIncidents } = useApp()
  const { data, total } = useMemo(() => {
    const week = envIncidents.filter((i) => Date.now() - i.at < 7 * 86400000)
    const data = TYPES.map((t) => ({ name: t, value: week.filter((i) => i.type === t).length, color: TYPE_COLORS[t] }))
    return { data, total: week.length }
  }, [envIncidents])
  return (
    <Card className="p-5 h-full">
      <CardHeader title="Incident Distribution" sub="(Last 7 days)" />
      {total === 0 ? <EmptyState title="No incidents in the last 7 days" /> : (
        <div className="flex flex-col sm:flex-row xl:flex-col 2xl:flex-row items-center gap-5">
          <div className="w-44 shrink-0"><DonutChart data={data} total={total} height={176} /></div>
          <ul className="flex-1 w-full space-y-2.5">
            {data.map((d) => (
              <li key={d.name} className="flex items-center gap-2.5 text-sm">
                <span className="h-3 w-3 rounded-full shrink-0" style={{ background: d.color }} />
                <span className="flex-1 truncate">{d.name}</span>
                <span className="font-bold">{Math.round((d.value / total) * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  )
}
