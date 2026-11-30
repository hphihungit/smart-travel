import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi as vitest } from 'vitest'
import type { AdminReview, AdminStats, AdminUser } from '@/features/admin/api'
import { AdminLayout } from '@/features/admin/components/AdminLayout'
import { AdminOverviewPage } from '@/features/admin/pages/AdminOverviewPage'
import { AdminReviewsPage } from '@/features/admin/pages/AdminReviewsPage'
import { AdminUsersPage } from '@/features/admin/pages/AdminUsersPage'
import { AuthProvider } from '@/features/auth/AuthContext'
import { RequireRole } from '@/features/auth/guards'
import { tokenStore } from '@/shared/api/auth-token'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const empty = (status: number) => new Response(null, { status })
const ADMIN = { id: 1, email: 'admin@example.com', displayName: 'Admin', role: 'ADMIN' as const }

const stats: AdminStats = { places: 15, users: 1234, reviews: 40, itineraries: 7, chats7d: 21, ai: { online: true, chunks: 23, pending: 2 } }
const review = (over: Partial<AdminReview> = {}): AdminReview => ({
  id: 5, rating: 2, content: 'Quá đông, chờ cáp treo lâu', author: { id: 9, displayName: 'Bình' }, createdAt: '2026-11-20T03:00:00Z',
  updatedAt: '2026-11-20T03:00:00Z', mine: false, status: 'VISIBLE', reportCount: 1, moderated: false,
  place: { id: 7, slug: 'ba-na-hills', name: 'Bà Nà Hills' }, ...over,
})
const user = (over: Partial<AdminUser> = {}): AdminUser => ({
  id: 9, email: 'binh@example.com', displayName: 'Bình', role: 'USER', locked: false, createdAt: '2026-11-01T00:00:00Z', ...over,
})
const page = <T,>(items: T[]) => json(200, { items, page: 0, size: 20, total: items.length })

interface Call { method: string; url: string; body: unknown }
type Handler = (c: Call) => Response | Promise<Response>

function setup(path: string, handler: Handler, role: 'ADMIN' | 'USER' = 'ADMIN') {
  const calls: Call[] = []
  vitest.stubGlobal('fetch', vitest.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const c = { method: init?.method ?? 'GET', url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined }
    if (url.endsWith('/auth/refresh')) return Promise.resolve(json(200, { accessToken: 't', user: { ...ADMIN, role } }))
    calls.push(c)
    return Promise.resolve(handler(c))
  }))
  const router = createMemoryRouter([{
    element: <AuthProvider><Outlet /></AuthProvider>,
    children: [{
      element: <RequireRole role="ADMIN" />,
      children: [{
        path: '/admin', element: <AdminLayout />,
        children: [
          { index: true, element: <AdminOverviewPage /> },
          { path: 'places', element: <p>trang địa điểm</p> },
          { path: 'reviews', element: <AdminReviewsPage /> },
          { path: 'users', element: <AdminUsersPage /> },
        ],
      }],
    }],
  }], { initialEntries: [path] })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  return { router, calls }
}

const gets = (calls: Call[], part: string) => calls.filter((c) => c.method === 'GET' && c.url.includes(part))

afterEach(() => {
  vitest.unstubAllGlobals()
  tokenStore.set(null)
})

