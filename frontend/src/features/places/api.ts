import { useQuery } from '@tanstack/react-query'
import { api } from '@/shared/api/client'
import type { Area } from '@/shared/api/types'

export function useAreas() {
  return useQuery({ queryKey: ['areas'], queryFn: () => api<Area[]>('/areas') })
}