/** Khổ ảnh chuẩn của máy chủ ảnh Wikimedia (khổ khác có thể bị từ chối hoặc chậm vì phải tạo mới). */
export type CommonsWidth = 500 | 960 | 1280 | 1920

const THUMB = /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/thumb\/[0-9a-f]\/[0-9a-f]{2}\/[^/]+\/)\d+px-([^/]+)$/
const ORIGINAL = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/([0-9a-f]\/[0-9a-f]{2})\/([^/]+)$/

/**
 * Ảnh Wikimedia Commons ở khổ `width` (thẻ nhỏ không phải tải ảnh 1920px). Ảnh nơi khác giữ nguyên.
 * Khổ lớn hơn khổ đã lưu thì giữ khổ đã lưu: Commons trả lỗi khi xin ảnh to hơn ảnh gốc.
 */
export function sizedImage(src: string, width: CommonsWidth): string {
  const thumb = THUMB.exec(src)
  if (thumb) {
    const stored = Number(/\/(\d+)px-[^/]+$/.exec(src)![1])
    return width >= stored ? src : `${thumb[1]}${width}px-${thumb[2]}`
  }
  const original = ORIGINAL.exec(src)
  if (original) {
    return `https://upload.wikimedia.org/wikipedia/commons/thumb/${original[1]}/${original[2]}/${width}px-${original[2]}`
  }
  return src
}