describe('Tổng quan /admin', () => {
  it('hiện 5 số liệu, trạng thái AI và reindex', async () => {
    const { calls } = setup('/admin', (c) =>
      c.url.endsWith('/admin/ai/reindex') ? empty(202) : json(200, stats))
    expect(await screen.findByText('1.234')).toBeInTheDocument()
    for (const label of ['Địa điểm', 'Người dùng', 'Review', 'Lộ trình đã lưu', 'Câu hỏi chat (7 ngày)']) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0)
    }
    expect(screen.getByText('Đang hoạt động')).toBeInTheDocument()
    expect(screen.getByText('23 đoạn dữ liệu')).toBeInTheDocument()
    expect(screen.getByText('2 đoạn chưa embed')).toBeInTheDocument()
    // Mục Tổng quan đang chọn; các mục khác là link thật (không còn "Sắp có")
    const nav = screen.getByRole('navigation', { name: 'Mục quản trị' })
    expect(within(nav).getByRole('link', { name: 'Tổng quan' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: 'Review' })).toHaveAttribute('href', '/admin/reviews')
    expect(within(nav).getByRole('link', { name: 'Người dùng' })).toHaveAttribute('href', '/admin/users')

    fireEvent.click(screen.getByRole('button', { name: 'Reindex toàn bộ' }))
    expect(await screen.findByText(/Đã xếp lịch reindex/)).toBeInTheDocument()
    expect(calls.filter((c) => c.method === 'POST' && c.url.endsWith('/admin/ai/reindex'))).toHaveLength(1)
    await waitFor(() => expect(gets(calls, '/admin/stats')).toHaveLength(2))
  })

  it('AI tắt: hiện "Đang tắt"; reindex lỗi → thông báo', async () => {
    setup('/admin', (c) => c.url.endsWith('/admin/ai/reindex')
      ? json(500, { status: 500, code: 'INTERNAL_ERROR' })
      : json(200, { ...stats, ai: { online: false, chunks: 23, pending: 23 } }))
    expect(await screen.findByText('Đang tắt')).toBeInTheDocument()
    expect(screen.getByText(/reindex vẫn đồng bộ dữ liệu/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Reindex toàn bộ' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa gửi được yêu cầu reindex')
  })

  it('tải số liệu lỗi → "Thử lại"', async () => {
    let fail = true
    setup('/admin', () => (fail ? json(500, { status: 500 }) : json(200, stats)))
    const retry = await screen.findByRole('button', { name: 'Thử lại' })
    fail = false
    fireEvent.click(retry)
    expect(await screen.findByText('1.234')).toBeInTheDocument()
  })

  it('USER thấy 403, không gọi API admin', async () => {
    const { calls } = setup('/admin', () => json(200, stats), 'USER')
    expect(await screen.findByText(/không có quyền/i)).toBeInTheDocument()
    expect(calls.filter((c) => c.url.includes('/admin/'))).toHaveLength(0)
  })
})

