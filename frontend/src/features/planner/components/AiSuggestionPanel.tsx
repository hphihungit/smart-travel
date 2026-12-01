import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { streamChat, useAiStatus } from '@/features/chat/api'
import type { ItineraryItem, PlaceCard } from '@/shared/api/types'
import { PlaceImage } from '@/features/places/components/PlaceImage'

type Slot = ItineraryItem['slot']
const SLOT_LABEL: Record<Slot, string> = { MORNING: 'Buổi sáng', AFTERNOON: 'Buổi chiều', EVENING: 'Buổi tối' }
const QUICK_PROMPTS = ['Rẻ hơn', 'Trong nhà (trời mưa)', 'Gần khách sạn']

export function AiSuggestionPanel({ day, days, people, selectedNames, onSelectDay, onAdd }: {
  day: number
  days: number
  people: number
  selectedNames: string[]
  onSelectDay: (day: number) => void
  onAdd: (place: PlaceCard, day: number, slot: Slot) => void
}) {
  const status = useAiStatus()
  const [targetDay, setTargetDay] = useState(day)
  const [slot, setSlot] = useState<Slot>('AFTERNOON')
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [places, setPlaces] = useState<PlaceCard[]>([])
  const [sessionId, setSessionId] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [panelOpen, setPanelOpen] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const online = status.data?.online === true

  useEffect(() => () => abortRef.current?.abort(), [])

  async function ask(prompt: string) {
    if (!online || busy) return
    const context = `Tôi đang tự lập lịch trình Đà Nẵng ${days} ngày. Hãy gợi ý 3 địa điểm phù hợp cho ngày ${targetDay + 1}, ${SLOT_LABEL[slot]}, nhóm ${people} người.`
    const existing = selectedNames.length ? ` Các địa điểm đã có: ${selectedNames.slice(0, 8).join(', ')}.` : ''
    const controller = new AbortController()
    abortRef.current?.abort()
    abortRef.current = controller
    setBusy(true)
    setAnswer('')
    setPlaces([])
    setError('')
    try {
      await streamChat({ ...(sessionId ? { sessionId } : {}), message: `${context}${existing}${prompt.trim() ? ` Yêu cầu thêm: ${prompt.trim()}` : ''}`.slice(0, 500) }, {
        onMeta: (meta) => setSessionId(meta.sessionId),
        onToken: (token) => setAnswer((old) => old + token),
        onDone: (done) => {
          setPlaces(done.places)
          setPanelOpen(true)
        },
        onError: (code) => setError(code === 'AI_UNAVAILABLE' ? 'AI hiện chưa sẵn sàng. Hãy thử lại sau.' : 'AI chưa trả được gợi ý. Hãy thử đổi yêu cầu.'),
      }, controller.signal)
    } catch {
      if (!controller.signal.aborted) setError('Không kết nối được với AI. Vui lòng thử lại.')
    } finally {
      if (abortRef.current === controller) abortRef.current = null
      setBusy(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!question.trim()) return
    const prompt = question
    setQuestion('')
    void ask(prompt)
  }

  function chooseDay(next: number) {
    setTargetDay(next)
    onSelectDay(next)
  }

  return <>
    <section className="overflow-hidden rounded-3xl border bg-white shadow-card">
      <div className="flex items-center gap-2.5 bg-navy px-4 py-3.5 text-white">
        <span className="grid size-9 place-items-center rounded-xl bg-turquoise text-lg text-white" aria-hidden>✦</span>
        <div className="min-w-0 flex-1"><h2 className="font-extrabold">AI gợi ý thêm</h2><p className="text-[11px] text-white/70">Theo lịch trình bạn đã chọn</p></div>
        <span className={`size-2.5 rounded-full ${online ? 'bg-emerald-400' : 'bg-sunset'}`} aria-label={online ? 'AI trực tuyến' : 'AI ngoại tuyến'} />
      </div>
      <div className="p-4">
      <p className="mt-3 text-xs leading-5 text-muted-foreground">Nhận gợi ý cho <strong className="text-foreground">Ngày {targetDay + 1}</strong>, {SLOT_LABEL[slot].toLowerCase()}.</p>
      <div className="mt-3 flex gap-1.5" role="group" aria-label="Buổi cần gợi ý">
        {(Object.keys(SLOT_LABEL) as Slot[]).map((value) => <button key={value} type="button" onClick={() => setSlot(value)} className={`flex-1 rounded-full px-2 py-1.5 text-[10px] font-bold ${slot === value ? 'bg-primary text-white' : 'bg-[#f1f5f7] text-muted-foreground'}`}>{SLOT_LABEL[value].replace('Buổi ', '')}</button>)}
      </div>
      {!online ? <div className="mt-3 text-xs text-muted-foreground">{status.isPending ? 'Đang kiểm tra AI…' : <>AI đang ngoại tuyến. <Link to="/chat" className="font-bold text-primary">Mở Chat AI</Link></>}</div> : <form onSubmit={submit} className="mt-3 space-y-2">
        <textarea rows={2} maxLength={300} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ví dụ: nơi phù hợp cho gia đình có trẻ nhỏ…" aria-label="Yêu cầu gợi ý từ AI" className="w-full resize-y rounded-xl border px-3 py-2.5 text-xs leading-5 outline-none focus:border-primary" />
        <div className="flex items-center justify-between"><span className="text-[10px] text-muted-foreground">{error || (busy ? 'AI đang tìm gợi ý…' : 'Gợi ý sẽ mở ở bảng bên phải')}</span><button type="submit" disabled={busy || !question.trim()} className="rounded-full bg-primary px-3.5 py-2 text-[11px] font-bold text-white disabled:opacity-50">{busy ? 'Đang tìm…' : 'Gửi yêu cầu'}</button></div>
      </form>}
      </div>
    </section>

    {panelOpen && <div className="fixed inset-0 z-[100]">
      <button type="button" aria-label="Đóng bảng gợi ý AI" onClick={() => setPanelOpen(false)} className="fixed inset-0 bg-[#071c33]/45 backdrop-blur-[1px]" />
      <aside aria-label="AI gợi ý thêm" style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 410, maxWidth: 'calc(100vw - 20px)' }} className="flex flex-col border-l bg-white shadow-2xl">
        <header className="flex items-center gap-3 border-b border-white/10 bg-navy px-5 py-4 text-white">
          <span className="grid size-10 place-items-center rounded-xl bg-turquoise text-lg text-white" aria-hidden>✦</span>
          <div className="min-w-0 flex-1"><h2 className="font-extrabold">AI gợi ý thêm</h2><p className="text-[11px] text-white/70">Dựa trên lịch trình bạn đã tự sắp xếp</p></div>
          <button type="button" onClick={() => setPanelOpen(false)} aria-label="Đóng" className="grid size-8 place-items-center rounded-full border border-white/25 text-white/80 hover:bg-white/10">×</button>
        </header>
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
          <div className="flex rounded-full bg-[#eef4f7] p-1" role="tablist" aria-label="Chọn ngày cần gợi ý">{Array.from({ length: days }, (_, index) => <button key={index} type="button" role="tab" aria-selected={targetDay === index} onClick={() => chooseDay(index)} className={`flex-1 rounded-full px-2 py-2 text-xs font-semibold ${targetDay === index ? 'bg-primary text-white' : 'text-muted-foreground'}`}>Ngày {index + 1}</button>)}</div>
          <div className="rounded-2xl bg-[#e3f6fd] px-3.5 py-3 text-xs leading-5 text-navy"><strong>Ngày {targetDay + 1} · {SLOT_LABEL[slot].toLowerCase()}.</strong> Gợi ý theo lịch hiện tại cho nhóm {people} người.</div>
          <div className="flex gap-1.5">{(Object.keys(SLOT_LABEL) as Slot[]).map((value) => <button key={value} type="button" onClick={() => setSlot(value)} className={`flex-1 rounded-full px-2 py-1.5 text-[10px] font-bold ${slot === value ? 'bg-primary text-white' : 'bg-[#f1f5f7] text-muted-foreground'}`}>{SLOT_LABEL[value].replace('Buổi ', '')}</button>)}</div>
          {answer && <div className="rounded-2xl bg-[#e3f6fd] p-3.5 text-xs leading-5"><p className="whitespace-pre-wrap">{answer}</p></div>}
          {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-destructive">{error}</p>}
          {!!places.length && <div className="space-y-2.5">{places.map((place) => <article key={place.id} className="rounded-2xl border p-2.5"><div className="flex items-center gap-2.5">
            <PlaceImage src={place.imageUrl} name={place.name} category={place.category} className="size-12 shrink-0 rounded-xl object-cover" />
            <div className="min-w-0 flex-1"><p className="truncate text-xs font-extrabold text-navy">{place.name}</p><p className="mt-0.5 truncate text-[10px] text-muted-foreground">{place.area.name} · ★ {place.avgRating.toFixed(1)}</p><p className="mt-1 text-[10px] font-semibold text-primary">{place.priceFrom ? `Từ ${place.priceFrom.toLocaleString('vi-VN')}đ/người` : 'Miễn phí'}</p></div>
            <button type="button" onClick={() => onAdd(place, targetDay, slot)} className="rounded-full bg-primary px-3 py-1.5 text-[10px] font-bold text-white">＋ Thêm</button>
          </div></article>)}</div>}
        </div>
        <footer className="space-y-3 border-t px-4 py-3">
          <div className="flex flex-wrap gap-1.5">{QUICK_PROMPTS.map((prompt) => <button key={prompt} type="button" onClick={() => void ask(prompt)} disabled={!online || busy} className="rounded-full border px-3 py-1.5 text-[10px] font-semibold hover:border-primary hover:text-primary disabled:opacity-50">{prompt}</button>)}</div>
          <form onSubmit={submit} className="flex items-center gap-2 rounded-full border px-3 py-1.5 focus-within:border-primary"><input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={300} placeholder="Yêu cầu khác…" aria-label="Yêu cầu gợi ý khác" className="min-w-0 flex-1 bg-transparent py-1 text-xs outline-none" /><button type="submit" aria-label="Gửi yêu cầu" disabled={!online || busy || !question.trim()} className="grid size-8 place-items-center rounded-full bg-sunset text-white disabled:opacity-50">➤</button></form>
          <div className="flex gap-2"><button type="button" onClick={() => setPanelOpen(false)} className="flex-1 rounded-full border px-4 py-2.5 text-xs font-bold">Đóng</button><button type="button" disabled={!places.length} onClick={() => places.forEach((place) => onAdd(place, targetDay, slot))} className="flex-[1.5] rounded-full bg-sunset px-4 py-2.5 text-xs font-bold text-white shadow-btn disabled:opacity-50">✓ Thêm {places.length} gợi ý phù hợp</button></div>
        </footer>
      </aside>
    </div>}
  </>
}
