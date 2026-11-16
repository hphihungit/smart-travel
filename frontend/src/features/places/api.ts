import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '@/shared/api/client'
import type { Area, AutocompleteItem, Page, PlaceCard, PlaceDetail, PublicStats, Tag } from '@/shared/api/types'

const STATIC = { staleTime: 10 * 60_000 }

export function useAreas() {
  return useQuery({ queryKey: ['areas'], queryFn: () => api<Area[]>('/areas'), ...STATIC })
}

export function useTags() {
  return useQuery({ queryKey: ['tags'], queryFn: () => api<Tag[]>('/tags'), ...STATIC })
}

export function usePublicStats() {
  return useQuery({ queryKey: ['stats', 'public'], queryFn: () => api<PublicStats>('/stats/public'), ...STATIC })
}

/** `query`: chuỗi tham số đã dựng sẵn (searchParams.toApiQuery). Giữ trang cũ khi đổi bộ lọc để không nháy trắng. */
export function usePlaces(query: string) {
  return useQuery({
    queryKey: ['places', query],
    queryFn: () => api<Page<PlaceCard>>(`/places?${query}`),
    placeholderData: keepPreviousData,
  })
}

export function usePlace(slug: string) {
  return useQuery({
    queryKey: ['place', slug],
    queryFn: () => api<PlaceDetail>(`/places/${encodeURIComponent(slug)}`),
  })
}

/** Gợi ý khi gõ (PRD US2.2): chỉ gọi từ 2 ký tự; `q` đã được debounce ở component. */
export function useAutocomplete(q: string) {
  const term = q.trim()
  return useQuery({
    queryKey: ['autocomplete', term],
    queryFn: ({ signal }) => api<AutocompleteItem[]>(`/places/autocomplete?q=${encodeURIComponent(term)}`, { signal }),
    enabled: term.length >= 2,
    staleTime: 60_000,
  })
}
