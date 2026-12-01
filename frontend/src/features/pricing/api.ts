import { api } from '@/shared/api/client'

export type PaymentProvider = 'VNPAY' | 'MOMO'
export interface CheckoutSession { orderRef: string; checkoutUrl: string; plan: string; amount: number; provider: PaymentProvider }
export interface PaymentStatus { orderRef: string; plan: string; provider: PaymentProvider; amount: number; status: 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED'; createdAt: string; paidAt: string | null; receiptEmailSent: boolean }
export interface MyPlan { plan: 'FREE' | 'PLUS' | 'PREMIUM'; expiresAt: string | null; source: 'FREE' | 'PREVIEW' | 'PAID' }

export function startCheckout(plan: string, provider: PaymentProvider) {
  return api<CheckoutSession>('/payments/checkout', { method: 'POST', body: JSON.stringify({ plan, provider }) })
}
export function getPaymentStatus(ref: string) { return api<PaymentStatus>(`/payments/${encodeURIComponent(ref)}`) }
export function getMyPlan() { return api<MyPlan>('/payments/plan') }
export function completePlanSelection(plan: string) {
  return api<MyPlan>('/payments/demo/complete', { method: 'POST', body: JSON.stringify({ plan }) })
}
