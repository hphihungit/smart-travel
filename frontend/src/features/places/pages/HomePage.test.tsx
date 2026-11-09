import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi as vitest } from 'vitest'
import { HomePage } from '@/features/places/pages/HomePage'

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <HomePage />
    </QueryClientProvider>,
  )
}

describe('HomePage', () => {
  afterEach(() => vitest.unstubAllGlobals())

  it('hiển thị các khu vực lấy từ API', async () => {
    vitest.stubGlobal(
      'fetch',
      vitest.fn().mockResolvedValue(
        new Response(JSON.stringify([{ slug: 'son-tra', name: 'Sơn Trà', zone: 'TRUNG_TAM', lat: 16.1, lng: 108.3 }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )
    renderPage()
    expect(await screen.findByText('Sơn Trà')).toBeInTheDocument()
  })

  it('báo lỗi khi API lỗi', async () => {
    vitest.stubGlobal('fetch', vitest.fn().mockResolvedValue(new Response('{}', { status: 500 })))
    renderPage()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})