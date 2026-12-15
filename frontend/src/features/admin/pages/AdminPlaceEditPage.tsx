import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  deleteAdminPlace, invalidateAfterWrite, saveAdminPlace, useAdminPlace, type AdminPlace, type AdminPlaceRow, type PriceType,
} from '@/features/admin/api'
import {
  emptyForm, emptyPrice, fieldErrors, fromPlace, inputIdFor, parseCoord, slugify, toPayload, type FormState,
} from '@/features/admin/placeForm'
import { useAreas, useTags } from '@/features/places/api'
import { Modal } from '@/components/Modal'
import { ApiError } from '@/shared/api/client'
import type { Category, Page } from '@/shared/api/types'
import { vi } from '@/shared/i18n/vi'

const CoordPicker = lazy(() => import('@/features/admin/components/CoordPicker'))

/** Khoá của lần lưu theo địa điểm (null = tạo mới): trang mở lại khi lần lưu cũ còn chạy biết để chờ. */
const saveKey = (id: number | null) => ['admin', 'save', id] as const

const t = vi.admin.form
const CATEGORIES: Category[] = ['ATTRACTION', 'FOOD', 'CAFE', 'HOTEL', 'ACTIVITY', 'SHOPPING']
const PRICE_TYPES: PriceType[] = ['TICKET_ADULT', 'TICKET_CHILD', 'MEAL_PER_PERSON', 'ROOM_PER_NIGHT', 'SERVICE']
const btn = 'inline-flex items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60'
const input = 'w-full rounded-xl border border-border bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring aria-invalid:border-destructive'
const card = 'rounded-3xl border border-border bg-card p-5 sm:p-6'
const PREFIX = 'pf-'

/** Ngày hôm nay theo giờ máy (yyyy-mm-dd) cho ô ngày khảo sát mặc định. */
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * /admin/places/new và /admin/places/:id (PRD US7.1, wireframe mục 3). Hai route dùng chung component này nên gắn `key`
 * theo id: đổi địa điểm (7 → 8 → Back về 7, hay 7 → /new) thì dựng lại từ đầu, cờ "chờ lần lưu trước" được tính lại.
 */
export function AdminPlaceEditPage() {
  const { id: rawId } = useParams()
  return <EditPage key={rawId ?? 'new'} rawId={rawId} />
}

/** Trạng thái của lần lưu gần nhất cho địa điểm (theo thời điểm gửi). */
function lastSaveStatus(qc: ReturnType<typeof useQueryClient>, id: number | null) {
  const all = qc.getMutationCache().findAll({ mutationKey: saveKey(id), exact: true })
  return all.reduce<(typeof all)[number] | undefined>(
    (a, m) => (!a || m.state.submittedAt >= a.state.submittedAt ? m : a), undefined)?.state.status
}

/** Gỡ các lần lưu lỗi của địa điểm khỏi mutation cache: lỗi đã được báo (trên form đang mở hoặc lúc mở lại) chỉ báo một lần. */
function forgetFailedSaves(qc: ReturnType<typeof useQueryClient>, id: number | null) {
  const cache = qc.getMutationCache()
  for (const m of cache.findAll({ mutationKey: saveKey(id), exact: true, status: 'error' })) cache.remove(m)
}

