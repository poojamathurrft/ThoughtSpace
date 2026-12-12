import { useState, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/auth/auth';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Bow, Hand, Washi } from '@/components/decor';
import { Peep } from '@/components/peep';
import { BrandMark } from '@/components/brandmark';

function Shell({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <div className="grid min-h-full place-items-center bg-[radial-gradient(60%_50%_at_50%_0%,var(--color-powder),transparent)] p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center"><div className="flex items-center justify-center gap-3"><Bow size={40} /><BrandMark size={18} /></div><div className="mt-2 font-display text-3xl font-semibold text-brand-700">Thoughtspace</div><Hand className="block">a cozy corner for good work</Hand><h1 className="mt-4 text-lg font-bold">{title}</h1><p className="text-sm text-muted">{sub}</p></div>
        <div className="relative rounded-[14px] border border-line bg-surface p-6 shadow-soft"><Washi className="-top-2 left-6" /><Washi tone="butter" className="-top-2 right-6 rotate-2" />{children}<Peep name="cafe" size={96} tone="butter" className="pointer-events-none absolute -bottom-3 -right-14 hidden lg:inline-flex" /></div>
      </div>
    </div>
  );
}
const pw = z.string().min(10, 'At least 10 characters').max(128);

export function Login() {
  const { user, login } = useAuth(); const [err, setErr] = useState('');
  const f = useForm({ resolver: zodResolver(z.object({ email: z.string().email('Enter a valid email'), password: z.string().min(1, 'Required') })) });
  if (user) return <Navigate to="/" replace />;
  return (
    <Shell title="Sign in" sub="Welcome back.">
      <form className="space-y-4" onSubmit={f.handleSubmit(async (v) => { try { setErr(''); await login(v.email, v.password); } catch (e) { setErr(e instanceof ApiError && e.status === 429 ? 'Too many attempts. Wait a minute.' : 'Invalid email or password'); } })}>
        <Field label="Email" htmlFor="email" error={f.formState.errors.email?.message}><Input id="email" type="email" autoComplete="username" {...f.register('email')} /></Field>
        <Field label="Password" htmlFor="password" error={f.formState.errors.password?.message}><Input id="password" type="password" autoComplete="current-password" {...f.register('password')} /></Field>
        {err && <p role="alert" className="text-sm text-danger">{err}</p>}
        <Button className="w-full" disabled={f.formState.isSubmitting}>{f.formState.isSubmitting ? 'Signing in…' : 'Sign in'}</Button>
        <Link to="/forgot-password" className="block text-center text-sm text-muted underline">Forgot password?</Link>
      </form>
    </Shell>
  );
}

export function ForgotPassword() {
  const [done, setDone] = useState(false);
  const f = useForm({ resolver: zodResolver(z.object({ email: z.string().email('Enter a valid email') })) });
  return (
    <Shell title="Reset password" sub="We'll email you a link.">
      {done ? <p className="text-sm">If that account exists, a reset link is on its way. <Link className="underline" to="/login">Back to sign in</Link></p> :
        <form className="space-y-4" onSubmit={f.handleSubmit(async (v) => { await api('/auth/forgot-password', { method: 'POST', body: v }); setDone(true); })}>
          <Field label="Email" htmlFor="email" error={f.formState.errors.email?.message}><Input id="email" type="email" {...f.register('email')} /></Field>
          <Button className="w-full" disabled={f.formState.isSubmitting}>Send link</Button>
        </form>}
    </Shell>
  );
}

export function SetPassword({ mode }: { mode: 'invite' | 'reset' }) {
  const [sp] = useSearchParams(); const nav = useNavigate(); const [err, setErr] = useState('');
  const f = useForm({ resolver: zodResolver(z.object({ password: pw, confirm: z.string() }).refine((d) => d.password === d.confirm, { path: ['confirm'], message: 'Passwords do not match' })) });
  const token = sp.get('token') ?? '';
  return (
    <Shell title={mode === 'invite' ? 'Set your password' : 'Choose a new password'} sub="At least 10 characters.">
      <form className="space-y-4" onSubmit={f.handleSubmit(async (v) => {
        try { await api(mode === 'invite' ? '/auth/accept-invite' : '/auth/reset-password', { method: 'POST', body: { token, password: v.password } }); nav('/login', { replace: true }); }
        catch (e) { setErr(e instanceof ApiError ? e.message : 'Something went wrong'); } })}>
        <Field label="New password" htmlFor="password" error={f.formState.errors.password?.message}><Input id="password" type="password" autoComplete="new-password" {...f.register('password')} /></Field>
        <Field label="Confirm password" htmlFor="confirm" error={f.formState.errors.confirm?.message}><Input id="confirm" type="password" autoComplete="new-password" {...f.register('confirm')} /></Field>
        {(err || !token) && <p role="alert" className="text-sm text-danger">{err || 'Missing token in link'}</p>}
        <Button className="w-full" disabled={f.formState.isSubmitting || !token}>Save password</Button>
      </form>
    </Shell>
  );
}
