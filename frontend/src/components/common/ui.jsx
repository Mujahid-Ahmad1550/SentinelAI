import { useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { X, Inbox, AlertTriangle } from 'lucide-react'
import { cls } from '../../utils/format'
import { SEV_STYLE, STATUS_STYLE } from '../../utils/constants'

export const Card = ({ className = '', children, ...p }) => <div className={cls('card', className)} {...p}>{children}</div>

export const CardHeader = ({ icon: Icon, title, sub, action }) => (
  <div className="flex items-center justify-between gap-3 mb-4">
    <div className="flex items-center gap-2 min-w-0">
      {Icon && <Icon className="h-5 w-5 text-brand shrink-0" />}
      <h2 className="text-lg font-bold text-ink truncate">{title}{sub && <span className="ml-2 text-sm font-normal text-muted">{sub}</span>}</h2>
    </div>
    {action}
  </div>
)

export const SeverityBadge = ({ severity }) => (
  <span className={cls('inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold', SEV_STYLE[severity])}>{severity}</span>
)
export const StatusBadge = ({ status }) => (
  <span className={cls('inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap', STATUS_STYLE[status])}>{status}</span>
)
export const DemoTag = ({ children = 'Demo data' }) => (
  <span className="inline-flex items-center rounded-md bg-slate-100 text-muted px-2 py-0.5 text-[11px] font-semibold">{children}</span>
)

export const PageHeader = ({ title, sub, actions, demo = false }) => (
  <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
    <div>
      <div className="flex items-center gap-2 flex-wrap">
        <h1 className="text-2xl font-extrabold text-ink">{title}</h1>
        {demo && <DemoTag />}
      </div>
      {sub && <p className="text-sm text-muted mt-1">{sub}</p>}
    </div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </div>
)

export function Modal({ open, onClose, title, children, wide, footer }) {
  useEffect(() => {
    if (!open) return
    const h = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-navy/60" onClick={onClose} aria-hidden />
          <motion.div role="dialog" aria-modal="true" aria-label={title}
            className={cls('relative bg-white w-full rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[92vh] flex flex-col', wide ? 'sm:max-w-4xl' : 'sm:max-w-xl')}
            initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }} transition={{ duration: 0.18 }}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-line">
              <h3 className="text-lg font-bold text-ink">{title}</h3>
              <button onClick={onClose} aria-label="Close dialog" className="p-2 rounded-lg hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-5 overflow-y-auto scroll-thin">{children}</div>
            {footer && <div className="px-5 py-4 border-t border-line flex flex-wrap justify-end gap-2">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export const Skeleton = ({ className = 'h-24' }) => <div className={cls('skeleton', className)} aria-hidden />

export const EmptyState = ({ title = 'Nothing to show', text, action }) => (
  <div className="flex flex-col items-center justify-center text-center py-12 px-4">
    <div className="h-12 w-12 rounded-full bg-blue-50 flex items-center justify-center mb-3"><Inbox className="h-6 w-6 text-brand" /></div>
    <p className="font-semibold text-ink">{title}</p>
    {text && <p className="text-sm text-muted mt-1 max-w-sm">{text}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
)

export const ErrorState = ({ message, onRetry }) => (
  <div className="card p-8 text-center">
    <AlertTriangle className="h-8 w-8 text-critical mx-auto mb-2" />
    <p className="font-semibold">Couldn’t load data</p>
    <p className="text-sm text-muted mt-1">{message}</p>
    {onRetry && <button className="btn-primary mt-4" onClick={onRetry}>Try again</button>}
  </div>
)

export const Field = ({ label, error, children, hint }) => (
  <div>
    <label className="label">{label}</label>
    {children}
    {hint && !error && <p className="text-xs text-muted mt-1">{hint}</p>}
    {error && <p className="text-xs text-critical mt-1" role="alert">{error}</p>}
  </div>
)

export const Toggle = ({ checked, onChange, label, disabled }) => (
  <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
    className={cls('relative h-6 w-11 rounded-full transition-colors shrink-0 disabled:opacity-50', checked ? 'bg-brand' : 'bg-slate-300')}>
    <span className={cls('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
  </button>
)

export const Tabs = ({ tabs, value, onChange }) => (
  <div className="flex gap-1 overflow-x-auto scroll-thin border-b border-line" role="tablist">
    {tabs.map((t) => (
      <button key={t.id ?? t} role="tab" aria-selected={value === (t.id ?? t)} onClick={() => onChange(t.id ?? t)}
        className={cls('px-4 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors', value === (t.id ?? t) ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink')}>
        {t.label ?? t}{t.count != null && <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 text-xs">{t.count}</span>}
      </button>
    ))}
  </div>
)

export const Pill = ({ online, demo = false }) => demo ? (
  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/95 px-2 py-0.5 text-xs font-semibold text-white"><span className="h-2 w-2 rounded-full bg-white animate-pulse" />Demo</span>
) : (
  <span className={cls('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold', online ? 'bg-black/55 text-white' : 'bg-red-600/90 text-white')}>
    <span className={cls('h-2 w-2 rounded-full', online ? 'bg-green-400' : 'bg-white')} />{online ? 'Online' : 'Offline'}
  </span>
)
