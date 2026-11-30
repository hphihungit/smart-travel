import { useMutation, useQueryClient } from '@tanstack/react-query'
import { reindexAll, useAdminStats, type AdminStats } from '@/features/admin/api'
import { vi } from '@/shared/i18n/vi'

const t = vi.admin.overview
const btn = 'inline-flex items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60'
const KEYS = ['places', 'users', 'reviews', 'itineraries', 'chats7d'] as const
const num = (n: number) => n.toLocaleString('vi-VN')

/** /admin (PRD US7.4, wireframe): 5 thẻ số liệu + trạng thái AI và nút reindex toàn bộ. */
export function AdminOverviewPage() {
  const qc = useQueryClient()
  const stats = useAdminStats()
  const reindex = useMutation({
    mutationFn: reindexAll,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'stats'] }),
  })
  const data = stats.data

  return (
    <section aria-labelledby="admin-overview-title">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 id="admin-overview-title" className="text-3xl font-bold">{t.title}</h1>
        {data && (
          <button type="button" onClick={() => stats.refetch()} disabled={stats.isFetching}
            className={`${btn} border border-border hover:bg-muted`}>{t.refresh}</button>
        )}
      </div>

      <div className="mt-6" aria-busy={stats.isFetching}>
        {stats.isPending ? (
          <p role="status" className="text-muted-foreground">{t.loading}</p>
        ) : stats.isError && !data ? (
          <div role="alert" className="flex items-center gap-4">
            <p>{t.loadFailed}</p>
            <button type="button" onClick={() => stats.refetch()} className={`${btn} border border-border`}>{t.retry}</button>
          </div>
        ) : data ? (
          <>
            <StatCards data={data} />
            <p className="mt-2 text-xs text-muted-foreground">{t.statsHint}</p>
            <div className="mt-8 rounded-2xl border border-border p-6">
              <h2 className="text-lg font-semibold">{t.ai}</h2>
              <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className="inline-flex items-center gap-2 font-medium">
                  <span aria-hidden="true" className={`size-2.5 rounded-full ${data.ai.online ? 'bg-green-600' : 'bg-destructive'}`} />
                  {data.ai.online ? t.online : t.offline}
                </span>
                <span>{t.chunks(data.ai.chunks)}</span>
                <span>{t.pending(data.ai.pending)}</span>
              </p>
              {!data.ai.online && <p className="mt-2 text-sm text-muted-foreground">{t.offlineHint}</p>}
              <button type="button" disabled={reindex.isPending} onClick={() => reindex.mutate()}
                className={`${btn} mt-4 bg-primary text-primary-foreground hover:opacity-90`}>
                {reindex.isPending ? t.reindexing : t.reindex}
              </button>
              <div aria-live="polite" className="mt-3 text-sm">
                {reindex.isSuccess && <p>{t.reindexQueued}</p>}
                {reindex.isError && <p role="alert" className="text-destructive">{t.reindexFailed}</p>}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </section>
  )
}

function StatCards({ data }: { data: AdminStats }) {
  return (
    <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
      {KEYS.map((k) => (
        <div key={k} className="rounded-2xl border border-border p-4">
          <dt className="text-sm text-muted-foreground">{t.stats[k]}</dt>
          <dd className="mt-1 text-2xl font-bold">{num(data[k])}</dd>
        </div>
      ))}
    </dl>
  )
}
