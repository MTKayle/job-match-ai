import { apiClient } from "@/lib/api-client";

export interface BillingPlanResponse {
  id: string;
  name: string;
  description: string | null;
  targetRole: "CANDIDATE" | "RECRUITER" | string;
  planTier: "FREE" | "PRO" | "ADDON" | string;
  priceVnd: number;
  billingCycle: "MONTHLY" | "ONE_TIME" | string;
  quotas: Record<string, number>;
  quotaPeriods: Record<string, string>;
  features: Record<string, boolean>;
  displayOrder: number;
}

export interface QuotaBalanceDto {
  featureKey: string;
  periodRemaining: number;
  addonRemaining: number;
  periodResetAt: string;
  periodType: "DAILY" | "MONTHLY" | string;
}

export interface SubscriptionStatusResponse {
  planId: string;
  planName: string;
  planTier: "FREE" | "PRO" | "ADDON" | string;
  status: string;
  expiresAt: string | null;
  quotas: QuotaBalanceDto[];
}

export interface CheckoutRequest {
  planId: string;
  idempotencyKey: string;
  buyerName?: string;
  buyerEmail?: string;
}

export interface CheckoutResponse {
  orderCode: number;
  checkoutUrl: string;
  qrCode?: string | null;
  status: string;
}

export interface OrderStatusResponse {
  orderCode: number;
  status: "PENDING" | "PAID" | "CANCELLED" | "EXPIRED" | "REFUNDED" | string;
  planId: string;
  amountVnd: number;
  paidAt?: string | null;
}

export async function getBillingPlansApi(role?: "CANDIDATE" | "RECRUITER"): Promise<BillingPlanResponse[]> {
  const query = role ? `?role=${role}` : "";
  return apiClient<BillingPlanResponse[]>(`/api/v1/billing/plans${query}`, {
    requiresAuth: false,
  });
}

export async function getMySubscriptionApi(): Promise<SubscriptionStatusResponse> {
  return apiClient<SubscriptionStatusResponse>("/api/v1/subscriptions/me");
}

export async function checkoutPlanApi(data: CheckoutRequest): Promise<CheckoutResponse> {
  return apiClient<CheckoutResponse>("/api/v1/payments/checkout", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function getOrderStatusApi(orderCode: number | string): Promise<OrderStatusResponse> {
  return apiClient<OrderStatusResponse>(`/api/v1/payments/orders/${orderCode}/status`);
}

export async function cancelOrderApi(orderCode: number | string): Promise<OrderStatusResponse> {
  return apiClient<OrderStatusResponse>(`/api/v1/payments/orders/${orderCode}/cancel`, {
    method: "POST",
  });
}
