import type { ItineraryItem, TripPlan } from '@/shared/api/types'
import { formatPriceFrom, formatVnd, NO_PRICE } from '@/shared/format'

/** Hàm thuần cho phần xem trước lộ trình: câu cảnh báo tiếng Việt và tỉ lệ ngân sách. Mọi con số lấy từ BE. */

type Warning = TripPlan['warnings'][number]

const DROP_REASONS: Record<string, string> = {
  NO_DAY_FOR_ZONE: 'không đủ ngày cho khu vực này',
  CLOSED: 'đóng cửa trong các ngày đi',
  NO_TIME: 'không đủ thời gian trong ngày',
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** Tên địa điểm theo id: lấy từ lộ trình, rồi tới `extra` (vd địa điểm bắt buộc trong form — có thể không có trong plan). */
export function placeNames(plan: TripPlan, extra: readonly { id: number; name: string }[] = []): Map<number, string> {
  const names = new Map<number, string>(extra.map((p) => [p.id, p.name]))
  if (plan.hotel) names.set(plan.hotel.id, plan.hotel.name)
  for (const d of plan.days) for (const it of d.items) if (it.place) names.set(it.place.id, it.place.name)
  return names
}

const ARRANGED = 'Đã lo sẵn'

/** Khoản chi người dùng đã lo sẵn (`request.prearranged`): hiện "Đã lo sẵn" thay cho 0đ. */
export function arrangedCosts(plan: TripPlan): Set<'meals' | 'transport' | 'lodging'> {
  const p = plan.request.prearranged ?? []
  const out = new Set<'meals' | 'transport' | 'lodging'>()
  if (p.includes('MEALS')) out.add('meals')
  if (p.includes('TRANSPORT')) out.add('transport')
  if (p.includes('LODGING')) out.add('lodging')
  return out
}

export function warningText(w: Warning, names: Map<number, string>): string {
  const p = w.params ?? {}
  const day = num(p.dayIndex)
  const placeId = num(p.placeId)
  const place = placeId !== null ? `"${names.get(placeId) ?? `Địa điểm #${placeId}`}"` : 'Một địa điểm'
  const onDay = day !== null ? ` (ngày ${day})` : ''
  switch (w.code) {
    case 'OVER_BUDGET': {
      const grand = num(p.grandVnd)
      const budget = num(p.budgetVnd)
      return grand !== null && budget !== null
        ? `Tổng chi phí ${formatVnd(grand)} vượt ngân sách ${formatVnd(budget)}.`
        : 'Tổng chi phí vượt ngân sách.'
    }
    case 'MUST_INCLUDE_DROPPED': {
      const reason = typeof p.reason === 'string' ? DROP_REASONS[p.reason] : undefined
      return `Không xếp được ${place}${reason ? `: ${reason}` : ''}.`
    }
    case 'PLACE_CLOSED':
      return `${place} đóng cửa vào ngày đã xếp${onDay}.`
    case 'OUTSIDE_OPENING_HOURS':
      return `${place} nằm ngoài giờ mở cửa${onDay}.`
    case 'DAY_UNDERFILLED':
      return `Ngày ${day ?? '?'} còn trống nhiều thời gian.`
    case 'DAY_OVERFILLED':
      return `Ngày ${day ?? '?'} kết thúc quá muộn.`
    case 'NO_HOTEL_IN_BUDGET': {
      // Luôn là lộ trình không có khách sạn; `capVnd` chỉ có khi lý do là ngân sách
      const cap = num(p.capVnd)
      const why = cap === null ? 'Lộ trình chưa gồm lưu trú'
        : cap === 0 ? 'Ngân sách không còn đủ cho khách sạn; lộ trình chưa gồm lưu trú'
          : `Không có khách sạn nào vừa mức lưu trú ${formatVnd(cap)}; lộ trình chưa gồm lưu trú`
      return `${why}, bạn tự chọn chỗ ở.`
    }
    case 'TIME_OVERLAP':
      return `Ngày ${day ?? '?'}: giờ các hoạt động bị chồng nhau.`
    default:
      return 'Lộ trình có điểm cần kiểm tra lại.'
  }
}

/** Phần trăm tổng chi phí so với ngân sách (cắt ở 100 cho thanh); null khi chưa đặt ngân sách. Ngân sách 0đ hợp lệ. */
export function budgetUsage(plan: TripPlan): { percent: number; over: boolean } | null {
  if (plan.budgetVnd === null || plan.budgetVnd < 0) return null
  if (plan.budgetVnd === 0) return { percent: plan.totals.grand > 0 ? 100 : 0, over: plan.totals.grand > 0 }
  const ratio = plan.totals.grand / plan.budgetVnd
  return { percent: Math.min(100, Math.round(ratio * 100)), over: plan.totals.grand > plan.budgetVnd }
}

/**
 * Chữ chi phí của một mục. Engine trả 0 cả khi thiếu dữ liệu giá hoặc địa điểm chỉ có giá dịch vụ (SERVICE, engine
 * không tính), nên 0 không có nghĩa là miễn phí: chỉ ghi "Miễn phí" khi có căn cứ (người dùng nhập 0, giá 0, tag `mien-phi`).
 */
export function itemCostText(item: ItineraryItem, mealsArranged = false): string {
  // Đã lo ăn uống: bữa không có chi phí người dùng nhập là 0đ theo yêu cầu, không phải "chưa có giá"
  if (mealsArranged && item.type === 'MEAL' && item.userCostVnd == null) return ARRANGED
  const cost = item.userCostVnd ?? item.estCostVnd
  if (cost > 0) return formatVnd(cost)
  if (item.userCostVnd === 0) return 'Miễn phí'
  if (item.type === 'HOTEL') return 'Tính trong lưu trú'
  if (!item.place) return NO_PRICE
  if (item.place.priceFrom) return 'Chưa tính giá dịch vụ'
  return formatPriceFrom(item.place.priceFrom, item.place.tags) ?? NO_PRICE
}
