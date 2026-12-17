import { useState } from 'react'
import { type CommonsWidth, sizedImage } from '@/features/places/imageSize'
import type { Category } from '@/shared/api/types'
import { vi } from '@/shared/i18n/vi'

/** Ảnh địa điểm; chưa có ảnh hoặc ảnh lỗi thì hiện nền gradient kèm tên loại hình (8/15 địa điểm seed chưa có ảnh). */
export function PlaceImage({ src, name, category, className, width = 960 }: {
  src: string | null
  name: string
  category: Category
  className?: string
  /** Khổ ảnh khi ảnh nằm trên Wikimedia Commons (thẻ: 960, ảnh lớn gallery: 1920) */
  width?: CommonsWidth
}) {
  // Lưu src đã lỗi thay vì cờ true/false: đổi sang ảnh khác (gallery) thì tự hiện lại ảnh mới
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  if (!src || failedSrc === src) {
    return (
      <div role="img" aria-label={name}
        className={`grid place-items-center bg-gradient-ocean text-sm font-semibold text-primary-foreground/90 ${className ?? ''}`}>
        {vi.categories[category]}
      </div>
    )
  }
  return <img src={sizedImage(src, width)} alt={name} loading="lazy" onError={() => setFailedSrc(src)} className={className} />
}
