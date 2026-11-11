import { render, screen, within } from '@testing-library/react'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi as vitest } from 'vitest'
import { Layout } from '@/app/Layout'
import { AuthProvider } from '@/features/auth/AuthContext'
import { initials } from '@/features/auth/initials'
import { tokenStore } from '@/shared/api/auth-token'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

function renderLayout(refresh: Response) {
  vitest.stubGlobal('fetch', vitest.fn(() => Promise.resolve(refresh)))
  const router = createMemoryRouter([
    {
      element: <AuthProvider><Outlet /></AuthProvider>,
      children: [{ element: <Layout />, children: [{ path: '/', element: <p>trang chủ</p> }] }],
    },
  ])
  render(<RouterProvider router={router} />)
}

describe('initials', () => {
  it.each([
    ['Nguyễn Văn An', 'NA'],
    ['An', 'A'],
    ['  trần   thị  bé ', 'TB'],
    ['đặng', 'Đ'],
    ['', '?'],
    ['   ', '?'],
  ])('%j → %s', (name, expected) => {
    expect(initials(name)).toBe(expected)
  })
})

describe('Layout: header và footer', () => {
  afterEach(() => {
    vitest.unstubAllGlobals()
    tokenStore.set(null)
  })

  it('footer có nhãn, liên kết điều hướng và lời nhắc giá chỉ mang tính tham khảo', async () => {
    renderLayout(json(401, {}))
    const footer = await screen.findByRole('contentinfo')
    expect(within(footer).getByRole('link', { name: 'Lập lộ trình' })).toHaveAttribute('href', '/planner')
    expect(within(footer).getByRole('link', { name: 'Bản đồ' })).toHaveAttribute('href', '/map')
    expect(footer).toHaveTextContent('tham khảo')
    // Không dựng dữ liệu liên hệ giả hay hộp bản tin chưa có backend.
    expect(within(footer).queryByRole('textbox')).toBeNull()
  })

  it('đã đăng nhập thì header hiện avatar chữ cái đầu và tên', async () => {
    renderLayout(json(200, { accessToken: 't', user: { id: 1, email: 'an@b.vn', displayName: 'Nguyễn Văn An', role: 'USER' } }))
    const header = await screen.findByRole('banner')
    expect(await within(header).findByText('NA')).toBeInTheDocument()
    expect(within(header).getByText('Nguyễn Văn An')).toBeInTheDocument()
  })
})
