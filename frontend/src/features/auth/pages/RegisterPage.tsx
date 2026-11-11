import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthContext'
import { safeFrom } from '@/features/auth/safeFrom'
import { AuthShell } from '@/features/auth/pages/AuthShell'
import { Field } from '@/features/auth/pages/Field'
import { useAuthForm } from '@/features/auth/pages/useAuthForm'
import { vi } from '@/shared/i18n/vi'

export function RegisterPage() {
  const { user, ready, register } = useAuth()
  const from = safeFrom((useLocation().state as { from?: unknown } | null)?.from)
  const { fieldErrors, formError, pending, run, formRef } = useAuthForm(['displayName', 'email', 'password'])
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  if (!ready) return null
  if (user) return <Navigate to={from} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    await run(() => register(email.trim(), password, displayName.trim()))
    // Chuyển hướng do <Navigate> phía trên đảm nhiệm khi user được đặt.
  }

  const t = vi.auth
  return (
    <AuthShell eyebrow={t.registerEyebrow} title={t.registerTitle} subtitle={t.registerSubtitle}>
      <form ref={formRef} onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label={t.displayName} name="displayName" autoComplete="name" maxLength={50}
          value={displayName} onChange={(e) => setDisplayName(e.target.value)} error={fieldErrors.displayName} />
        <Field label={t.email} name="email" type="email" autoComplete="email" placeholder={t.emailPlaceholder}
          value={email} onChange={(e) => setEmail(e.target.value)} error={fieldErrors.email} />
        <Field label={t.password} name="password" type="password" autoComplete="new-password" hint={t.passwordHint}
          value={password} onChange={(e) => setPassword(e.target.value)} error={fieldErrors.password} />
        {formError && (
          <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-2.5 text-sm text-destructive">{formError}</p>
        )}
        <button type="submit" disabled={pending}
          className="h-11 w-full rounded-full bg-sunset text-sm font-semibold text-sunset-foreground shadow-soft transition hover:brightness-105 disabled:opacity-60">
          {pending ? t.submitting : t.submitRegister}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-muted-foreground">
        {t.haveAccount}{' '}
        <Link to="/login" state={{ from }} className="font-semibold text-primary hover:underline">{vi.nav.login}</Link>
      </p>
    </AuthShell>
  )
}
