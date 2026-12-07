async function apiRequest(url, options = {}, token) {
    const headers = {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
    };
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
}
export const api = {
    getHealth: () => apiRequest('/api/health'),
    demoLogin: (role = 'student') => apiRequest('/api/auth/demo', {
        method: 'POST',
        body: JSON.stringify({ role }),
    }),
    refreshToken: (token) => apiRequest('/api/auth/refresh', { method: 'POST' }, token),
    register: (payload) => apiRequest('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
    }),
    login: (payload) => apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
    }),
    requestPasswordReset: (email) => apiRequest('/api/auth/reset-request', {
        method: 'POST',
        body: JSON.stringify({ email }),
    }),
    confirmPasswordReset: (email, resetCode, newPassword) => apiRequest('/api/auth/reset-confirm', {
        method: 'POST',
        body: JSON.stringify({ email, resetCode, newPassword }),
    }),
    getSwiggyStatus: () => apiRequest('/api/swiggy/status'),
    getRestaurants: (q = '', cuisine = 'all') => apiRequest(`/api/swiggy/restaurants?q=${encodeURIComponent(q)}&cuisine=${encodeURIComponent(cuisine)}`),
    getCoupons: (subtotal) => apiRequest(`/api/swiggy/coupons?subtotal=${Math.round(subtotal)}`),
    getNotifications: () => apiRequest('/api/notifications'),
    markNotificationsRead: (token) => apiRequest('/api/notifications/read', { method: 'POST' }, token),
    getCircles: () => apiRequest('/api/circles'),
    createCircle: (payload, token) => apiRequest('/api/circles', { method: 'POST', body: JSON.stringify(payload) }, token),
    joinCircle: (inviteCode, token) => apiRequest('/api/circles/join', { method: 'POST', body: JSON.stringify({ inviteCode }) }, token),
    addMember: (circleId, payload, token) => apiRequest(`/api/circles/${circleId}/members`, { method: 'POST', body: JSON.stringify(payload) }, token),
    toggleCartLock: (circleId, token) => apiRequest(`/api/circles/${circleId}/lock`, { method: 'POST' }, token),
    sendCutoffReminder: (circleId, token) => apiRequest(`/api/circles/${circleId}/remind`, { method: 'POST' }, token),
    updateMemberPreference: (circleId, payload, token) => apiRequest(`/api/circles/${circleId}/preferences`, { method: 'POST', body: JSON.stringify(payload) }, token),
    mutateCart: (circleId, payload, token) => apiRequest(`/api/circles/${circleId}/cart`, { method: 'POST', body: JSON.stringify(payload) }, token),
    applyCoupon: (circleId, couponCode, token) => apiRequest(`/api/circles/${circleId}/coupon`, { method: 'POST', body: JSON.stringify({ couponCode }) }, token),
    toggleContribution: (circleId, targetUserId, token) => apiRequest(`/api/circles/${circleId}/contribute`, { method: 'POST', body: JSON.stringify({ targetUserId }) }, token),
    applyAiPlan: (circleId, plan, token) => apiRequest(`/api/circles/${circleId}/apply-ai-plan`, {
        method: 'POST',
        body: JSON.stringify({
            restaurantId: plan.recommendedRestaurantId,
            couponCode: plan.recommendedCouponCode,
            memberSuggestions: plan.memberSuggestions.map((s) => ({
                userId: s.userId,
                menuItemId: s.menuItemId,
            })),
        }),
    }, token),
    checkoutCircle: (circleId, payload, token) => apiRequest(`/api/circles/${circleId}/checkout`, {
        method: 'POST',
        body: JSON.stringify({ confirmOrder: true, ...payload }),
    }, token),
    getOrders: () => apiRequest('/api/orders'),
    advanceOrder: (orderId, token) => apiRequest(`/api/orders/${orderId}/advance`, { method: 'POST' }, token),
    cancelOrder: (orderId, reason, token) => apiRequest(`/api/orders/${orderId}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }, token),
    getPartnerKitchens: (token) => apiRequest('/api/partner/kitchens', {}, token),
    updatePartnerRestaurant: (restaurantId, payload, token) => apiRequest(`/api/partner/restaurants/${restaurantId}`, { method: 'PATCH', body: JSON.stringify(payload) }, token),
    updatePartnerMenuItem: (restaurantId, itemId, payload, token) => apiRequest(`/api/partner/restaurants/${restaurantId}/menu/${itemId}`, { method: 'PATCH', body: JSON.stringify(payload) }, token),
    partnerOrderAction: (orderId, action, token, reason) => apiRequest(`/api/partner/orders/${orderId}/action`, { method: 'POST', body: JSON.stringify({ action, reason }) }, token),
    generateAiPlan: (circleId, cravingPrompt, mode, goal, token) => apiRequest('/api/ai/recommend', {
        method: 'POST',
        body: JSON.stringify({ circleId, cravingPrompt, mode, goal }),
    }, token),
    getCampusAnalytics: () => apiRequest('/api/analytics/campus'),
};
