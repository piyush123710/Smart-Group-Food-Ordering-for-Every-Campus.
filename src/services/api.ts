import type {
  AiOptimizationGoal,
  AiRecommendationPlan,
  AppNotification,
  CampusAnalytics,
  CouponOffer,
  DeliveryAddressType,
  DietaryPref,
  FoodCircle,
  GroupOrder,
  PartnerKitchenSummary,
  PaymentMethod,
  Restaurant,
  StudentUser,
  SwiggyMcpStatus,
  UserRole,
} from '../shared/types';

async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getHealth: () =>
    apiRequest<{
      status: string;
      service: string;
      realtime?: 'socketio' | 'polling';
    }>('/api/health'),

  demoLogin: (role: UserRole = 'student') =>
    apiRequest<{ user: StudentUser; token: string }>('/api/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ role }),
    }),

  refreshToken: (token: string) =>
    apiRequest<{ user: StudentUser; token: string }>(
      '/api/auth/refresh',
      { method: 'POST' },
      token
    ),

  register: (payload: {
    name: string;
    email: string;
    password: string;
    role?: UserRole;
    partnerRestaurantId?: string;
    hostelBlock: string;
    phone?: string;
    dietaryPref: DietaryPref;
    defaultBudget: number;
  }) =>
    apiRequest<{ user: StudentUser; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiRequest<{ user: StudentUser; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  requestPasswordReset: (email: string) =>
    apiRequest<{ message: string; resetCode: string }>('/api/auth/reset-request', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  confirmPasswordReset: (email: string, resetCode: string, newPassword: string) =>
    apiRequest<{ message: string }>('/api/auth/reset-confirm', {
      method: 'POST',
      body: JSON.stringify({ email, resetCode, newPassword }),
    }),

  getSwiggyStatus: () => apiRequest<SwiggyMcpStatus>('/api/swiggy/status'),

  getRestaurants: (q = '', cuisine = 'all') =>
    apiRequest<{ mode: 'live_mcp' | 'demo_fallback'; restaurants: Restaurant[] }>(
      `/api/swiggy/restaurants?q=${encodeURIComponent(q)}&cuisine=${encodeURIComponent(
        cuisine
      )}`
    ),

  getCoupons: (subtotal: number) =>
    apiRequest<{
      mode: 'live_mcp' | 'demo_fallback';
      coupons: (CouponOffer & { eligible: boolean; shortfall: number })[];
    }>(`/api/swiggy/coupons?subtotal=${Math.round(subtotal)}`),

  getNotifications: () =>
    apiRequest<{ notifications: AppNotification[] }>('/api/notifications'),

  markNotificationsRead: (token: string) =>
    apiRequest<{ notifications: AppNotification[] }>(
      '/api/notifications/read',
      { method: 'POST' },
      token
    ),

  getCircles: () => apiRequest<{ circles: FoodCircle[] }>('/api/circles'),

  createCircle: (
    payload: {
      name: string;
      addressType?: DeliveryAddressType;
      dropPoint: string;
      occasion: 'Dinner' | 'Lunch' | 'Late-Night' | 'Snacks';
      orderDeadline: string;
      isRecurring: boolean;
      budget: number;
    },
    token: string
  ) =>
    apiRequest<{ circle: FoodCircle }>(
      '/api/circles',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  joinCircle: (inviteCode: string, token: string) =>
    apiRequest<{ circle: FoodCircle }>(
      '/api/circles/join',
      { method: 'POST', body: JSON.stringify({ inviteCode }) },
      token
    ),

  addMember: (
    circleId: string,
    payload: {
      name: string;
      hostelBlock: string;
      budget: number;
      dietaryPref: DietaryPref;
      cravingNote: string;
    },
    token: string
  ) =>
    apiRequest<{ circle: FoodCircle }>(
      `/api/circles/${circleId}/members`,
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  toggleCartLock: (circleId: string, token: string) =>
    apiRequest<{ circle: FoodCircle }>(
      `/api/circles/${circleId}/lock`,
      { method: 'POST' },
      token
    ),

  sendCutoffReminder: (circleId: string, token: string) =>
    apiRequest<{ notification: AppNotification }>(
      `/api/circles/${circleId}/remind`,
      { method: 'POST' },
      token
    ),

  updateMemberPreference: (
    circleId: string,
    payload: {
      targetUserId: string;
      budget?: number;
      dietaryPref?: DietaryPref;
      cravingNote?: string;
    },
    token: string
  ) =>
    apiRequest<{ circle: FoodCircle }>(
      `/api/circles/${circleId}/preferences`,
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  mutateCart: (
    circleId: string,
    payload: {
      action: 'add' | 'increment' | 'decrement' | 'remove' | 'clear';
      restaurantId?: string;
      menuItemId?: string;
      forUserId?: string;
      replaceRestaurantIfDifferent?: boolean;
    },
    token: string
  ) =>
    apiRequest<{ circle: FoodCircle }>(
      `/api/circles/${circleId}/cart`,
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  applyCoupon: (circleId: string, couponCode: string | null, token: string) =>
    apiRequest<{ circle: FoodCircle }>(
      `/api/circles/${circleId}/coupon`,
      { method: 'POST', body: JSON.stringify({ couponCode }) },
      token
    ),

  toggleContribution: (circleId: string, targetUserId: string, token: string) =>
    apiRequest<{ circle: FoodCircle }>(
      `/api/circles/${circleId}/contribute`,
      { method: 'POST', body: JSON.stringify({ targetUserId }) },
      token
    ),

  applyAiPlan: (
    circleId: string,
    plan: AiRecommendationPlan,
    token: string
  ) =>
    apiRequest<{ circle: FoodCircle }>(
      `/api/circles/${circleId}/apply-ai-plan`,
      {
        method: 'POST',
        body: JSON.stringify({
          restaurantId: plan.recommendedRestaurantId,
          couponCode: plan.recommendedCouponCode,
          memberSuggestions: plan.memberSuggestions.map((s) => ({
            userId: s.userId,
            menuItemId: s.menuItemId,
          })),
        }),
      },
      token
    ),

  checkoutCircle: (
    circleId: string,
    payload: {
      addressType: DeliveryAddressType;
      dropPoint: string;
      contactPhone: string;
      deliveryInstructions: string;
      paymentMethod: PaymentMethod;
    },
    token: string
  ) =>
    apiRequest<{ circle: FoodCircle; order: GroupOrder }>(
      `/api/circles/${circleId}/checkout`,
      {
        method: 'POST',
        body: JSON.stringify({ confirmOrder: true, ...payload }),
      },
      token
    ),

  getOrders: () => apiRequest<{ orders: GroupOrder[] }>('/api/orders'),

  advanceOrder: (orderId: string, token: string) =>
    apiRequest<{ order: GroupOrder }>(
      `/api/orders/${orderId}/advance`,
      { method: 'POST' },
      token
    ),

  cancelOrder: (orderId: string, reason: string, token: string) =>
    apiRequest<{ order: GroupOrder }>(
      `/api/orders/${orderId}/cancel`,
      { method: 'POST', body: JSON.stringify({ reason }) },
      token
    ),

  getPartnerKitchens: (token: string) =>
    apiRequest<{ kitchens: PartnerKitchenSummary[] }>(
      '/api/partner/kitchens',
      {},
      token
    ),

  updatePartnerRestaurant: (
    restaurantId: string,
    payload: { isOpen?: boolean; prepMins?: number; offerBanner?: string },
    token: string
  ) =>
    apiRequest<{ restaurant: Restaurant }>(
      `/api/partner/restaurants/${restaurantId}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),

  updatePartnerMenuItem: (
    restaurantId: string,
    itemId: string,
    payload: { isAvailable?: boolean; price?: number },
    token: string
  ) =>
    apiRequest<{ restaurant: Restaurant }>(
      `/api/partner/restaurants/${restaurantId}/menu/${itemId}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),

  partnerOrderAction: (
    orderId: string,
    action: 'advance' | 'reject',
    token: string,
    reason?: string
  ) =>
    apiRequest<{ order: GroupOrder }>(
      `/api/partner/orders/${orderId}/action`,
      { method: 'POST', body: JSON.stringify({ action, reason }) },
      token
    ),

  generateAiPlan: (
    circleId: string,
    cravingPrompt: string,
    mode: 'gemini' | 'local_rule',
    goal: AiOptimizationGoal,
    token: string
  ) =>
    apiRequest<{ plan: AiRecommendationPlan }>(
      '/api/ai/recommend',
      {
        method: 'POST',
        body: JSON.stringify({ circleId, cravingPrompt, mode, goal }),
      },
      token
    ),

  getCampusAnalytics: () =>
    apiRequest<{ analytics: CampusAnalytics }>('/api/analytics/campus'),
};
