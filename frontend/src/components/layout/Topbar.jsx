import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, ChevronDown, GraduationCap, Factory, Menu, Search, LogOut, User, Settings as Cog, Calendar, Video, AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { useApp } from '../../context/AppContext'
import { cls, fmtDate, fmtTime, timeAgo } from '../../utils/format'

function useOutside(ref, cb) {
  useEffect(() => {
    const h = (e) => ref.current && !ref.current.contains(e.target) && cb()
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [ref, cb])
}
const Dropdown = ({ children, className = '' }) => (
  <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.12 }}
    className={cls('absolute z-50 mt-2 bg-white border border-line rounded-2xl shadow-xl', className)}>{children}</motion.div>
)

export default function Topbar() {
  const { mode, setMode, user, logout, notifications, markAllRead, markRead, setMobileNav, cameras, incidents, search, setSearch } = useApp()
  const nav = useNavigate()
  const [now, setNow] = useState(new Date())
  const [bell, setBell] = useState(false)
  const [prof, setProf] = useState(false)
  const [focus, setFocus] = useState(false)
  const bellRef = useRef(null), profRef = useRef(null), searchRef = useRef(null)
  useOutside(bellRef, () => setBell(false)); useOutside(profRef, () => setProf(false)); useOutside(searchRef, () => setFocus(false))
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t) }, [])
  const unread = notifications.filter((n) => !n.read).length
  const initials = (user?.name || 'A').split(' ').map((s) => s[0]).slice(0, 2).join('').toUpperCase()

  const results = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return []
    const c = cameras.filter((x) => `${x.id} ${x.location}`.toLowerCase().includes(q)).slice(0, 4).map((x) => ({ k: x.id, icon: Video, t: `${x.id} · ${x.location}`, s: 'Camera', to: '/live-monitoring', q: x.id }))
    const i = incidents.filter((x) => `${x.id} ${x.title} ${x.location}`.toLowerCase().includes(q)).slice(0, 4).map((x) => ({ k: x.id, icon: AlertTriangle, t: `${x.title}`, s: `${x.id} · ${x.location}`, to: '/alerts', q: x.id }))
    const pages = [['Reports', '/reports'], ['Analytics', '/analytics'], ['Settings', '/settings'], ['Video Analysis', '/video-analysis']]
      .filter(([n]) => n.toLowerCase().includes(q)).map(([n, to]) => ({ k: n, icon: Search, t: n, s: 'Page', to }))
    return [...c, ...i, ...pages]
  }, [search, cameras, incidents])

  const go = (r) => { setFocus(false); nav(r.to, { state: { q: r.q } }); setSearch('') }

  return (
    <header className="sticky top-0 z-30 bg-app/90 backdrop-blur border-b border-line/60">
      <div className="flex items-center gap-3 px-4 sm:px-6 py-3">
        <button className="lg:hidden p-2 -ml-2 rounded-lg hover:bg-white" onClick={() => setMobileNav(true)} aria-label="Open navigation menu"><Menu className="h-6 w-6" /></button>

        <div className="hidden md:flex items-center gap-2 bg-white/60 rounded-2xl p-1 border border-line">
          {[['campus', 'Campus Mode', GraduationCap], ['industry', 'Industry Mode', Factory]].map(([k, label, Icon]) => (
            <button key={k} onClick={() => mode !== k && setMode(k)} aria-pressed={mode === k}
              className={cls('flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors', mode === k ? 'bg-brand text-white shadow' : 'text-ink hover:bg-white')}>
              <Icon className="h-5 w-5" />{label}{mode === k && <ChevronDown className="h-4 w-4" />}
            </button>
          ))}
        </div>

        <div className="relative flex-1 max-w-xl" ref={searchRef}>
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-brand" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} onFocus={() => setFocus(true)} aria-label="Global search"
            placeholder="Search cameras, incidents, reports…" className="w-full rounded-2xl border border-line bg-white pl-11 pr-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40" />
          <AnimatePresence>
            {focus && search.trim() && (
              <Dropdown className="left-0 right-0 p-2 max-h-80 overflow-y-auto">
                {results.length === 0 ? <p className="p-4 text-sm text-muted">No matches for “{search}”.</p> : results.map((r) => (
                  <button key={r.k + r.s} onClick={() => go(r)} className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-50 text-left">
                    <r.icon className="h-4 w-4 text-brand shrink-0" />
                    <span className="min-w-0"><span className="block text-sm font-semibold truncate">{r.t}</span><span className="block text-xs text-muted truncate">{r.s}</span></span>
                  </button>
                ))}
              </Dropdown>
            )}
          </AnimatePresence>
        </div>

        <div className="ml-auto flex items-center gap-2 sm:gap-4">
          <div className="hidden xl:flex items-center gap-3 bg-white border border-line rounded-2xl px-4 py-2.5 text-sm font-semibold whitespace-nowrap" aria-label="Current date and time">
            <Calendar className="h-5 w-5 text-brand" />{fmtDate(now)}<span className="h-5 w-px bg-line" />{fmtTime(now)}
          </div>
          <div className="relative" ref={bellRef}>
            <button onClick={() => setBell((v) => !v)} className="relative p-2.5 rounded-xl hover:bg-white" aria-label={`Notifications, ${unread} unread`}>
              <Bell className="h-6 w-6" />{unread > 0 && <span className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-critical ring-2 ring-app" />}
            </button>
            <AnimatePresence>
              {bell && (
                <Dropdown className="right-0 w-[320px] max-w-[calc(100vw-2rem)]">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-line">
                    <p className="font-bold">Notifications</p>
                    <button className="text-xs font-semibold text-brand disabled:opacity-40" disabled={!unread} onClick={async () => { await markAllRead(); toast.success('All notifications marked as read') }}>Mark all read</button>
                  </div>
                  <ul className="max-h-80 overflow-y-auto">
                    {notifications.length === 0 && <li className="px-4 py-6 text-sm text-muted text-center">No notifications yet.</li>}
                    {notifications.map((n) => (
                      <li key={n.id} onClick={() => !n.read && markRead(n.id)} className={cls('px-4 py-3 border-b border-line last:border-0', !n.read && 'bg-blue-50/60 cursor-pointer')}>
                        <p className="text-sm font-semibold">{n.title}</p><p className="text-xs text-muted">{n.body}</p>
                        <p className="text-[11px] text-muted mt-0.5">{timeAgo(new Date(n.at))}</p>
                      </li>
                    ))}
                  </ul>
                </Dropdown>
              )}
            </AnimatePresence>
          </div>

          <div className="relative" ref={profRef}>
            <button onClick={() => setProf((v) => !v)} className="flex items-center gap-3 rounded-xl p-1.5 hover:bg-white" aria-label="Open profile menu">
              <span className="h-10 w-10 rounded-full bg-brand text-white font-bold flex items-center justify-center">{initials}</span>
              <span className="hidden sm:block text-left leading-tight"><span className="block text-sm font-bold">{user?.name}</span><span className="block text-xs text-muted">{user?.role || 'Security Admin'}</span></span>
              <ChevronDown className="hidden sm:block h-4 w-4" />
            </button>
            <AnimatePresence>
              {prof && (
                <Dropdown className="right-0 w-56 p-2">
                  <button className="w-full flex items-center gap-2 p-2.5 rounded-xl hover:bg-slate-50 text-sm" onClick={() => { setProf(false); nav('/settings', { state: { tab: 'profile' } }) }}><User className="h-4 w-4" />My profile</button>
                  <button className="w-full flex items-center gap-2 p-2.5 rounded-xl hover:bg-slate-50 text-sm" onClick={() => { setProf(false); nav('/settings') }}><Cog className="h-4 w-4" />Settings</button>
                  <button className="w-full flex items-center gap-2 p-2.5 rounded-xl hover:bg-red-50 text-critical text-sm" onClick={async () => { await logout(); toast.success('Signed out') }}><LogOut className="h-4 w-4" />Sign out</button>
                </Dropdown>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <div className="md:hidden px-4 pb-3 flex gap-2">
        {[['campus', 'Campus', GraduationCap], ['industry', 'Industry', Factory]].map(([k, label, Icon]) => (
          <button key={k} onClick={() => mode !== k && setMode(k)} aria-pressed={mode === k}
            className={cls('flex-1 flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold border', mode === k ? 'bg-brand text-white border-brand' : 'bg-white border-line')}><Icon className="h-4 w-4" />{label} Mode</button>
        ))}
      </div>
    </header>
  )
}
