import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi as vitest } from 'vitest'
import { addDays, DRAFT_KEY, emptyDraft, isoDate, saveDraft } from '@/features/planner/draft'
import { AiPlannerPage } from '@/features/planner/pages/AiPlannerPage'
import { PlannerChoosePage } from '@/features/planner/pages/PlannerChoosePage'
import type { TripPlan } from '@/shared/api/types'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const TODAY = isoDate(new Date())
const START = addDays(TODAY, 7)
const END = addDays(TODAY, 9)

const tags = [{ slug: 'bien', name: 'Biển' }, { slug: 'van-hoa', name: 'Văn hoá' }]
const place = (id: number, slug: string, name: string, category = 'ATTRACTION') => ({
  id, slug, name, category, area: { slug: 'hai-chau', name: 'Hải Châu' }, imageUrl: null, avgRating: 4.5, reviewCount: 1,
  priceFrom: null, tags: [], avgVisitMinutes: 60, indoor: false, favorite: null, wishlisted: null,
})

const item = (over: Partial<TripPlan['days'][number]['items'][number]>) => ({
  type: 'VISIT' as const, slot: 'MORNING' as const, place: null, start: '08:30', end: '10:00', startLocked: false,
  durationMinutes: 90, travelMinutes: 15, estCostVnd: 0, costPerPerson: false, ...over,
})
const plan: TripPlan = {
  request: { adults: 2, children: 1 } as TripPlan['request'],
  hotel: { ...place(9, 'novotel', 'Novotel', 'HOTEL'), category: 'HOTEL' } as TripPlan['hotel'],
  budgetVnd: 5_000_000, unscheduled: [],
  warnings: [{ code: 'OVER_BUDGET', params: { grandVnd: 5_200_000, budgetVnd: 5_000_000 } }],
  totals: { lodging: 2_000_000, meals: 1_500_000, tickets: 1_000_000, transport: 700_000, other: 0, grand: 5_200_000 },
  days: [
    { dayIndex: 1, date: START, zone: 'TRUNG_TAM', title: 'Trung tâm Đà Nẵng', items: [
      item({ place: { ...place(7, 'cau-rong', 'Cầu Rồng'), category: 'ATTRACTION' } as never, estCostVnd: 0 }),
      item({ type: 'MEAL', slot: 'AFTERNOON', start: '12:00', end: '13:00', estCostVnd: 300_000 }),
    ] },
    { dayIndex: 2, date: END, zone: 'BA_NA', title: 'Bà Nà Hills', items: [] },
  ],
}

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>

function setup(path: string, generate: Handler = () => json(200, plan)) {
  const calls: { url: string; init?: RequestInit }[] = []
  vitest.stubGlobal('fetch', vitest.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    calls.push({ url, init })
    if (url.endsWith('/tags')) return Promise.resolve(json(200, tags))
    if (url.endsWith('/itineraries/generate')) return Promise.resolve(generate(url, init))
    if (url.includes('/places/cau-rong')) return Promise.resolve(json(200, place(7, 'cau-rong', 'Cầu Rồng')))
    if (url.includes('/places/novotel')) return Promise.resolve(json(200, place(9, 'novotel', 'Novotel', 'HOTEL')))
    return Promise.resolve(json(404, {}))
  }))
  const router = createMemoryRouter([
    { path: '/planner', element: <PlannerChoosePage /> },
    { path: '/planner/ai', element: <AiPlannerPage /> },
  ], { initialEntries: [path] })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  return { calls, router }
}

const next = () => fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
const stored = () => JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null')

async function fillToStep4() {
  fireEvent.change(screen.getByLabelText('Ngày đi'), { target: { value: START } })
  fireEvent.change(screen.getByLabelText('Ngày về'), { target: { value: END } })
  next()
  fireEvent.change(await screen.findByLabelText('Tổng ngân sách (VND)'), { target: { value: '5.000.000' } })
  next()
  fireEvent.click(await screen.findByRole('button', { name: 'Biển' }))
  next()
  await screen.findByRole('heading', { name: 'Di chuyển & ghi chú' })
}