describe('Review /admin/reviews', () => {
  it('mặc định lọc bị báo cáo; đổi bộ lọc theo URL', async () => {
    const { calls, router } = setup('/admin/reviews', (c) =>
      c.url.includes('filter=hidden') ? page([review({ id: 6, status: 'HIDDEN', reportCount: 3 })]) : page([review()]))
    expect(await screen.findByText('Quá đông, chờ cáp treo lâu')).toBeInTheDocument()
    expect(gets(calls, '/admin/reviews')[0].url).toContain('filter=reported&page=0')
    expect(screen.getByRole('button', { name: 'Bị báo cáo' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('link', { name: 'Bà Nà Hills' })).toHaveAttribute('href', '/places/ba-na-hills')

    fireEvent.click(screen.getByRole('button', { name: 'Đã ẩn' }))
    expect(await screen.findByRole('button', { name: 'Hiện lại review của Bình về Bà Nà Hills' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?filter=hidden')
    expect(gets(calls, '/admin/reviews').at(-1)!.url).toContain('filter=hidden&page=0')

    fireEvent.click(screen.getByRole('button', { name: 'Tất cả' }))
    await waitFor(() => expect(gets(calls, '/admin/reviews').at(-1)!.url).toMatch(/\/admin\/reviews\?page=0$/))
  })

  it('Ẩn → POST hide rồi tải lại danh sách; Hiện lại → POST unhide', async () => {
    let hidden = false
    const { calls } = setup('/admin/reviews', (c) => {
      if (c.method === 'POST') {
        hidden = c.url.endsWith('/hide')
        return empty(204)
      }
      return page([review({ status: hidden ? 'HIDDEN' : 'VISIBLE' })])
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Ẩn review của Bình về Bà Nà Hills' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Hiện lại review của Bình về Bà Nà Hills' }))
    expect(await screen.findByRole('button', { name: 'Ẩn review của Bình về Bà Nà Hills' })).toBeInTheDocument()
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.url.replace(/^.*\/admin/, '')))
      .toEqual(['/reviews/5/hide', '/reviews/5/unhide'])
    expect(gets(calls, '/admin/reviews').length).toBeGreaterThanOrEqual(3)
  })

  it('thao tác lỗi → thông báo; danh sách rỗng theo bộ lọc', async () => {
    setup('/admin/reviews', (c) => (c.method === 'POST' ? json(500, { status: 500 }) : page([review()])))
    fireEvent.click(await screen.findByRole('button', { name: 'Ẩn review của Bình về Bà Nà Hills' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa thực hiện được')
  })

  it('không có review bị báo cáo', async () => {
    setup('/admin/reviews', () => page([]))
    expect(await screen.findByText('Không có review nào đang bị báo cáo.')).toBeInTheDocument()
  })
  it('"Giữ ẩn" ở bộ lọc Bị báo cáo: dòng rời danh sách → báo kết quả, focus về tiêu đề (không rơi về body)', async () => {
    let done = false
    const { calls } = setup('/admin/reviews', (c) => {
      if (c.method === 'POST') {
        done = true
        return empty(204)
      }
      // Như BE: review đã xử lý không còn trong hàng chờ; tải lại chậm như mạng thật (focus phải chờ dữ liệu mới)
      return done ? new Promise<Response>((r) => setTimeout(() => r(page([])), 100))
        : page([review({ status: 'HIDDEN', reportCount: 3 })])
    })
    expect(await screen.findByText('Tự ẩn · chờ duyệt')).toBeInTheDocument()
    const keep = screen.getByRole('button', { name: 'Giữ ẩn review của Bình về Bà Nà Hills' })
    keep.focus()
    fireEvent.click(keep)
    expect(await screen.findByText('Không có review nào đang bị báo cáo.')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Đã giữ ẩn review')
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Review' })))
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.url.replace(/^.*\/admin/, ''))).toEqual(['/reviews/5/hide'])
  })

  it('"Giữ ẩn" ở bộ lọc Đã ẩn: dòng còn lại → focus sang "Hiện lại" cùng dòng', async () => {
    let moderated = false
    setup('/admin/reviews?filter=hidden', (c) => {
      if (c.method === 'POST') {
        moderated = true
        return empty(204)
      }
      return page([review({ status: 'HIDDEN', reportCount: 3, moderated })])
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Giữ ẩn review của Bình về Bà Nà Hills' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Giữ ẩn/ })).not.toBeInTheDocument())
    expect(within(screen.getByRole('table')).getByText('Đã ẩn')).toBeInTheDocument()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Hiện lại review của Bình về Bà Nà Hills' })))
  })

  it('"Bỏ qua báo cáo" cho review đang hiện → POST unhide, rời hàng chờ, review vẫn hiện', async () => {
    let dismissed = false
    const { calls } = setup('/admin/reviews', (c) => {
      if (c.method === 'POST') {
        dismissed = true
        return empty(204)
      }
      return page(dismissed ? [] : [review({ reportCount: 1 })])
    })
    expect(await screen.findByRole('button', { name: 'Ẩn review của Bình về Bà Nà Hills' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ qua báo cáo về review của Bình về Bà Nà Hills' }))
    expect(await screen.findByText('Không có review nào đang bị báo cáo.')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Đã bỏ qua báo cáo, review vẫn hiện.')
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.url.replace(/^.*\/admin/, ''))).toEqual(['/reviews/5/unhide'])
  })

  it('đổi bộ lọc khi thao tác đang gửi: không báo kết quả, không giành focus, không gửi song song', async () => {
    let release: (r: Response) => void = () => {}
    const { calls } = setup('/admin/reviews', (c) => {
      if (c.method === 'POST') return new Promise<Response>((r) => { release = r })
      return c.url.includes('filter=hidden')
        ? page([review({ id: 6, status: 'HIDDEN', reportCount: 3, moderated: true })])
        : page([review({ reportCount: 1 })])
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Ẩn review của Bình về Bà Nà Hills' }))
    const hiddenTab = screen.getByRole('button', { name: 'Đã ẩn' })
    hiddenTab.focus()
    fireEvent.click(hiddenTab)
    const unhide = await screen.findByRole('button', { name: 'Hiện lại review của Bình về Bà Nà Hills' })
    // POST cũ chưa xong: nút ở bộ lọc mới vẫn khoá, bấm không gửi thêm
    expect(unhide).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(unhide)
    release(empty(204))
    await waitFor(() => expect(unhide).toHaveAttribute('aria-disabled', 'false'))
    expect(document.activeElement).toBe(hiddenTab)
    expect(screen.getByRole('status')).toHaveTextContent('')
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.url.replace(/^.*\/admin/, ''))).toEqual(['/reviews/5/hide'])
  })

  it('đổi URL không qua nút lọc (Back/Forward, sidebar) khi thao tác đang gửi: không báo kết quả, không giành focus', async () => {
    let release: (r: Response) => void = () => {}
    const { router } = setup('/admin/reviews', (c) => {
      if (c.method === 'POST') return new Promise<Response>((r) => { release = r })
      return c.url.includes('filter=hidden')
        ? page([review({ id: 6, status: 'HIDDEN', reportCount: 3, moderated: true })])
        : page([review({ reportCount: 1 })])
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Ẩn review của Bình về Bà Nà Hills' }))
    await router.navigate('/admin/reviews?filter=hidden')
    const unhide = await screen.findByRole('button', { name: 'Hiện lại review của Bình về Bà Nà Hills' })
    release(empty(204))
    await waitFor(() => expect(unhide).toHaveAttribute('aria-disabled', 'false'))
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.getByRole('status')).toHaveTextContent('')
    expect(document.activeElement).not.toBe(screen.getByRole('heading', { level: 1, name: 'Review' }))
  })

  it('người dùng tự chuyển focus trong lúc tải lại: không bị kéo về nút của dòng', async () => {
    let moderated = false
    setup('/admin/reviews?filter=hidden', (c) => {
      if (c.method === 'POST') {
        moderated = true
        return empty(204)
      }
      const body = page([review({ status: 'HIDDEN', reportCount: 3, moderated })])
      return moderated ? new Promise<Response>((r) => setTimeout(() => r(body), 150)) : body
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Giữ ẩn review của Bình về Bà Nà Hills' }))
    const link = screen.getByRole('link', { name: 'Bà Nà Hills' })
    link.focus()
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Giữ ẩn/ })).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Đã giữ ẩn'))
    await new Promise((r) => setTimeout(r, 50))
    expect(document.activeElement).toBe(link)
  })

  it('review đang hiện không có báo cáo: không có nút "Bỏ qua báo cáo"', async () => {
    setup('/admin/reviews?filter=all', () => page([review({ reportCount: 0 })]))
    expect(await screen.findByRole('button', { name: 'Ẩn review của Bình về Bà Nà Hills' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Bỏ qua báo cáo/ })).not.toBeInTheDocument()
  })

  it('hiện lại mục cuối của trang 2 → tự về trang 1, vẫn báo kết quả và focus về tiêu đề', async () => {
    let done = false
    const { router } = setup('/admin/reviews?filter=hidden&page=2', (c) => {
      if (c.method === 'POST') {
        done = true
        return empty(204)
      }
      if (c.url.includes('page=1')) {
        return done ? json(200, { items: [], page: 1, size: 20, total: 20 })
          : json(200, { items: [review({ id: 30, status: 'HIDDEN', moderated: true })], page: 1, size: 20, total: 21 })
      }
      return json(200, { items: [review({ status: 'HIDDEN', moderated: true })], page: 0, size: 20, total: 20 })
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Hiện lại review của Bình về Bà Nà Hills' }))
    await waitFor(() => expect(router.state.location.search).toBe('?filter=hidden'))
    expect(await screen.findByText('Quá đông, chờ cáp treo lâu')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Đã hiện lại review.')
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Review' })))
  })

  it('total lệch với items (có báo cáo mới xen giữa 2 câu SQL): vẫn lùi trang, không kẹt "Đang tải…"', async () => {
    const { router, calls } = setup('/admin/reviews?filter=hidden&page=2', (c) =>
      c.url.includes('page=1') ? json(200, { items: [], page: 1, size: 20, total: 25 })
        : json(200, { items: [review({ status: 'HIDDEN', moderated: true })], page: 0, size: 20, total: 25 }))
    expect(await screen.findByText('Quá đông, chờ cáp treo lâu')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?filter=hidden')
    expect(gets(calls, '/admin/reviews').at(-1)!.url).toContain('page=0')
  })

  it('tự lùi trang khi trang mới tải chậm: không chớp dòng "Không có review nào…"', async () => {
    let sawEmpty = false
    const obs = new MutationObserver(() => {
      if (document.body.textContent?.includes('Không có review nào đang ẩn.')) sawEmpty = true
    })
    obs.observe(document.body, { childList: true, subtree: true, characterData: true })
    const { router } = setup('/admin/reviews?filter=hidden&page=2', (c) =>
      c.url.includes('page=1') ? json(200, { items: [], page: 1, size: 20, total: 20 })
        : new Promise<Response>((r) => setTimeout(() => r(json(200, {
          items: [review({ status: 'HIDDEN', moderated: true })], page: 0, size: 20, total: 20 })), 200)))
    expect(await screen.findByText('Quá đông, chờ cáp treo lâu')).toBeInTheDocument()
    obs.disconnect()
    expect(router.state.location.search).toBe('?filter=hidden')
    expect(sawEmpty).toBe(false)
  })

  it('trang vượt số trang (mục cuối vừa rời bộ lọc) → về trang cuối còn dữ liệu', async () => {
    const { router } = setup('/admin/reviews?filter=hidden&page=2', (c) =>
      c.url.includes('page=1') ? json(200, { items: [], page: 1, size: 20, total: 20 })
        : json(200, { items: [review({ status: 'HIDDEN', moderated: true })], page: 0, size: 20, total: 20 }))
    expect(await screen.findByText('Quá đông, chờ cáp treo lâu')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?filter=hidden')
    expect(screen.queryByText('Không có review nào đang ẩn.')).not.toBeInTheDocument()
  })
})

describe('Người dùng /admin/users', () => {
  it('khoá qua hộp thoại xác nhận, mở khoá trực tiếp; không tự khoá mình', async () => {
    let locked = false
    const { calls } = setup('/admin/users', (c) => {
      if (c.method === 'PATCH') {
        locked = (c.body as { locked: boolean }).locked
        return empty(204)
      }
      return page([user({ id: 1, email: 'admin@example.com', role: 'ADMIN', displayName: 'Admin' }), user({ locked })])
    })
    expect(await screen.findByRole('button', { name: 'Khoá admin@example.com' })).toBeDisabled()
    expect(screen.getByText('(bạn)')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Khoá binh@example.com' }))
    const dialog = await screen.findByRole('dialog', { name: 'Khoá tài khoản?' })
    expect(dialog).toHaveTextContent('binh@example.com sẽ không đăng nhập được nữa')
    // Huỷ không gọi API
    fireEvent.click(within(dialog).getByRole('button', { name: 'Huỷ' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(0)

    fireEvent.click(screen.getByRole('button', { name: 'Khoá binh@example.com' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Khoá tài khoản' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByText('Đã khoá')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Mở khoá binh@example.com' }))
    expect(await screen.findByRole('button', { name: 'Khoá binh@example.com' })).toBeInTheDocument()
    expect(calls.filter((c) => c.method === 'PATCH').map((c) => [c.url.replace(/^.*\/admin/, ''), c.body]))
      .toEqual([['/users/9', { locked: true }], ['/users/9', { locked: false }]])
  })

  it('đang gửi: nút của dòng aria-disabled chứ không disabled (disabled làm mất focus khi đóng hộp thoại)', async () => {
    let release: (r: Response) => void = () => {}
    const { calls } = setup('/admin/users', (c) =>
      c.method === 'PATCH' ? new Promise<Response>((r) => { release = r }) : page([user(), user({ id: 10, email: 'chi@example.com' })]))
    fireEvent.click(await screen.findByRole('button', { name: 'Khoá binh@example.com' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Khoá tài khoản' }))
    const other = screen.getByRole('button', { name: 'Khoá chi@example.com' })
    const row = screen.getByRole('button', { name: 'Khoá binh@example.com', hidden: true })
    await waitFor(() => expect(row).toHaveAttribute('aria-disabled', 'true'))
    expect(row).not.toBeDisabled()
    // Bấm nút khác khi đang gửi: không mở hộp thoại mới, không gọi thêm
    fireEvent.click(other)
    expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(1)
    release(empty(204))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('tìm kiếm khi PATCH đang chờ: nút vẫn khoá, không gửi song song', async () => {
    let release: (r: Response) => void = () => {}
    const { calls } = setup('/admin/users', (c) =>
      c.method === 'PATCH' ? new Promise<Response>((r) => { release = r })
        : page([user({ locked: true }), user({ id: 10, email: 'chi@example.com', locked: true })]))
    fireEvent.click(await screen.findByRole('button', { name: 'Mở khoá binh@example.com' }))
    fireEvent.change(screen.getByLabelText('Tìm theo email hoặc tên'), { target: { value: 'example' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tìm' }))
    await waitFor(() => expect(calls.filter((c) => c.method === 'GET' && c.url.includes('q=example'))).toHaveLength(1))
    const other = await screen.findByRole('button', { name: 'Mở khoá chi@example.com' })
    expect(other).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(other)
    expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(1)
    release(empty(204))
    await waitFor(() => expect(other).toHaveAttribute('aria-disabled', 'false'))
  })

  it('khoá lỗi → báo trong hộp thoại, hộp thoại vẫn mở', async () => {
    setup('/admin/users', (c) => (c.method === 'PATCH' ? json(500, { status: 500 }) : page([user()])))
    fireEvent.click(await screen.findByRole('button', { name: 'Khoá binh@example.com' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Khoá tài khoản' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Chưa thực hiện được')
  })

  it('tìm kiếm ghi q lên URL, ký tự điều khiển thành dấu cách', async () => {
    const { calls, router } = setup('/admin/users', () => page([user()]))
    const box = await screen.findByLabelText('Tìm theo email hoặc tên')
    fireEvent.change(box, { target: { value: 'bình' + String.fromCharCode(1) + 'a' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tìm' }))
    await waitFor(() => expect(router.state.location.search).toBe('?q=b%C3%ACnh+a'))
    await waitFor(() => expect(gets(calls, '/admin/users').at(-1)!.url).toContain('q=b%C3%ACnh+a&page=0'))
  })
})
