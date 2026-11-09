import { Link } from 'react-router-dom'
import { vi } from '@/shared/i18n/vi'

export function NotFoundPage() {
  return (
    <div className="space-y-3 text-center">
      <h1 className="text-2xl font-bold">{vi.notFound.title}</h1>
      <Link to="/" className="text-brand-600 underline">{vi.notFound.back}</Link>
    </div>
  )
}