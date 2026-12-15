import { useState } from 'react'
import { Link } from 'react-router-dom'
import heroImg from '@/assets/hero.jpg'
import { PlaceImage } from '@/features/places/components/PlaceImage'
import { useForecast, useWeatherSuggestions } from '@/features/weather/api'
import { Icon } from '@/features/weather/icons'
import { clockTime, dayLabel, iconColor, longDate, temp, wmoInfo, type TempUnit } from '@/features/weather/weather'
import type { CurrentWeather, DayForecast, PlaceCard } from '@/shared/api/types'
import { formatPriceFrom, NO_PRICE } from '@/shared/format'
import { vi } from '@/shared/i18n/vi'

const t = vi.weather
const card = 'rounded-card border border-border bg-background shadow-card'

/** /weather (PRD US6.1, Figma "08 · Thời tiết Đà Nẵng"). Open-Meteo lỗi: hiện thông báo + "Thử lại" thay cho thời tiết, dự báo và gợi ý. */
export function WeatherPage() {
  const [unit, setUnit] = useState<TempUnit>('C')
  // Ngày ở tiêu đề: lấy một lần khi mở trang
  const [now] = useState(() => new Date())
  const forecast = useForecast()
  const suggestions = useWeatherSuggestions()
  const fc = forecast.data
  const retry = () => {
    void forecast.refetch()
    if (suggestions.isError) void suggestions.refetch()
  }

  return (
    <div className="pb-16">
      <section className="relative overflow-hidden text-primary-foreground">
        <img src={heroImg} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-ocean opacity-85" />
        <div className="relative container-page flex flex-wrap items-end justify-between gap-4 pt-10 pb-32 sm:pt-12">
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-[0.12em] uppercase opacity-90">{t.eyebrow}</p>
            <h1 className="mt-2 text-3xl font-bold sm:text-5xl">{longDate(now)}</h1>
            <p className="mt-2 text-sm opacity-90 sm:text-base">
              {fc ? t.updated(clockTime(fc.current.updatedAt)) : t.source}
            </p>
          </div>
          <UnitToggle unit={unit} onChange={setUnit} />
        </div>
      </section>

      <div className="relative container-page -mt-24 space-y-6">
        {forecast.isError ? (
          <ForecastUnavailable onRetry={retry} retrying={forecast.isFetching} />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.25fr_1fr]">
            {fc ? (
              <CurrentCard current={fc.current} today={fc.days[0]} unit={unit} />
            ) : (
              <div className={`${card} h-72 animate-pulse bg-muted`} aria-busy="true" aria-label={t.loading} />
            )}
            <SuggestionsCard query={suggestions} />
          </div>
        )}

        {fc && <ForecastStrip days={fc.days} unit={unit} />}
        <ClimateSection unit={unit} />
      </div>
    </div>
  )
}

function UnitToggle({ unit, onChange }: { unit: TempUnit; onChange: (u: TempUnit) => void }) {
  return (
    <div role="group" aria-label={t.unit} className="flex rounded-full bg-white/20 p-1 backdrop-blur">
      {(['C', 'F'] as const).map((u) => (
        <button key={u} type="button" aria-pressed={unit === u} onClick={() => onChange(u)}
          className={`h-10 w-14 rounded-full text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-white ${
            unit === u ? 'bg-background text-primary shadow-btn' : 'text-primary-foreground hover:bg-white/10'}`}>
          °{u}
        </button>
      ))}
    </div>
  )
}

