import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Modal } from '@/components/Modal'
import { setUserLocked, useAdminUsers, type AdminUser } from '@/features/admin/api'
import { useAuth } from '@/features/auth/AuthContext'
import { Pagination } from '@/features/places/components/Pagination'
import { vi } from '@/shared/i18n/vi'

const t = vi.admin.users
const PAGE_SIZE = 20
const btn = 'inline-flex items-center justify-center rounded-full px-4 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60 aria-disabled:opacity-60 aria-disabled:cursor-wait'
const field = 'rounded-xl border border-border bg-background px-4 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-ring'

/** Ký tự điều khiển trong `q` (BE trả 400) đổi thành dấu cách; cắt 100 ký tự như BE. */
const cleanQ = (s: string) => s.replace(/\p{Cc}/gu, ' ').trim().slice(0, 100)

/**
 * /admin/users (PRD US7.3, wireframe): tìm kiếm, bảng Email|Tên|Role|Trạng thái|[Khoá/Mở]. Nút trong bảng dùng
 * `aria-disabled` khi đang gửi (không `disabled`): nút bị disabled thì mất focus, đóng hộp thoại không trả focus về được.
 */
export function AdminUsersPage() {
  const qc = useQueryClient()
  const { user: me } = useAuth()
  const [params, setParams] = useSearchParams()
  const q = cleanQ(params.get('q') ?? '')
  const page = Math.max(1, Math.min(10_000, Number.parseInt(params.get('page') ?? '1', 10) || 1))
  const [text, setText] = useState(q)
  const [shownQ, setShownQ] = useState(q)
  if (shownQ !== q) {
    setShownQ(q)
    setText(q)
  }
  const [confirm, setConfirm] = useState<AdminUser | null>(null)
  const searchId = useId()

  const query = new URLSearchParams()
  if (q) query.set('q', q)
  query.set('page', String(page - 1))
  const list = useAdminUsers(query.toString())

  const action = useMutation({
    mutationFn: ({ id, locked }: { id: number; locked: boolean }) => setUserLocked(id, locked),
    onSuccess: () => setConfirm(null),
    onSettled: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  })

  const update = (next: { q?: string; page?: number }) => {
    const p = new URLSearchParams()
    const nq = next.q ?? q
    if (nq) p.set('q', nq)
    if (next.page && next.page > 1) p.set('page', String(next.page))
    // Đang gửi thì không reset: nút vẫn aria-disabled tới khi xong, không gửi được thao tác thứ hai song song
    if (!action.isPending) action.reset()
    setParams(p, { preventScrollReset: next.page === undefined })
  }

  const data = list.data
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1

  return (
    <section aria-labelledby="admin-users-title">
      <h1 id="admin-users-title" className="text-3xl font-bold">{t.title}</h1>
      {data && <p className="mt-1 text-sm text-muted-foreground">{t.total(data.total)}</p>}

      <form role="search" className="mt-6 flex flex-wrap items-end gap-3"
        onSubmit={(e) => { e.preventDefault(); update({ q: cleanQ(text) }) }}>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={searchId} className="text-sm font-medium">{t.search}</label>
          <input id={searchId} type="search" value={text} maxLength={100} onChange={(e) => setText(e.target.value)}
            className={`${field} w-full`} />
        </div>
        <button type="submit" className={`${btn} bg-primary px-5 py-2.5 text-primary-foreground hover:opacity-90`}>{t.submit}</button>
      </form>

      {action.isError && !confirm && <p role="alert" className="mt-4 text-sm text-destructive">{t.actionFailed}</p>}

      <div className="mt-6" aria-busy={list.isFetching}>
        {list.isPending ? (
          <p role="status" className="text-muted-foreground">{t.loading}</p>
        ) : list.isError ? (
          <div role="alert" className="flex items-center gap-4">
            <p>{t.loadFailed}</p>
            <button type="button" onClick={() => list.refetch()} className={`${btn} border border-border`}>{t.retry}</button>
          </div>
        ) : data && data.items.length === 0 ? (
          <p className="text-muted-foreground">{t.empty}</p>
        ) : data ? (
          <div className="relative overflow-x-auto rounded-2xl border border-border">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">{t.cols.email}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t.cols.name}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t.cols.role}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t.cols.status}</th>
                  <th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">{t.cols.action}</span></th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((u) => {
                  const self = u.id === me?.id
                  return (
                    <tr key={u.id} className="border-t border-border">
                      <td className="px-4 py-3 break-all">{u.email} {self && <span className="text-muted-foreground">{t.you}</span>}</td>
                      <td className="px-4 py-3">{u.displayName}</td>
                      <td className="px-4 py-3">{t.roles[u.role]}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${
                          u.locked ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'}`}>
                          {u.locked ? t.lockedStatus : t.active}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {u.locked ? (
                          <button type="button" aria-disabled={action.isPending} aria-label={t.unlockLabel(u.email)}
                            onClick={() => { if (!action.isPending) action.mutate({ id: u.id, locked: false }) }}
                            className={`${btn} border border-border hover:bg-muted`}>{t.unlock}</button>
                        ) : (
                          <button type="button" disabled={self} aria-disabled={action.isPending} aria-label={t.lockLabel(u.email)}
                            title={self ? t.cannotLockSelf : undefined}
                            onClick={() => { if (!action.isPending) { action.reset(); setConfirm(u) } }}
                            className={`${btn} border border-border hover:bg-muted`}>{t.lock}</button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      {data && totalPages > 1 && (
        <div className="mt-6">
          <Pagination page={Math.min(page, totalPages)} totalPages={totalPages} onChange={(p) => update({ page: p })} />
        </div>
      )}

      {confirm && (
        <Modal title={t.lockTitle} onClose={() => { if (!action.isPending) { setConfirm(null); action.reset() } }}>
          <p className="text-sm break-words">{t.lockBody(confirm.email)}</p>
          {action.isError && <p role="alert" className="mt-3 text-sm text-destructive">{t.actionFailed}</p>}
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" disabled={action.isPending} onClick={() => { setConfirm(null); action.reset() }}
              className={`${btn} border border-border`}>{t.cancel}</button>
            <button type="button" disabled={action.isPending} onClick={() => action.mutate({ id: confirm.id, locked: true })}
              className={`${btn} bg-destructive text-white hover:opacity-90`}>{action.isPending ? t.locking : t.confirmLock}</button>
          </div>
        </Modal>
      )}
    </section>
  )
}
