import type { ReactNode } from 'react'
import hero from '@/assets/hero.jpg'
import { Logo } from '@/components/site/Logo'

// Form nằm giữa trang trên nền ảnh biển (phủ gradient hero), thẻ trắng bo tròn như thiết kế Lovable.
export function AuthShell({ eyebrow, title, subtitle, children }: { eyebrow: string; title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-10">
      <img src={hero} alt="" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-hero" />
      <div className="absolute inset-0 bg-navy/30" />
      <div className="relative w-full max-w-md rounded-3xl bg-background p-8 shadow-float">
        <div className="mb-6">
          <Logo />
        </div>
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-1 text-2xl font-bold text-navy">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  )
}
