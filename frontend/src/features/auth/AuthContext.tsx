import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { authApi } from '@/features/auth/api'
import { tokenStore } from '@/shared/api/auth-token'
import {
  bumpAuthGeneration,
  refreshSession,
  setRefreshedHandler,
  setLoggingOut,
  setSessionExpiredHandler,
  waitForRefresh,
  type AuthResponse,
  type AuthUser,
} from '@/shared/api/client'

interface AuthState {
  user: AuthUser | null
  ready: boolean
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string, displayName: string) => Promise<void>
  logout: () => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [ready, setReady] = useState(false)
  const logoutRef = useRef<Promise<void> | null>(null)

  const apply = useCallback((r: AuthResponse) => {
    bumpAuthGeneration() // hủy kết quả của mọi lần refresh đang bay từ phiên trước
    tokenStore.set(r.accessToken)
    setUser(r.user)
  }, [])

  useEffect(() => {
    setSessionExpiredHandler(() => setUser(null))
    setRefreshedHandler(setUser) // refresh ngầm có thể đổi role/displayName
    let alive = true
    // Khôi phục phiên từ cookie refresh khi tải trang. Nếu BE lỗi tạm thời/chậm thì coi như khách, người dùng đăng nhập lại.
    void refreshSession().then(() => {
      if (alive) setReady(true)
    })
    return () => {
      alive = false
    }
  }, [])

  const value = useMemo<AuthState>(
    () => ({
      user,
      ready,
      login: async (email, password) => apply(await authApi.login({ email, password })),
      register: async (email, password, displayName) =>
        apply(await authApi.register({ email, password, displayName })),
      // Nếu BE lỗi thì giữ nguyên phiên và ném lỗi cho UI báo, vì cookie refresh vẫn còn hiệu lực.
      logout: () => {
        // Bấm đúp/gọi lại khi đang đăng xuất: dùng chung lời gọi đang bay, không gửi thêm /auth/logout
        // và không để lần gọi thứ hai xóa cờ loggingOut của lần đầu.
        if (logoutRef.current) return logoutRef.current
        const run = async () => {
          // Đặt cờ TRƯỚC khi chờ để không có refresh mới nào chen vào giữa; rồi chờ refresh đang bay xong
          // (cookie rt đã xoay vòng) để logout gửi đúng cookie mới nhất.
          setLoggingOut(true)
          try {
            await waitForRefresh()
            await authApi.logout()
            bumpAuthGeneration()
            tokenStore.set(null)
            setUser(null)
          } finally {
            setLoggingOut(false)
            logoutRef.current = null
          }
        }
        return (logoutRef.current = run())
      },
    }),
    [user, ready, apply],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth(): AuthState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth phải nằm trong AuthProvider')
  return v
}
