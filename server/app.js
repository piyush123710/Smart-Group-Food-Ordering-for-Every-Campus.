import express from 'express';
import { generateGeminiGroupPlan, runLocalRuleBasedPlanner } from './aiPlanner.js';
import { campusStore, signAuthToken, verifyAuthToken } from './store.js';
import { swiggyMcp } from './swiggyMcp.js';
const VALID_DIETARY = ['Any', 'Veg', 'Non-Veg', 'Eggetarian', 'Jain'];
const VALID_ADDRESS_TYPES = ['Hostel', 'Classroom', 'Campus Gate'];
const VALID_PAYMENT_METHODS = ['UPI', 'Card', 'COD'];
const VALID_GOALS = [
    'balanced',
    'cheapest',
    'past_orders',
    'alternatives',
];
function requireAuth(req, res, next) {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Authentication required. Please sign in.' });
        return;
    }
    const token = header.slice('Bearer '.length).trim();
    const userId = verifyAuthToken(token);
    if (!userId) {
        res.status(401).json({ error: 'Session expired or invalid token.' });
        return;
    }
    const student = campusStore.getUserById(userId);
    if (!student) {
        res.status(401).json({ error: 'Account profile not found.' });
        return;
    }
    req.student = student;
    next();
}
function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.student || !roles.includes(req.student.role)) {
            res.status(403).json({
                error: `Access denied. Required role: ${roles.join(' or ')}.`,
            });
            return;
        }
        next();
    };
}
export function createApiApp(broadcaster) {
    const app = express();
    app.use(express.json({ limit: '1mb' }));
    function emitEvent(event, payload) {
        broadcaster?.emit(event, payload);
    }
    function pushNotification(input) {
        const ntf = campusStore.addNotification(input);
        emitEvent('notification:new', ntf);
        return ntf;
    }
    // Health
    app.get('/api/health', (_req, res) => {
        res.json({
            status: 'ok',
            service: 'campusbite-ai',
            realtime: broadcaster?.hasRealtimeSocket() ? 'socketio' : 'polling',
        });
    });
    // Auth & RBAC + Refresh + Password Reset
    app.post('/api/auth/demo', (req, res) => {
        const requestedRole = req.body?.role;
        const role = requestedRole === 'partner' || requestedRole === 'admin'
            ? requestedRole
            : 'student';
        const user = campusStore.getDemoUserByRole(role);
        const token = signAuthToken(user.id, user.role);
        res.json({ user, token });
    });
    app.post('/api/auth/refresh', requireAuth, (req, res) => {
        const token = signAuthToken(req.student.id, req.student.role);
        res.json({ user: req.student, token });
    });
    app.post('/api/auth/register', (req, res) => {
        try {
            const { name, email, password, role, partnerRestaurantId, hostelBlock, phone, dietaryPref, defaultBudget, } = req.body ?? {};
            if (typeof name !== 'string' ||
                name.trim().length < 2 ||
                typeof email !== 'string' ||
                !email.includes('@') ||
                typeof password !== 'string' ||
                password.length < 6) {
                res.status(400).json({
                    error: 'Provide a valid name, email, and password (6+ chars).',
                });
                return;
            }
            const diet = VALID_DIETARY.includes(dietaryPref)
                ? dietaryPref
                : 'Any';
            const budget = typeof defaultBudget === 'number' && !Number.isNaN(defaultBudget)
                ? defaultBudget
                : 140;
            const result = campusStore.registerStudent({
                name,
                email,
                password,
                role: role === 'partner' ? 'partner' : 'student',
                partnerRestaurantId: typeof partnerRestaurantId === 'string' ? partnerRestaurantId : undefined,
                hostelBlock: typeof hostelBlock === 'string' ? hostelBlock : 'Hostel Block A',
                phone: typeof phone === 'string' ? phone : '9876543210',
                dietaryPref: diet,
                defaultBudget: budget,
            });
            res.status(201).json(result);
        }
        catch (err) {
            res.status(400).json({
                error: err instanceof Error ? err.message : 'Registration failed.',
            });
        }
    });
    app.post('/api/auth/login', (req, res) => {
        try {
            const { email, password } = req.body ?? {};
            if (typeof email !== 'string' || typeof password !== 'string') {
                res.status(400).json({ error: 'Email and password are required.' });
                return;
            }
            const result = campusStore.loginStudent(email, password);
            res.json(result);
        }
        catch (err) {
            res.status(401).json({
                error: err instanceof Error ? err.message : 'Invalid credentials.',
            });
        }
    });
    app.post('/api/auth/reset-request', (req, res) => {
        try {
            const { email } = req.body ?? {};
            if (typeof email !== 'string' || !email.includes('@')) {
                res.status(400).json({ error: 'Valid email is required.' });
                return;
            }
            const result = campusStore.createPasswordResetToken(email);
            res.json({
                message: 'One-time reset code generated for verification.',
                resetCode: result.resetCode,
            });
        }
        catch (err) {
            res.status(400).json({
                error: err instanceof Error ? err.message : 'Could not initiate reset.',
            });
        }
    });
    app.post('/api/auth/reset-confirm', (req, res) => {
        try {
            const { email, resetCode, newPassword } = req.body ?? {};
            if (typeof email !== 'string' ||
                typeof resetCode !== 'string' ||
                typeof newPassword !== 'string' ||
                newPassword.length < 6) {
                res.status(400).json({
                    error: 'Email, reset code, and new password (6+ chars) are required.',
                });
                return;
            }
            campusStore.confirmPasswordReset(email, resetCode, newPassword);
            res.json({ message: 'Password updated successfully. You can now sign in.' });
        }
        catch (err) {
            res.status(400).json({
                error: err instanceof Error ? err.message : 'Password reset failed.',
            });
        }
    });
    app.get('/api/auth/me', requireAuth, (req, res) => {
        res.json({ user: req.student });
    });
    // Swiggy MCP discovery & coupons
    app.get('/api/swiggy/status', async (_req, res) => {
        const status = await swiggyMcp.getStatus();
        res.json(status);
    });
    app.get('/api/swiggy/restaurants', async (req, res) => {
        const q = typeof req.query.q === 'string' ? req.query.q : '';
        const cuisine = typeof req.query.cuisine === 'string' ? req.query.cuisine : 'all';
        const result = await swiggyMcp.searchRestaurants(q, cuisine);
        res.json(result);
    });
    app.get('/api/swiggy/restaurants/:id/menu', async (req, res) => {
        const result = await swiggyMcp.getRestaurantMenu(req.params.id);
        if (!result.restaurant) {
            res.status(404).json({ error: 'Restaurant not found.' });
            return;
        }
        res.json(result);
    });
    app.get('/api/swiggy/coupons', async (req, res) => {
        const rawSubtotal = Number(req.query.subtotal ?? 0);
        const subtotal = Number.isFinite(rawSubtotal) ? Math.max(0, rawSubtotal) : 0;
        const result = await swiggyMcp.fetchCoupons(subtotal);
        res.json(result);
    });
    // Notifications
    app.get('/api/notifications', (_req, res) => {
        res.json({ notifications: campusStore.listNotifications() });
    });
    app.post('/api/notifications/read', requireAuth, (_req, res) => {
        const notifications = campusStore.markAllNotificationsRead();
        res.json({ notifications });
    });
    // Campus Food Circles & Real-Time Shared Cart
    app.get('/api/circles', (_req, res) => {
        res.json({ circles: campusStore.listCirclesForUser() });
    });
    app.post('/api/circles', requireAuth, (req, res) => {
        try {
            const { name, addressType, dropPoint, occasion, orderDeadline, isRecurring, budget, } = req.body ?? {};
            if (typeof name !== 'string' || name.trim().length < 2) {
                res.status(400).json({ error: 'Circle name is required.' });
                return;
            }
            const validOccasions = ['Dinner', 'Lunch', 'Late-Night', 'Snacks'];
            const safeOccasion = validOccasions.includes(occasion) ? occasion : 'Dinner';
            const safeAddrType = VALID_ADDRESS_TYPES.includes(addressType)
                ? addressType
                : 'Campus Gate';
            const circle = campusStore.createCircle(req.student, {
                name,
                addressType: safeAddrType,
                dropPoint: typeof dropPoint === 'string' ? dropPoint : 'Main Hostel Gate',
                occasion: safeOccasion,
                orderDeadline: typeof orderDeadline === 'string' ? orderDeadline : '09:30 PM',
                isRecurring: Boolean(isRecurring),
                budget: typeof budget === 'number' ? budget : req.student.defaultBudget,
            });
            emitEvent('circle:updated', circle);
            res.status(201).json({ circle });
        }
        catch (err) {
            res.status(400).json({
                error: err instanceof Error ? err.message : 'Failed to create circle.',
            });
        }
    });
    app.post('/api/circles/join', requireAuth, (req, res) => {
        try {
            const { inviteCode } = req.body ?? {};
            if (typeof inviteCode !== 'string' || inviteCode.trim().length < 3) {
                res.status(400).json({ error: 'Valid invite code is required.' });
                return;
            }
            const circle = campusStore.joinCircleByCode(req.student, inviteCode);
            emitEvent('circle:updated', circle);
            pushNotification({
                circleId: circle.id,
                title: `${req.student.name} joined ${circle.name}`,
                message: `Joined via invite code ${circle.inviteCode}.`,
                type: 'cart',
            });
            res.json({ circle });
        }
        catch (err) {
            res.status(404).json({
                error: err instanceof Error ? err.message : 'Circle not found.',
            });
        }
    });
    app.post('/api/circles/:id/members', requireAuth, (req, res) => {
        try {
            const { name, hostelBlock, budget, dietaryPref, cravingNote } = req.body ?? {};
            if (typeof name !== 'string' || name.trim().length < 2) {
                res.status(400).json({ error: 'Student name is required.' });
                return;
            }
            const safeDiet = VALID_DIETARY.includes(dietaryPref)
                ? dietaryPref
                : 'Any';
            const circle = campusStore.addMemberToCircle(req.params.id, {
                name,
                hostelBlock: typeof hostelBlock === 'string' ? hostelBlock : 'Hostel Block A',
                budget: typeof budget === 'number' && !Number.isNaN(budget) ? budget : 130,
                dietaryPref: safeDiet,
                cravingNote: typeof cravingNote === 'string' ? cravingNote : '',
            });
            emitEvent('circle:updated', circle);
            res.status(201).json({ circle });
        }
        catch (err) {
            res.status(400).json({
                error: err instanceof Error ? err.message : 'Could not add roommate.',
            });
        }
    });
    app.post('/api/circles/:id/lock', requireAuth, (req, res) => {
        try {
            const circle = campusStore.toggleCartLock(req.params.id, req.student);
            emitEvent('circle:updated', circle);
            pushNotification({
                circleId: circle.id,
                title: circle.isCartLocked ? 'Shared Cart Locked' : 'Shared Cart Unlocked',
                message: `${req.student.name} ${circle.isCartLocked ? 'locked' : 'unlocked'} ${circle.name} before checkout.`,
                type: 'cart',
            });
            res.json({ circle });
        }
        catch (err) {
            res.status(400).json({
                error: err instanceof Error ? err.message : 'Could not toggle cart lock.',
            });
        }
    });
    app.post('/api/circles/:id/remind', requireAuth, (req, res) => {
        const circle = campusStore.getCircleById(req.params.id);
        if (!circle) {
            res.status(404).json({ error: 'Circle not found.' });
            return;
        }
        const ntf = pushNotification({
            circleId: circle.id,
            title: `Order Cutoff Reminder · ${circle.orderDeadline}`,
            message: `${req.student.name} reminded ${circle.name} members to finalize items before ${circle.orderDeadline}.`,
            type: 'reminder',
        });
        res.json({ notification: ntf });
    });
    app.post('/api/circles/:id/preferences', requireAuth, (req, res) => {
        try {
            const { targetUserId, budget, dietaryPref, cravingNote } = req.body ?? {};
            const userId = typeof targetUserId === 'string' ? targetUserId : req.student.id;
            const safeDiet = VALID_DIETARY.includes(dietaryPref) ? dietaryPref : undefined;
            const circle = campusStore.updateMemberPreference(req.params.id, userId, {
                budget: typeof budget === 'number' ? budget : undefined,
                dietaryPref: safeDiet,
                cravingNote: typeof cravingNote === 'string' ? cravingNote : undefined,
            });
            emitEvent('circle:updated', circle);
            res.json({ circle });
        }
        catch (err) {
            res.status(400).json({
                error: err instanceof Error ? err.message : 'Failed updating preferences.',
            });
        }
    });
    app.post('/api/circles/:id/cart', requireAuth, (req, res) => {
        try {
            const { action, restaurantId, menuItemId, forUserId, replaceRestaurantIfDifferent, } = req.body ?? {};
            const allowedActions = ['add', 'increment', 'decrement', 'remove', 'clear'];
            if (!allowedActions.includes(action)) {
                res.status(400).json({ error: 'Invalid cart action.' });
                return;
            }
            const circleRecord = campusStore.getCircleById(req.params.id);
            if (!circleRecord) {
                res.status(404).json({ error: 'Circle not found.' });
                return;
            }
            const targetMember = circleRecord.members.find((m) => m.userId === forUserId) || {
                userId: req.student.id,
                name: req.student.name,
            };
            const updated = campusStore.mutateCartItem(req.params.id, {
                action,
                restaurantId,
                menuItemId,
                forUserId: targetMember.userId,
                forUserName: targetMember.name,
                actor: req.student,
                replaceRestaurantIfDifferent: Boolean(replaceRestaurantIfDifferent),
            });
            emitEvent('circle:updated', updated);
            res.json({ circle: updated });
        }
        catch (err) {
            res.status(400).json({
                error: err instanceof Error ? err.message : 'Failed updating shared cart.',
            });
        }
    });
    app.post('/api/circles/:id/coupon', requireAuth, (req, res) => {
        try {
            const { couponCode } = req.body ?? {};
            const circle = campusStore.applyCoupon(req.params.id, typeof couponCode === 'string' && couponCode.trim() ? couponCode : null);
            emitEvent('circle:updated', circle);
            res.json({ circle });
        }
        catch (err) {
            res.status(400).json({
                error: err instanceof Error ? err.message : 'Could not apply coupon.',
            });
        }
    });
    app.post('/api/circles/:id/contribute', requireAuth, (req, res) => {
        try {
            const { targetUserId } = req.body ?? {};
            const uid = typeof targetUserId === 'string' ? targetUserId : req.student.id;
            const circle = campusStore.toggleMemberContribution(req.params.id, uid);
            emitEvent('circle:updated', circle);
            res.json({ circle });
        }
        catch (err) {
            res.status(400).json({
                error: err instanceof Error ? err.message : 'Failed updating payment status.',
            });
        }
    });
    app.post('/api/circles/:id/apply-ai-plan', requireAuth, (req, res) => {
        try {
            const { restaurantId, couponCode, memberSuggestions } = req.body ?? {};
            if (typeof restaurantId !== 'string' || !Array.isArray(memberSuggestions)) {
                res.status(400).json({ error: 'Invalid AI plan payload.' });
                return;
            }
            const circleRecord = campusStore.getCircleById(req.params.id);
            if (!circleRecord) {
                res.status(404).json({ error: 'Circle not found.' });
                return;
            }
            const selections = memberSuggestions
                .filter((s) => Boolean(s) &&
                typeof s.userId === 'string' &&
                typeof s.menuItemId === 'string')
                .map((s) => {
                const member = circleRecord.members.find((m) => m.userId === s.userId);
                return {
                    userId: s.userId,
                    userName: member?.name || req.student.name,
                    menuItemId: s.menuItemId,
                };
            });
            const updated = campusStore.applyAiPlanToCircle(req.params.id, restaurantId, typeof couponCode === 'string' ? couponCode : null, selections);
            emitEvent('circle:updated', updated);
            res.json({ circle: updated });
        }
        catch (err) {
            res.status(400).json({
                error: err instanceof Error ? err.message : 'Could not apply AI plan.',
            });
        }
    });
    app.post('/api/circles/:id/checkout', requireAuth, async (req, res) => {
        try {
            const { confirmOrder, addressType, dropPoint, contactPhone, deliveryInstructions, paymentMethod, } = req.body ?? {};
            if (confirmOrder !== true) {
                res.status(400).json({ error: 'Explicit order confirmation is required.' });
                return;
            }
            const circle = campusStore.getCircleById(req.params.id);
            if (!circle) {
                res.status(404).json({ error: 'Circle not found.' });
                return;
            }
            if (circle.cart.length === 0) {
                res.status(400).json({ error: 'Shared cart is empty.' });
                return;
            }
            const safeAddrType = VALID_ADDRESS_TYPES.includes(addressType)
                ? addressType
                : circle.addressType;
            const safePayMethod = VALID_PAYMENT_METHODS.includes(paymentMethod)
                ? paymentMethod
                : 'UPI';
            const mcpPlacement = await swiggyMcp.placeOrderViaMcp(circle.lockedRestaurantName || 'Campus Partner Restaurant', circle.billSummary.grandTotal, typeof dropPoint === 'string' && dropPoint.trim() ? dropPoint : circle.dropPoint);
            const result = campusStore.placeGroupOrder(req.params.id, req.student, {
                addressType: safeAddrType,
                dropPoint: typeof dropPoint === 'string' ? dropPoint : circle.dropPoint,
                contactPhone: typeof contactPhone === 'string' ? contactPhone : req.student.phone,
                deliveryInstructions: typeof deliveryInstructions === 'string' ? deliveryInstructions : '',
                paymentMethod: safePayMethod,
            }, mcpPlacement.mode, mcpPlacement.swiggyOrderRef);
            emitEvent('circle:updated', result.circle);
            emitEvent('order:updated', result.order);
            pushNotification({
                circleId: result.circle.id,
                title: `Order ${result.order.swiggyOrderRef} Placed`,
                message: `${result.order.restaurantName} · ₹${result.order.billSummary.grandTotal} via ${result.order.paymentMethod}. Awaiting partner acceptance.`,
                type: 'order',
            });
            res.status(201).json(result);
        }
        catch (err) {
            res.status(400).json({
                error: err instanceof Error ? err.message : 'Checkout failed.',
            });
        }
    });
    // Orders & Live Tracking + Cancellation
    app.get('/api/orders', (_req, res) => {
        res.json({ orders: campusStore.listOrders() });
    });
    app.post('/api/orders/:orderId/advance', requireAuth, (req, res) => {
        try {
            const order = campusStore.advanceOrderStage(req.params.orderId);
            emitEvent('order:updated', order);
            pushNotification({
                circleId: order.circleId,
                title: `Order ${order.swiggyOrderRef}: ${order.stage.replace('_', ' ')}`,
                message: `${order.restaurantName} moved order to "${order.stage.replace('_', ' ')}".`,
                type: 'order',
            });
            res.json({ order });
        }
        catch (err) {
            res.status(400).json({
                error: err instanceof Error ? err.message : 'Could not update order.',
            });
        }
    });
    app.post('/api/orders/:orderId/cancel', requireAuth, (req, res) => {
        try {
            const reason = typeof req.body?.reason === 'string'
                ? req.body.reason
                : `Cancelled by ${req.student.name}`;
            const order = campusStore.cancelOrder(req.params.orderId, reason);
            emitEvent('order:updated', order);
            pushNotification({
                circleId: order.circleId,
                title: `Order ${order.swiggyOrderRef} Cancelled`,
                message: reason,
                type: 'order',
            });
            res.json({ order });
        }
        catch (err) {
            res.status(400).json({
                error: err instanceof Error ? err.message : 'Could not cancel order.',
            });
        }
    });
    // Partner & Admin Dashboard Routes (Role-Enforced)
    app.get('/api/partner/kitchens', requireAuth, requireRole('partner', 'admin'), (req, res) => {
        const allRestaurants = campusStore.listRestaurants();
        const scoped = req.student.role === 'partner' && req.student.partnerRestaurantId
            ? allRestaurants.filter((r) => r.id === req.student.partnerRestaurantId)
            : allRestaurants;
        const summaries = (scoped.length > 0 ? scoped : allRestaurants).map((r) => campusStore.getPartnerKitchenSummary(r.id));
        res.json({ kitchens: summaries });
    });
    app.patch('/api/partner/restaurants/:id', requireAuth, requireRole('partner', 'admin'), (req, res) => {
        try {
            if (req.student.role === 'partner' &&
                req.student.partnerRestaurantId &&
                req.student.partnerRestaurantId !== req.params.id) {
                res.status(403).json({ error: 'Partners can only manage their own kitchen.' });
                return;
            }
            const { isOpen, prepMins, offerBanner } = req.body ?? {};
            const restaurant = campusStore.updateRestaurantSettings(req.params.id, {
                isOpen: typeof isOpen === 'boolean' ? isOpen : undefined,
                prepMins: typeof prepMins === 'number' ? prepMins : undefined,
                offerBanner: typeof offerBanner === 'string' ? offerBanner : undefined,
            });
            emitEvent('restaurant:updated', restaurant);
            pushNotification({
                title: `${restaurant.name} Updated`,
                message: `${restaurant.isOpen ? 'Kitchen is Open' : 'Kitchen Closed'} · Prep time ${restaurant.prepMins} mins.`,
                type: 'partner',
            });
            res.json({ restaurant });
        }
        catch (err) {
            res.status(400).json({
                error: err instanceof Error ? err.message : 'Update failed.',
            });
        }
    });
    app.patch('/api/partner/restaurants/:id/menu/:itemId', requireAuth, requireRole('partner', 'admin'), (req, res) => {
        try {
            if (req.student.role === 'partner' &&
                req.student.partnerRestaurantId &&
                req.student.partnerRestaurantId !== req.params.id) {
                res.status(403).json({ error: 'Partners can only edit their own menu.' });
                return;
            }
            const { isAvailable, price } = req.body ?? {};
            const restaurant = campusStore.updateMenuItem(req.params.id, req.params.itemId, {
                isAvailable: typeof isAvailable === 'boolean' ? isAvailable : undefined,
                price: typeof price === 'number' ? price : undefined,
            });
            emitEvent('restaurant:updated', restaurant);
            res.json({ restaurant });
        }
        catch (err) {
            res.status(400).json({
                error: err instanceof Error ? err.message : 'Menu update failed.',
            });
        }
    });
    app.post('/api/partner/orders/:orderId/action', requireAuth, requireRole('partner', 'admin'), (req, res) => {
        try {
            const { action, reason } = req.body ?? {};
            if (action === 'reject') {
                const order = campusStore.cancelOrder(req.params.orderId, typeof reason === 'string' && reason.trim()
                    ? reason
                    : 'Rejected by restaurant partner');
                emitEvent('order:updated', order);
                pushNotification({
                    circleId: order.circleId,
                    title: `Order ${order.swiggyOrderRef} Rejected`,
                    message: order.cancellationReason || 'Kitchen could not fulfill this order.',
                    type: 'partner',
                });
                res.json({ order });
                return;
            }
            const order = campusStore.advanceOrderStage(req.params.orderId);
            emitEvent('order:updated', order);
            pushNotification({
                circleId: order.circleId,
                title: `Kitchen Update · ${order.swiggyOrderRef}`,
                message: `${order.restaurantName} updated status to "${order.stage.replace('_', ' ')}".`,
                type: 'partner',
            });
            res.json({ order });
        }
        catch (err) {
            res.status(400).json({
                error: err instanceof Error ? err.message : 'Partner order action failed.',
            });
        }
    });
    // Smart AI Group Budget Optimizer
    app.post('/api/ai/recommend', requireAuth, async (req, res) => {
        try {
            const { circleId, cravingPrompt, mode, goal } = req.body ?? {};
            if (typeof circleId !== 'string') {
                res.status(400).json({ error: 'circleId is required.' });
                return;
            }
            const circle = campusStore.getCircleById(circleId);
            if (!circle) {
                res.status(404).json({ error: 'Circle not found.' });
                return;
            }
            const safePrompt = typeof cravingPrompt === 'string' ? cravingPrompt.slice(0, 300) : '';
            const safeGoal = VALID_GOALS.includes(goal) ? goal : 'balanced';
            if (mode === 'local_rule') {
                const plan = runLocalRuleBasedPlanner(circle, safePrompt, safeGoal);
                res.json({ plan });
                return;
            }
            const plan = await generateGeminiGroupPlan(circle, safePrompt, safeGoal);
            res.json({ plan });
        }
        catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to generate AI recommendation.';
            res.status(502).json({ error: message });
        }
    });
    // Campus Demand Insights
    app.get('/api/analytics/campus', (_req, res) => {
        res.json({ analytics: campusStore.getAnalytics() });
    });
    return app;
}
