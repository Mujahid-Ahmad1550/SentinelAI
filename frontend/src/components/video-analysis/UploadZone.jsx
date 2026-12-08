import { useRef, useState } from 'react'
import { UploadCloud, FileVideo, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { fmtSize, cls } from '../../utils/format'

const EXT = ['mp4', 'mov', 'avi', 'webm', 'mkv', 'm4v']
const MAX = 500 * 1024 * 1024

export function validateVideo(file) {
  const ext = file.name.split('.').pop().toLowerCase()
  if (!EXT.includes(ext)) return `“${file.name}” isn’t supported. Use MP4, MOV, AVI, MKV, M4V or WebM.`
  if (file.size > MAX) return `This file is ${fmtSize(file.size)}. The limit is 500 MB.`
  if (file.size === 0) return 'This file is empty.'
  return null
}

export default function UploadZone({ file, previewUrl, onFile, onRemove, disabled }) {
  const input = useRef(null); const [drag, setDrag] = useState(false); const [previewError, setPreviewError] = useState(false)
  const take = (f) => {
    if (!f) return
    const err = validateVideo(f)
    if (err) { toast.error(err); return }
    setPreviewError(false); onFile(f)
  }
  if (file) return (
    <div>
      <div className="rounded-xl overflow-hidden bg-slate-900 aspect-video flex items-center justify-center">
        {previewError ? <p className="text-slate-300 text-sm p-4 text-center">Your browser can’t preview this format (common for AVI). The file can still be selected for analysis.</p>
          : <video src={previewUrl} controls className="w-full h-full" onError={() => setPreviewError(true)} />}
      </div>
      <div className="mt-3 flex items-center gap-3 rounded-xl border border-line p-3">
        <FileVideo className="h-8 w-8 text-brand shrink-0" />
        <div className="min-w-0 flex-1"><p className="font-semibold truncate">{file.name}</p><p className="text-xs text-muted">{fmtSize(file.size)} · {file.type || 'video'}</p></div>
        <button className="btn-outline !text-critical" onClick={onRemove} disabled={disabled}><Trash2 className="h-4 w-4" />Remove</button>
      </div>
    </div>
  )
  return (
    <div onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); take(e.dataTransfer.files?.[0]) }}
      className={cls('rounded-2xl border-2 border-dashed p-8 text-center transition-colors', drag ? 'border-brand bg-blue-50' : 'border-slate-300 bg-slate-50')}>
      <UploadCloud className="h-10 w-10 text-brand mx-auto" />
      <p className="mt-3 font-bold">Drag and drop a video here</p>
      <p className="text-sm text-muted">MP4, MOV, AVI, MKV or WebM · up to 500 MB</p>
      <button className="btn-primary mt-4" onClick={() => input.current?.click()}>Browse files</button>
      <input ref={input} type="file" accept=".mp4,.mov,.avi,.webm,video/*" className="sr-only" aria-label="Choose video file" onChange={(e) => { take(e.target.files?.[0]); e.target.value = '' }} />
    </div>
  )
}
