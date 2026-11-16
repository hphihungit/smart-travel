import { expect, test, type Page } from '@playwright/test'

// Chạy trên app thật với seed (15 địa điểm). PRD US2.1, US2.2.

const cards = (page: Page) => page.locator('#results article h3')

for (const q of ['ba na', 'Bà Nà', 'bana']) {
  test(`tìm "${q}" ra Bà Nà Hills trong top 3`, async ({ page }) => {
    await page.goto(`/search?q=${encodeURIComponent(q)}`)
    await expect(cards(page).first()).toBeVisible()
    const top3 = (await cards(page).allTextContents()).slice(0, 3)
    expect(top3).toContain('Bà Nà Hills')
  })
}

test('bộ lọc nằm trên URL, tải lại vẫn giữ, Đặt lại xoá', async ({ page }) => {
  await page.goto('/search')
  await expect(page.getByText(/Tìm thấy/)).toContainText('15')
  // Màn hẹp: bộ lọc thu gọn, phải mở trước
  const toggle = page.getByRole('button', { name: /Bộ lọc/ })
  if (await toggle.isVisible()) await toggle.click()
  await page.getByRole('button', { name: 'Ăn uống', exact: true }).click()
  await expect(page).toHaveURL(/category=FOOD/)
  await expect(page.getByText(/Tìm thấy/)).toContainText('2')
  await page.getByLabel('Sắp xếp').selectOption('price')
  await expect(page).toHaveURL(/sort=price/)

  await page.reload()
  if (await toggle.isVisible()) await toggle.click()
  await expect(page.getByRole('button', { name: 'Ăn uống', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('Sắp xếp')).toHaveValue('price')
  await expect(page.getByText(/Tìm thấy/)).toContainText('2')

  await page.getByRole('button', { name: 'Đặt lại' }).click()
  await expect(page).not.toHaveURL(/category=/)
  await expect(page.getByText(/Tìm thấy/)).toContainText('15')
})

test('không có kết quả thì gợi ý xoá bộ lọc', async ({ page }) => {
  await page.goto('/search?category=HOTEL&priceMax=0')
  await expect(page.getByText('Không tìm thấy điểm đến phù hợp')).toBeVisible()
  await page.getByRole('button', { name: 'Xoá bộ lọc' }).click()
  await expect(page.getByText(/Tìm thấy/)).toContainText('15')
})

test('phân trang 12 mục mỗi trang', async ({ page }) => {
  await page.goto('/search')
  await expect(cards(page)).toHaveCount(12)
  await page.getByRole('button', { name: 'Trang 2' }).click()
  await expect(page).toHaveURL(/page=2/)
  await expect(cards(page)).toHaveCount(3)
})

test('gợi ý khi gõ: từ 2 ký tự, chọn gợi ý mở trang chi tiết, Enter mở trang kết quả', async ({ page }) => {
  await page.goto('/search')
  const box = page.getByRole('combobox', { name: 'Tìm điểm đến' })
  await box.fill('h')
  await page.waitForTimeout(400)
  await expect(page.getByRole('listbox')).toBeHidden()

  await box.fill('hoi')
  // Chỉ lấy option của listbox gợi ý (trang còn <select> khu vực/sắp xếp cũng có role option)
  const options = page.getByRole('listbox', { name: 'Gợi ý' }).getByRole('option')
  await expect(options.first()).toBeVisible()
  expect(await options.count()).toBeLessThanOrEqual(8)
  await expect(options.filter({ hasText: 'Phố cổ Hội An' })).toBeVisible()

  await box.press('Enter')
  await expect(page).toHaveURL(/\/search\?q=hoi$/)

  await box.fill('cau ro')
  await expect(options.filter({ hasText: 'Cầu Rồng' })).toBeVisible()
  await box.press('ArrowDown')
  await box.press('Enter')
  await expect(page).toHaveURL(/\/places\/cau-rong$/)
})

test('bấm thẻ mở trang chi tiết', async ({ page }) => {
  await page.goto('/search?q=cau+rong')
  await cards(page).filter({ hasText: 'Cầu Rồng' }).first().click()
  await expect(page).toHaveURL(/\/places\/cau-rong$/)
})
