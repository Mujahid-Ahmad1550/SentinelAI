import { useEffect, useRef, useState } from 'react'
import CameraThumb from './CameraThumb'
import { mediaUrl } from '../../services/api'
import { demoVideoUrl, idFraction, isDemoFeed } from '../../utils/camera'

// Priority: (1) real snapshot from the camera's stream, (2) looping DEMO video for online cameras with no stream URL,
// (3) clearly labelled placeholder. Nothing here is ever passed off as real live footage: demo clips carry a DEMO badge.
function DemoVideo({ camera, className }) {
  const ref = useRef(null)
  const [broken, setBroken] = useState(false)
  useEffect(() => { setBroken(false) }, [camera.id, camera.scene])

  useEffect(() => {
    const v = ref.current
    if (!v || broken) return undefined
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const start = () => { if (v.duration) v.currentTime = idFraction(camera.id) * v.duration }
    if (v.readyState >= 1) start(); else v.addEventListener('loadedmetadata', start, { once: true })
    // Only play while on screen (and tab visible): 16 tiles decoding at once would be wasteful.
    let visible = true
    const sync = () => {
      if (reduce) { v.pause(); return }
      if (visible && !document.hidden) v.play().catch(() => {}); else v.pause()
    }
    const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync() }, { threshold: 0.1 }) : null
    io?.observe(v)
    document.addEventListener('visibilitychange', sync)
    sync()
    return () => { io?.disconnect(); document.removeEventListener('visibilitychange', sync); v.removeEventListener('loadedmetadata', start) }
  }, [camera.id, camera.scene, broken])

  if (broken) return <><CameraThumb scene={camera.scene} online className={className} /><Badge>Demo video unavailable</Badge></>
  return (
    <>
      <video ref={ref} key={camera.scene} src={demoVideoUrl(camera.scene)} muted loop playsInline autoPlay preload="metadata" disablePictureInPicture
        aria-label={`${camera.id} demo footage`} onError={() => setBroken(true)} className={`w-full h-full object-cover bg-slate-900 ${className}`} />
      <Badge>DEMO FOOTAGE</Badge>
    </>
  )
}

const Badge = ({ children }) => <span className="absolute bottom-2 left-2 rounded bg-black/65 text-white text-[10px] font-semibold px-1.5 py-0.5 pointer-events-none">{children}</span>

export default function CameraFeed({ camera, refreshMs = 0, className = '' }) {
  const [tick, setTick] = useState(0), [failed, setFailed] = useState(false)
  useEffect(() => { setFailed(false) }, [camera.id, camera.snapshotUrl])
  useEffect(() => { if (!refreshMs || !camera.snapshotUrl) return; const t = setInterval(() => setTick((n) => n + 1), refreshMs); return () => clearInterval(t) }, [refreshMs, camera.snapshotUrl])
  const src = camera.snapshotUrl && !failed ? `${mediaUrl(camera.snapshotUrl)}&t=${tick}` : null
  if (src) return <img src={src} alt={`${camera.id} snapshot`} onError={() => setFailed(true)} className={`w-full h-full object-cover bg-slate-900 ${className}`} />
  if (isDemoFeed(camera)) return <div className="relative w-full h-full"><DemoVideo camera={camera} className={className} /></div>
  return (
    <div className="relative w-full h-full">
      <CameraThumb scene={camera.scene} online={camera.online} className={className} />
      <Badge>{!camera.hasStream ? (camera.online ? 'Placeholder' : 'Offline') : !camera.online ? 'Stream unreachable' : failed ? 'Snapshot failed' : 'Placeholder'}</Badge>
    </div>
  )
}