afterEach(() => {
  localStorage.clear()
  vitest.unstubAllGlobals()
})

describe('/planner (chọn cách lập)', () => {
  it('hai thẻ dẫn tới tự lập và AI; tham số điền sẵn chuyển sang form AI; chưa có nháp thì không có thanh nháp', () => {
    setup('/planner?days=3&places=cau-rong')
    expect(screen.getByRole('link', { name: /Tự lập/ })).toHaveAttribute('href', '/planner/manual')
    expect(screen.getByRole('link', { name: /Nhờ AI lập/ })).toHaveAttribute('href', '/planner/ai?days=3&places=cau-rong')
    expect(screen.queryByRole('link', { name: 'Tiếp tục chỉnh sửa' })).toBeNull()
  })

  it('có nháp → thanh "Tiếp tục chỉnh sửa" với số ngày, số người', () => {
    saveDraft({ ...emptyDraft(), startDate: START, endDate: END, children: 1, step: 2 })
    setup('/planner')
    const bar = screen.getByRole('region', { name: 'Tiếp tục chỉnh sửa' })
    expect(within(bar).getByText('Có lịch trình đang làm dở: Đà Nẵng 3N2Đ')).toBeInTheDocument()
    expect(within(bar).getByText(/3 ngày · 2 người lớn · 1 trẻ em/)).toBeInTheDocument()
    expect(within(bar).getByRole('link', { name: 'Tiếp tục chỉnh sửa' })).toHaveAttribute('href', '/planner/ai')
  })
})

