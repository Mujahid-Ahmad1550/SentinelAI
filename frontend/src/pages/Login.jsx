import { useState } from 'react'
import { Eye, EyeOff, Lock, Mail, Loader2, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { motion } from 'framer-motion'
import Logo from '../components/layout/Logo'
import { Modal, Field } from '../components/common/ui'
import { api } from '../services/api'
import { useApp } from '../context/AppContext'

export default function Login() {
  const { login } = useApp()
  const [email, setEmail] = useState(''), [password, setPassword] = useState('')
  const [show, setShow] = useState(false), [remember, setRemember] = useState(true)
  const [errors, setErrors] = useState({}), [busy, setBusy] = useState(false), [formError, setFormError] = useState('')
  const [forgot, setForgot] = useState(false), [fEmail, setFEmail] = useState('')
  const [step, setStep] = useState('email'), [rToken, setRToken] = useState(''), [rPass, setRPass] = useState(''), [rBusy, setRBusy] = useState(false)
  const closeForgot = () => { setForgot(false); setStep('email'); setRToken(''); setRPass('') }
  const sendReset = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fEmail)) return toast.error('Enter a valid email address.')
    setRBusy(true)
    try { const r = await api.forgotPassword(fEmail.trim()); toast.success(r.message); setStep('token') } catch (e) { toast.error(e.message) } finally { setRBusy(false) }
  }
  const doReset = async () => {
    if (!rToken.trim()) return toast.error('Paste the reset token from the email.')
    setRBusy(true)
    try { await api.resetPassword(rToken.trim(), rPass); toast.success('Password changed. You can sign in now.'); closeForgot() } catch (e) { toast.error(e.message) } finally { setRBusy(false) }
  }

  const validate = () => {
    const e = {}
    if (!email.trim()) e.email = 'Enter your email address.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = 'Enter a valid email, like name@company.com.'
    if (!password) e.password = 'Enter your password.'
    else if (password.length < 6) e.password = 'Password must be at least 6 characters.'
    setErrors(e); return Object.keys(e).length === 0
  }
  const submit = async (ev) => {
    ev.preventDefault(); setFormError('')
    if (!validate()) return
    setBusy(true)
    try {
      const res = await api.login(email.trim(), password)
      login(res.user, remember, res.token)
      toast.success(`Signed in as ${res.user.name}`)
    } catch (err) { setFormError(err.message); toast.error('Sign in failed') } finally { setBusy(false) }
  }

  return (
    <div className="min-h-full grid lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden lg:flex flex-col justify-between bg-sidebar text-white p-12 overflow-hidden">
        <svg className="absolute inset-0 w-full h-full opacity-[0.18]" aria-hidden>
          <defs><pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M48 0H0V48" fill="none" stroke="#38BDF8" strokeWidth="0.8" /></pattern></defs>
          <rect width="100%" height="100%" fill="url(#grid)" />
        </svg>
        <svg className="absolute -right-24 -bottom-24 w-[520px] opacity-40" viewBox="0 0 400 400" aria-hidden>
          {[60, 110, 160, 210].map((r) => <circle key={r} cx="200" cy="200" r={r} fill="none" stroke="#2563EB" strokeWidth="1.500" />)}
          <path d="M200 200 L330 120" stroke="#38BDF8" strokeWidth="2" /><circle cx="330" cy="120" r="6" fill="#38BDF8" />
        </svg>
        <div className="relative flex items-center gap-3"><Logo size={48} /><div><p className="text-2xl font-extrabold">Sentinel<span className="text-brand-sky">AI</span></p><p className="text-sm text-slate-300">AI Security Platform</p></div></div>
        <div className="relative max-w-md">
          <h2 className="text-4xl font-extrabold leading-tight">One console for every campus gate and factory floor.</h2>
          <p className="mt-4 text-slate-300">Review alerts, check cameras and analyse footage in one workspace. People always make the final call.</p>
        </div>
        <p className="relative text-sm text-slate-400">Real-time AI Security for Campus &amp; Industry</p>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-10 bg-app">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-8"><Logo /><p className="text-2xl font-extrabold text-ink">Sentinel<span className="text-brand">AI</span></p></div>
          <div className="card p-7 sm:p-8">
            <div className="h-12 w-12 rounded-xl bg-blue-50 flex items-center justify-center mb-4"><ShieldCheck className="h-7 w-7 text-brand" /></div>
            <h1 className="text-3xl font-extrabold">Welcome Back</h1>
            <p className="text-muted mt-1 mb-6">Sign in to your security console.</p>
            <form onSubmit={submit} noValidate className="space-y-4">
              <Field label="Email" error={errors.email}>
                <div className="relative"><Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
                  <input type="email" autoComplete="username" className="input pl-10" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" aria-invalid={!!errors.email} /></div>
              </Field>
              <Field label="Password" error={errors.password}>
                <div className="relative"><Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
                  <input type={show ? 'text' : 'password'} autoComplete="current-password" className="input pl-10 pr-11" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" aria-invalid={!!errors.password} />
                  <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-muted hover:text-ink">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div>
              </Field>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 rounded accent-brand" />Remember me</label>
                <button type="button" className="text-sm font-semibold text-brand" onClick={() => setForgot(true)}>Forgot password?</button>
              </div>
              {formError && <p role="alert" className="rounded-xl bg-red-50 border border-red-100 p-3 text-sm text-critical">{formError}</p>}
              <button className="btn-primary w-full" disabled={busy}>{busy ? <><Loader2 className="h-4 w-4 animate-spin" />Signing in…</> : 'Login'}</button>
            </form>
          </div>
        </motion.div>
      </div>

      <Modal open={forgot} onClose={closeForgot} title="Reset password"
        footer={<><button className="btn-outline" onClick={closeForgot}>Cancel</button>
          {step === 'email' ? <button className="btn-primary" disabled={rBusy} onClick={sendReset}>{rBusy ? 'Sending…' : 'Send reset token'}</button>
            : <button className="btn-primary" disabled={rBusy} onClick={doReset}>{rBusy ? 'Saving…' : 'Set new password'}</button>}</>}>
        {step === 'email'
          ? <Field label="Email" hint="If this email is registered, a reset token is sent to it (needs SMTP set on the server). It expires in 30 minutes. Without email, ask an admin to reset your password."><input className="input" value={fEmail} onChange={(e) => setFEmail(e.target.value)} placeholder="name@company.com" /></Field>
          : <div className="space-y-4">
            <Field label="Reset token" hint="Copy it from the email we sent."><input className="input font-mono" value={rToken} onChange={(e) => setRToken(e.target.value)} /></Field>
            <Field label="New password" hint="At least 8 characters with upper, lower case and a number."><input type="password" autoComplete="new-password" className="input" value={rPass} onChange={(e) => setRPass(e.target.value)} /></Field>
          </div>}
      </Modal>
    </div>
  )
}