function EditPage({ rawId }: { rawId: string | undefined }) {
  const id = rawId === undefined ? null : /^[1-9]\d{0,15}$/.test(rawId) ? Number(rawId) : -1
  const place = useAdminPlace(id !== null && id > 0 ? id : null)
  const qc = useQueryClient()
  const saving = useIsMutating({ mutationKey: saveKey(id) }) > 0
  // Mở lại trang sửa khi lần lưu (PUT) trước của chính địa điểm này còn chạy (đã rời trang rồi quay lại): cache còn bản
  // cũ, dựng form từ đó thì lưu xong form không cập nhật và lần lưu sau ghi đè thay đổi vừa lưu (đã tái hiện) → chờ lần
  // lưu đó xong (cache đã có bản mới) mới dựng form. Chỉ xét lúc mở trang: lần lưu do chính form này gửi không ẩn form.
  const [waitForSave, setWaitForSave] = useState(() => id !== null && qc.isMutating({ mutationKey: saveKey(id) }) > 0)
  // Lần lưu do form đã đóng gửi mà lỗi (lỗi lúc trang đang chờ, hoặc lỗi sau khi đã rời trang): callback lỗi thuộc form cũ
  // nên không ai báo — form hiện bản cũ, phải nói rõ. Lỗi mà form đang mở đã báo thì bị gỡ khỏi cache ngay (không báo lặp).
  const [previousSaveFailed, setPreviousSaveFailed] = useState(
    () => id !== null && !waitForSave && lastSaveStatus(qc, id) === 'error')
  if (waitForSave && !saving) {
    setWaitForSave(false)
    setPreviousSaveFailed(lastSaveStatus(qc, id) === 'error')
  }
  useEffect(() => {
    if (previousSaveFailed) forgetFailedSaves(qc, id)
  }, [previousSaveFailed, qc, id])

  if (id === -1) return <Notice text={t.notFound} />
  if (waitForSave) return <p role="status" className="text-muted-foreground">{vi.admin.places.loading}</p>
  // Chỉ khi CHƯA có dữ liệu: lần tải lại nền lỗi (đã có data) không được thay form đang sửa bằng thông báo lỗi.
  if (id !== null && !place.data && place.error instanceof ApiError && place.error.problem.status === 404) {
    return <Notice text={t.notFound} />
  }
  if (id !== null && !place.data && place.isError) {
    return <Notice text={t.loadFailed} action={<button type="button" onClick={() => place.refetch()} className={`${btn} border border-border`}>{vi.admin.places.retry}</button>} />
  }
  if (id !== null && !place.data) return <p role="status" className="text-muted-foreground">{vi.admin.places.loading}</p>
  return <PlaceForm id={id} place={place.data ?? null} previousSaveFailed={previousSaveFailed} />
}