describe('/planner/ai (form 4 bước)', () => {
  it('chặn sang bước sau khi thiếu ngày, báo lỗi tại ô và focus ô đầu tiên', async () => {
    setup('/planner/ai')
    next()
    expect(await screen.findByText('Chọn ngày đi')).toBeInTheDocument()
    expect(screen.getByLabelText('Ngày đi')).toHaveAttribute('aria-invalid', 'true')
    await waitFor(() => expect(screen.getByLabelText('Ngày đi')).toHaveFocus())
    expect(screen.getByRole('heading', { name: 'Khi nào bạn đi, đi cùng ai?' })).toBeInTheDocument()
  })

  it('đi hết 4 bước, gửi đúng TripRequest, hiện màn "đang tạo" rồi kết quả', async () => {
    let release: (r: Response) => void = () => {}
    const { calls } = setup('/planner/ai', () => new Promise<Response>((r) => { release = r }))
    expect(screen.getByText('Chọn ngày đi và ngày về (tối đa 5 ngày).')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tăng trẻ em' }))
    fireEvent.change(screen.getByLabelText(/Xuất phát từ/), { target: { value: 'Hà Nội' } })
    await fillToStep4()
    fireEvent.click(screen.getByRole('radio', { name: 'Ô tô Grab' }))
    fireEvent.change(screen.getByLabelText(/Ghi chú thêm/), { target: { value: 'có trẻ nhỏ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tạo lịch trình' }))

    expect(await screen.findByRole('status')).toHaveTextContent('AI đang lên lịch trình…')
    const req = calls.find((c) => c.url.endsWith('/itineraries/generate'))!
    expect(req.init?.method).toBe('POST')
    expect(JSON.parse(String(req.init?.body))).toEqual({
      mode: 'AI', startDate: START, days: 3, adults: 2, children: 1, origin: 'Hà Nội', budgetVnd: 5_000_000,
      spendLevel: 'STANDARD', interests: ['bien'], pace: 'NORMAL', transport: 'CAR', lodging: { mode: 'AUTO' },
      mustInclude: [], exclude: [], notes: 'có trẻ nhỏ',
    })

    await act(async () => release(json(200, plan)))
    const heading = await screen.findByRole('heading', { name: 'Lịch trình đã sẵn sàng' })
    await waitFor(() => expect(heading).toHaveFocus())
    expect(screen.getByText('2 ngày · 3 người · Novotel')).toBeInTheDocument()
    // Vượt ngân sách: nhãn + thanh đỏ + câu cảnh báo (PRD US4.1)
    expect(screen.getByText(/Vượt ngân sách · Ngân sách 5\.000\.000đ/)).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Mức dùng ngân sách' })).toHaveAttribute('aria-valuenow', '100')
    expect(screen.getByText('Tổng chi phí 5.200.000đ vượt ngân sách 5.000.000đ.')).toBeInTheDocument()
    // Cơ cấu chi phí: lưu trú / ăn / vé / di chuyển; "Khác" = 0 thì ẩn
    for (const [label, vnd] of [['Lưu trú', '2.000.000đ'], ['Ăn uống', '1.500.000đ'], ['Vé tham quan', '1.000.000đ'], ['Di chuyển', '700.000đ']]) {
      expect(screen.getByText(label).nextElementSibling).toHaveTextContent(vnd)
    }
    expect(screen.queryByText('Khác')).toBeNull()
    // Ngày 1: điểm + bữa không có quán
    expect(screen.getByText('Cầu Rồng')).toBeInTheDocument()
    expect(screen.getByText('Bữa ăn (tự chọn quán gần đó)')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Ngày 2' }))
    expect(screen.getByRole('heading', { name: 'Ngày 2 · Bà Nà Hills' })).toBeInTheDocument()
    expect(screen.getByText('Chưa có hoạt động nào cho ngày này.')).toBeInTheDocument()

    // Sửa thông tin → về form, nháp còn nguyên ở bước 4
    fireEvent.click(screen.getByRole('button', { name: 'Sửa thông tin' }))
    expect(screen.getByRole('heading', { name: 'Di chuyển & ghi chú' })).toBeInTheDocument()
  })

  it('"Tạo lại" ở màn kết quả mà lỗi → quay về form và báo lỗi', async () => {
    let n = 0
    setup('/planner/ai', () => (++n === 1 ? json(200, plan) : json(500, { status: 500 })))
    await fillToStep4()
    fireEvent.click(screen.getByRole('button', { name: 'Tạo lịch trình' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo lại' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa tạo được lịch trình. Vui lòng thử lại.')
  })

  it('422 BUDGET_TOO_LOW → quay về bước ngân sách, báo mức tối thiểu và cho dùng ngay', async () => {
    setup('/planner/ai', () => json(422, { status: 422, code: 'BUDGET_TOO_LOW', minBudgetVnd: 7_500_000 }))
    await fillToStep4()
    fireEvent.click(screen.getByRole('button', { name: 'Tạo lịch trình' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Ngân sách tối thiểu khoảng 7.500.000đ cho chuyến đi này.')
    expect(screen.getByRole('heading', { name: 'Ngân sách của bạn' })).toBeInTheDocument()
    // Sửa ô ngân sách: gợi ý vẫn còn khi chưa đủ (mức tối thiểu không phụ thuộc ngân sách)
    const input = screen.getByLabelText('Tổng ngân sách (VND)')
    fireEvent.change(input, { target: { value: '50000001' } })
    fireEvent.change(input, { target: { value: '6000000' } })
    expect(screen.getByRole('alert')).toHaveTextContent('7.500.000đ')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Dùng 7.500.000đ' }))
    expect(input).toHaveValue('7500000')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(input).toHaveFocus() // nút "Dùng" biến mất cùng khung gợi ý → focus về ô ngân sách
  })

  it('422 rồi đổi mức chi tiêu hoặc số ngày → bỏ mức tối thiểu cũ', async () => {
    setup('/planner/ai', () => json(422, { status: 422, code: 'BUDGET_TOO_LOW', minBudgetVnd: 7_500_000 }))
    await fillToStep4()
    fireEvent.click(screen.getByRole('button', { name: 'Tạo lịch trình' }))
    await screen.findByRole('alert')
    fireEvent.click(screen.getByRole('radio', { name: /Tiết kiệm/ }))
    expect(screen.queryByRole('alert')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    next()
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo lịch trình' }))
    await screen.findByRole('alert')
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }))
    fireEvent.change(await screen.findByLabelText('Ngày về'), { target: { value: addDays(START, 1) } })
    next()
    await screen.findByRole('heading', { name: 'Ngân sách của bạn' })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('400 có errors[] → về đúng bước của trường lỗi và hiện thông báo của BE', async () => {
    setup('/planner/ai', () => json(400, {
      status: 400, code: 'VALIDATION_ERROR', errors: [{ field: 'interests', message: 'Chọn từ 1 đến 5 sở thích' }],
    }))
    await fillToStep4()
    fireEvent.click(screen.getByRole('button', { name: 'Tạo lịch trình' }))

    expect(await screen.findByText('Chọn từ 1 đến 5 sở thích')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Bạn thích gì?' })).toBeInTheDocument()
  })

  it.each([
    [() => json(429, { status: 429, code: 'RATE_LIMITED' }), 'Bạn tạo lịch trình quá nhiều lần. Vui lòng thử lại sau.'],
    [() => json(500, { status: 500, code: 'INTERNAL_ERROR' }), 'Chưa tạo được lịch trình. Vui lòng thử lại.'],
    [() => { throw new TypeError('Failed to fetch') }, 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'],
  ])('lỗi khác → ở lại bước 4 và báo lỗi (%#)', async (handler, message) => {
    setup('/planner/ai', handler)
    await fillToStep4()
    fireEvent.click(screen.getByRole('button', { name: 'Tạo lịch trình' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('heading', { name: 'Di chuyển & ghi chú' })).toBeInTheDocument()
  })

  it('tự lưu nháp và mở lại đúng bước, đúng dữ liệu', async () => {
    setup('/planner/ai')
    fireEvent.change(screen.getByLabelText('Ngày đi'), { target: { value: START } })
    expect(screen.getByLabelText('Ngày về')).toHaveValue(addDays(START, 2))
    next()
    await screen.findByLabelText('Tổng ngân sách (VND)')
    fireEvent.click(screen.getByRole('button', { name: '8.000.000đ' }))
    expect(stored()).toMatchObject({ step: 2, startDate: START, budgetVnd: 8_000_000 })

    // Mở lại trang (vd tải lại): đọc nháp
    document.body.innerHTML = ''
    setup('/planner/ai')
    expect(await screen.findByLabelText('Tổng ngân sách (VND)')).toHaveValue('8000000')
    expect(screen.getByRole('button', { name: '8.000.000đ' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('?days&places điền sẵn ngày + địa điểm bắt buộc (bỏ khách sạn), rồi xoá tham số khỏi URL', async () => {
    const { router } = setup('/planner/ai?days=2&places=cau-rong,novotel')
    expect(screen.getByLabelText('Ngày đi')).toHaveValue(addDays(TODAY, 1))
    expect(screen.getByLabelText('Ngày về')).toHaveValue(addDays(TODAY, 2))
    await waitFor(() => expect(router.state.location.search).toBe(''))
    await waitFor(() => expect(stored()?.mustInclude).toEqual([{ id: 7, slug: 'cau-rong', name: 'Cầu Rồng' }]))
  })

  it('chọn tối đa 5 sở thích: các chip còn lại bị khoá', async () => {
    saveDraft({ ...emptyDraft(), step: 3, interests: ['a', 'b', 'c', 'd', 'e'] })
    setup('/planner/ai')
    expect(await screen.findByRole('button', { name: 'Biển' })).toBeDisabled()
  })
})
