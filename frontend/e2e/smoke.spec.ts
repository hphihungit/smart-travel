import { expect, test } from '@playwright/test'

// Tài khoản dùng để đăng nhập (vd admin dev). Thiếu thì bỏ qua các ca cần đăng nhập.
const email = process.env.E2E_EMAIL
const password = process.env.E2E_PASSWORD

test('trang chủ tải được, không lỗi console', async ({ page }) => {
  const errors: string[] = []
  // Khách chưa đăng nhập: khôi phục phiên gọi /auth/refresh → 401 là đúng; lỗi HTTP khác thì ghi lại.
  page.on('response', (r) => {
    if (r.status() >= 400 && !(r.status() === 401 && r.url().endsWith('/api/v1/auth/refresh'))) {
      errors.push(`${r.status()} ${r.request().method()} ${r.url()}`)
    }
  })
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))

  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.screenshot({ path: `test-results/home-${test.info().project.name}.png`, fullPage: true })
  expect(errors).toEqual([])
})

test('trang chủ không có phần tử tràn ngang ra ngoài màn hình', async ({ page }) => {
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  // Khung cha có overflow-hidden thì scrollWidth không lộ lỗi, nên đo từng phần tử nhìn thấy được.
  const overflowing = await page.evaluate(() =>
    [...document.querySelectorAll('body *')]
      .filter((e) => {
        const r = e.getBoundingClientRect()
        return r.width > 0 && r.height > 0 && (r.right > innerWidth + 1 || r.left < -1)
      })
      .slice(0, 5)
      .map((e) => `${e.tagName} "${(e.textContent ?? '').trim().slice(0, 40)}"`),
  )
  expect(overflowing).toEqual([])
})

test('route không tồn tại hiện trang 404', async ({ page }) => {
  await page.goto('/khong-ton-tai')
  await expect(page.getByText('404').first()).toBeVisible()
})

test('đăng nhập, tải lại vẫn giữ phiên, rồi đăng xuất', async ({ page }) => {
  test.skip(!email || !password, 'Đặt E2E_EMAIL và E2E_PASSWORD để chạy ca này')

  await page.goto('/login')
  await page.getByLabel('Email').fill(email!)
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password!)
  await page.getByRole('button', { name: 'Đăng nhập' }).click()

  const userMenu = page.getByRole('button', { name: 'Menu tài khoản' })
  await expect(userMenu).toBeVisible()

  await page.reload()
  await expect(userMenu).toBeVisible()

  await userMenu.click()
  await page.getByRole('menuitem', { name: 'Đăng xuất' }).or(page.getByRole('button', { name: 'Đăng xuất' })).click()
  await expect(userMenu).toBeHidden()
})
