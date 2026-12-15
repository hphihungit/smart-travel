import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { invalidateAfterReviewModeration, setReviewHidden, useAdminReviews } from '@/features/admin/api'
import { Pagination } from '@/features/places/components/Pagination'
import { vi } from '@/shared/i18n/vi'

const t = vi.admin.reviews
const FILTERS = ['reported', 'hidden', 'all'] as const
type Filter = (typeof FILTERS)[number]
/** hide/keep → POST hide; unhide/dismiss → POST unhide (gọi lên review đang hiện = bỏ qua báo cáo). */
type Kind = 'hide' | 'keep' | 'unhide' | 'dismiss'
const PAGE_SIZE = 20
const btn = 'inline-flex items-center justify-center rounded-full px-4 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60 aria-disabled:opacity-60 aria-disabled:cursor-wait'
const date = (iso: string) => new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })

/** /admin/reviews (PRD US7.2, wireframe): lọc Bị báo cáo | Đã ẩn (| Tất cả), bảng, Ẩn/Hiện lại; bộ lọc nằm trên URL. */
export function AdminReviewsPage() {
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const raw = params.get('filter') ?? ''
  const filter: Filter = (FILTERS as readonly string[]).includes(raw) ? (raw as Filter) : 'reported'
  const page = Math.max(1, Math.min(10_000, Number.parseInt(params.get('page') ?? '1', 10) || 1))

  const query = new URLSearchParams()
  if (filter !== 'all') query.set('filter', filter)
  query.set('page', String(page - 1))
  const viewKey = query.toString()
  const list = useAdminReviews(viewKey)

  const [done, setDone] = useState<Kind | null>(null)
  // Sau thao tác: dòng cần focus + nút đã bấm (chỉ chuyển focus khi người dùng chưa tự chuyển sang chỗ khác)
  const focusAfter = useRef<{ id: number; from: HTMLElement } | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  // Bộ lọc/trang đang xem (theo URL): kết quả của thao tác bấm ở bộ lọc/trang khác — đổi qua nút lọc, phân trang,
  // Back/Forward hay link sidebar — không báo kết quả, không giành focus
  const view = useRef(viewKey)
  // Chuyển trang do chính trang tự làm (pastEnd): giữ thông báo + focus của thao tác vừa xong
  const selfRedirect = useRef(false)
  useEffect(() => {
    if (view.current === viewKey) return
    view.current = viewKey
    if (selfRedirect.current) {
      selfRedirect.current = false
      return
    }
    focusAfter.current = null
    setDone(null)
  }, [viewKey])
  const action = useMutation({
    mutationFn: ({ id, kind }: { id: number; kind: Kind; view: string; from: HTMLElement }) =>
      setReviewHidden(id, kind === 'hide' || kind === 'keep'),
    onMutate: () => setDone(null),
    onSuccess: (_d, v) => {
      if (v.view !== view.current) return
      setDone(v.kind)
      focusAfter.current = { id: v.id, from: v.from }
    },
    // Trả promise: mutation chỉ xong sau khi danh sách tải lại, nên effect focus dưới đây thấy dữ liệu mới
    onSettled: () => invalidateAfterReviewModeration(qc),
  })
  const run = (id: number, kind: Kind, from: HTMLElement) => {
    if (!action.isPending) action.mutate({ id, kind, view: view.current, from })
  }

  const update = (next: { filter?: Filter; page?: number }) => {
    const p = new URLSearchParams()
    const f = next.filter ?? filter
    if (f !== 'reported') p.set('filter', f)
    if (next.page && next.page > 1) p.set('page', String(next.page))
    focusAfter.current = null
    setDone(null)
    // Đang gửi thì không reset: nút vẫn aria-disabled tới khi xong, không gửi được thao tác thứ hai song song
    if (!action.isPending) action.reset()
    setParams(p, { preventScrollReset: next.page === undefined })
  }

  const data = list.data
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1
  // Trang vượt số trang (ẩn/hiện làm mục cuối của trang cuối rời bộ lọc, hoặc ?page quá lớn): về trang cuối còn dữ liệu
  const pastEnd = !!data && !list.isPlaceholderData && data.items.length === 0 && data.total > 0 && page > 1
  // Đang chờ trang mới mà dữ liệu giữ chỗ (trang cũ) rỗng — vd vừa tự lùi trang: hiện "Đang tải…" thay vì chớp
  // dòng "Không có review nào…" + thanh phân trang cũ
  const loadingView = pastEnd || (list.isPlaceholderData && !!data && data.items.length === 0)
  useEffect(() => {
    if (!pastEnd) return
    selfRedirect.current = true
    // Đích luôn khác trang hiện tại: `total` và `items` do 2 câu SQL riêng trả về nên có thể lệch (có báo cáo mới xen
    // giữa) → totalPages = page; chuyển về chính URL này thì không tải lại, trang kẹt "Đang tải…" và cờ selfRedirect kẹt.
    const target = Math.min(totalPages, page - 1)
    setParams((prev) => {
      const p = new URLSearchParams(prev)
      if (target > 1) p.set('page', String(target))
      else p.delete('page')
      return p
    }, { replace: true, preventScrollReset: true })
  }, [pastEnd, totalPages, page, setParams])

  // Thao tác xong + danh sách đã tải lại: focus về nút chính của dòng; dòng đã rời bộ lọc (vd "Bị báo cáo") thì về
  // tiêu đề trang — nút vừa bấm không còn, để yên thì focus rơi về <body>.
  useEffect(() => {
    if (focusAfter.current === null || action.isPending || list.isFetching) return
    const { id, from } = focusAfter.current
    focusAfter.current = null
    // Người dùng đã tự chuyển focus trong lúc tải lại → để yên
    const active = document.activeElement
    if (active && active !== document.body && active !== from) return
    ;(document.getElementById(`review-action-${id}`) ?? headingRef.current)?.focus()
  })

  return (
    <section aria-labelledby="admin-reviews-title">
      <h1 id="admin-reviews-title" ref={headingRef} tabIndex={-1} className="text-3xl font-bold focus:outline-none">{t.title}</h1>
      {data && <p className="mt-1 text-sm text-muted-foreground">{t.total(data.total)}</p>}

      <div role="group" aria-label={t.filterLabel} className="mt-6 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button key={f} type="button" aria-pressed={f === filter} onClick={() => update({ filter: f })}
            className={`${btn} ${f === filter ? 'bg-primary text-primary-foreground' : 'border border-border hover:bg-muted'}`}>
            {t.filters[f]}
          </button>
        ))}
      </div>
      {filter !== 'all' && <p className="mt-3 text-xs text-muted-foreground">{t.unhideHint}</p>}

      {action.isError && <p role="alert" className="mt-4 text-sm text-destructive">{t.actionFailed}</p>}
      <p role="status" className="mt-4 text-sm empty:hidden">{done ? t.done[done] : ''}</p>

      <div className="mt-6" aria-busy={list.isFetching}>
        {list.isPending || loadingView ? (
          <p role="status" className="text-muted-foreground">{t.loading}</p>
        ) : list.isError ? (
          <div role="alert" className="flex items-center gap-4">
            <p>{t.loadFailed}</p>
            <button type="button" onClick={() => list.refetch()} className={`${btn} border border-border`}>{t.retry}</button>
          </div>
        ) : data && data.items.length === 0 ? (
          <p className="text-muted-foreground">{t.empty[filter]}</p>
        ) : data ? (
          <div className="relative overflow-x-auto rounded-2xl border border-border">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">{t.cols.content}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t.cols.place}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t.cols.reports}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t.cols.status}</th>
                  <th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">{t.cols.action}</span></th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => {
                  const hidden = r.status === 'HIDDEN'
                  // Tự ẩn vì đủ báo cáo, admin chưa quyết định: thêm "Giữ ẩn" (rời hàng chờ, vẫn ẩn)
                  const pendingReview = hidden && !r.moderated
                  // Đang hiện mà có báo cáo: thêm "Bỏ qua báo cáo" (rời hàng chờ, vẫn hiện)
                  const reportedVisible = !hidden && r.reportCount > 0
                  const busy = action.isPending && action.variables?.id === r.id
                  return (
                    <tr key={r.id} className="border-t border-border align-top">
                      <td className="max-w-md px-4 py-3">
                        <span className="text-xs font-semibold text-accent">{t.stars(r.rating)}</span>
                        <p className="mt-1 break-words whitespace-pre-line">{r.content}</p>
                        <span className="mt-1 block text-xs text-muted-foreground">{t.by(r.author.displayName, date(r.createdAt))}</span>
                      </td>
                      <td className="px-4 py-3">
                        <Link to={`/places/${r.place.slug}`} className="font-medium text-primary hover:underline">{r.place.name}</Link>
                      </td>
                      <td className="px-4 py-3">{r.reportCount}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${
                          hidden ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'}`}>
                          {pendingReview ? t.autoHidden : t.statuses[r.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          {pendingReview && (
                            <button type="button" aria-disabled={action.isPending} aria-label={t.keepHiddenLabel(r.author.displayName, r.place.name)}
                              onClick={(e) => run(r.id, 'keep', e.currentTarget)} className={`${btn} border border-border hover:bg-muted`}>
                              {t.keepHidden}
                            </button>
                          )}
                          {reportedVisible && (
                            <button type="button" aria-disabled={action.isPending} aria-label={t.dismissLabel(r.author.displayName, r.place.name)}
                              onClick={(e) => run(r.id, 'dismiss', e.currentTarget)} className={`${btn} border border-border hover:bg-muted`}>
                              {t.dismiss}
                            </button>
                          )}
                          {/* Nút chính (id cố định): sau thao tác, focus quay về đây nếu dòng còn trong danh sách */}
                          <button type="button" id={`review-action-${r.id}`} aria-disabled={action.isPending}
                            aria-label={hidden ? t.unhideLabel(r.author.displayName, r.place.name) : t.hideLabel(r.author.displayName, r.place.name)}
                            onClick={(e) => run(r.id, hidden ? 'unhide' : 'hide', e.currentTarget)}
                            className={`${btn} border border-border hover:bg-muted ${busy ? 'opacity-60' : ''}`}>
                            {hidden ? t.unhide : t.hide}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      {data && !loadingView && totalPages > 1 && (
        <div className="mt-6">
          <Pagination page={Math.min(page, totalPages)} totalPages={totalPages} onChange={(p) => update({ page: p })} />
        </div>
      )}
    </section>
  )
}
