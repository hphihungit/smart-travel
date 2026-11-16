import { describe, expect, it } from 'vitest'
import { EMPTY_FILTERS, parseFilters, toApiQuery, toSearchParams } from '@/features/places/searchParams'

const parse = (s: string) => parseFilters(new URLSearchParams(s))

describe('searchParams', () => {
  it('đọc đủ bộ lọc từ URL', () => {
    expect(parse('q=b%C3%A0+n%C3%A0&category=attraction&area=hai-chau&tags=bien,,check-in,bien&priceMax=300000&ratingMin=4&sort=price&page=2'))
      .toEqual({
        q: 'bà nà', category: 'ATTRACTION', area: 'hai-chau', tags: ['bien', 'check-in'],
        priceMax: 300000, ratingMin: 4, sort: 'price', page: 2,
      })
  })

  it('bỏ qua giá trị lạ thay vì làm trang lỗi', () => {
    expect(parse('category=XYZ&priceMax=-5&ratingMin=9&sort=hot&page=0')).toEqual(EMPTY_FILTERS)
    expect(parse('priceMax=1e9&page=abc')).toEqual(EMPTY_FILTERS)
  })

  it('ghi URL gọn: bỏ mặc định, giữ days cho planner', () => {
    const f = { ...EMPTY_FILTERS, q: 'hội an', tags: ['ve-dem'] }
    expect(toSearchParams(f, new URLSearchParams('days=3&foo=1')).toString()).toBe('q=h%E1%BB%99i+an&tags=ve-dem&days=3')
    expect(toSearchParams(EMPTY_FILTERS).toString()).toBe('')
  })

  it('URL → bộ lọc → URL giữ nguyên', () => {
    const url = 'q=bana&category=FOOD&area=son-tra&tags=a%2Cb&priceMax=0&ratingMin=4.5&sort=rating&page=3'
    expect(toSearchParams(parse(url)).toString()).toBe(url)
  })

  it('tham số API: trang 0-based, size 12, luôn có sort', () => {
    expect(toApiQuery({ ...EMPTY_FILTERS, page: 2, priceMax: 0 })).toBe('priceMax=0&sort=relevance&page=1&size=12')
  })
})
