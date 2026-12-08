import { useEffect, useMemo, useRef, useState } from 'react'
import { ExternalLink, Loader2, Play, RefreshCw, Search, Video } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../services/api'
import { Card, Modal } from '../common/ui'

export default function PublicWebcams({ onWebcamsLoaded }) {
  const [country, setCountry] = useState('IN')
  const [query, setQuery] = useState('')
  const [webcams, setWebcams] = useState([])
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const autoLoadStarted = useRef(false)

  const visible = useMemo(() => webcams.filter((webcam) =>
    `${webcam.title} ${webcam.city} ${webcam.country}`.toLowerCase().includes(query.trim().toLowerCase()),
  ), [webcams, query])

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const result = await api.getPublicWebcams(country.trim().toUpperCase(), 24)
      setWebcams(result.webcams)
      setLoaded(true)
      onWebcamsLoaded(result.webcams)
    } catch (e) {
      setError(e.message)
      toast.error(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (autoLoadStarted.current) return
    autoLoadStarted.current = true
    void load()
  }, [])

  return (
    <section className="mb-6">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-lg font-bold text-ink flex items-center gap-2"><Video className="h-5 w-5 text-brand" />Public Webcams</h2>
          <p className="text-sm text-muted mt-1">Windy public webcam previews. Live video is available only for feeds that provide a live player.</p>
        </div>
        {loaded && <button className="btn-outline" onClick={load} disabled={loading}><RefreshCw className="h-4 w-4" />Refresh</button>}
      </div>
      <Card className="p-4">
        <div className="flex flex-col sm:flex-row gap-2">
          <label className="flex-1">
            <span className="sr-only">Filter webcam results</span>
            <div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" /><input className="input pl-9" placeholder="Filter loaded webcams by title or city" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
          </label>
          <label className="w-full sm:w-36">
            <span className="sr-only">Country code</span>
            <input className="input uppercase" value={country} maxLength={2} onChange={(e) => setCountry(e.target.value.replace(/[^a-z]/gi, '').toUpperCase())} placeholder="Country code" aria-label="Country code" />
          </label>
          <button className="btn-primary shrink-0" onClick={load} disabled={loading || country.trim().length !== 2}>
            {loading ? <><Loader2 className="h-4 w-4 animate-spin" />Loading…</> : loaded ? 'Load again' : 'Load webcams'}
          </button>
        </div>
        <p className="mt-2 text-xs text-muted">Country code defaults to IN. Powered by <a className="text-brand underline" href="https://api.windy.com/webcams" target="_blank" rel="noreferrer">Windy Webcams API</a>; images are public previews, not your site’s CCTV.</p>
        {error && <p role="alert" className="mt-3 text-sm text-critical">{error}</p>}
        {loaded && visible.length === 0 && <p className="mt-4 text-sm text-muted">No matching webcams. Try another country code or filter.</p>}
        {visible.length > 0 && <div className="grid gap-3 mt-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((webcam) => (
            <button type="button" key={webcam.id} onClick={() => setSelected(webcam)} className="overflow-hidden rounded-xl border border-line text-left hover:border-brand focus:outline-none focus:ring-2 focus:ring-brand">
              <div className="aspect-video bg-slate-900 relative">
                {webcam.imageUrl ? <img src={webcam.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" /> : <div className="h-full flex items-center justify-center text-sm text-white">Preview unavailable</div>}
                {webcam.livePlayerUrl && <span className="absolute bottom-2 left-2 rounded bg-red-600 px-2 py-0.5 text-xs font-bold text-white">LIVE PLAYER</span>}
              </div>
              <div className="p-3">
                <p className="font-semibold text-ink truncate">{webcam.title}</p>
                <p className="text-xs text-muted mt-1">{[webcam.city, webcam.country].filter(Boolean).join(', ') || 'Location unavailable'}</p>
              </div>
            </button>
          ))}
        </div>}
      </Card>
      <Modal open={!!selected} onClose={() => setSelected(null)} title={selected?.title || 'Public webcam'} wide>
        {selected && <div className="space-y-3">
          <div className="aspect-video bg-slate-900 rounded-xl overflow-hidden">
            {selected.livePlayerUrl
              ? <iframe title={`${selected.title} live webcam`} src={selected.livePlayerUrl} className="h-full w-full border-0" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
              : selected.imageUrl
                ? <img src={selected.imageUrl} alt={`${selected.title} webcam preview`} className="h-full w-full object-contain" />
                : <div className="h-full flex items-center justify-center text-white">No preview available</div>}
          </div>
          <p className="text-sm text-muted">{selected.livePlayerUrl ? 'Live player provided by Windy.' : selected.timelapsePlayerUrl ? 'This webcam has a timelapse, but no live player; showing its still preview.' : 'This webcam provides a still preview only.'}</p>
          <div className="flex flex-wrap gap-2">
            {selected.timelapsePlayerUrl && <a className="btn-outline" href={selected.timelapsePlayerUrl} target="_blank" rel="noreferrer"><Play className="h-4 w-4" />Open timelapse</a>}
            {selected.detailUrl && <a className="btn-outline" href={selected.detailUrl} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" />Open on Windy</a>}
          </div>
        </div>}
      </Modal>
    </section>
  )
}
