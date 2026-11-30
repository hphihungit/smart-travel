import { describe, expect, it } from 'vitest'
import type { AdminPlace } from '@/features/admin/api'
import {
  emptyForm, fieldErrors, fromPlace, inputIdFor, parseCoord, parseVnd, slugify, toPayload,
} from '@/features/admin/placeForm'
import { ApiError } from '@/shared/api/client'

const place: AdminPlace = {
  id: 3, slug: 'cau-rong', name: 'Cầu Rồng', category: 'ATTRACTION', areaSlug: 'hai-chau', address: null,
  lat: 16.061, lng: 108.227, description: 'Cây cầu phun lửa', avgVisitMinutes: 45, priceLevel: 1,
  imageUrl: null, imageCredit: null, indoor: false, images: ['/images/a.jpg', '/images/b.jpg'], highlights: ['Phun lửa'],
  tips: [], status: 'PUBLISHED', tagSlugs: ['ve-dem'],
  prices: [{ type: 'SERVICE', label: 'Gửi xe', minVnd: 5000, maxVnd: 10000, surveyedAt: '2026-11-01' }],
  openingHours: [{ dow: 6, open: '21:00', close: '21:30' }, { dow: 7, open: '21:00', close: '21:30' }],
  avgRating: 4.5, reviewCount: 2, updatedAt: '2026-11-20T00:00:00Z',
}

describe('slugify', () => {
  it.each([
    ['Bà Nà Hills', 'ba-na-hills'],
    ['  Đỉnh Bàn Cờ – Sơn Trà!! ', 'dinh-ban-co-son-tra'],
    ['Quán 123 / Bánh xèo', 'quan-123-banh-xeo'],
    ['ĐƯỜNG ỐNG', 'duong-ong'],
    ['', ''],
  ])('%j → %j', (name, slug) => expect(slugify(name)).toBe(slug))

  it('tối đa 120 ký tự, không kết thúc bằng "-"', () => {
    const s = slugify(`${'a'.repeat(119)} b`)
    expect(s).toBe('a'.repeat(119))
  })
})

describe('parseVnd / parseCoord', () => {
  it.each([
    ['950.000', 950000], ['1,200,000', 1200000], [' 35 000 ', 35000], ['0', 0], ['', null], ['-5', null], ['12a', null],
  ])('parseVnd(%j) = %j', (s, n) => expect(parseVnd(s)).toBe(n))

  it.each([
    ['16.0544', 16.0544], ['16,0544', 16.0544], [' 108 ', 108], ['', null], ['abc', null], ['1e3', null],
  ])('parseCoord(%j) = %j', (s, n) => expect(parseCoord(s)).toBe(n))
})

describe('fromPlace / toPayload', () => {
  it('đi một vòng giữ nguyên dữ liệu; thứ không có giờ = nghỉ', () => {
    const f = fromPlace(place)
    expect(f.hours.map((h) => h.open)).toEqual([false, false, false, false, false, true, true])
    expect(f.images).toBe('/images/a.jpg\n/images/b.jpg')
    const p = toPayload(f)
    expect(p).toMatchObject({
      slug: 'cau-rong', name: 'Cầu Rồng', category: 'ATTRACTION', areaSlug: 'hai-chau', address: null,
      lat: 16.061, lng: 108.227, avgVisitMinutes: 45, priceLevel: 1, images: ['/images/a.jpg', '/images/b.jpg'],
      highlights: ['Phun lửa'], tips: [], status: 'PUBLISHED', tagSlugs: ['ve-dem'],
      prices: [{ type: 'SERVICE', label: 'Gửi xe', minVnd: 5000, maxVnd: 10000, surveyedAt: '2026-11-01' }],
      openingHours: [{ dow: 6, open: '21:00', close: '21:30' }, { dow: 7, open: '21:00', close: '21:30' }],
    })
  })

  it('form trống: mọi ngày mở 07:00–21:00, chuỗi rỗng → null, dòng trống bị bỏ, số sai → null', () => {
    const f = { ...emptyForm(), highlights: '  a \n\n b ', lat: 'x', avgVisitMinutes: '1.5' }
    const p = toPayload(f)
    expect(p.openingHours).toHaveLength(7)
    expect(p.openingHours[0]).toEqual({ dow: 1, open: '07:00', close: '21:00' })
    expect(p.address).toBeNull()
    expect(p.description).toBeNull()
    expect(p.highlights).toEqual(['a', 'b'])
    expect(p.lat).toBeNull()
    expect(p.avgVisitMinutes).toBeNull()
    expect(p.status).toBe('DRAFT')
  })
})

describe('inputIdFor / fieldErrors', () => {
  it('ánh xạ tên trường lỗi của BE sang id ô nhập', () => {
    const f = fromPlace(place) // mở thứ Bảy (5), Chủ nhật (6)
    expect(inputIdFor('name', f)).toBe('name')
    expect(inputIdFor('lng', f)).toBe('lat')
    expect(inputIdFor('prices[0].maxVnd', f)).toBe('prices.0.maxVnd')
    expect(inputIdFor('prices[2]', f)).toBe('prices.2.type')
    expect(inputIdFor('openingHours[1].close', f)).toBe('hours.6.to')
    expect(inputIdFor('openingHours[0].dow', f)).toBe('hours.5.from')
  })

  it('gộp nhiều lỗi cùng trường; lỗi không có errors[] → null', () => {
    const e = new ApiError({
      status: 400, code: 'VALIDATION_ERROR',
      errors: [{ field: 'tagSlugs', message: 'A' }, { field: 'tagSlugs', message: 'B' }, { field: 'slug', message: 'C' }],
    })
    expect(fieldErrors(e)).toEqual({ tagSlugs: 'A; B', slug: 'C' })
    expect(fieldErrors(new ApiError({ status: 500 }))).toBeNull()
    expect(fieldErrors(new Error('x'))).toBeNull()
  })
})
