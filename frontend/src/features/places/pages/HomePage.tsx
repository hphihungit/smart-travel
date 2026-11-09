import { useAreas } from '@/features/places/api'
import { vi } from '@/shared/i18n/vi'

export function HomePage() {
  const { data, isPending, isError } = useAreas()

  return (
    <section className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold">{vi.home.title}</h1>
        <p className="text-slate-600">{vi.home.subtitle}</p>
      </header>

      <div>
        <h2 className="mb-3 text-lg font-semibold">{vi.home.areas}</h2>
        {isPending && <p className="text-slate-500">…</p>}
        {isError && <p role="alert" className="text-red-600">{vi.home.loadError}</p>}
        {data && data.length === 0 && <p className="text-slate-500">{vi.home.noAreas}</p>}
        {data && data.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {data.map((a) => (
              <li key={a.slug} className="rounded-full bg-brand-50 px-3 py-1 text-sm text-brand-700">
                {a.name}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}