import { expect, test } from '@playwright/test'

// PRD US2.0: các khối trang chủ lấy dữ liệu thật, không có số giả định.

test('dòng số liệu khớp GET /stats/public', async ({ page, request }) => {
  const stats = await (await request.get('/api/v1/stats/public')).json()
  await page.goto('/')
  const figures = page.locator('dl').filter({ hasText: 'Điểm đến tuyển chọn' })
  await figures.scrollIntoViewIfNeeded()
  for (const [label, n] of [
    ['Điểm đến tuyển chọn', stats.places], ['Quán ăn & cà phê', stats.foodPlaces],
    ['Chủ đề du lịch', stats.tags], ['Loại hình trải nghiệm', stats.categories],
  ] as const) {
    await expect(figures.locator('div', { hasText: label })).toContainText(String(n))
  }
})

test('"Những nơi không thể bỏ lỡ" hiện 8 địa điểm thật, bấm mở trang chi tiết', async ({ page }) => {
  await page.goto('/')
  const section = page.locator('section', { has: page.getByRole('heading', { name: 'Những nơi không thể bỏ lỡ' }) })
  await expect(section.locator('article')).toHaveCount(8)
  const link = section.locator('article h3 a').first()
  const name = await link.textContent()
  await link.click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name!)
})

test('tab chủ đề: số điểm khớp API, đổi tab đổi danh sách', async ({ page, request }) => {
  const night = await (await request.get('/api/v1/places?tags=ve-dem&size=1')).json()
  await page.goto('/')
  const tab = page.getByRole('tab', { name: /Về đêm/ })
  await tab.scrollIntoViewIfNeeded()
  await expect(tab).toContainText(`${night.total} điểm đến`)
  await tab.click()
  await expect(tab).toHaveAttribute('aria-selected', 'true')
  const panel = page.getByRole('tabpanel', { name: 'Về đêm' })
  await expect(panel.locator('article').first()).toBeVisible()
  expect(await panel.locator('article').count()).toBe(Math.min(3, night.total))
})

test('lịch trình mẫu không hiện tổng tiền, "Tùy chỉnh" mang số ngày sang planner', async ({ page }) => {
  await page.goto('/')
  const section = page.locator('section', { has: page.getByRole('heading', { name: 'Hành trình được yêu thích' }) })
  await expect(section.locator('article')).toHaveCount(3)
  await expect(section).not.toContainText(/\d{1,3}(\.\d{3})+đ/)
  await expect(section.getByRole('link', { name: 'Tùy chỉnh' }).first()).toHaveAttribute('href', /^\/planner\?days=3&places=/)
})
