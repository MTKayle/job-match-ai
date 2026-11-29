import { apiClient } from "@/lib/api-client";

export interface DailyFinancialPoint {
  date: string;
  revenueVnd: number;
  aiCostVnd: number;
  paidOrders: number;
  aiCalls: number;
}

export interface PlanRevenuePoint {
  planId: string;
  planName: string;
  targetRole: string;
  planTier: string;
  billingCycle: string;
  paidOrders: number;
  revenueVnd: number;
  revenueSharePct: number;
  activeSubscribers: number;
}

export interface TopSpenderItem {
  userId: string;
  fullName: string;
  email: string;
  avatarUrl?: string | null;
  role: string;
  totalPaidVnd: number;
  paidOrders: number;
  currentPlanId: string | null;
  aiCostVnd: number;
  netContributionVnd: number;
}

export interface AdminRevenueAnalyticsResponse {
  days: number;
  usdToVndRate: number;
  totalRevenueVnd: number;
  totalPaidOrders: number;
  totalPendingOrders: number;
  totalCancelledOrExpiredOrders: number;
  totalAiCostVnd: number;
  totalAiCostUsd: number;
  netMarginVnd: number;
  grossMarginPct: number;
  conversionRatePct: number;
  payingUsersCount: number;
  arpuVnd: number;
  activePaidSubscriptions: number;
  mrrEstimateVnd: number;
  dailySeries: DailyFinancialPoint[];
  planBreakdown: PlanRevenuePoint[];
  topSpenders: TopSpenderItem[];
}

export interface DailyAiCostPoint {
  date: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  thoughtsTokens: number;
  audioTokens: number;
  durationSecs: number;
  costUsdMicro: number;
  costUsd: number;
  costVnd: number;
}

export interface FeatureCostPoint {
  featureKey: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  thoughtsTokens: number;
  audioTokens: number;
  durationSecs: number;
  costUsd: number;
  costVnd: number;
  sharePct: number;
}

export interface ModelCostPoint {
  modelId: string;
  calls: number;
  totalTokens: number;
  cachedTokens: number;
  thoughtsTokens: number;
  audioTokens: number;
  durationSecs: number;
  costUsd: number;
  costVnd: number;
  sharePct: number;
}

export interface TopAiConsumerItem {
  userId: string;
  fullName: string;
  email: string;
  avatarUrl?: string | null;
  role: string;
  currentPlanId: string | null;
  calls: number;
  totalTokens: number;
  durationSecs: number;
  aiCostVnd: number;
  paidVnd: number;
  netMarginVnd: number;
  negativeMargin: boolean;
}

export interface AiUsageLogItem {
  id: number;
  userId: string | null;
  userFullName: string | null;
  userEmail: string | null;
  featureKey: string;
  sessionRef: string | null;
  modelId: string | null;
  tokenSource: string;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  thoughtsTokens: number;
  audioInputTokens: number;
  audioOutputTokens: number;
  durationSecs: number;
  callCount?: number;
  costUsdMicro: number;
  costUsd: number;
  costVnd: number;
  createdAt: string;
}

export interface ModelPricingItem {
  modelId: string;
  displayName: string;
  provider: string;
  modalityType: string;
  inputMicroPer1m: number;
  outputMicroPer1m: number;
  audioInputMicroPer1m: number;
  audioOutputMicroPer1m: number;
  cachedInputMicroPer1m: number;
  isActive: boolean;
  notes: string | null;
  updatedAt: string;
}

export interface AdminAiCostAnalyticsResponse {
  days: number;
  usdToVndRate: number;
  totalRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCachedTokens: number;
  totalThoughtsTokens: number;
  totalAudioInputTokens: number;
  totalAudioOutputTokens: number;
  totalTokens: number;
  totalDurationSecs: number;
  totalCostUsdMicro: number;
  totalCostUsd: number;
  totalCostVnd: number;
  avgCostVndPerCall: number;
  negativeMarginUsersCount: number;
  dailyTrend: DailyAiCostPoint[];
  featureBreakdown: FeatureCostPoint[];
  modelBreakdown: ModelCostPoint[];
  topConsumers: TopAiConsumerItem[];
  recentLogs: AiUsageLogItem[];
  pricingCatalog: ModelPricingItem[];
}

