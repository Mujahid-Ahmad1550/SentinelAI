import { ArrowUp, ArrowDown } from 'lucide-react'
import { motion } from 'framer-motion'
import { cls } from '../../utils/format'

export default function StatCard({ icon: Icon, label, value, trend, trendUp = true, tone = 'blue', status, onClick }) {
  const tones = {
    blue: ['bg-blue-50 text-brand', 'bg-white'], red: ['bg-red-50 text-critical', 'bg-red-50/50 border-red-100'],
    green: ['bg-green-50 text-ok', 'bg-white'], amber: ['bg-amber-50 text-warn', 'bg-white'],
  }
  const [iconCls, bg] = tones[tone]
  return (
    <motion.button whileHover={{ y: -2 }} onClick={onClick} className={cn(bg)} aria-label={`${label}: ${value}`}>
      <div className={cls('h-14 w-14 rounded-xl flex items-center justify-center shrink-0', iconCls)}><Icon className="h-8 w-8" /></div>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-ink">{label}</p>
        {status ? (
          <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-amber-600"><span className="h-2.5 w-2.5 rounded-full bg-warn" />{status}</p>
        ) : (
          <p className="flex items-end gap-2"><span className="text-3xl font-extrabold leading-tight">{value}</span>
            {trend && <span className={cls('mb-1 flex items-center text-sm font-bold', trendUp ? 'text-ok' : 'text-critical')}>{trendUp ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}{trend}</span>}</p>
        )}
      </div>
    </motion.button>
  )
}
function cn(bg) { return cls('text-left flex items-center gap-4 rounded-2xl border border-line shadow-card p-4 w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50', bg) }
