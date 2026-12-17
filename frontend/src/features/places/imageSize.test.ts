import { describe, expect, it } from 'vitest'
import { sizedImage } from '@/features/places/imageSize'

const base = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Cau_Rong.jpg'

describe('sizedImage', () => {
  it('đổi khổ ảnh thu nhỏ của Commons', () => {
    expect(sizedImage(`${base}/1920px-Cau_Rong.jpg`, 500)).toBe(`${base}/500px-Cau_Rong.jpg`)
  })

  it('không xin khổ lớn hơn khổ đã lưu', () => {
    expect(sizedImage(`${base}/1280px-Cau_Rong.jpg`, 1920)).toBe(`${base}/1280px-Cau_Rong.jpg`)
  })

  it('ảnh gốc Commons thành ảnh thu nhỏ', () => {
    expect(sizedImage('https://upload.wikimedia.org/wikipedia/commons/a/ab/Cau_Rong.jpg', 960))
      .toBe(`${base}/960px-Cau_Rong.jpg`)
  })

  it('ảnh nơi khác giữ nguyên', () => {
    for (const src of ['/images/places/cau-rong.jpg', 'https://cdn.example.com/a/1920px-x.jpg']) {
      expect(sizedImage(src, 500)).toBe(src)
    }
  })
})
