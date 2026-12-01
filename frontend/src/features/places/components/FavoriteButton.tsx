import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthContext'
import { useFavoritePlaces, useSetFavorite } from '@/features/places/favorites'

export function FavoriteButton({ placeId, className = '' }: { placeId: number; className?: string }) {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const favorites = useFavoritePlaces()
  const setFavorite = useSetFavorite()
  const saved = favorites.data?.some((place) => place.id === placeId) ?? false

  function toggle() {
    if (!user) {
      navigate('/login', { state: { from: location.pathname + location.search } })
      return
    }
    setFavorite.mutate({ placeId, saved: !saved })
  }

  return <button type="button" onClick={toggle} disabled={setFavorite.isPending}
    aria-label={saved ? 'Bỏ địa điểm khỏi yêu thích' : 'Lưu địa điểm yêu thích'}
    aria-pressed={saved}
    title={user ? (saved ? 'Bỏ yêu thích' : 'Lưu địa điểm') : 'Đăng nhập để lưu địa điểm'}
    className={`grid h-9 w-9 place-items-center rounded-full bg-white/95 text-sunset shadow-icon transition hover:scale-105 disabled:opacity-60 ${className}`}>
    <svg viewBox="0 0 24 24" aria-hidden className={`size-5 ${saved ? 'fill-sunset' : 'fill-none'}`} stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" strokeLinejoin="round" d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
    </svg>
  </button>
}
