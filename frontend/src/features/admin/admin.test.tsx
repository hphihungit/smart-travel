import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, Navigate, Outlet, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi as vitest } from 'vitest'
import type { AdminPlace, AdminPlaceRow } from '@/features/admin/api'
import { AdminLayout } from '@/features/admin/components/AdminLayout'
import { AdminPlaceEditPage } from '@/features/admin/pages/AdminPlaceEditPage'
import { AdminPlacesPage } from '@/features/admin/pages/AdminPlacesPage'
import { AuthProvider } from '@/features/auth/AuthContext'
import { RequireRole } from '@/features/auth/guards'
import { tokenStore } from '@/shared/api/auth-token'

// Leaflet không chạy được trong jsdom: thay bản đồ bằng nút "bấm vào bản đồ".
vitest.mock('@/features/admin/components/CoordPicker', () => ({
  default: ({ onPick, lat, lng }: { onPick: (a: number, b: number) => void; lat: number | null; lng: number | null }) => (
    <button type="button" data-lat={lat ?? ''} data-lng={lng ?? ''} onClick={() => onPick(16.0712, 108.2245)}>bản đồ giả</button>
  ),
}))

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const ADMIN = { id: 1, email: 'admin@example.com', displayName: 'Admin', role: 'ADMIN' as const }

const row: AdminPlaceRow = {
  id: 7, slug: 'ba-na-hills', name: 'Bà Nà Hills', category: 'ATTRACTION', area: { slug: 'ba-na-hoa-vang', name: 'Bà Nà' },
  avgRating: 4.5, reviewCount: 12, status: 'PUBLISHED', updatedAt: '2026-11-20T00:00:00Z',
}
const place: AdminPlace = {
  id: 7, slug: 'ba-na-hills', name: 'Bà Nà Hills', category: 'ATTRACTION', areaSlug: 'ba-na-hoa-vang', address: 'Hoà Vang',
  lat: 15.995, lng: 107.996, description: 'Khu du lịch trên núi', avgVisitMinutes: 360, priceLevel: 4, imageUrl: null,
  imageCredit: null, indoor: false, images: [], highlights: [], tips: [], status: 'PUBLISHED', tagSlugs: ['thien-nhien'],
  prices: [{ type: 'TICKET_ADULT', label: 'Vé cáp treo', minVnd: 900000, maxVnd: 950000, surveyedAt: '2026-11-01' }],
  openingHours: [1, 2, 3, 4, 5, 6, 7].map((dow) => ({ dow, open: '07:30', close: '22:00' })),
  avgRating: 4.5, reviewCount: 12, updatedAt: '2026-11-20T00:00:00Z',
}
const areas = [{ slug: 'hai-chau', name: 'Hải Châu', zone: 'TRUNG_TAM', lat: 16, lng: 108 },
  { slug: 'ba-na-hoa-vang', name: 'Bà Nà', zone: 'BA_NA', lat: 16, lng: 108 }]
const tags = [{ slug: 'am-thuc', name: 'Ẩm thực' }, { slug: 'thien-nhien', name: 'Thiên nhiên' }]

interface Call { method: string; url: string; body: unknown }
type Handler = (c: Call) => Response | Promise<Response>

function setup(path: string, handler: Handler, role: 'ADMIN' | 'USER' = 'ADMIN') {
  const calls: Call[] = []
  vitest.stubGlobal('fetch', vitest.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const c = { method: init?.method ?? 'GET', url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined }
    if (url.endsWith('/auth/refresh')) return Promise.resolve(json(200, { accessToken: 't', user: { ...ADMIN, role } }))
    calls.push(c)
    if (url.endsWith('/api/v1/areas')) return Promise.resolve(json(200, areas))
    if (url.endsWith('/api/v1/tags')) return Promise.resolve(json(200, tags))
    return Promise.resolve(handler(c))
  }))
  const router = createMemoryRouter([{
    element: <AuthProvider><Outlet /></AuthProvider>,
    children: [{
      element: <RequireRole role="ADMIN" />,
      children: [{
        path: '/admin', element: <AdminLayout />,
        children: [
          { index: true, element: <Navigate to="/admin/places" replace /> },
          { path: 'places', element: <AdminPlacesPage /> },
          { path: 'places/new', element: <AdminPlaceEditPage /> },
          { path: 'places/:id', element: <AdminPlaceEditPage /> },
        ],
      }],
    }],
  }], { initialEntries: [path] })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  return { router, calls, client }
}

