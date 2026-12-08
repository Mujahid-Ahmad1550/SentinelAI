import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { api, getToken, setToken, setUnauthorizedHandler } from '../services/api'

const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)

const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d } catch { return d } }
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage unavailable */ } }
const parseIncident = (i) => ({ ...i, at: new Date(i.at) })
const POLL_MS = 30000

export function AppProvider({ children }) {
  const [user, setUser] = useState(null)
  const [booting, setBooting] = useState(() => !!getToken())
  const [mode, setModeState] = useState(() => load('sentinel_mode', 'campus'))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [incidents, setIncidents] = useState([])
  const [cameras, setCameras] = useState([])
  const [zones, setZones] = useState([])
  const [notifications, setNotifications] = useState([])
  const [users, setUsers] = useState([])
  const [matrix, setMatrix] = useState({ roles: [], permissions: [], matrix: {} })
  const [settings, setSettings] = useState(null)
  const [mobileNav, setMobileNav] = useState(false)
  const [search, setSearch] = useState('')
  const alive = useRef(true)

  const can = useCallback((perm) => !!user?.permissions?.includes(perm), [user])

  const endSession = useCallback((message) => {
    setToken(null); setUser(null); setIncidents([]); setCameras([]); setZones([]); setNotifications([]); setUsers([]); setSettings(null)
    if (message) toast.error(message)
  }, [])
  useEffect(() => { setUnauthorizedHandler((m) => endSession(m)); return () => setUnauthorizedHandler(null) }, [endSession])

  // restore a saved session by asking the server who the token belongs to
  useEffect(() => {
    alive.current = true
    if (!getToken()) { setBooting(false); return }
    api.me().then((u) => alive.current && setUser(u)).catch(() => { setToken(null) }).finally(() => alive.current && setBooting(false))
    return () => { alive.current = false }
  }, [])

  const fetchAll = useCallback(async ({ silent = false } = {}) => {
    if (!user) return
    if (!silent) { setLoading(true); setError(null) }
    try {
      const p = user.permissions || []
      const [inc, cams, zc, zi, notes, st, mx] = await Promise.all([
        api.getIncidents(), api.getCameras(), api.getZones('campus'), api.getZones('industry'),
        api.getNotifications(), api.getSettings(), api.getMatrix(),
      ])
      setIncidents(inc.map(parseIncident)); setCameras(cams); setZones([...zc, ...zi]); setNotifications(notes); setSettings(st); setMatrix(mx)
      if (p.includes('Manage users')) setUsers(await api.getUsers())
      setError(null)
    } catch (e) { if (!silent) setError(e.message) } finally { if (!silent) setLoading(false) }
  }, [user])

  useEffect(() => { if (user) fetchAll() }, [user, fetchAll])
  useEffect(() => {
    if (!user) return
    const t = setInterval(() => fetchAll({ silent: true }), POLL_MS)
    return () => clearInterval(t)
  }, [user, fetchAll])
  // start in the organisation's default mode once settings arrive for the first time
  useEffect(() => { if (settings && !load('sentinel_mode', null)) setModeState(settings.general?.mode || 'campus') }, [settings])

  const setMode = (m) => { setModeState(m); save('sentinel_mode', m); toast.success(`Switched to ${m === 'campus' ? 'Campus' : 'Industry'} Mode`) }
  const login = (u, remember, token) => { setToken(token, remember); setUser(u) }
  const logout = async () => { try { await api.logout() } catch { /* token may already be invalid */ } endSession() }
  const updateProfile = async (patch) => { const r = await api.updateMe(patch); setUser((u) => ({ ...u, ...r })); return r }

  const run = async (fn, okMsg) => { try { const r = await fn(); if (okMsg) toast.success(okMsg); return r } catch (e) { toast.error(e.message); return undefined } }

  const updateIncident = async (id, { status, notes }) => {
    const cur = incidents.find((i) => i.id === id)
    try {
      let r
      if (status && status !== cur?.status) r = await api.updateIncidentStatus(id, status, notes)
      else if (notes !== undefined && notes !== (cur?.notes || '')) r = await api.updateIncident(id, { notes })
      if (r) setIncidents((l) => l.map((i) => (i.id === id ? { ...i, status: r.status ?? i.status, verifiedBy: r.verifiedBy !== undefined ? r.verifiedBy : i.verifiedBy, notes: r.notes ?? i.notes } : i)))
      fetchAll({ silent: true })
      return true
    } catch (e) { toast.error(e.message); return false }
  }
  const addIncident = async (payload) => { const r = await run(() => api.createIncident(payload), 'Incident reported'); if (r) { setIncidents((l) => [parseIncident(r), ...l]); fetchAll({ silent: true }) } return r }

  const saveZone = async (z) => {
    const body = { id: z.id, env: z.env, name: z.name, zoneType: z.zoneType, status: z.status, cameras: z.cameras, notes: z.notes }
    const r = await run(() => (z.id ? api.updateZone(z.id, body) : api.createZone(body)), z.id ? `${z.name} updated` : `${z.name} created`)
    if (r) await fetchAll({ silent: true })
    return !!r
  }
  const deleteZone = async (id) => { const r = await run(() => api.deleteZone(id), 'Zone deleted'); if (r !== undefined) await fetchAll({ silent: true }); return r !== undefined }

  const patchCamera = async (id, patch) => { const r = await run(() => api.updateCamera(id, patch)); if (r) { await fetchAll({ silent: true }); return true } return false }
  const addCamera = async (c) => { const r = await run(() => api.createCamera(c), `${c.id} added`); if (r) await fetchAll({ silent: true }); return !!r }
  const removeCamera = async (id) => { const r = await run(() => api.deleteCamera(id), `${id} removed`); if (r !== undefined) await fetchAll({ silent: true }); return r !== undefined }

  const markAllRead = async () => { await run(() => api.readAllNotifications()); setNotifications((n) => n.map((x) => ({ ...x, read: true }))) }
  const markRead = async (id) => { setNotifications((n) => n.map((x) => (x.id === id ? { ...x, read: true } : x))); try { await api.readNotification(id) } catch { /* shown again next refresh */ } }

  const saveUser = async (u) => {
    const r = await run(() => (u.id ? api.updateUser(u.id, { name: u.name, email: u.email, role: u.role, active: u.active }) : api.createUser({ name: u.name, email: u.email, role: u.role, active: u.active, password: u.password || undefined })), u.id ? 'User updated' : 'User created')
    if (r) setUsers(await api.getUsers())
    return r
  }
  const saveRolePermissions = async (role, list) => {
    const r = await run(() => api.setRolePermissions(role, list))
    if (r) setMatrix(await api.getMatrix())
    return !!r
  }
  const saveSetting = async (key, value) => { const r = await run(() => api.putSetting(key, value), 'Settings saved'); if (r) setSettings((s) => ({ ...s, [key]: r })); return !!r }

  const envIncidents = useMemo(() => incidents.filter((i) => i.env === mode), [incidents, mode])
  const envCameras = useMemo(() => cameras.filter((c) => c.env === mode), [cameras, mode])
  const envZones = useMemo(() => zones.filter((z) => z.env === mode), [zones, mode])

  const value = {
    user, booting, can, login, logout, updateProfile, mode, setMode, loading, error, refetch: fetchAll,
    incidents, envIncidents, cameras, envCameras, zones, envZones, updateIncident, addIncident, saveZone, deleteZone,
    notifications, markAllRead, markRead, users, saveUser, matrix, saveRolePermissions, settings, saveSetting,
    patchCamera, addCamera, removeCamera, mobileNav, setMobileNav, search, setSearch,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
