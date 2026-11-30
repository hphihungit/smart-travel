import type { AdminPlace, AdminPlaceForm, PlaceStatus, PriceType } from '@/features/admin/api'
import type { Category } from '@/shared/api/types'
import { ApiError } from '@/shared/api/client'

/** Trạng thái form (ô nhập giữ chuỗi; đổi sang số khi gửi). Hàm thuần, có test. */
export interface PriceRow {
  type: PriceType
  label: string
  minVnd: string
  maxVnd: string
  surveyedAt: string
}

export interface DayHours {
  open: boolean
  from: string
  to: string
}

export interface FormState {
  slug: string
  name: string
  category: Category | ''
  areaSlug: string
  address: string
  lat: string
  lng: string
  description: string
  avgVisitMinutes: string
  priceLevel: string
  imageUrl: string
  imageCredit: string
  indoor: boolean
  images: string
  highlights: string
  tips: string
  status: PlaceStatus
  tagSlugs: string[]
  prices: PriceRow[]
  /** Chỉ số 0 = thứ Hai … 6 = Chủ nhật (dow = chỉ số + 1). */
  hours: DayHours[]
}

export const DEFAULT_OPEN = '07:00'
export const DEFAULT_CLOSE = '21:00'

export function emptyForm(): FormState {
  return {
    slug: '', name: '', category: '', areaSlug: '', address: '', lat: '', lng: '', description: '',
    avgVisitMinutes: '60', priceLevel: '1', imageUrl: '', imageCredit: '', indoor: false,
    images: '', highlights: '', tips: '', status: 'DRAFT', tagSlugs: [], prices: [],
    hours: Array.from({ length: 7 }, () => ({ open: true, from: DEFAULT_OPEN, to: DEFAULT_CLOSE })),
  }
}

export function emptyPrice(today: string): PriceRow {
  return { type: 'TICKET_ADULT', label: '', minVnd: '', maxVnd: '', surveyedAt: today }
}

export function fromPlace(p: AdminPlace): FormState {
  const hours = Array.from({ length: 7 }, (_, i) => {
    const h = p.openingHours.find((x) => x.dow === i + 1)
    return h ? { open: true, from: h.open, to: h.close } : { open: false, from: DEFAULT_OPEN, to: DEFAULT_CLOSE }
  })
  return {
    slug: p.slug, name: p.name, category: p.category, areaSlug: p.areaSlug, address: p.address ?? '',
    lat: String(p.lat), lng: String(p.lng), description: p.description ?? '',
    avgVisitMinutes: String(p.avgVisitMinutes), priceLevel: String(p.priceLevel),
    imageUrl: p.imageUrl ?? '', imageCredit: p.imageCredit ?? '', indoor: p.indoor,
    images: p.images.join('\n'), highlights: p.highlights.join('\n'), tips: p.tips.join('\n'),
    status: p.status, tagSlugs: [...p.tagSlugs],
    prices: p.prices.map((x) => ({
      type: x.type, label: x.label, minVnd: x.minVnd === null ? '' : String(x.minVnd),
      maxVnd: x.maxVnd === null ? '' : String(x.maxVnd), surveyedAt: x.surveyedAt,
    })),
    hours,
  }
}

/** Số từ ô nhập: bỏ dấu cách và dấu ngăn nghìn "." / ","; rỗng hoặc không phải số → null. */
export function parseVnd(s: string): number | null {
  const t = s.replace(/[\s.,]/g, '')
  if (!/^\d+$/.test(t)) return null
  const n = Number(t)
  return Number.isSafeInteger(n) ? n : null
}

/** Toạ độ: nhận cả dấu phẩy thập phân; không phải số → null. */
export function parseCoord(s: string): number | null {
  const t = s.trim().replace(',', '.')
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null
  return Number(t)
}

const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
const orNull = (s: string) => (s.trim() === '' ? null : s.trim())

export function toPayload(f: FormState): AdminPlaceForm {
  const visit = /^\d+$/.test(f.avgVisitMinutes.trim()) ? Number(f.avgVisitMinutes.trim()) : null
  return {
    slug: f.slug.trim(),
    name: f.name.trim(),
    category: f.category,
    areaSlug: f.areaSlug,
    address: orNull(f.address),
    lat: parseCoord(f.lat),
    lng: parseCoord(f.lng),
    description: orNull(f.description),
    avgVisitMinutes: visit,
    priceLevel: Number(f.priceLevel),
    imageUrl: orNull(f.imageUrl),
    imageCredit: orNull(f.imageCredit),
    indoor: f.indoor,
    images: lines(f.images),
    highlights: lines(f.highlights),
    tips: lines(f.tips),
    status: f.status,
    tagSlugs: f.tagSlugs,
    prices: f.prices.map((p) => ({
      type: p.type, label: p.label.trim(), minVnd: parseVnd(p.minVnd), maxVnd: parseVnd(p.maxVnd), surveyedAt: p.surveyedAt,
    })),
    openingHours: f.hours.flatMap((h, i) => (h.open ? [{ dow: i + 1, open: h.from, close: h.to }] : [])),
  }
}

/** Slug gợi ý từ tên: bỏ dấu, đ → d, chữ thường, ký tự khác chữ/số → '-', tối đa 120 ký tự. */
export function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
    .replace(/-+$/, '')
}

/**
 * Lỗi theo trường từ ProblemDetail `errors[]`. Một trường có nhiều lỗi thì nối lại. Trả null nếu không phải lỗi kiểm
 * tra dữ liệu (lỗi khác hiện ở thông báo chung).
 */
export function fieldErrors(e: unknown): Record<string, string> | null {
  if (!(e instanceof ApiError) || !e.problem.errors?.length) return null
  const out: Record<string, string> = {}
  for (const { field, message } of e.problem.errors) out[field] = out[field] ? `${out[field]}; ${message}` : message
  return out
}

/**
 * Trường của form (theo thứ tự hiển thị) ứng với tên trường lỗi từ BE, để đưa focus tới lỗi đầu tiên.
 * `prices[1].label` → `prices.1.label`; `openingHours[i]` (theo thứ tự gửi lên, chỉ gồm ngày mở) → id ô giờ của ngày đó.
 */
export function inputIdFor(field: string, f: FormState): string {
  const price = /^prices\[(\d+)\](?:\.(\w+))?$/.exec(field)
  if (price) return `prices.${price[1]}.${price[2] ?? 'type'}`
  const hours = /^openingHours\[(\d+)\](?:\.(\w+))?$/.exec(field)
  if (hours) {
    const openDays = f.hours.flatMap((h, i) => (h.open ? [i] : []))
    const day = openDays[Number(hours[1])] ?? 0
    return `hours.${day}.${hours[2] === 'close' ? 'to' : 'from'}`
  }
  return field === 'lng' ? 'lat' : field
}
