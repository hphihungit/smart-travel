import { createBrowserRouter, Outlet, type LoaderFunctionArgs } from 'react-router-dom'
import { AppShellFallback } from '@/app/AppShellFallback'
import { Layout } from '@/app/Layout'
import { NotFoundPage } from '@/app/NotFoundPage'
import { AuthProvider } from '@/features/auth/AuthContext'
import { LoginPage } from '@/features/auth/pages/LoginPage'
import { RegisterPage } from '@/features/auth/pages/RegisterPage'
import { AccountPage } from '@/features/auth/pages/AccountPage'
import { HotelsPage } from '@/features/places/pages/HotelsPage'
import { HomePage } from '@/features/places/pages/HomePage'
import { placeQuery } from '@/features/places/api'
import { PlaceDetailPage } from '@/features/places/pages/PlaceDetailPage'
import { queryClient } from '@/shared/api/queryClient'
import { SearchPage } from '@/features/places/pages/SearchPage'
import { WeatherPage } from '@/features/weather/pages/WeatherPage'
import { AiPlannerPage } from '@/features/planner/pages/AiPlannerPage'
import { PlannerChoosePage } from '@/features/planner/pages/PlannerChoosePage'
import { ManualPlannerPage } from '@/features/planner/pages/ManualPlannerPage'
import { RequireAuth, RequireRole } from '@/features/auth/guards'
import { AdminLayout } from '@/features/admin/components/AdminLayout'
import { AdminPlacesPage } from '@/features/admin/pages/AdminPlacesPage'
import { AdminPlaceEditPage } from '@/features/admin/pages/AdminPlaceEditPage'
import { AdminOverviewPage } from '@/features/admin/pages/AdminOverviewPage'
import { AdminReviewsPage } from '@/features/admin/pages/AdminReviewsPage'
import { AdminUsersPage } from '@/features/admin/pages/AdminUsersPage'
import { ItineraryPage } from '@/features/itinerary/pages/ItineraryPage'
import { SharedItineraryPage } from '@/features/itinerary/pages/SharedItineraryPage'
import { TripsPage } from '@/features/itinerary/pages/TripsPage'
import { ChatPage } from '@/features/chat/pages/ChatPage'
import { PricingPage } from '@/features/pricing/pages/PricingPage'
import { MyPlanPage } from '@/features/pricing/pages/MyPlanPage'
import { CheckoutPage } from '@/features/pricing/pages/CheckoutPage'
import { PaymentStepPage } from '@/features/pricing/pages/PaymentStepPage'
import { SelectedPlanPage } from '@/features/pricing/pages/SelectedPlanPage'
import { PaymentResultPage } from '@/features/pricing/pages/PaymentResultPage'

function Root() {
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  )
}

/**
 * Tải trước dữ liệu địa điểm để trang đã đủ cao khi ScrollRestoration khôi phục vị trí (F5 / Back). Nếu không, router
 * khôi phục ngay lúc trang mới có khung chờ (~1000px) nên vị trí bị kẹp lại (đã tái hiện: 1200 → 108).
 * - Retry theo placeQuery: 4xx không retry (slug sai → 1 request), 5xx/mạng retry 1 lần — loader là nơi duy nhất
 *   fetch khi vào trang (usePlace có retryOnMount:false), nên tắt retry ở đây từng làm lỗi thoáng qua hiện "Thử lại".
 *   Lỗi cuối cùng bỏ qua ở đây: trang tự xử lý qua usePlace (hiện 404 / "Thử lại").
 * - Chờ tối đa PLACE_LOADER_WAIT_MS: BE chậm/treo thì vẫn chuyển trang và hiện khung chờ (api() không có timeout,
 *   chờ vô hạn từng làm trang trắng / link như hỏng — đã tái hiện). Query vẫn chạy tiếp, usePlace nhận kết quả sau.
 *   Đánh đổi: BE chậm hơn ngưỡng này thì F5 khôi phục vị trí cuộn lúc trang mới có khung chờ (vị trí bị kẹp lại).
 */
const PLACE_LOADER_WAIT_MS = 1500

async function placeLoader({ params }: LoaderFunctionArgs) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const load = queryClient
    .ensureQueryData(placeQuery(params.slug ?? ''))
    .catch(() => undefined) // trang tự hiển thị lỗi
  try {
    await Promise.race([load, new Promise((resolve) => { timer = setTimeout(resolve, PLACE_LOADER_WAIT_MS) })])
  } finally {
    clearTimeout(timer)
  }
  return null
}

export const routes = [
  {
    element: <Root />,
    // Ở route gốc để ScrollRestoration (trong Layout) chỉ mount khi đã có dữ liệu; xem AppShellFallback
    hydrateFallbackElement: <AppShellFallback />,
    children: [
      {
        element: <Layout />,
        children: [
          { path: '/', element: <HomePage /> },
          { path: '/search', element: <SearchPage /> },
          {
            path: '/places/:slug',
            element: <PlaceDetailPage />,
            loader: placeLoader,
          },
          { path: '/hotels', element: <HotelsPage /> },
          { path: '/weather', element: <WeatherPage /> },
          { path: '/pricing', element: <PricingPage /> },
          { path: '/checkout/:plan', element: <CheckoutPage /> },
          { path: '/checkout/:plan/pay', element: <PaymentStepPage /> },
          { path: '/payment/result', element: <PaymentResultPage /> },
          { path: '/plans/:plan', element: <SelectedPlanPage /> },
          { path: '/chat', element: <ChatPage /> },
          { path: '/planner', element: <PlannerChoosePage /> },
          { path: '/planner/manual', element: <ManualPlannerPage /> },
          { path: '/planner/ai', element: <AiPlannerPage /> },
          { path: '/share/:token', element: <SharedItineraryPage /> },
          {
            element: <RequireAuth />,
            children: [
              { path: '/account', element: <AccountPage /> },
              { path: '/account/plan', element: <MyPlanPage /> },
              { path: '/trips', element: <TripsPage /> },
              { path: '/itineraries/:id', element: <ItineraryPage /> },
            ],
          },
          {
            // Khu quản trị (D16 địa điểm, D17 tổng quan/review/người dùng); USER thấy trang 403 (PRD US1.3).
            element: <RequireRole role="ADMIN" />,
            children: [
              {
                path: '/admin',
                element: <AdminLayout />,
                children: [
                  { index: true, element: <AdminOverviewPage /> },
                  { path: 'places', element: <AdminPlacesPage /> },
                  { path: 'places/new', element: <AdminPlaceEditPage /> },
                  { path: 'places/:id', element: <AdminPlaceEditPage /> },
                  { path: 'reviews', element: <AdminReviewsPage /> },
                  { path: 'users', element: <AdminUsersPage /> },
                ],
              },
            ],
          },
          // Trang auth nằm trong Layout (có header/footer) theo Figma 10a/10b
          { path: '/login', element: <LoginPage /> },
          { path: '/register', element: <RegisterPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]

export const router = createBrowserRouter(routes)