const page = (items: AdminPlaceRow[], total = items.length) => json(200, { items, page: 0, size: 20, total })

afterEach(() => {
  vitest.unstubAllGlobals()
  tokenStore.set(null)
})

describe('/admin/places', () => {
  it('USER → trang 403, không gọi API admin', async () => {
    const { calls } = setup('/admin/places', () => page([row]), 'USER')
    expect(await screen.findByRole('heading', { name: 'Bạn không có quyền truy cập trang này' })).toBeInTheDocument()
    expect(calls.filter((c) => c.url.includes('/admin/'))).toHaveLength(0)
  })

  it('/admin → /admin/places: bảng Tên|Loại|Khu vực|★|Trạng thái|Sửa; lọc trạng thái và tìm kiếm lên URL + API', async () => {
    const { router, calls } = setup('/admin', () => page([row], 41))
    const link = await screen.findByRole('link', { name: 'Sửa Bà Nà Hills' })
    expect(router.state.location.pathname).toBe('/admin/places')
    expect(link).toHaveAttribute('href', '/admin/places/7')
    const tr = link.closest('tr')!
    expect(within(tr).getByText('Tham quan')).toBeInTheDocument()
    expect(within(tr).getByText('Bà Nà')).toBeInTheDocument()
    expect(within(tr).getByText('4.5 (12)')).toBeInTheDocument()
    expect(within(tr).getByText('Đã đăng')).toBeInTheDocument()
    expect(screen.getByText('41 địa điểm')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Mục quản trị' })).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Trạng thái'), { target: { value: 'DRAFT' } })
    await waitFor(() => expect(router.state.location.search).toBe('?status=DRAFT'))
    fireEvent.change(screen.getByLabelText('Tìm theo tên hoặc slug'), { target: { value: ' bà\tnà ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tìm' }))
    await waitFor(() => expect(router.state.location.search).toBe('?q=b%C3%A0+n%C3%A0&status=DRAFT'))
    await waitFor(() => expect(calls.at(-1)!.url).toBe('/api/v1/admin/places?q=b%C3%A0+n%C3%A0&status=DRAFT&page=0'))
  }, 15_000)

  it('lỗi tải → "Thử lại"', async () => {
    let fail = true
    setup('/admin/places', () => (fail ? json(500, { status: 500 }) : page([row])))
    const retry = await screen.findByRole('button', { name: 'Thử lại' })
    fail = false
    fireEvent.click(retry)
    expect(await screen.findByRole('link', { name: 'Sửa Bà Nà Hills' })).toBeInTheDocument()
  })
})

