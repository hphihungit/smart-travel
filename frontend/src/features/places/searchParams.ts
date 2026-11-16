import type { Category } from '@/shared/api/types'

/** Bộ lọc của /search, nằm trên URL để chia sẻ link được (PRD US2.1). */
export interface SearchFilters {
  q: string
  category: Category | null
  area: string | null
  tags: string[]
  priceMax: number | null
  ratingMin: number | null
  sort: Sort
  /** Trang 1-based trên URL (API dùng 0-based). */
  page: number
}

export type Sort = 'relevance' | 'rating' | 'price' | 'price_desc'

export const PAGE_SIZE = 12
export const SORTS: Sort[] = ['relevance', 'rating', 'price', 'price_desc']
export const CATEGORIES: Category[] = ['ATTRACTION', 'FOOD', 'CAFE', 'ACTIVITY', 'SHOPPING', 'HOTEL']
/** Mốc của thanh trượt ngân sách; giá trị cuối = không giới hạn. */
export const BUDGET_STEPS = [0, 50_000, 100_000, 200_000, 300_000, 500_000, 1_000_000, null] as const
export const RATING_OPTIONS = [3, 4, 4.5] as const

function positiveInt(v: string | null): number | null {
  if (!v || !/^\d+$/.test(v)) return null
  const n = Number(v)
  return Number.isSafeInteger(n) ? n : null
}

/** Đọc bộ lọc từ URL; giá trị lạ bị bỏ qua (link cũ/gõ tay không làm trang lỗi). */
export function parseFilters(params: URLSearchParams): SearchFilters {
  const category = params.get('category')?.toUpperCase() as Category | undefined
  const sort = params.get('sort') as Sort | null
  const rating = Number(params.get('ratingMin'))
  const page = positiveInt(params.get('page'))
  return {
    q: (params.get('q') ?? '').trim().slice(0, 100),
    category: category && CATEGORIES.includes(category) ? category : null,
    area: params.get('area') || null,
    tags: [...new Set((params.get('tags') ?? '').split(',').map((s) => s.trim()).filter(Boolean))],
    priceMax: positiveInt(params.get('priceMax')),
    ratingMin: params.has('ratingMin') && rating > 0 && rating <= 5 ? rating : null,
    sort: sort && SORTS.includes(sort) ? sort : 'relevance',
    page: page && page >= 1 ? page : 1,
  }
}

/** Ghi bộ lọc lên URL, bỏ giá trị mặc định cho link gọn. Giữ nguyên `days` (chỉ để chuyển sang planner). */
export function toSearchParams(f: SearchFilters, keep?: URLSearchParams): URLSearchParams {
  const p = new URLSearchParams()
  if (f.q) p.set('q', f.q)
  if (f.category) p.set('category', f.category)
  if (f.area) p.set('area', f.area)
  if (f.tags.length) p.set('tags', f.tags.join(','))
  if (f.priceMax != null) p.set('priceMax', String(f.priceMax))
  if (f.ratingMin != null) p.set('ratingMin', String(f.ratingMin))
  if (f.sort !== 'relevance') p.set('sort', f.sort)
  if (f.page > 1) p.set('page', String(f.page))
  const days = keep?.get('days')
  if (days) p.set('days', days)
  return p
}

/** Tham số gửi GET /places (page 0-based, size 12). */
export function toApiQuery(f: SearchFilters): string {
  const p = new URLSearchParams()
  if (f.q) p.set('q', f.q)
  if (f.category) p.set('category', f.category)
  if (f.area) p.set('area', f.area)
  if (f.tags.length) p.set('tags', f.tags.join(','))
  if (f.priceMax != null) p.set('priceMax', String(f.priceMax))
  if (f.ratingMin != null) p.set('ratingMin', String(f.ratingMin))
  p.set('sort', f.sort)
  p.set('page', String(f.page - 1))
  p.set('size', String(PAGE_SIZE))
  return p.toString()
}

export const EMPTY_FILTERS: SearchFilters = {
  q: '', category: null, area: null, tags: [], priceMax: null, ratingMin: null, sort: 'relevance', page: 1,
}

/** Có bộ lọc nào ngoài từ khoá không (để hiện gợi ý "xoá bớt bộ lọc"). */
export function hasFilters(f: SearchFilters): boolean {
  return f.category != null || f.area != null || f.tags.length > 0 || f.priceMax != null || f.ratingMin != null
}