function Notice({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div>
      <Link to="/admin/places" className="text-sm font-medium text-primary hover:underline">{t.back}</Link>
      <p role="alert" className="mt-6">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

function PlaceForm({ id, place, previousSaveFailed }: { id: number | null; place: AdminPlace | null; previousSaveFailed: boolean }) {
  const navigate = useNavigate()
  const location = useLocation()
  const qc = useQueryClient()
  const areas = useAreas()
  const tags = useTags()
  // Vừa tạo xong mà người dùng đã gõ thêm lúc đang lưu: trang tạo chuyển kèm form đang gõ (`state.draft`) — dùng nó
  // thay cho bản đã lưu để không mất phần vừa gõ (form vẫn khác bản đã lưu, lưu lại sẽ gửi phần đó).
  const draft = (location.state as { draft?: FormState } | null)?.draft
  const [form, setForm] = useState<FormState>(() => draft ?? (place ? fromPlace(place) : emptyForm()))
  const [current, setCurrent] = useState<AdminPlace | null>(place)
  const [slugTouched, setSlugTouched] = useState(place !== null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const summary = useRef<HTMLDivElement>(null)
  const focusFirstError = useRef(false)
  const latestForm = useRef(form)
  useLayoutEffect(() => {
    latestForm.current = form
  })

  // Vừa tạo xong (chuyển từ /new kèm state.saved): xoá state để F5 không hiện lại "Đã lưu"; đặt thông báo sau khi
  // mount để live region (đã có sẵn, đang rỗng) được trình đọc màn hình đọc.
  const savedFromCreate = (location.state as { saved?: boolean } | null)?.saved === true
  useEffect(() => {
    if (!savedFromCreate) return
    navigate(location.pathname, { replace: true, state: null })
    const timer = setTimeout(() => setMessage(t.saved), 0)
    return () => clearTimeout(timer)
  }, [savedFromCreate, location.pathname, navigate])

  // Báo lần lưu trước (đã rời trang lúc đang lưu) không thành công; đặt sau khi mount để vùng thông báo được đọc.
  useEffect(() => {
    if (!previousSaveFailed) return
    const timer = setTimeout(() => setFailed(t.previousSaveFailed), 0)
    return () => clearTimeout(timer)
  }, [previousSaveFailed])

  // Cache cập nhật ở cấp hook (chạy cả khi đã rời trang). Điều hướng + state của form ở callback của từng lần
  // `mutate` (`submit`): TanStack không gọi các callback đó khi component đã unmount — trước đây rời trang tạo lúc POST
  // còn chờ thì lưu xong vẫn bị kéo sang /admin/places/{id}, mất phần đang gõ ở trang khác (đã tái hiện).
  const save = useMutation({
    mutationKey: saveKey(id),
    mutationFn: (submitted: FormState) => saveAdminPlace(id, toPayload(submitted)),
    onSuccess: async (saved) => {
      // Huỷ lần tải chi tiết đang chạy (vd mở lại trang lúc đang lưu) để bản cũ về muộn không đè bản vừa lưu.
      await qc.cancelQueries({ queryKey: ['admin', 'place', saved.id] })
      qc.setQueryData(['admin', 'place', saved.id], saved)
      void invalidateAfterWrite(qc)
    },
  })

  const submit = () => {
    setMessage(null)
    setFailed(null)
    save.mutate(form, {
      onSuccess: (saved, submitted) => {
        setErrors({})
        if (id === null) {
          const draftAfter = latestForm.current === submitted ? undefined : latestForm.current
          navigate(`/admin/places/${saved.id}`, { replace: true, state: { saved: true, draft: draftAfter } })
          return
        }
        setCurrent(saved)
        // Chỉ thay form bằng bản đã lưu khi người dùng không gõ thêm lúc đang lưu (không thì giữ phần vừa gõ).
        if (latestForm.current === submitted) setForm(fromPlace(saved))
        setMessage(t.saved)
      },
      onError: (e) => {
        forgetFailedSaves(qc, id) // đã báo ngay tại đây
        const fe = fieldErrors(e)
        if (fe) {
          setErrors(fe)
          focusFirstError.current = true
        } else {
          setFailed(e instanceof ApiError && e.problem.status === 404 ? t.notFound : t.saveFailed)
        }
      },
    })
  }

  const remove = useMutation({
    mutationFn: () => deleteAdminPlace(id as number),
    onSuccess: async () => {
      qc.removeQueries({ queryKey: ['admin', 'place', id] })
      // Gỡ ngay dòng vừa xoá khỏi các trang danh sách đã cache: nếu không, lúc quay về bảng còn hiện dòng đó
      // (bấm vào → "Không tìm thấy") cho tới khi tải lại xong (đã tái hiện với request danh sách chậm 2 s).
      qc.setQueriesData<Page<AdminPlaceRow>>({ queryKey: ['admin', 'places'] }, (old) =>
        old && old.items.some((p) => p.id === id)
          ? { ...old, items: old.items.filter((p) => p.id !== id), total: Math.max(0, old.total - 1) }
          : old)
      await invalidateAfterWrite(qc)
    },
  })

  // Sau khi lưu lỗi: đưa focus tới ô lỗi đầu tiên (theo thứ tự trong form), không có thì tới khối tóm tắt.
  useEffect(() => {
    if (!focusFirstError.current) return
    focusFirstError.current = false
    const ids = Object.keys(errors).map((f) => PREFIX + inputIdFor(f, form))
    const els = ids.map((x) => document.getElementById(x)).filter((x): x is HTMLElement => x !== null)
    els.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
    ;(els[0] ?? summary.current)?.focus()
  }, [errors, form])

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }))
  const setName = (name: string) => setForm((f) => ({ ...f, name, slug: slugTouched ? f.slug : slugify(name) }))
  const setPrice = (i: number, patch: Partial<FormState['prices'][number]>) =>
    setForm((f) => ({ ...f, prices: f.prices.map((p, j) => (j === i ? { ...p, ...patch } : p)) }))
  const setHours = (i: number, patch: Partial<FormState['hours'][number]>) =>
    setForm((f) => ({ ...f, hours: f.hours.map((h, j) => (j === i ? { ...h, ...patch } : h)) }))

  /** Thuộc tính a11y cho ô nhập `name` (id + lỗi). */
  const a11y = (name: string, errorKeys: string[] = [name], errorId: string = name) => {
    const err = errorKeys.some((k) => errors[k])
    return {
      id: PREFIX + name,
      'aria-invalid': err || undefined,
      'aria-describedby': err ? `${PREFIX}${errorId}-err` : undefined,
    }
  }
  const err = (name: string, errorKeys: string[] = [name]) => {
    const text = errorKeys.map((k) => errors[k]).filter(Boolean).join('; ')
    return text ? <p id={`${PREFIX}${name}-err`} className="mt-1 text-sm text-destructive">{text}</p> : null
  }
  const label = (name: string, text: string) => <label htmlFor={PREFIX + name} className="mb-1 block text-sm font-medium">{text}</label>

  const errorCount = Object.keys(errors).length
  const lat = parseCoord(form.lat)
  const lng = parseCoord(form.lng)
  const busy = save.isPending || remove.isPending

  return (
    <div>
      <Link to="/admin/places" className="text-sm font-medium text-primary hover:underline">{t.back}</Link>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">{id === null ? t.newTitle : t.editTitle}</h1>
        {current?.status === 'PUBLISHED' && (
          <Link to={`/places/${current.slug}`} className="text-sm font-semibold text-primary hover:underline">{t.viewPublic}</Link>
        )}
      </div>

      <div role="status" className="mt-4 empty:mt-0">{message && <p className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">{message}</p>}</div>
      <div ref={summary} tabIndex={-1} role="alert" className="mt-2 empty:hidden focus:outline-none">
        {errorCount > 0 && <p className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{t.errorSummary(errorCount)}</p>}
        {failed && <p className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{failed}</p>}
      </div>

      <form noValidate className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6" aria-busy={busy}
        onSubmit={(e) => { e.preventDefault(); if (!busy) submit() }}>
        <section aria-labelledby={`${PREFIX}s-info`} className={card}>
          <h2 id={`${PREFIX}s-info`} className="text-lg font-bold">{t.sections.info}</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              {label('name', t.name)}
              <input {...a11y('name')} value={form.name} maxLength={200} onChange={(e) => setName(e.target.value)} className={input} />
              {err('name')}
            </div>
            <div className="sm:col-span-2">
              {label('slug', t.slug)}
              <input {...a11y('slug')} value={form.slug} maxLength={120} spellCheck={false}
                onChange={(e) => { setSlugTouched(true); set('slug', e.target.value) }} className={input} />
              <p className="mt-1 text-xs text-muted-foreground">{t.slugHint}</p>
              {err('slug')}
            </div>
            <div>
              {label('category', t.category)}
              <select {...a11y('category')} value={form.category} onChange={(e) => set('category', e.target.value as Category)} className={input}>
                <option value="">{t.chooseCategory}</option>
                {CATEGORIES.map((c) => <option key={c} value={c}>{vi.categories[c]}</option>)}
              </select>
              {err('category')}
            </div>
            <div>
              {label('areaSlug', t.area)}
              <select {...a11y('areaSlug')} value={form.areaSlug} onChange={(e) => set('areaSlug', e.target.value)} className={input}>
                <option value="">{t.chooseArea}</option>
                {(areas.data ?? []).map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}
              </select>
              {err('areaSlug')}
            </div>
            <div className="sm:col-span-2">
              {label('address', t.address)}
              <input {...a11y('address')} value={form.address} maxLength={300} onChange={(e) => set('address', e.target.value)} className={input} />
              {err('address')}
            </div>
            <div className="sm:col-span-2">
              {label('description', t.description)}
              <textarea {...a11y('description')} value={form.description} rows={6} maxLength={5000}
                onChange={(e) => set('description', e.target.value)} className={input} />
              {err('description')}
            </div>
            <div>
              {label('avgVisitMinutes', t.avgVisitMinutes)}
              <input {...a11y('avgVisitMinutes')} inputMode="numeric" value={form.avgVisitMinutes}
                onChange={(e) => set('avgVisitMinutes', e.target.value)} className={input} />
              {err('avgVisitMinutes')}
            </div>
            <div>
              {label('priceLevel', t.priceLevel)}
              <select {...a11y('priceLevel')} value={form.priceLevel} onChange={(e) => set('priceLevel', e.target.value)} className={input}>
                {[1, 2, 3, 4].map((n) => <option key={n} value={String(n)}>{'₫'.repeat(n)}</option>)}
              </select>
              {err('priceLevel')}
            </div>
            <div className="sm:col-span-2">
              <label className="inline-flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.indoor} onChange={(e) => set('indoor', e.target.checked)} className="size-4" />
                {t.indoor}
              </label>
            </div>
          </div>
        </section>

        <section aria-labelledby={`${PREFIX}s-coords`} className={card}>
          <h2 id={`${PREFIX}s-coords`} className="text-lg font-bold">{t.sections.coords}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t.mapHint}</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              {label('lat', t.lat)}
              <input {...a11y('lat', ['lat', 'lng'])} inputMode="decimal" value={form.lat} onChange={(e) => set('lat', e.target.value)} className={input} />
            </div>
            <div>
              {label('lng', t.lng)}
              <input {...a11y('lng', ['lat', 'lng'], 'lat')} inputMode="decimal" value={form.lng} onChange={(e) => set('lng', e.target.value)} className={input} />
            </div>
          </div>
          {err('lat', ['lat', 'lng'])}
          <div className="mt-4 h-72 overflow-hidden rounded-2xl border border-border">
            <Suspense fallback={<div className="size-full animate-pulse bg-muted motion-reduce:animate-none" />}>
              <CoordPicker lat={lat} lng={lng} label={t.mapLabel}
                onPick={(la, ln) => setForm((f) => ({ ...f, lat: String(la), lng: String(ln) }))} />
            </Suspense>
          </div>
        </section>

        <fieldset aria-describedby={errors.tagSlugs ? `${PREFIX}tagSlugs-err` : undefined} className={card}>
          <legend className="float-left w-full text-lg font-bold">{t.sections.tags}</legend>
          <div className="clear-both flex flex-wrap gap-2 pt-4">
            {(tags.data ?? []).map((tg) => (
              <label key={tg.slug} className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm has-checked:border-primary has-checked:bg-primary/10">
                <input type="checkbox" id={tg === tags.data?.[0] ? `${PREFIX}tagSlugs` : undefined}
                  checked={form.tagSlugs.includes(tg.slug)} className="size-4"
                  onChange={(e) => set('tagSlugs', e.target.checked
                    ? [...form.tagSlugs, tg.slug] : form.tagSlugs.filter((s) => s !== tg.slug))} />
                {tg.name}
              </label>
            ))}
          </div>
          {err('tagSlugs')}
        </fieldset>

        <section aria-labelledby={`${PREFIX}s-prices`} className={card}>
          <h2 id={`${PREFIX}s-prices`} className="text-lg font-bold">{t.sections.prices}</h2>
          {form.prices.length === 0 && <p className="mt-2 text-sm text-muted-foreground">{t.noPrices}</p>}
          <div className="mt-4 grid gap-4">
            {form.prices.map((p, i) => {
              const k = (f: string) => `prices.${i}.${f}`
              const e = (f: string) => [`prices[${i}].${f}`]
              return (
                <fieldset key={i} className="grid gap-3 rounded-2xl border border-border p-4 sm:grid-cols-2 sm:items-start xl:grid-cols-[10rem_minmax(0,1fr)_8rem_8rem_10rem_auto]">
                  <legend className="sr-only">{`${t.sections.prices} ${i + 1}`}</legend>
                  <div>
                    {label(k('type'), t.priceType)}
                    <select {...a11y(k('type'), [...e('type'), `prices[${i}]`])} value={p.type}
                      onChange={(ev) => setPrice(i, { type: ev.target.value as PriceType })} className={input}>
                      {PRICE_TYPES.map((x) => <option key={x} value={x}>{t.priceTypes[x]}</option>)}
                    </select>
                    {err(k('type'), [...e('type'), `prices[${i}]`])}
                  </div>
                  <div>
                    {label(k('label'), t.priceLabel)}
                    <input {...a11y(k('label'), e('label'))} value={p.label} maxLength={100}
                      onChange={(ev) => setPrice(i, { label: ev.target.value })} className={input} />
                    {err(k('label'), e('label'))}
                  </div>
                  <div>
                    {label(k('minVnd'), t.minVnd)}
                    <input {...a11y(k('minVnd'), e('minVnd'))} inputMode="numeric" value={p.minVnd}
                      onChange={(ev) => setPrice(i, { minVnd: ev.target.value })} className={input} />
                    {err(k('minVnd'), e('minVnd'))}
                  </div>
                  <div>
                    {label(k('maxVnd'), t.maxVnd)}
                    <input {...a11y(k('maxVnd'), e('maxVnd'))} inputMode="numeric" value={p.maxVnd}
                      onChange={(ev) => setPrice(i, { maxVnd: ev.target.value })} className={input} />
                    {err(k('maxVnd'), e('maxVnd'))}
                  </div>
                  <div>
                    {label(k('surveyedAt'), t.surveyedAt)}
                    <input {...a11y(k('surveyedAt'), e('surveyedAt'))} type="date" value={p.surveyedAt} max={today()}
                      onChange={(ev) => setPrice(i, { surveyedAt: ev.target.value })} className={input} />
                    {err(k('surveyedAt'), e('surveyedAt'))}
                  </div>
                  <button type="button" aria-label={t.removePrice(i + 1)} title={t.removePrice(i + 1)}
                    onClick={() => setForm((f) => ({ ...f, prices: f.prices.filter((_, j) => j !== i) }))}
                    className="justify-self-start self-end rounded-full border border-border px-3 py-2 text-sm hover:border-destructive hover:text-destructive xl:mt-6">✕</button>
                </fieldset>
              )
            })}
          </div>
          {err('prices')}
          <button type="button" onClick={() => setForm((f) => ({ ...f, prices: [...f.prices, emptyPrice(today())] }))}
            className={`${btn} mt-4 border border-border hover:border-primary`}>{t.addPrice}</button>
        </section>

        <section aria-labelledby={`${PREFIX}s-hours`} className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id={`${PREFIX}s-hours`} className="text-lg font-bold">{t.sections.hours}</h2>
            <button type="button" className="text-sm font-semibold text-primary hover:underline"
              onClick={() => setForm((f) => ({ ...f, hours: f.hours.map(() => ({ ...f.hours[0] })) }))}>{t.copyMonday}</button>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{t.overnightHint}</p>
          <div className="mt-4 grid gap-2">
            {form.hours.map((h, i) => {
              const day = t.days[i]
              // Lỗi BE đánh số theo các ngày mở cửa đã gửi (theo thứ tự thứ Hai → Chủ nhật)
              const idx = form.hours.slice(0, i).filter((x) => x.open).length
              const fromKeys = [`openingHours[${idx}].open`, `openingHours[${idx}].dow`, `openingHours[${idx}]`]
              const toKeys = [`openingHours[${idx}].close`]
              return (
                <div key={day} className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[9rem_8rem_8rem_1fr] sm:gap-3">
                  <label className="col-span-2 inline-flex items-center gap-2 text-sm font-medium sm:col-span-1">
                    <input type="checkbox" checked={h.open} aria-label={t.openDay(day)} className="size-4"
                      onChange={(e) => setHours(i, { open: e.target.checked })} />
                    {day}
                  </label>
                  {h.open ? (
                    <>
                      <input {...a11y(`hours.${i}.from`, fromKeys, `hours.${i}`)} type="time" value={h.from} aria-label={t.from(day)}
                        onChange={(e) => setHours(i, { from: e.target.value })} className={input} />
                      <input {...a11y(`hours.${i}.to`, toKeys, `hours.${i}`)} type="time" value={h.to} aria-label={t.to(day)}
                        onChange={(e) => setHours(i, { to: e.target.value })} className={input} />
                      <div className="col-span-2 sm:col-span-1">{err(`hours.${i}`, [...fromKeys, ...toKeys])}</div>
                    </>
                  ) : (
                    <span className="col-span-2 -mt-1 text-sm text-muted-foreground sm:col-span-1 sm:mt-0">{t.closed}</span>
                  )}
                </div>
              )
            })}
          </div>
        </section>

        <section aria-labelledby={`${PREFIX}s-extra`} className={card}>
          <h2 id={`${PREFIX}s-extra`} className="text-lg font-bold">{t.sections.extra}</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              {label('imageUrl', t.imageUrl)}
              <input {...a11y('imageUrl')} value={form.imageUrl} maxLength={500} spellCheck={false}
                placeholder="/images/places/ten-dia-diem.jpg" onChange={(e) => set('imageUrl', e.target.value)} className={input} />
              {err('imageUrl')}
            </div>
            <div>
              {label('imageCredit', t.imageCredit)}
              <input {...a11y('imageCredit')} value={form.imageCredit} maxLength={200} onChange={(e) => set('imageCredit', e.target.value)} className={input} />
              {err('imageCredit')}
            </div>
            <div className="sm:col-span-2">
              {label('images', t.images)}
              <textarea {...a11y('images')} value={form.images} rows={3} spellCheck={false} onChange={(e) => set('images', e.target.value)} className={input} />
              {err('images')}
            </div>
            <div>
              {label('highlights', t.highlights)}
              <textarea {...a11y('highlights')} value={form.highlights} rows={4} onChange={(e) => set('highlights', e.target.value)} className={input} />
              {err('highlights')}
            </div>
            <div>
              {label('tips', t.tips)}
              <textarea {...a11y('tips')} value={form.tips} rows={4} onChange={(e) => set('tips', e.target.value)} className={input} />
              {err('tips')}
            </div>
          </div>
        </section>

        <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-border bg-background/95 p-4 backdrop-blur">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              {label('status', t.status)}
              <select {...a11y('status')} value={form.status} onChange={(e) => set('status', e.target.value as FormState['status'])} className={input}>
                <option value="DRAFT">{vi.admin.statuses.DRAFT}</option>
                <option value="PUBLISHED">{vi.admin.statuses.PUBLISHED}</option>
              </select>
            </div>
            <button type="submit" disabled={busy} className={`${btn} bg-accent text-accent-foreground hover:opacity-90`}>
              {save.isPending ? t.saving : t.save}
            </button>
          </div>
          {id !== null && (
            <button type="button" disabled={busy} onClick={() => setConfirmDelete(true)}
              className={`${btn} border border-destructive text-destructive hover:bg-destructive/10`}>{t.delete}</button>
          )}
        </div>
      </form>

      {confirmDelete && current && (
        <Modal title={t.deleteTitle} onClose={() => { if (!remove.isPending) { setConfirmDelete(false); remove.reset() } }}>
          <p className="text-sm">{t.deleteBody(current.name)}</p>
          {remove.isError && <p role="alert" className="mt-3 text-sm text-destructive">{t.deleteFailed}</p>}
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" disabled={remove.isPending} onClick={() => { setConfirmDelete(false); remove.reset() }}
              className={`${btn} border border-border`}>{t.cancel}</button>
            <button type="button" disabled={remove.isPending} onClick={() => remove.mutate(undefined, { onSuccess: () => navigate('/admin/places', { replace: true }) })}
              className={`${btn} bg-destructive text-white hover:opacity-90`}>{remove.isPending ? t.deleting : t.confirmDelete}</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
