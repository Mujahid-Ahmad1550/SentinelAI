import { Navigate, Route, Routes } from 'react-router-dom'
import { useApp } from './context/AppContext'
import MainLayout from './components/layout/MainLayout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import LiveMonitoring from './pages/LiveMonitoring'
import VideoAnalysis from './pages/VideoAnalysis'
import CampusSecurity from './pages/CampusSecurity'
import IndustrySecurity from './pages/IndustrySecurity'
import AlertsIncidents from './pages/AlertsIncidents'
import Analytics from './pages/Analytics'
import Reports from './pages/Reports'
import Settings from './pages/Settings'

export default function App() {
  const { user, booting } = useApp()
  if (booting) return <div className="h-full min-h-screen flex items-center justify-center text-muted" role="status">Restoring your session…</div>
  if (!user) return (
    <Routes><Route path="/login" element={<Login />} /><Route path="*" element={<Navigate to="/login" replace />} /></Routes>
  )
  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route element={<MainLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="live-monitoring" element={<LiveMonitoring />} />
        <Route path="video-analysis" element={<VideoAnalysis />} />
        <Route path="campus-security" element={<CampusSecurity />} />
        <Route path="industry-security" element={<IndustrySecurity />} />
        <Route path="alerts" element={<AlertsIncidents />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="reports" element={<Reports />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
