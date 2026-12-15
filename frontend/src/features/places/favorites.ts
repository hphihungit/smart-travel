import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthContext'
import { api } from '@/shared/api/client'
import type { PlaceCard } from '@/shared/api/types'

export const favoritePlacesKey = ['me', 'favorites'] as const

export function useFavoritePlaces() {
  const { user } = useAuth()
  return useQuery({
    queryKey: favoritePlacesKey,
    queryFn: () => api<PlaceCard[]>('/me/favorites'),
    enabled: !!user,
    staleTime: 30_000,
  })
}

export function useSetFavorite() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ placeId, saved }: { placeId: number; saved: boolean }) =>
      api<void>(`/me/favorites/${placeId}`, { method: saved ? 'PUT' : 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: favoritePlacesKey }),
  })
}
