import { tokenStore } from '@/shared/api/auth-token'

export interface ProblemDetail {
  status: number
  title?: string
  detail?: string
  code?: string
  errors?: { field: string; message: string }[]
}

export class ApiError extends Error {
  readonly problem: ProblemDetail

  constructor(problem: ProblemDetail) {
    super(problem.detail ?? problem.title ?? `HTTP ${problem.status}`)
    this.problem = problem
  }
}

const BASE = '/api/v1'
const REFRESH_TIMEOUT_MS = 10_000

export interface AuthUser {
  id: number
  email: string
  displayName: string
  role: 'USER' | 'ADMIN'
}
export interface AuthResponse {
  accessToken: string
  user: AuthUser
}

async function raw(path: string, init?: RequestInit): Promise<Response> {
  // Không gửi Bearer tới /auth/*: BE (resource server) trả 401 nếu token đính kèm đã hết hạn,
  // kể cả với endpoint permitAll (login/register/refresh/logout). Các endpoint này không cần token.
  const token = path.startsWith('/auth/') ? null : tokenStore.get()
  return fetch(`${BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  })
}

async function toError(res: Response): Promise<ApiError> {
  const body = (await res.json().catch(() => ({}))) as Partial<ProblemDetail>
  return new ApiError({ ...body, status: res.status })
}

// "Thế hệ" phiên: tăng mỗi khi đăng nhập/đăng xuất. Một lần refresh bắt đầu ở thế hệ cũ sẽ bị bỏ kết quả,
// để không khôi phục token sau logout hay xóa token của phiên vừa đăng nhập.
let generation = 0
export const bumpAuthGeneration = () => {
  generation++
}

// Gộp các lần refresh đồng thời thành một lời gọi (BE xoay vòng token; gọi song song dễ bị coi là dùng lại).
let refreshing: Promise<AuthResponse | null> | null = null

/** Chờ lần refresh đang bay (nếu có) kết thúc, kể cả khi nó lỗi. */
export const waitForRefresh = async (): Promise<void> => {
  await refreshing
}

// Khi đang đăng xuất không được bắt đầu refresh mới: response refresh có thể Set-Cookie `rt` mới
// sau khi logout đã xóa cookie, làm phiên "sống lại" (BE không thu hồi cookie mới hơn khi logout bằng cookie cũ).
let loggingOut = false
export const setLoggingOut = (v: boolean) => {
  loggingOut = v
}

export function refreshSession(): Promise<AuthResponse | null> {
  if (loggingOut) return Promise.resolve(null)
  if (refreshing) return refreshing
  const run = async (): Promise<AuthResponse | null> => {
    const startedAt = generation
    try {
      const res = await fetch(`${BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS),
      })
      if (!res.ok) {
        // Chỉ coi là hết phiên khi BE từ chối (401/403); lỗi 5xx tạm thời không được đăng xuất người dùng.
        if ((res.status === 401 || res.status === 403) && startedAt === generation) tokenStore.set(null)
        return null
      }
      const data = (await res.json()) as AuthResponse
      if (startedAt !== generation) return null
      tokenStore.set(data.accessToken)
      onRefreshed(data.user)
      return data
    } catch {
      // Lỗi mạng hoặc quá thời gian chờ: giữ nguyên token hiện có.
      return null
    }
  }
  // Dọn bằng .finally (chạy bất đồng bộ, SAU khi đã gán) để lỗi đồng bộ trong run() không làm kẹt `refreshing`.
  const p: Promise<AuthResponse | null> = run().finally(() => {
    if (refreshing === p) refreshing = null
  })
  refreshing = p
  return p
}

let onSessionExpired: () => void = () => {}
export const setSessionExpiredHandler = (fn: () => void) => {
  onSessionExpired = fn
}

let onRefreshed: (user: AuthUser) => void = () => {}
export const setRefreshedHandler = (fn: (user: AuthUser) => void) => {
  onRefreshed = fn
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const usedToken = tokenStore.get()
  let res = await raw(path, init)
  // 401 khi đang có token: refresh một lần rồi gọi lại. Bỏ qua các endpoint /auth/*.
  if (res.status === 401 && !path.startsWith('/auth/') && usedToken) {
    const current = tokenStore.get()
    if (current && current !== usedToken) {
      // Một request khác đã refresh xong: dùng token mới, không xoay vòng thêm lần nữa.
      res = await raw(path, init)
    } else {
      const session = await refreshSession()
      const now = tokenStore.get()
      // Có phiên mới (từ refresh này, hoặc người dùng vừa đăng nhập trong lúc chờ) thì gọi lại với token hiện tại.
      if (session || (now && now !== usedToken)) res = await raw(path, init)
      else if (!now) onSessionExpired()
    }
  }
  if (!res.ok) throw await toError(res)
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}
