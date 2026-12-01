import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthContext'
import { useItineraries } from '@/features/itinerary/api'
import { chatApi, chatKeys, useChatQuota, useChatSessions } from '@/features/chat/api'
import { useFavoritePlaces } from '@/features/places/favorites'
import { ApiError } from '@/shared/api/client'
import { getMyPlan } from '@/features/pricing/api'
import { vi } from '@/shared/i18n/vi'

const surface = 'rounded-3xl border border-border bg-white shadow-card'

export function AccountPage() {
  const { user, updateProfile, logout } = useAuth()
  const client = useQueryClient()
  const [displayName, setDisplayName] = useState(user?.displayName ?? '')
  const [saving, setSaving] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const quota = useChatQuota(user ? String(user.id) : null)
  const sessions = useChatSessions(!!user)
  const trips = useItineraries()
  const favorites = useFavoritePlaces()
  const currentPlan = useQuery({ queryKey: ['payment','plan'], queryFn: getMyPlan, enabled: !!user })
  const planLabel = currentPlan.data?.plan === 'FREE' ? 'Gói miễn phí' : `Gói ${currentPlan.data?.plan}`
  const upsellPlan = currentPlan.data?.plan === 'PREMIUM' ? 'Premium' : 'Plus'
  const upsellPrice = vi.home.pricing.plans.find(plan => plan.name === upsellPlan)?.price ?? '79.000đ'

  useEffect(() => setDisplayName(user?.displayName ?? ''), [user?.displayName])

  async function saveProfile(event: FormEvent) {
    event.preventDefault()
    const clean = displayName.trim()
    if (clean.length < 2 || clean.length > 50) {
      setError('Tên hiển thị cần có từ 2 đến 50 ký tự.')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await updateProfile(clean)
      setNotice('Đã cập nhật thông tin tài khoản.')
    } catch (e) {
      const apiError = e instanceof ApiError ? e : null
      setError(apiError?.problem.errors?.[0]?.message ?? apiError?.problem.detail ?? 'Chưa cập nhật được. Vui lòng thử lại.')
    } finally {
      setSaving(false)
    }
  }

  async function clearHistory() {
    if (!window.confirm('Xóa toàn bộ lịch sử trò chuyện AI? Thao tác này không thể hoàn tác.')) return
    setClearing(true)
    setError('')
    setNotice('')
    try {
      await chatApi.clearAll()
      client.setQueryData(chatKeys.sessions, [])
      await client.invalidateQueries({ queryKey: chatKeys.sessions })
      setNotice('Đã xóa lịch sử trò chuyện.')
    } catch {
      setError('Chưa xóa được lịch sử. Vui lòng thử lại.')
    } finally {
      setClearing(false)
    }
  }

  const initials = (user?.displayName ?? '?').trim().split(/\s+/).slice(-2).map((part) => part[0]).join('').toUpperCase()
  const usage = [
    { label: 'Câu hỏi AI trong giờ này', value: quota.data ? (quota.data.limit >= 10_000 ? `${quota.data.used} · Không giới hạn` : `${quota.data.used} / ${quota.data.limit}`) : '—', percent: quota.data ? Math.min(100, quota.data.used / quota.data.limit * 100) : 0 },
    { label: 'Chuyến đi đã lưu', value: trips.data ? `${trips.data.length} chuyến` : '—', percent: null },
    { label: 'Địa điểm yêu thích', value: favorites.data ? `${favorites.data.length} địa điểm` : '—', percent: null },
  ]

  async function signOut() {
    try { await logout() } catch { setError('Chưa đăng xuất được. Vui lòng thử lại.') }
  }

  return <div className="container-page grid w-full min-w-0 max-w-full gap-8 overflow-x-clip py-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:py-10">
    <aside className="h-fit min-w-0 rounded-3xl border bg-white p-3 shadow-card">
      <p className="px-3 py-2 text-[10px] font-extrabold uppercase tracking-[.16em] text-turquoise">Tài khoản</p>
      <nav className="space-y-1" aria-label="Điều hướng tài khoản">
        <a href="#overview" className="flex items-center gap-3 rounded-xl bg-ocean-soft px-3 py-2.5 text-sm font-semibold text-primary">◉ Tổng quan</a>
        <Link to="/account/plan" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-muted">✦ Gói AI của tôi</Link>
        <Link to="/chat" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-muted">▤ Lịch sử AI</Link>
        <Link to="/trips" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-muted">⌑ Chuyến đi đã lưu</Link>
        <Link to="/trips?tab=favorites" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-muted">♡ Yêu thích</Link>
        <button type="button" onClick={() => void signOut()} className="mt-2 flex w-full items-center gap-3 border-t px-3 py-3 text-left text-sm font-semibold text-destructive hover:bg-red-50">↪ Đăng xuất</button>
      </nav>
    </aside>

    <main id="overview" className="min-w-0">
      <p className="text-xs font-bold uppercase tracking-[.16em] text-turquoise">TÀI KHOẢN</p>
      <h1 className="mt-2 text-3xl font-extrabold text-navy">Xin chào, {user?.displayName} 👋</h1>

      <section className={`${surface} mt-5 overflow-hidden`} aria-label="Thông tin tài khoản">
        <div className="relative h-24 overflow-hidden bg-primary">
          <div className="absolute inset-0 bg-gradient-ocean opacity-90" />
          <div className="absolute -right-8 -top-20 size-64 rounded-full border border-white/15" />
        </div>
        <div className="relative px-5 pb-5 sm:px-7">
          <div className="-mt-8 flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-end gap-3">
              <span className="grid size-16 place-items-center rounded-2xl border-4 border-white bg-gradient-ocean text-xl font-extrabold text-white shadow-btn">{initials}</span>
              <div className="relative z-10 translate-y-2 pb-1"><h2 className="font-bold leading-5">{user?.displayName}</h2><p className="text-xs leading-4 text-muted-foreground">Thành viên từ tài khoản Danang AI</p></div>
            </div>
            <span className="mb-1 rounded-full bg-accent px-3 py-1 text-[11px] font-bold text-accent-foreground">{currentPlan.isLoading ? 'Đang tải gói…' : planLabel}</span>
          </div>
          <form onSubmit={saveProfile} className="mt-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold">Họ và tên
                <input value={displayName} maxLength={50} onChange={(e) => setDisplayName(e.target.value)} className="mt-1.5 w-full rounded-xl border px-3.5 py-3 text-sm outline-none focus:border-primary" />
              </label>
              <label className="text-xs font-semibold">Email
                <input value={user?.email ?? ''} readOnly className="mt-1.5 w-full rounded-xl border bg-muted/60 px-3.5 py-3 text-sm text-muted-foreground" />
              </label>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
              <span role={error ? 'alert' : 'status'} className={`mr-auto text-xs ${error ? 'text-destructive' : 'text-turquoise'}`}>{error || notice}</span>
              <button type="button" onClick={() => setDisplayName(user?.displayName ?? '')} className="rounded-full border px-4 py-2 text-xs font-semibold">Hủy</button>
              <button type="submit" disabled={saving || displayName.trim().length < 2 || displayName.trim().length > 50} className="rounded-full bg-primary px-5 py-2.5 text-xs font-bold text-white shadow-btn disabled:opacity-50">{saving ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
            </div>
          </form>
        </div>
      </section>

      <div className="mt-5 grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <section className={`${surface} p-5`}>
          <div className="flex items-center justify-between gap-3"><h2 className="font-extrabold">Lượng dùng</h2><span className="text-[10px] text-muted-foreground">Cập nhật theo tài khoản</span></div>
          <div className="mt-4 space-y-4">
            {usage.map((item, i) => <div key={item.label}>
              <div className="flex items-center justify-between gap-3 text-xs"><span className="flex items-center gap-2"><span className="text-primary">{['✧', '▧', '♡'][i]}</span>{item.label}</span><strong>{item.value}{i === 0 && quota.data ? ' câu' : ''}</strong></div>
              {item.percent !== null && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-turquoise" style={{ width: `${item.percent}%` }} /></div>}
            </div>)}
          </div>
          <p className="mt-3 text-[10px] text-muted-foreground">Hạn mức AI được làm mới theo chu kỳ 1 giờ; chuyến đi và địa điểm yêu thích hiển thị tổng số đã lưu.</p>
        </section>

        <section className="flex flex-col justify-between rounded-3xl bg-navy p-5 text-white shadow-card">
          <div><p className="text-xs font-bold text-sunset">✦ {currentPlan.data?.plan === 'PREMIUM' ? 'GÓI CAO NHẤT' : currentPlan.data?.plan === 'PLUS' ? 'GÓI PLUS ĐANG DÙNG' : 'GÓI NÂNG CẤP'}</p><h2 className="mt-2 text-lg font-extrabold">{currentPlan.data?.plan === 'PREMIUM' ? 'Bạn đang dùng Premium' : currentPlan.data?.plan === 'PLUS' ? 'Bạn đang dùng Plus' : 'Nâng cấp lên Plus'}</h2><p className="mt-2 text-xs leading-5 text-white/70">{currentPlan.data?.plan === 'FREE' || !currentPlan.data ? 'Mở rộng lượt hỏi AI và khám phá thêm cách lên kế hoạch cho chuyến đi.' : 'Gói của bạn đã mở rộng lượt hỏi AI và các tính năng lập kế hoạch cho chuyến đi.'}</p></div>
          <div className="mt-4"><p className="text-2xl font-extrabold">{upsellPrice}<span className="text-xs font-medium text-white/70"> /tháng</span></p><Link to="/account/plan" className="mt-3 block rounded-full bg-sunset px-4 py-2.5 text-center text-xs font-bold text-white hover:brightness-110">Quản lý gói AI</Link></div>
        </section>
      </div>

      <section className={`${surface} mt-5 flex flex-wrap items-center gap-4 border-red-200 p-4 sm:p-5`}>
        <span className="grid size-9 place-items-center rounded-xl bg-red-50 text-destructive">▤</span>
        <div className="min-w-0 flex-1"><h2 className="text-sm font-bold">Xóa lịch sử trò chuyện</h2><p className="mt-1 text-[11px] text-muted-foreground">Xóa tất cả cuộc trò chuyện với trợ lý AI. Lịch sử đã xóa không thể khôi phục.</p></div>
        <button type="button" onClick={() => void clearHistory()} disabled={clearing || !sessions.data?.length} className="rounded-full border border-red-200 px-4 py-2 text-xs font-bold text-destructive hover:bg-red-50 disabled:opacity-50">{clearing ? 'Đang xóa…' : 'Xóa lịch sử'}</button>
      </section>
    </main>
  </div>
}
