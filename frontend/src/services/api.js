// Live API client for the SentinelAI FastAPI backend. There is no mock mode:
// every call goes to VITE_API_BASE_URL and every failure is thrown to the UI.
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1').replace(/\/$/, '')
export const API_ORIGIN = API_BASE_URL.replace(/\/api\/v1$/, '')
export const TOKEN_KEY = 'sentinel_token'

let onUnauthorized = null
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn }
export const getToken = () => { try { return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) } catch { return null } }
// remember=true keeps the session across browser restarts; otherwise it ends when the tab closes
export const setToken = (t, remember = true) => {
  try {
    localStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(TOKEN_KEY)
    if (t) (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, t)
  } catch { /* storage unavailable */ }
}
export const mediaUrl = (u) => (u ? (u.startsWith('http') ? u : `${API_ORIGIN}${u}`) : null)

export class ApiError extends Error {
  constructor(message, status) { super(message); this.name = 'ApiError'; this.status = status }
}

async function request(path, { method = 'GET', body, form, blob, auth = true } = {}) {
  const token = getToken()
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth && token) headers.Authorization = `Bearer ${token}`
  let res
  try {
    res = await fetch(`${API_BASE_URL}${path}`, { method, headers, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined) })
  } catch {
    throw new ApiError(`Cannot reach the SentinelAI server at ${API_ORIGIN}. Is the backend running?`, 0)
  }
  if (!res.ok) {
    let msg = `Request failed (${res.status}).`
    try { const j = await res.json(); if (j?.detail) msg = typeof j.detail === 'string' ? j.detail : j.detail.map((d) => d.msg).join('; ') } catch { /* not json */ }
    if (res.status === 401 && token && path !== '/auth/login') onUnauthorized?.(msg)
    throw new ApiError(msg, res.status)
  }
  if (res.status === 204) return null
  if (blob) return { blob: await res.blob(), filename: /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') || '')?.[1] }
  return res.json()
}
const qs = (o) => { const p = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '')); return p.toString() ? `?${p}` : '' }

export const api = {
  health: () => request('/health', { auth: false }),
  // auth
  login: (email, password) => request('/auth/login', { method: 'POST', body: { email, password }, auth: false }),
  me: () => request('/auth/me'),
  updateMe: (patch) => request('/auth/me', { method: 'PATCH', body: patch }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  changePassword: (currentPassword, newPassword) => request('/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } }),
  forgotPassword: (email) => request('/auth/forgot-password', { method: 'POST', body: { email }, auth: false }),
  resetPassword: (token, newPassword) => request('/auth/reset-password', { method: 'POST', body: { token, newPassword }, auth: false }),
  // users & roles
  getUsers: () => request('/users'),
  createUser: (u) => request('/users', { method: 'POST', body: u }),
  updateUser: (id, patch) => request(`/users/${id}`, { method: 'PATCH', body: patch }),
  resetUserPassword: (id) => request(`/users/${id}/reset-password`, { method: 'POST' }),
  getMatrix: () => request('/roles/permissions'),
  setRolePermissions: (role, permissions) => request(`/roles/${encodeURIComponent(role)}/permissions`, { method: 'PUT', body: { permissions } }),
  // cameras
  getCameras: () => request('/cameras'),
  createCamera: (c) => request('/cameras', { method: 'POST', body: c }),
  updateCamera: (id, patch) => request(`/cameras/${id}`, { method: 'PATCH', body: patch }),
  deleteCamera: (id) => request(`/cameras/${id}`, { method: 'DELETE' }),
  testCamera: (id) => request(`/cameras/${id}/test-connection`, { method: 'POST' }),
  getPublicWebcams: (country = 'IN', limit = 24) => request(`/webcams/public${qs({ country, limit })}`),
  // zones
  getZones: (env) => request(`/zones/${env}`),
  createZone: (z) => request('/zones', { method: 'POST', body: z }),
  updateZone: (id, z) => request(`/zones/${id}`, { method: 'PUT', body: z }),
  deleteZone: (id) => request(`/zones/${id}`, { method: 'DELETE' }),
  // incidents
  getIncidents: (params = {}) => request(`/incidents${qs(params)}`),
  getIncident: (id) => request(`/incidents/${id}`),
  createIncident: (i) => request('/incidents', { method: 'POST', body: i }),
  updateIncidentStatus: (id, status, notes) => request(`/incidents/${id}/status`, { method: 'PATCH', body: { status, ...(notes !== undefined ? { notes } : {}) } }),
  updateIncident: (id, patch) => request(`/incidents/${id}`, { method: 'PATCH', body: patch }),
  // video analysis
  uploadVideo: (file) => { const fd = new FormData(); fd.append('file', file); return request('/videos/upload', { method: 'POST', form: fd }) },
  analyzeVideo: (payload) => request('/videos/analyze', { method: 'POST', body: payload }),
  getJob: (id) => request(`/videos/jobs/${id}`),
  getJobs: () => request('/videos/jobs'),
  cancelJob: (id) => request(`/videos/jobs/${id}/cancel`, { method: 'POST' }),
  reviewDetection: (id, review) => request(`/videos/detections/${id}/review`, { method: 'PATCH', body: { review } }),
  detectionToIncident: (id) => request(`/videos/detections/${id}/incident`, { method: 'POST' }),
  deleteVideo: (id) => request(`/videos/${id}`, { method: 'DELETE' }),
  // analytics, reports
  getAnalytics: (range) => request(`/analytics${qs({ range })}`),
  getReports: () => request('/reports'),
  getReport: (id) => request(`/reports/${id}`),
  generateReport: (type, dateFrom, dateTo) => request('/reports', { method: 'POST', body: { type, dateFrom, dateTo } }),
  downloadReport: (id, format) => request(`/reports/${id}/download${qs({ format })}`, { blob: true }),
  // notifications & settings
  getNotifications: () => request('/notifications'),
  readNotification: (id) => request(`/notifications/${id}/read`, { method: 'POST' }),
  readAllNotifications: () => request('/notifications/read-all', { method: 'POST' }),
  getNotificationPrefs: () => request('/notifications/prefs'),
  setNotificationPrefs: (prefs, email) => request('/notifications/prefs', { method: 'PUT', body: { prefs, email } }),
  getSettings: () => request('/settings'),
  putSetting: (key, value) => request(`/settings/${key}`, { method: 'PUT', body: { value } }),
  getSystemInfo: () => request('/system/info'),
}

export function saveBlob({ blob, filename }, fallback = 'download') {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = filename || fallback
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url)
}