describe('form địa điểm', () => {
  it('thêm mới: slug tự sinh từ tên, chọn toạ độ trên bản đồ, POST đúng dữ liệu rồi chuyển sang trang sửa', async () => {
    const saved = { ...place, id: 9, slug: 'quan-ca-phe-moi', name: 'Quán Cà Phê Mới', status: 'DRAFT' as const }
    const { router, calls } = setup('/admin/places/new', (c) =>
      c.method === 'POST' ? json(201, saved) : c.url.endsWith('/admin/places/9') ? json(200, saved) : json(404, { status: 404 }))
    fireEvent.change(await screen.findByLabelText('Tên địa điểm'), { target: { value: 'Quán Cà Phê Mới' } })
    expect(screen.getByLabelText('Slug (đường dẫn)')).toHaveValue('quan-ca-phe-moi')
    await screen.findByRole('option', { name: 'Hải Châu' })
    fireEvent.change(screen.getByLabelText('Loại hình'), { target: { value: 'CAFE' } })
    fireEvent.change(screen.getByLabelText('Khu vực'), { target: { value: 'hai-chau' } })
    fireEvent.click(await screen.findByRole('button', { name: 'bản đồ giả' }))
    expect(screen.getByLabelText('Vĩ độ (lat)')).toHaveValue('16.0712')
    expect(screen.getByLabelText('Kinh độ (lng)')).toHaveValue('108.2245')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ẩm thực' }))
    fireEvent.click(screen.getByRole('button', { name: '+ Thêm dòng giá' }))
    fireEvent.change(screen.getByLabelText('Loại giá'), { target: { value: 'MEAL_PER_PERSON' } })
    fireEvent.change(screen.getByLabelText('Nhãn'), { target: { value: 'Cà phê muối' } })
    fireEvent.change(screen.getByLabelText('Thấp nhất (đ)'), { target: { value: '25.000' } })
    fireEvent.change(screen.getByLabelText('Cao nhất (đ)'), { target: { value: '35000' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Chủ nhật mở cửa' }))
    fireEvent.change(screen.getByLabelText('Thứ Hai giờ đóng'), { target: { value: '23:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Áp giờ thứ Hai cho cả tuần' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/places/9'))
    const post = calls.find((c) => c.method === 'POST')!
    expect(post.url).toBe('/api/v1/admin/places')
    expect(post.body).toMatchObject({
      slug: 'quan-ca-phe-moi', name: 'Quán Cà Phê Mới', category: 'CAFE', areaSlug: 'hai-chau', lat: 16.0712, lng: 108.2245,
      status: 'DRAFT', tagSlugs: ['am-thuc'], avgVisitMinutes: 60, priceLevel: 1,
      prices: [{ type: 'MEAL_PER_PERSON', label: 'Cà phê muối', minVnd: 25000, maxVnd: 35000 }],
    })
    // "Áp giờ thứ Hai cho cả tuần" mở lại cả Chủ nhật
    expect((post.body as { openingHours: unknown[] }).openingHours).toEqual(
      [1, 2, 3, 4, 5, 6, 7].map((dow) => ({ dow, open: '07:00', close: '23:00' })))
    expect(await screen.findByText('Đã lưu. Dữ liệu cho trợ lý AI đang được cập nhật trong nền.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Sửa địa điểm' })).toBeInTheDocument()
    // state "đã lưu" bị xoá khỏi lịch sử: F5 không hiện lại thông báo
    await waitFor(() => expect(router.state.location.state).toBeNull())
    expect(screen.getByText('Đã lưu. Dữ liệu cho trợ lý AI đang được cập nhật trong nền.')).toBeInTheDocument()
  }, 20_000) // nhiều thao tác + tải lười bản đồ: chạy cả bộ song song từng quá 5 s

  it('lỗi 400: hiện lỗi cạnh từng ô (kể cả dòng giá, giờ), đánh dấu aria-invalid, focus ô lỗi đầu tiên', async () => {
    setup('/admin/places/7', (c) => c.method === 'PUT'
      ? json(400, { status: 400, code: 'VALIDATION_ERROR', errors: [
        { field: 'openingHours[2].close', message: 'Giờ đóng phải khác giờ mở' },
        { field: 'prices[0].maxVnd', message: 'Giá cao nhất phải ≥ giá thấp nhất' },
        { field: 'slug', message: 'Slug đã được dùng cho địa điểm khác' },
        { field: 'lng', message: 'Toạ độ phải nằm trong khung Đà Nẵng' },
      ] })
      : json(200, place))
    fireEvent.click(await screen.findByRole('button', { name: 'Lưu' }))
    const slug = screen.getByLabelText('Slug (đường dẫn)')
    await waitFor(() => expect(slug).toHaveFocus())
    expect(screen.getByRole('alert')).toHaveTextContent('Có 4 lỗi')
    expect(slug).toHaveAttribute('aria-invalid', 'true')
    expect(slug).toHaveAccessibleDescription(expect.stringContaining('Slug đã được dùng cho địa điểm khác'))
    expect(screen.getByLabelText('Kinh độ (lng)')).toHaveAccessibleDescription('Toạ độ phải nằm trong khung Đà Nẵng')
    expect(screen.getByLabelText('Cao nhất (đ)')).toHaveAccessibleDescription('Giá cao nhất phải ≥ giá thấp nhất')
    expect(screen.getByLabelText('Thứ Tư giờ đóng')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Thứ Tư giờ đóng')).toHaveAccessibleDescription('Giờ đóng phải khác giờ mở')
    expect(screen.getByLabelText('Thứ Ba giờ đóng')).not.toHaveAttribute('aria-invalid')
  })

  it('sửa: nạp dữ liệu, đổi trạng thái → PUT; slug không tự đổi theo tên', async () => {
    const { calls } = setup('/admin/places/7', (c) => c.method === 'PUT'
      ? json(200, { ...place, ...(c.body as object), updatedAt: '2026-11-21T00:00:00Z' }) : json(200, place))
    const name = await screen.findByLabelText('Tên địa điểm')
    expect(name).toHaveValue('Bà Nà Hills')
    expect(screen.getByLabelText('Thấp nhất (đ)')).toHaveValue('900000')
    expect(screen.getByRole('link', { name: 'Xem trang công khai' })).toHaveAttribute('href', '/places/ba-na-hills')
    fireEvent.change(name, { target: { value: 'Sun World Bà Nà Hills' } })
    expect(screen.getByLabelText('Slug (đường dẫn)')).toHaveValue('ba-na-hills')
    fireEvent.change(screen.getByLabelText('Trạng thái'), { target: { value: 'DRAFT' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    expect(await screen.findByText('Đã lưu. Dữ liệu cho trợ lý AI đang được cập nhật trong nền.')).toBeInTheDocument()
    const put = calls.find((c) => c.method === 'PUT')!
    expect(put.url).toBe('/api/v1/admin/places/7')
    expect(put.body).toMatchObject({ name: 'Sun World Bà Nà Hills', slug: 'ba-na-hills', status: 'DRAFT' })
    // đã về Nháp: không còn link trang công khai
    expect(screen.queryByRole('link', { name: 'Xem trang công khai' })).toBeNull()
  })

  it('lưu xong không tải lại chi tiết; lần tải lại nền lỗi (503/404) không thay form đang sửa bằng thông báo lỗi', async () => {
    let getFails: number | null = null
    const { calls, client } = setup('/admin/places/7', (c) => {
      if (c.method === 'PUT') return json(200, { ...place, ...(c.body as object) })
      return getFails ? json(getFails, { status: getFails }) : json(200, place)
    })
    fireEvent.change(await screen.findByLabelText('Tên địa điểm'), { target: { value: 'Bà Nà Hills mới' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    expect(await screen.findByText('Đã lưu. Dữ liệu cho trợ lý AI đang được cập nhật trong nền.')).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 50))
    expect(calls.filter((c) => c.method === 'GET' && c.url.endsWith('/admin/places/7'))).toHaveLength(1)

    fireEvent.change(screen.getByLabelText('Địa chỉ'), { target: { value: 'đang gõ dở' } })
    for (const status of [503, 404]) {
      getFails = status
      await act(async () => { await client.refetchQueries({ queryKey: ['admin', 'place', 7] }) })
      expect(client.getQueryState(['admin', 'place', 7])?.status).toBe('error')
      expect(screen.getByLabelText('Địa chỉ')).toHaveValue('đang gõ dở')
      expect(screen.queryByText('Chưa tải được địa điểm.')).toBeNull()
      expect(screen.queryByText('Không tìm thấy địa điểm.')).toBeNull()
    }
  })

  it('gõ thêm trong lúc đang lưu: phần vừa gõ không bị bản đã lưu đè', async () => {
    let finish: (r: Response) => void = () => {}
    setup('/admin/places/7', (c) => (c.method === 'PUT'
      ? new Promise<Response>((res) => { finish = res })
      : json(200, place)))
    const name = await screen.findByLabelText('Tên địa điểm')
    fireEvent.change(name, { target: { value: 'Tên lúc bấm lưu' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    await screen.findByRole('button', { name: 'Đang lưu…' })
    fireEvent.change(name, { target: { value: 'Tên gõ thêm khi đang lưu' } })
    finish(json(200, { ...place, name: 'Tên lúc bấm lưu' }))
    expect(await screen.findByText('Đã lưu. Dữ liệu cho trợ lý AI đang được cập nhật trong nền.')).toBeInTheDocument()
    expect(name).toHaveValue('Tên gõ thêm khi đang lưu')
  })

  it('tạo mới: gõ thêm trong lúc đang lưu thì sang trang sửa vẫn giữ phần vừa gõ', async () => {
    let finish: (r: Response) => void = () => {}
    const saved = { ...place, id: 9, slug: 'quan-moi', name: 'Quán Mới', address: null, status: 'DRAFT' as const }
    const { router } = setup('/admin/places/new', (c) =>
      c.method === 'POST' ? new Promise<Response>((res) => { finish = res })
        : c.url.endsWith('/admin/places/9') ? json(200, saved) : json(404, { status: 404 }))
    fireEvent.change(await screen.findByLabelText('Tên địa điểm'), { target: { value: 'Quán Mới' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    await screen.findByRole('button', { name: 'Đang lưu…' })
    fireEvent.change(screen.getByLabelText('Địa chỉ'), { target: { value: 'gõ lúc đang lưu' } })
    finish(json(201, saved))
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/places/9'))
    expect(await screen.findByText('Đã lưu. Dữ liệu cho trợ lý AI đang được cập nhật trong nền.')).toBeInTheDocument()
    expect(screen.getByLabelText('Địa chỉ')).toHaveValue('gõ lúc đang lưu')
    expect(screen.getByLabelText('Tên địa điểm')).toHaveValue('Quán Mới')
    // không gõ thêm thì form lấy đúng bản đã lưu (ca "thêm mới" ở trên); state đã được xoá khỏi lịch sử
    await waitFor(() => expect(router.state.location.state).toBeNull())
  })

  it('rời trang tạo khi POST còn chờ: lưu xong không kéo người dùng sang trang địa điểm mới, danh sách vẫn có nó', async () => {
    let finish: (r: Response) => void = () => {}
    const created = { ...place, id: 9, slug: 'quan-moi', name: 'Quán Mới', status: 'DRAFT' as const }
    let listCalls = 0
    const { router } = setup('/admin/places/new', (c) => {
      if (c.method === 'POST') return new Promise<Response>((res) => { finish = res })
      if (c.url.includes('/admin/places?')) {
        listCalls += 1
        return page(listCalls === 1 ? [row] : [{ ...row, id: 9, slug: 'quan-moi', name: 'Quán Mới' }, row])
      }
      return json(200, place)
    })
    fireEvent.change(await screen.findByLabelText('Tên địa điểm'), { target: { value: 'Quán Mới' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    await screen.findByRole('button', { name: 'Đang lưu…' })
    fireEvent.click(screen.getByRole('link', { name: '← Danh sách địa điểm' }))
    await screen.findByRole('link', { name: 'Sửa Bà Nà Hills' })
    finish(json(201, created))
    // danh sách được tải lại và có địa điểm mới, người dùng vẫn ở danh sách
    expect(await screen.findByRole('link', { name: 'Sửa Quán Mới' })).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 50))
    expect(router.state.location.pathname).toBe('/admin/places')
  })

  it('rời trang khi DELETE còn chờ: xoá xong không kéo người dùng về danh sách', async () => {
    let finish: (r: Response) => void = () => {}
    const other = { ...place, id: 8, slug: 'cau-rong', name: 'Cầu Rồng' }
    const { router } = setup('/admin/places/7', (c) => {
      if (c.method === 'DELETE') return new Promise<Response>((res) => { finish = res })
      return json(200, c.url.endsWith('/admin/places/8') ? other : place)
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Xoá địa điểm' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xoá vĩnh viễn' }))
    await act(async () => { await router.navigate('/admin/places/8') })
    expect(await screen.findByDisplayValue('Cầu Rồng')).toBeInTheDocument()
    finish(new Response(null, { status: 204 }))
    await new Promise((r) => setTimeout(r, 50))
    expect(router.state.location.pathname).toBe('/admin/places/8')
    expect(screen.getByLabelText('Tên địa điểm')).toHaveValue('Cầu Rồng')
  })

  it('rời trang sửa lúc PUT còn chờ rồi quay lại: chờ lưu xong mới hiện form, form có bản mới, lần lưu sau không ghi đè', async () => {
    let finish: (r: Response) => void = () => {}
    const puts: unknown[] = []
    const { router } = setup('/admin/places/7', (c) => {
      if (c.method === 'PUT') {
        puts.push(c.body)
        return puts.length === 1
          ? new Promise<Response>((res) => { finish = res })
          : json(200, { ...place, ...(c.body as object) })
      }
      if (c.url.includes('/admin/places?')) return page([row])
      return json(200, place) // GET chi tiết luôn trả bản cũ (lúc PUT còn chờ)
    })
    fireEvent.change(await screen.findByLabelText('Tên địa điểm'), { target: { value: 'Tên mới' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    await screen.findByRole('button', { name: 'Đang lưu…' })
    await act(async () => { await router.navigate('/admin/places') })
    await screen.findByRole('link', { name: 'Sửa Bà Nà Hills' })
    await act(async () => { await router.navigate('/admin/places/7') })
    // đang có lần lưu của địa điểm này: chưa hiện form (form từ cache cũ sẽ ghi đè thay đổi)
    expect(screen.getByText('Đang tải…')).toBeInTheDocument()
    expect(screen.queryByLabelText('Tên địa điểm')).toBeNull()
    finish(json(200, { ...place, name: 'Tên mới', updatedAt: '2026-11-21T00:00:00Z' }))
    const name = await screen.findByLabelText('Tên địa điểm')
    expect(name).toHaveValue('Tên mới')
    fireEvent.change(screen.getByLabelText('Địa chỉ'), { target: { value: 'Địa chỉ mới' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1]).toMatchObject({ name: 'Tên mới', address: 'Địa chỉ mới' })
  })

  it('PUT còn chờ → sang địa điểm khác → Back: vẫn chờ lưu xong mới hiện form (bản mới)', async () => {
    let finish: (r: Response) => void = () => {}
    const other = { ...place, id: 8, slug: 'cau-rong', name: 'Cầu Rồng' }
    const puts: unknown[] = []
    const { router } = setup('/admin/places/7', (c) => {
      if (c.method === 'PUT') {
        puts.push(c.body)
        return puts.length === 1 ? new Promise<Response>((res) => { finish = res }) : json(200, { ...place, ...(c.body as object) })
      }
      return json(200, c.url.endsWith('/admin/places/8') ? other : place)
    })
    fireEvent.change(await screen.findByLabelText('Tên địa điểm'), { target: { value: 'Tên mới' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    await screen.findByRole('button', { name: 'Đang lưu…' })
    await act(async () => { await router.navigate('/admin/places/8') })
    expect(await screen.findByDisplayValue('Cầu Rồng')).toBeInTheDocument()
    await act(async () => { await router.navigate(-1) })
    expect(router.state.location.pathname).toBe('/admin/places/7')
    expect(screen.getByText('Đang tải…')).toBeInTheDocument()
    finish(json(200, { ...place, name: 'Tên mới' }))
    expect(await screen.findByDisplayValue('Tên mới')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Địa chỉ'), { target: { value: 'Địa chỉ mới' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1]).toMatchObject({ name: 'Tên mới', address: 'Địa chỉ mới' })
  })

  it('đang chờ lần lưu trước mà lần đó lỗi: hiện form bản cũ kèm thông báo lần lưu trước chưa thành công', async () => {
    let finish: (r: Response) => void = () => {}
    const { router } = setup('/admin/places/7', (c) => {
      if (c.method === 'PUT') return new Promise<Response>((res) => { finish = res })
      if (c.url.includes('/admin/places?')) return page([row])
      return json(200, place)
    })
    fireEvent.change(await screen.findByLabelText('Tên địa điểm'), { target: { value: 'Tên mới' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    await screen.findByRole('button', { name: 'Đang lưu…' })
    await act(async () => { await router.navigate('/admin/places') })
    await act(async () => { await router.navigate('/admin/places/7') })
    expect(screen.getByText('Đang tải…')).toBeInTheDocument()
    finish(json(500, { status: 500, code: 'INTERNAL_ERROR' }))
    expect(await screen.findByDisplayValue('Bà Nà Hills')).toBeInTheDocument()
    expect(await screen.findByText('Lần lưu trước chưa thành công nên dữ liệu dưới đây chưa có thay đổi đó. Vui lòng sửa lại rồi lưu.'))
      .toBeInTheDocument()
  })

  it('lần lưu lỗi SAU KHI đã rời trang: mở lại thì báo một lần, mở lại lần nữa không báo lặp', async () => {
    let finish: (r: Response) => void = () => {}
    const { router } = setup('/admin/places/7', (c) => {
      if (c.method === 'PUT') return new Promise<Response>((res) => { finish = res })
      if (c.url.includes('/admin/places?')) return page([row])
      return json(200, place)
    })
    const msg = 'Lần lưu trước chưa thành công nên dữ liệu dưới đây chưa có thay đổi đó. Vui lòng sửa lại rồi lưu.'
    fireEvent.change(await screen.findByLabelText('Tên địa điểm'), { target: { value: 'Tên mới' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    await screen.findByRole('button', { name: 'Đang lưu…' })
    await act(async () => { await router.navigate('/admin/places') })
    await act(async () => { finish(json(500, { status: 500 })); await new Promise((r) => setTimeout(r, 50)) })
    await act(async () => { await router.navigate('/admin/places/7') })
    expect(await screen.findByDisplayValue('Bà Nà Hills')).toBeInTheDocument()
    expect(await screen.findByText(msg)).toBeInTheDocument()
    await act(async () => { await router.navigate('/admin/places') })
    await act(async () => { await router.navigate('/admin/places/7') })
    expect(await screen.findByDisplayValue('Bà Nà Hills')).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByText(msg)).toBeNull()
  })

  it('lỗi lưu đã báo ngay trên form đang mở: rời trang rồi quay lại không báo lại "lần lưu trước"', async () => {
    const { router } = setup('/admin/places/7', (c) => {
      if (c.method === 'PUT') return json(500, { status: 500 })
      if (c.url.includes('/admin/places?')) return page([row])
      return json(200, place)
    })
    fireEvent.change(await screen.findByLabelText('Tên địa điểm'), { target: { value: 'Tên mới' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    expect(await screen.findByText('Chưa lưu được. Vui lòng thử lại.')).toBeInTheDocument()
    await act(async () => { await router.navigate('/admin/places') })
    await act(async () => { await router.navigate('/admin/places/7') })
    expect(await screen.findByDisplayValue('Bà Nà Hills')).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByText(/Lần lưu trước chưa thành công/)).toBeNull()
  })

  it('mở lại lúc PUT còn chờ, GET chi tiết (bản cũ) về sau PUT: không đè bản vừa lưu', async () => {
    let finishPut: (r: Response) => void = () => {}
    let finishGet: (r: Response) => void = () => {}
    let gets = 0
    const { router, client } = setup('/admin/places/7', (c) => {
      if (c.method === 'PUT') return new Promise<Response>((res) => { finishPut = res })
      if (c.url.includes('/admin/places?')) return page([row])
      gets += 1
      return gets === 1 ? json(200, place) : new Promise<Response>((res) => { finishGet = res })
    })
    fireEvent.change(await screen.findByLabelText('Tên địa điểm'), { target: { value: 'Tên mới' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    await screen.findByRole('button', { name: 'Đang lưu…' })
    await act(async () => { await router.navigate('/admin/places') })
    await act(async () => { await router.navigate('/admin/places/7') })
    await waitFor(() => expect(gets).toBe(2)) // lần tải lại khi mở trang đang treo
    finishPut(json(200, { ...place, name: 'Tên mới' }))
    expect(await screen.findByDisplayValue('Tên mới')).toBeInTheDocument()
    await act(async () => { finishGet(json(200, place)); await new Promise((r) => setTimeout(r, 50)) })
    expect(screen.getByLabelText('Tên địa điểm')).toHaveValue('Tên mới')
    // cache cũng giữ bản vừa lưu (lần mở trang sau dựng form từ cache)
    expect(client.getQueryData<{ name: string }>(['admin', 'place', 7])?.name).toBe('Tên mới')
  })

  it('xoá: hỏi xác nhận, DELETE rồi về danh sách', async () => {
    const { router, calls } = setup('/admin/places/7', (c) =>
      c.method === 'DELETE' ? new Response(null, { status: 204 }) : c.url.includes('/admin/places?') ? page([]) : json(200, place))
    fireEvent.click(await screen.findByRole('button', { name: 'Xoá địa điểm' }))
    const dialog = screen.getByRole('dialog', { name: 'Xoá địa điểm?' })
    expect(dialog).toHaveTextContent('“Bà Nà Hills” sẽ bị xoá vĩnh viễn')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Huỷ' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: 'Xoá địa điểm' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xoá vĩnh viễn' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/places'))
    expect(calls.find((c) => c.method === 'DELETE')!.url).toBe('/api/v1/admin/places/7')
  })

  it('xoá xong quay về bảng: dòng vừa xoá biến mất ngay, kể cả khi tải lại danh sách còn chậm', async () => {
    const other = { ...row, id: 8, slug: 'cau-rong', name: 'Cầu Rồng' }
    let listCalls = 0
    const { router } = setup('/admin/places', (c) => {
      if (c.method === 'DELETE') return new Response(null, { status: 204 })
      if (c.url.includes('/admin/places?')) {
        listCalls += 1
        // lần đầu trả ngay; các lần tải lại sau khi xoá thì treo
        return listCalls === 1 ? page([row, other]) : new Promise<Response>(() => {})
      }
      return json(200, place)
    })
    fireEvent.click(await screen.findByRole('link', { name: 'Sửa Bà Nà Hills' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Xoá địa điểm' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xoá vĩnh viễn' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/places'))
    expect(await screen.findByRole('link', { name: 'Sửa Cầu Rồng' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Sửa Bà Nà Hills' })).toBeNull()
    expect(screen.getByText('1 địa điểm')).toBeInTheDocument()
  }, 15_000)

  it('id sai hoặc 404 → "Không tìm thấy địa điểm"', async () => {
    const { calls } = setup('/admin/places/abc', () => json(200, place))
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tìm thấy địa điểm.')
    expect(calls.filter((c) => c.url.includes('/admin/'))).toHaveLength(0)
  })

  it('404 từ API → "Không tìm thấy địa điểm"', async () => {
    setup('/admin/places/99', () => json(404, { status: 404, code: 'NOT_FOUND' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tìm thấy địa điểm.')
  })
})