function CurrentCard({ current, today, unit }: {
  current: CurrentWeather
  today: DayForecast | undefined
  unit: TempUnit
}) {
  const info = wmoInfo(current.code)
  const rainProb = current.rainProb ?? today?.rainProb ?? null
  const stats = [
    { icon: 'droplet' as const, label: t.rainProb, value: rainProb == null ? '—' : `${rainProb}%` },
    { icon: 'droplet' as const, label: t.humidity, value: `${current.humidity}%` },
    { icon: 'wind' as const, label: t.wind, value: `${Math.round(current.windKmh)} km/h` },
    ...(today ? [{ icon: 'sun' as const, label: t.lowHigh, value: `${temp(today.tMin, unit)}° / ${temp(today.tMax, unit)}°` }] : []),
  ]
  return (
    <section aria-labelledby="weather-now" className={`${card} p-6 sm:p-7`}>
      <h2 id="weather-now" className="sr-only">{t.now}</h2>
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <Icon name="pin" className="h-4 w-4" />{t.location}
      </p>
      <div className="mt-4 flex items-center gap-5">
        <span className={iconColor(info.icon)}><Icon name={info.icon} className="h-16 w-16 sm:h-20 sm:w-20" /></span>
        <div>
          <p className="text-6xl leading-none font-bold sm:text-7xl">{temp(current.temp, unit)}°</p>
          <p className="mt-2 text-base font-medium">{info.label} · {t.feelsLike(temp(current.feelsLike, unit))}</p>
        </div>
      </div>
      <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((st) => (
          <div key={st.label} className="rounded-2xl bg-muted p-3.5">
            <dt className="text-xs text-muted-foreground">
              <Icon name={st.icon} className={`mb-1.5 h-4 w-4 ${st.icon === 'sun' ? 'text-sunset' : 'text-primary'}`} />
              {st.label}
            </dt>
            <dd className="mt-1 text-lg font-bold">{st.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function ForecastUnavailable({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  return (
    <section role="status" className={`${card} flex flex-col justify-center gap-3 p-6 sm:p-7`}>
      <span className="text-muted-foreground"><Icon name="cloud" className="h-12 w-12" /></span>
      <h2 className="text-xl font-semibold">{t.unavailableTitle}</h2>
      <p className="text-sm text-muted-foreground">{t.unavailableBody}</p>
      <button type="button" onClick={onRetry} disabled={retrying}
        className="mt-1 self-start rounded-full border border-primary px-5 py-2 text-sm font-semibold text-primary hover:bg-primary/5 disabled:opacity-60">
        {retrying ? t.retrying : t.retry}
      </button>
    </section>
  )
}

function SuggestionsCard({ query }: { query: ReturnType<typeof useWeatherSuggestions> }) {
  const data = query.data
  const subtitle = !data ? t.suggestHint : data.rainy ? t.todayRainy : t.todayDry
  return (
    <section aria-labelledby="weather-suggest" className={`${card} flex flex-col p-6`}>
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-ocean text-primary-foreground">
          <Icon name="sparkles" className="h-5 w-5" />
        </span>
        <div>
          <h2 id="weather-suggest" className="text-lg font-semibold">{t.suggestTitle}</h2>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </div>
      <div className="mt-4 flex-1 space-y-3" aria-busy={query.isPending}>
        {query.isPending && [0, 1, 2].map((i) => <div key={i} className="h-[78px] animate-pulse rounded-2xl bg-muted" />)}
        {query.isError && (
          <p className="text-sm text-muted-foreground">
            {t.suggestError}{' '}
            <button type="button" onClick={() => query.refetch()} className="font-semibold text-primary underline">{t.retry}</button>
          </p>
        )}
        {data && data.places.length === 0 && <p className="text-sm text-muted-foreground">{t.suggestEmpty}</p>}
        {data?.places.map((p) => <SuggestionRow key={p.id} place={p} />)}
      </div>
      <Link to="/chat" className="mt-4 flex items-center justify-center gap-2 rounded-full border border-primary px-5 py-3 text-sm font-semibold text-primary hover:bg-primary/5">
        <Icon name="sparkles" className="h-4 w-4" />{data?.rainy ? t.askAiRain : t.askAi}
      </Link>
    </section>
  )
}

function SuggestionRow({ place }: { place: PlaceCard }) {
  const price = formatPriceFrom(place.priceFrom, place.tags) ?? NO_PRICE
  return (
    <article className="relative flex items-center gap-3 rounded-2xl border border-border p-2.5 pr-4 transition hover:border-primary/40 hover:shadow-soft">
      <PlaceImage src={place.imageUrl} name={place.name} category={place.category}
        className="h-14 w-14 shrink-0 rounded-xl object-cover text-[10px]" />
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-sm font-semibold">
          <Link to={`/places/${place.slug}`} className="after:absolute after:inset-0">{place.name}</Link>
        </h3>
        <p className="truncate text-xs text-muted-foreground">
          {vi.categories[place.category]} · {place.area.name}{place.indoor ? ` · ${t.indoor}` : ''}
        </p>
      </div>
      <p className={`shrink-0 text-sm font-semibold ${price === NO_PRICE ? 'text-muted-foreground' : 'text-primary'}`}>{price}</p>
    </article>
  )
}

function ForecastStrip({ days, unit }: { days: DayForecast[]; unit: TempUnit }) {
  return (
    <section aria-labelledby="weather-7d" className={`${card} p-6`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="weather-7d" className="text-2xl font-bold">{t.forecastTitle(days.length)}</h2>
        <p className="text-xs text-muted-foreground">{t.forecastHint}</p>
      </div>
      <ol className="mt-5 flex snap-x gap-3 overflow-x-auto pb-1 lg:grid lg:grid-cols-7 lg:overflow-visible">
        {days.map((d, i) => {
          const info = wmoInfo(d.code)
          const label = dayLabel(d.date, i)
          return (
            <li key={d.date} aria-current={i === 0 ? 'date' : undefined}
              className={`relative flex min-w-[112px] snap-start flex-col items-center gap-1.5 rounded-2xl border p-4 text-center ${
                i === 0 ? 'border-primary bg-ocean-soft' : 'border-border'}`}>
              <p className="text-base font-semibold">{label.name}</p>
              <p className="text-xs text-muted-foreground">{label.short}</p>
              <span className={`my-1.5 ${iconColor(info.icon)}`}><Icon name={info.icon} className="h-7 w-7" /></span>
              <p className="text-xs font-medium">{info.label}</p>
              <p className="text-lg font-semibold whitespace-nowrap">
                <span className="sr-only">{t.lowHigh} </span>{temp(d.tMin, unit)}° <span className="font-normal text-muted-foreground">/</span> {temp(d.tMax, unit)}°
              </p>
              <p className="flex items-center gap-1 text-xs text-primary">
                <Icon name="droplet" className="h-3 w-3" />
                <span className="sr-only">{t.rainProb} </span>{d.rainProb == null ? '—' : `${d.rainProb}%`}
              </p>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

const CLIMATE_NORMALS = [
  { month: 'T1', min: 19.7, max: 25.2, rain: 83 }, { month: 'T2', min: 20.4, max: 26.3, rain: 22 },
  { month: 'T3', min: 22.1, max: 28.4, rain: 36 }, { month: 'T4', min: 24.0, max: 30.9, rain: 50 },
  { month: 'T5', min: 25.4, max: 33.4, rain: 71 }, { month: 'T6', min: 26.3, max: 34.9, rain: 68 },
  { month: 'T7', min: 26.0, max: 34.4, rain: 92 }, { month: 'T8', min: 25.8, max: 34.0, rain: 167 },
  { month: 'T9', min: 24.8, max: 32.0, rain: 394 }, { month: 'T10', min: 23.7, max: 29.6, rain: 658 },
  { month: 'T11', min: 22.5, max: 27.7, rain: 486 }, { month: 'T12', min: 20.5, max: 25.3, rain: 272 },
]

function ClimateSection({ unit }: { unit: TempUnit }) {
  const line = CLIMATE_NORMALS.map((entry, i) => `${25 + i * 50},${130 - (entry.max - 25) * 7}`).join(' ')
  return (
    <section className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
      <div className={`${card} p-5 sm:p-6`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div><h2 className="text-xl font-bold">Khí hậu theo tháng</h2><p className="mt-1 text-xs text-muted-foreground">Nhiệt độ cao nhất và lượng mưa trung bình tại Đà Nẵng</p></div>
          <span className="text-[11px] text-muted-foreground">Chuẩn khí hậu 1991–2020</span>
        </div>
        <div className="mt-5 rounded-2xl bg-[#f7fafb] px-2 pt-3 sm:px-4">
          <div className="relative h-40" role="img" aria-label="Biểu đồ nhiệt độ và lượng mưa trung bình theo tháng tại Đà Nẵng">
            <div className="absolute inset-0 grid grid-rows-4">
              {[0, 1, 2, 3].map((line) => <div key={line} className="border-t border-dashed border-border/70" />)}
            </div>
            <div className="absolute inset-x-0 bottom-0 top-2 grid grid-cols-12 items-end gap-1 sm:gap-2">
              {CLIMATE_NORMALS.map((entry) => <div key={entry.month} className="flex h-full items-end justify-center">
                <span className="w-2/3 rounded-t bg-turquoise/75 sm:w-3/5" style={{ height: `${Math.max(6, entry.rain / 658 * 88)}%` }} />
              </div>)}
            </div>
            <svg viewBox="0 0 600 160" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
              <polyline points={line} fill="none" stroke="var(--color-sunset)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
              {CLIMATE_NORMALS.map((entry, i) => <circle key={entry.month} cx={25 + i * 50} cy={130 - (entry.max - 25) * 7} r="3" fill="var(--color-sunset)" vectorEffect="non-scaling-stroke" />)}
            </svg>
          </div>
          <div className="grid grid-cols-12 gap-1 pb-2 text-center text-[9px] text-muted-foreground sm:text-[10px]">
            {CLIMATE_NORMALS.map((entry) => <span key={entry.month}>{entry.month}</span>)}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-sunset" />Nhiệt độ cao nhất (°{unit})</span>
          <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-turquoise" />Lượng mưa (mm)</span>
          <span className="ml-auto">{temp(Math.min(...CLIMATE_NORMALS.map((x) => x.max)), unit)}°–{temp(Math.max(...CLIMATE_NORMALS.map((x) => x.max)), unit)}°</span>
        </div>
      </div>

      <aside className="flex flex-col justify-between overflow-hidden rounded-card bg-navy p-6 text-cloud shadow-card sm:p-7">
        <div>
          <p className="text-xs font-bold tracking-[.16em] text-turquoise">MÙA DU LỊCH GỢI Ý</p>
          <h2 className="mt-3 text-3xl font-extrabold">Tháng 1 – 7</h2>
          <p className="mt-3 text-sm leading-6 text-cloud/75">Thời tiết thường khô ráo hơn, lượng mưa thấp hơn giai đoạn cuối năm. Phù hợp để khám phá biển và các điểm ngoài trời.</p>
        </div>
        <div className="mt-6">
          <div className="grid grid-cols-12 gap-1" aria-label="Mức lượng mưa tương đối theo tháng">
            {CLIMATE_NORMALS.map((entry, i) => <span key={entry.month} title={`${entry.month}: ${entry.rain} mm`} className={`h-3 rounded-sm ${i < 7 ? 'bg-turquoise' : 'bg-cloud/20'}`} />)}
          </div>
          <div className="mt-2 flex justify-between text-[10px] text-cloud/60"><span>Tháng 1</span><span>Tháng 12</span></div>
          <Link to="/planner/ai" className="mt-5 flex items-center justify-center rounded-full bg-sunset px-5 py-3 text-sm font-bold text-white shadow-btn transition hover:brightness-110">Lập lịch trình cho mùa đẹp</Link>
        </div>
      </aside>
    </section>
  )
}
