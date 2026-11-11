import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthContext'
import { vi } from '@/shared/i18n/vi'

export function RequireAuth() {
  const { user, ready } = useAuth()
  const location = useLocation()
  if (!ready) return null
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return <Outlet />
}

export function RequireRole({ role }: { role: 'USER' | 'ADMIN' }) {
  const { user, ready } = useAuth()
  const location = useLocation()
  if (!ready) return null
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (role === 'ADMIN' && user.role !== 'ADMIN')
    return (
      <p role="alert" className="py-16 text-center text-destructive">
        {vi.auth.forbidden}
      </p>
    )
  return <Outlet />
}
