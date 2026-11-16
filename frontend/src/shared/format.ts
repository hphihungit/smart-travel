const vndFormat = new Intl.NumberFormat('vi-VN')

/** 120000 → "120.000đ" */
export function formatVnd(n: number): string {
  return `${vndFormat.format(n)}đ`
}

/** Giá "từ" trên thẻ: null hoặc 0 = miễn phí / chưa có giá. */
export function formatPriceFrom(priceFrom: number | null): string {
  return priceFrom ? formatVnd(priceFrom) : 'Miễn phí'
}

/** Thời lượng tham quan trên thẻ: "45 phút", "1,5 giờ", "Nửa ngày", "Cả ngày". */
export function formatVisit(minutes: number): string {
  if (minutes < 60) return `${minutes} phút`
  if (minutes < 240) {
    const hours = Math.round((minutes / 60) * 2) / 2
    return `${vndFormat.format(hours)} giờ`
  }
  if (minutes < 360) return 'Nửa ngày'
  return 'Cả ngày'
}

/** 4.567 → "4.6"; 0 lượt đánh giá → null (thẻ hiện "Mới") */
export function formatRating(avg: number, count: number): string | null {
  return count > 0 ? avg.toFixed(1) : null
}
