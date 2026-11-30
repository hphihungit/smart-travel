import { keepPreviousData, useQuery, type QueryClient } from '@tanstack/react-query'
import { api } from '@/shared/api/client'
import type { Category, Page, PlaceCard, PriceItem } from '@/shared/api/types'

export type PlaceStatus = 'DRAFT' | 'PUBLISHED'
export type PriceType = PriceItem['type']

/** Dòng bảng admin (docs/API.md GET /admin/places). */
export interface AdminPlaceRow {
  id: number
  slug: string
  name: string
  category: Category
  area: PlaceCard['area']
  avgRating: number
  reviewCount: number
  status: PlaceStatus
  updatedAt: string
}

export interface AdminPrice {
  type: PriceType
  label: string
  minVnd: number | null
  maxVnd: number | null
  surveyedAt: string
}

export interface AdminHours {
  dow: number
  open: string
  close: string
}

/** Body POST/PUT /admin/places. */
export interface AdminPlaceForm {
  slug: string
  name: string
  category: Category | ''
  areaSlug: string
  address: string | null
  lat: number | null
  lng: number | null
  description: string | null
  avgVisitMinutes: number | null
  priceLevel: number
  imageUrl: string | null
  imageCredit: string | null
  indoor: boolean
  images: string[]
  highlights: string[]
  tips: string[]
  status: PlaceStatus
  tagSlugs: string[]
  prices: AdminPrice[]
  openingHours: AdminHours[]
}

export interface AdminPlace extends Omit<AdminPlaceForm, 'category'> {
  id: number
  category: Category
  avgRating: number
  reviewCount: number
  updatedAt: string
}

export function useAdminPlaces(query: string) {
  return useQuery({
    queryKey: ['admin', 'places', query],
    queryFn: () => api<Page<AdminPlaceRow>>(`/admin/places?${query}`),
    placeholderData: keepPreviousData,
  })
}

export function useAdminPlace(id: number | null) {
  return useQuery({
    queryKey: ['admin', 'place', id],
    queryFn: () => api<AdminPlace>(`/admin/places/${id}`),
    enabled: id !== null,
    // Đang sửa form thì không tải lại nền (quay lại tab / có mạng lại): lần tải lại lỗi từng thay form bằng thông báo lỗi.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  })
}

export const saveAdminPlace = (id: number | null, body: AdminPlaceForm) =>
  api<AdminPlace>(id === null ? '/admin/places' : `/admin/places/${id}`, {
    method: id === null ? 'POST' : 'PUT',
    body: JSON.stringify(body),
  })

export const deleteAdminPlace = (id: number) => api<void>(`/admin/places/${id}`, { method: 'DELETE' })

/**
 * Sau khi ghi: bảng admin + dữ liệu công khai (thẻ, chi tiết, số liệu trang chủ) có thể đã đổi. Không tải lại chi tiết
 * admin `['admin','place',id]`: nơi gọi đã `setQueryData` bằng kết quả lưu (tải lại vô ích, lỗi thì mất form).
 */
export function invalidateAfterWrite(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['admin', 'places'] }),
    qc.invalidateQueries({ queryKey: ['places'] }),
    qc.invalidateQueries({ queryKey: ['place'] }),
    qc.invalidateQueries({ queryKey: ['stats'] }),
  ])
}
