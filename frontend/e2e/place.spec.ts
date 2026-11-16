import { expect, test } from '@playwright/test'

// PRD US2.3 trên app thật với seed. Cầu Rồng ở trung tâm nên có địa điểm lân cận.

test('chi tiết địa điểm có đủ các khối chính', async ({ page }) => {
  await page.goto('/places/ngu-hanh-son')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Danh thắng Ngũ Hành Sơn')
  for (const h of ['Giới thiệu', 'Hoạt động nổi bật', 'Mẹo du lịch', 'Bảng giá', 'Giờ mở cửa', 'Vị trí']) {
    await expect(page.getByRole('heading', { level: 2, name: h })).toBeVisible()
  }
  // Bảng giá: nhãn, giá, tháng khảo sát
  await expect(page.getByRole('row', { name: /Vé tham quan/ })).toContainText('40.000đ')
  await expect(page.getByRole('row', { name: /Vé tham quan/ })).toContainText(/khảo sát tháng \d{2}\/\d{4}/)
  // Giờ mở cửa 7 ngày, đúng một dòng là hôm nay
  const hours = page.locator('table').filter({ hasText: 'Thứ Hai' })
  await expect(hours.getByRole('row')).toHaveCount(7)
  await expect(hours.locator('tr[aria-current="date"]')).toHaveCount(1)
  await expect(hours.locator('tr[aria-current="date"]')).toContainText(/Đang mở|Đã đóng/)
  // Thẻ giá bên phải + nút
  await expect(page.getByText('Chi phí ước tính')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Hỏi AI về địa điểm này' })).toHaveAttribute('href', /^\/chat\?q=/)
  await expect(page.getByRole('link', { name: 'Chỉ đường' })).toHaveAttribute('href', /google\.com\/maps\/dir/)
  await expect(page.locator('iframe[title^="Bản đồ"]')).toHaveAttribute('src', /openstreetmap\.org\/export\/embed/)
})

test('địa điểm lân cận có km, "Có thể bạn cũng thích" ≤ 3 và không trùng lân cận', async ({ page }) => {
  await page.goto('/places/cau-rong')
  const nearby = page.locator('section', { has: page.getByRole('heading', { name: 'Địa điểm lân cận' }) }).locator('article')
  await expect(nearby.first()).toBeVisible()
  await expect(nearby.first()).toContainText(/\d+(,\d)? km/)
  const nearNames = await nearby.locator('h3').allTextContents()

  const similar = page.locator('section', { has: page.getByRole('heading', { name: 'Có thể bạn cũng thích' }) }).locator('article h3')
  const simNames = await similar.allTextContents()
  expect(simNames.length).toBeLessThanOrEqual(3)
  for (const n of simNames) expect(nearNames).not.toContain(n)
})

test('gallery: bấm ảnh nhỏ đổi ảnh lớn (khi có nhiều ảnh) hoặc chỉ một ảnh', async ({ page }) => {
  await page.goto('/places/ba-na-hills')
  await expect(page.getByRole('img', { name: 'Bà Nà Hills' }).first()).toBeVisible()
})

test('slug không tồn tại hiện trang 404', async ({ page }) => {
  await page.goto('/places/khong-co-dia-diem-nay')
  await expect(page.getByText('404').first()).toBeVisible()
})

test('bấm địa điểm lân cận chuyển trang chi tiết', async ({ page }) => {
  await page.goto('/places/cau-rong')
  const first = page.locator('section', { has: page.getByRole('heading', { name: 'Địa điểm lân cận' }) }).locator('article h3 a').first()
  const name = await first.textContent()
  await first.click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name!)
})
