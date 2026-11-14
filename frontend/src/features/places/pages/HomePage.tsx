import { HeroSearch } from '@/features/places/pages/home/HeroSearch'
import {
  AiIntroSection,
  FaqCtaSection,
  PlannerPreviewSection,
  PricingSection,
  WhySection,
} from '@/features/places/pages/home/Sections'

/**
 * Trang chủ theo Figma frame "01 · Trang chủ".
 * Các khối cần dữ liệu thật (Điểm đến nổi bật, Khám phá theo sở thích, Ẩm thực, Lịch trình mẫu,
 * Câu chuyện, số liệu thống kê) chờ Place API/`/stats/public` và sẽ thêm ở D5; không hiển thị số giả.
 */
export function HomePage() {
  return (
    <>
      <HeroSearch />
      <AiIntroSection />
      <PlannerPreviewSection />
      <WhySection />
      <PricingSection />
      <FaqCtaSection />
    </>
  )
}
