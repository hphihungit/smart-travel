import { useEffect, useId, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import searchIcon from '@/assets/figma/icons/search-explore.svg'
import pinIcon from '@/assets/figma/icons/map-pin-small.svg'
import { useAutocomplete } from '@/features/places/api'
import { vi } from '@/shared/i18n/vi'

const t = vi.search
export const AUTOCOMPLETE_DEBOUNCE_MS = 250

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

/**
 * Ô tìm kiếm + gợi ý khi gõ (PRD US2.2, combobox ARIA). Enter khi chưa chọn gợi ý → `onSubmit(q)` (trang kết quả);
 * chọn gợi ý (chuột hoặc ↑↓ + Enter) → mở trang chi tiết.
 */
export function SearchBox({ initial, onSubmit }: { initial: string; onSubmit: (q: string) => void }) {
  const navigate = useNavigate()
  const listId = useId()
  const [q, setQ] = useState(initial)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const debounced = useDebounced(q, AUTOCOMPLETE_DEBOUNCE_MS)
  const { data } = useAutocomplete(debounced)
  // Gợi ý của từ khoá cũ (debounce chưa xong, hoặc ô đã bị xoá dưới 2 ký tự) thì không hiện.
  const items = q.trim().length >= 2 && debounced === q ? (data ?? []) : []
  const show = open && items.length > 0

  // Bộ lọc trên URL đổi từ nơi khác (Đặt lại, Back) → đồng bộ lại ô nhập.
  const [lastInitial, setLastInitial] = useState(initial)
  if (initial !== lastInitial) {
    setLastInitial(initial)
    setQ(initial)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (show && active >= 0) {
      navigate(`/places/${items[active].slug}`)
      return
    }
    setOpen(false)
    onSubmit(q.trim())
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' && items.length) {
      e.preventDefault()
      setOpen(true)
      setActive((a) => (a + 1) % items.length)
    } else if (e.key === 'ArrowUp' && items.length) {
      e.preventDefault()
      setActive((a) => (a <= 0 ? items.length - 1 : a - 1))
    } else if (e.key === 'Escape') {
      setOpen(false)
      setActive(-1)
    }
  }

  return (
    <form role="search" onSubmit={submit} className="relative">
      <div className="flex items-center gap-3 rounded-3xl bg-background p-3 shadow-float">
        <img src={searchIcon} alt="" aria-hidden className="ml-2 h-5 w-5 shrink-0" />
        <input
          role="combobox"
          aria-label={t.searchLabel}
          aria-expanded={show}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={show && active >= 0 ? `${listId}-${active}` : undefined}
          value={q}
          maxLength={100}
          onChange={(e) => {
            setQ(e.target.value)
            setOpen(true)
            setActive(-1)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          placeholder={t.placeholder}
          className="h-10 min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-foreground/50"
        />
      </div>
      {show && (
        <ul id={listId} role="listbox" aria-label={t.suggestions}
          className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-3xl border bg-background py-2 shadow-pop">
          {items.map((it, i) => (
            <li key={it.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              // mousedown thay vì click: chạy trước blur của ô nhập
              onMouseDown={(e) => {
                e.preventDefault()
                navigate(`/places/${it.slug}`)
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center justify-between gap-3 px-5 py-2.5 text-sm ${i === active ? 'bg-muted' : ''}`}>
              <span className="font-medium">{it.name}</span>
              <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                <img src={pinIcon} alt="" aria-hidden className="h-3.5 w-3.5" />
                {it.area.name}
              </span>
            </li>
          ))}
        </ul>
      )}
    </form>
  )
}