export interface AdminTransactionSummary {
  totalCount: number;
  paidCount: number;
  pendingCount: number;
  cancelledCount: number;
  expiredCount: number;
  totalPaidAmountVnd: number;
}

export interface AdminTransactionItem {
  id: number;
  orderCode: number;
  userId: string;
  userFullName: string | null;
  userEmail: string | null;
  userRole: string | null;
  planId: string;
  planName: string | null;
  amountVnd: number;
  status: string;
  gateway: string;
  checkoutUrl: string | null;
  createdAt: string;
  paidAt: string | null;
  expiresAt: string | null;
  webhookCount: number;
  lastWebhookError: string | null;
}

export interface AdminTransactionPageResponse {
  content: AdminTransactionItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  summary: AdminTransactionSummary;
}

export interface AdminWebhookLogItem {
  id: number;
  gateway: string;
  transactionId: string;
  orderCode: number;
  status: string;
  rawPayload: Record<string, unknown>;
  processed: boolean;
  processedAt: string | null;
  errorMessage: string | null;
  receivedAt: string;
}

export interface AdminTransactionDetailResponse {
  order: AdminTransactionItem;
  idempotencyKey: string;
  qrCode: string | null;
  gatewayResponse: Record<string, unknown> | null;
  updatedAt: string;
  webhookLogs: AdminWebhookLogItem[];
}

export interface AdminWebhookLogPageResponse {
  content: AdminWebhookLogItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export function getAdminRevenueApi(days: number = 30) {
  return apiClient<AdminRevenueAnalyticsResponse>(`/api/v1/admin/billing/revenue?days=${days}`);
}

export function getAdminAiCostsApi(days: number = 30) {
  return apiClient<AdminAiCostAnalyticsResponse>(`/api/v1/admin/billing/ai-costs?days=${days}`);
}

export function updateAdminModelPricingApi(
  modelId: string,
  payload: {
    inputMicroPer1m: number;
    outputMicroPer1m: number;
    audioInputMicroPer1m: number;
    audioOutputMicroPer1m: number;
    cachedInputMicroPer1m: number;
    notes?: string;
  }
) {
  return apiClient<ModelPricingItem>(`/api/v1/admin/billing/pricing/${encodeURIComponent(modelId)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function getAdminTransactionsApi(params: {
  status?: string;
  planId?: string;
  search?: string;
  page?: number;
  size?: number;
}) {
  const qs = new URLSearchParams();
  if (params.status && params.status !== "ALL") qs.set("status", params.status);
  if (params.planId && params.planId !== "ALL") qs.set("planId", params.planId);
  if (params.search?.trim()) qs.set("search", params.search.trim());
  qs.set("page", String(params.page ?? 0));
  qs.set("size", String(params.size ?? 15));
  return apiClient<AdminTransactionPageResponse>(`/api/v1/admin/billing/transactions?${qs.toString()}`);
}

export function getAdminTransactionDetailApi(orderCode: number) {
  return apiClient<AdminTransactionDetailResponse>(`/api/v1/admin/billing/transactions/${orderCode}/logs`);
}

export function reconcileAdminTransactionApi(orderCode: number) {
  return apiClient<{ orderCode: number; status: string; planId: string; amountVnd: number; paidAt?: string | null }>(
    `/api/v1/admin/billing/transactions/${orderCode}/reconcile`,
    { method: "POST" }
  );
}

export function getAdminWebhookLogsApi(page: number = 0, size: number = 15) {
  return apiClient<AdminWebhookLogPageResponse>(`/api/v1/admin/billing/webhook-logs?page=${page}&size=${size}`);
}
