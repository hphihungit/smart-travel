import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from '@/shared/api/client'
import type { Itinerary, ItinerarySummary, RecomputeBody } from '@/shared/api/types'

const TIMEOUT_MS = 15_000

export const itineraryKeys = {
  list: ['itineraries'] as const,
  detail: (id: number) => ['itineraries', id] as const,
}

/** Không gọi lại lỗi 4xx (404 lộ trình không tồn tại / không phải của mình). */
const retry = (count: number, err: unknown) =>
  !(err instanceof ApiError && err.problem.status >= 400 && err.problem.status < 500) && count < 1

/** POST /itineraries: BE tính lại rồi lưu; kết quả đưa luôn vào cache chi tiết để mở trang không phải tải lại. */
export function useSaveItinerary() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { title: string; plan: RecomputeBody }) =>
      api<Itinerary>('/itineraries', { method: 'POST', body: JSON.stringify(body) }, { timeoutMs: TIMEOUT_MS }),
    onSuccess: (saved) => {
      client.setQueryData(itineraryKeys.detail(saved.id), saved)
      void client.invalidateQueries({ queryKey: itineraryKeys.list, exact: true })
    },
  })
}

export function useItineraries() {
  return useQuery({
    queryKey: itineraryKeys.list,
    queryFn: () => api<ItinerarySummary[]>('/itineraries', undefined, { timeoutMs: TIMEOUT_MS }),
    retry,
  })
}

export function useItinerary(id: number) {
  return useQuery({
    queryKey: itineraryKeys.detail(id),
    queryFn: () => api<Itinerary>(`/itineraries/${id}`, undefined, { timeoutMs: TIMEOUT_MS }),
    enabled: Number.isSafeInteger(id) && id > 0,
    retry,
  })
}
