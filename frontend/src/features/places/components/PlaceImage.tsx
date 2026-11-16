import { useState } from 'react'
import type { Category } from '@/shared/api/types'
import { vi } from '@/shared/i18n/vi'

/** Ảnh địa điểm; chưa có ảnh hoặc ảnh lỗi thì hiện nền gradient kèm tên loại hình (8/15 địa điểm seed chưa có ảnh). */
export function PlaceImage({ src, name, category, className }: {
  src: string | null
  name: string
  category: Category
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) {
    return (
      <div role="img" aria-label={name}
        className={`grid place-items-center bg-gradient-ocean text-sm font-semibold text-primary-foreground/90 ${className ?? ''}`}>
        {vi.categories[category]}
      </div>
    )
  }
  return <img src={src} alt={name} loading="lazy" onError={() => setFailed(true)} className={className} />
}
