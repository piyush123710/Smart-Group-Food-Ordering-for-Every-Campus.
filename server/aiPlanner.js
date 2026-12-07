import { GoogleGenAI, Type } from '@google/genai';
import { CAMPUS_COUPONS } from './data.js';
import { campusStore } from './store.js';
function matchesDietary(item, pref) {
    if (!item.isAvailable)
        return false;
    if (pref === 'Jain')
        return item.isVeg && item.isJainFriendly;
    if (pref === 'Veg')
        return item.isVeg;
    if (pref === 'Eggetarian') {
        return item.isVeg || item.name.toLowerCase().includes('egg');
    }
    return true;
}
function detectCircleConflicts(circle) {
    const conflicts = [];
    const diets = new Set(circle.members.map((m) => m.dietaryPref));
    if (diets.has('Jain') && (diets.has('Non-Veg') || diets.has('Any'))) {
        conflicts.push('Mixed Jain + Non-Veg group detected: prioritizing kitchens with strictly separated Jain-friendly veg dishes.');
    }
    else if (diets.has('Veg') && diets.has('Non-Veg')) {
        conflicts.push('Mixed Veg & Non-Veg preferences: ensuring Pure Veg members receive verified veg-only dishes.');
    }
    const restaurants = campusStore.listRestaurants();
    for (const cartItem of circle.cart) {
        const rest = restaurants.find((r) => r.id === cartItem.restaurantId);
        const liveDish = rest?.menu.find((m) => m.id === cartItem.menuItemId);
        if (liveDish && !liveDish.isAvailable) {
            conflicts.push(`"${cartItem.name}" in your shared cart was marked unavailable by the kitchen.`);
        }
    }
    return conflicts;
}
function findUnavailableAlternatives(circle) {
    const alts = [];
    const restaurants = campusStore.listRestaurants();
    for (const rest of restaurants) {
        const unavailable = rest.menu.filter((m) => !m.isAvailable);
        for (const bad of unavailable) {
            const replacement = rest.menu.find((m) => m.isAvailable &&
                m.isVeg === bad.isVeg &&
                Math.abs(m.price - bad.price) <= 30);
            if (replacement) {
                alts.push(`${rest.name}: "${bad.name}" is unavailable — swap with "${replacement.name}" (₹${replacement.price}).`);
            }
        }
    }
    if (alts.length === 0 && circle.lockedRestaurantId) {
        const rest = restaurants.find((r) => r.id === circle.lockedRestaurantId);
        if (rest) {
            const topBackup = rest.menu.find((m) => m.isAvailable && m.isBestseller);
            if (topBackup) {
                alts.push(`All items at ${rest.name} are in stock. Top reliable backup: ${topBackup.name} (₹${topBackup.price}).`);
            }
        }
    }
    return alts.slice(0, 3);
}
function pickBestCoupon(subtotal) {
    let bestCode = null;
    let bestSavings = 0;
    for (const c of CAMPUS_COUPONS) {
        if (subtotal < c.minOrder)
            continue;
        let savings = 0;
        if (c.discountType === 'flat')
            savings = c.discountValue;
        else if (c.discountType === 'percent') {
            savings = Math.min(Math.round((subtotal * c.discountValue) / 100), c.maxDiscount);
        }
        else if (c.discountType === 'free_delivery') {
            savings = c.discountValue;
        }
        if (savings > bestSavings) {
            bestSavings = savings;
            bestCode = c.code;
        }
    }
    return { code: bestCode, savings: bestSavings };
}
export function runLocalRuleBasedPlanner(circle, cravingPrompt, goal = 'balanced') {
    const openRestaurants = campusStore.listRestaurants().filter((r) => r.isOpen);
    const poolRestaurants = openRestaurants.length > 0 ? openRestaurants : campusStore.listRestaurants();
    const promptLower = cravingPrompt.toLowerCase();
    const pastOrders = campusStore.listOrders();
    const favoriteRestaurantIds = new Set(pastOrders.slice(0, 4).map((o) => o.restaurantId));
    let bestRestaurant = poolRestaurants[0];
    let bestScore = -1000;
    let bestSuggestions = [];
    for (const restaurant of poolRestaurants) {
        let score = 0;
        const suggestions = [];
        if (goal === 'past_orders' && favoriteRestaurantIds.has(restaurant.id)) {
            score += 35;
        }
        if (promptLower &&
            (restaurant.name.toLowerCase().includes(promptLower) ||
                restaurant.cuisines.some((c) => promptLower.includes(c.toLowerCase())))) {
            score += 25;
        }
        for (const member of circle.members) {
            const eligible = restaurant.menu.filter((item) => matchesDietary(item, member.dietaryPref));
            const pool = eligible.length > 0 ? eligible : restaurant.menu.filter((m) => m.isAvailable);
            const withinBudget = pool.filter((item) => item.price <= member.budget);
            let chosen;
            if (goal === 'cheapest') {
                chosen = [...pool].sort((a, b) => a.price - b.price)[0];
            }
            else {
                chosen =
                    [...withinBudget].sort((a, b) => b.price - a.price)[0] ||
                        [...pool].sort((a, b) => a.price - b.price)[0];
            }
            if (chosen) {
                const fits = chosen.price <= member.budget;
                if (fits)
                    score += 25;
                if (goal === 'cheapest')
                    score -= Math.round(chosen.price / 5);
                if (chosen.isBestseller)
                    score += 5;
                if (promptLower && chosen.name.toLowerCase().includes(promptLower)) {
                    score += 15;
                }
                suggestions.push({
                    userId: member.userId,
                    memberName: member.name,
                    restaurantId: restaurant.id,
                    menuItemId: chosen.id,
                    itemName: chosen.name,
                    price: chosen.price,
                    withinBudget: fits,
                    reason: goal === 'cheapest'
                        ? `Lowest-cost ${member.dietaryPref} pick at ₹${chosen.price}.`
                        : fits
                            ? `Fits ${member.name}'s ₹${member.budget} budget (${member.dietaryPref}).`
                            : `Closest available ${member.dietaryPref} option near ₹${member.budget} cap.`,
                });
            }
        }
        const subtotal = suggestions.reduce((s, item) => s + item.price, 0);
        if (subtotal >= restaurant.minOrderValue)
            score += 15;
        const coupon = pickBestCoupon(subtotal);
        score += Math.round(coupon.savings / 4);
        if (score > bestScore) {
            bestScore = score;
            bestRestaurant = restaurant;
            bestSuggestions = suggestions;
        }
    }
    const subtotal = bestSuggestions.reduce((s, item) => s + item.price, 0);
    const coupon = pickBestCoupon(subtotal);
    const deliverySaved = subtotal >= 299 ? 35 * Math.max(1, circle.members.length - 1) : 0;
    return {
        mode: 'local_rule',
        goal,
        modelUsed: 'CampusBite Smart Budget Matcher',
        strategySummary: `Matched ${circle.members.length} members at ${bestRestaurant.name} (${goal.replace('_', ' ')}) for ₹${subtotal} subtotal${coupon.code ? `, unlocking ${coupon.code} (₹${coupon.savings} off)` : ''}.`,
        conflictsDetected: detectCircleConflicts(circle),
        alternativeSuggestions: findUnavailableAlternatives(circle),
        recommendedRestaurantId: bestRestaurant.id,
        recommendedRestaurantName: bestRestaurant.name,
        recommendedCouponCode: coupon.code,
        estimatedGroupTotal: Math.max(0, subtotal - coupon.savings),
        estimatedSavings: coupon.savings + deliverySaved,
        memberSuggestions: bestSuggestions,
        generatedAt: new Date().toISOString(),
    };
}
export async function generateGeminiGroupPlan(circle, cravingPrompt, goal = 'balanced') {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets. Add a key or run the Local Rule-Based Matcher.');
    }
    const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
            headers: {
                'User-Agent': 'aistudio-build',
            },
        },
    });
    const openRestaurants = campusStore.listRestaurants().filter((r) => r.isOpen);
    const catalogDigest = openRestaurants.map((r) => ({
        restaurantId: r.id,
        name: r.name,
        cuisines: r.cuisines,
        deliveryMins: r.deliveryMins,
        minOrderValue: r.minOrderValue,
        menu: r.menu
            .filter((m) => m.isAvailable)
            .map((m) => ({
            menuItemId: m.id,
            name: m.name,
            price: m.price,
            isVeg: m.isVeg,
            isJainFriendly: m.isJainFriendly,
            spiceLevel: m.spiceLevel,
            allergens: m.allergens,
        })),
    }));
    const pastOrdersDigest = campusStore
        .listOrders()
        .slice(0, 5)
        .map((o) => ({
        restaurantName: o.restaurantName,
        items: o.items.map((it) => it.name),
    }));
    const membersDigest = circle.members.map((m) => ({
        userId: m.userId,
        name: m.name,
        budgetINR: m.budget,
        dietaryPref: m.dietaryPref,
        cravingNote: m.cravingNote,
    }));
    const prompt = `
You are CampusBite AI, a campus group food optimizer.
Optimization Goal: ${goal}
(balanced = best value within each student's budget; cheapest = lowest total cost above minOrderValue; past_orders = leverage past campus favorites; alternatives = suggest swaps if items are unavailable).

Pick ONE open restaurant where all circle members can order together. Strictly obey Veg (isVeg: true), Jain (isVeg: true and isJainFriendly: true), and Eggetarian constraints. Detect any dietary conflicts between members or unavailable items.

Circle: ${circle.name} (${circle.dropPoint})
Request: ${cravingPrompt || 'Smart campus group order'}

Members:
${JSON.stringify(membersDigest, null, 2)}

Recent Order History:
${JSON.stringify(pastOrdersDigest, null, 2)}

Open Kitchens & Available Menus:
${JSON.stringify(catalogDigest, null, 2)}

Coupons:
${JSON.stringify(CAMPUS_COUPONS, null, 2)}
`;
    const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
            systemInstruction: 'Use exact restaurantId, userId, and menuItemId strings. Strictly obey Veg and Jain rules.',
            responseMimeType: 'application/json',
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    strategySummary: { type: Type.STRING },
                    conflictsDetected: { type: Type.ARRAY, items: { type: Type.STRING } },
                    alternativeSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                    recommendedRestaurantId: { type: Type.STRING },
                    recommendedCouponCode: { type: Type.STRING },
                    memberSuggestions: {
                        type: Type.ARRAY,
                        items: {
                            type: Type.OBJECT,
                            properties: {
                                userId: { type: Type.STRING },
                                menuItemId: { type: Type.STRING },
                                reason: { type: Type.STRING },
                            },
                            required: ['userId', 'menuItemId', 'reason'],
                        },
                    },
                },
                required: [
                    'strategySummary',
                    'recommendedRestaurantId',
                    'memberSuggestions',
                ],
            },
        },
    });
    const rawText = response.text?.trim();
    if (!rawText) {
        throw new Error('Gemini returned an empty recommendation response.');
    }
    const parsed = JSON.parse(rawText);
    const restaurant = openRestaurants.find((r) => r.id === parsed.recommendedRestaurantId) ||
        openRestaurants[0] ||
        campusStore.listRestaurants()[0];
    const verifiedSuggestions = circle.members.map((member) => {
        const aiPick = parsed.memberSuggestions?.find((s) => s.userId === member.userId);
        let menuItem = restaurant.menu.find((m) => m.id === aiPick?.menuItemId && m.isAvailable);
        if (!menuItem || !matchesDietary(menuItem, member.dietaryPref)) {
            const eligible = restaurant.menu.filter((m) => matchesDietary(m, member.dietaryPref));
            const pool = eligible.length > 0 ? eligible : restaurant.menu.filter((m) => m.isAvailable);
            menuItem =
                pool.filter((m) => m.price <= member.budget).sort((a, b) => b.price - a.price)[0] ||
                    pool[0];
        }
        return {
            userId: member.userId,
            memberName: member.name,
            restaurantId: restaurant.id,
            menuItemId: menuItem.id,
            itemName: menuItem.name,
            price: menuItem.price,
            withinBudget: menuItem.price <= member.budget,
            reason: aiPick?.reason ||
                `Selected ${menuItem.name} (₹${menuItem.price}) for ${member.name}.`,
        };
    });
    const subtotal = verifiedSuggestions.reduce((s, item) => s + item.price, 0);
    const coupon = pickBestCoupon(subtotal);
    const deliverySaved = subtotal >= 299 ? 35 * Math.max(1, circle.members.length - 1) : 0;
    return {
        mode: 'gemini',
        goal,
        modelUsed: 'gemini-4-hydrogen',
        strategySummary: parsed.strategySummary,
        conflictsDetected: parsed.conflictsDetected && parsed.conflictsDetected.length > 0
            ? parsed.conflictsDetected
            : detectCircleConflicts(circle),
        alternativeSuggestions: parsed.alternativeSuggestions && parsed.alternativeSuggestions.length > 0
            ? parsed.alternativeSuggestions
            : findUnavailableAlternatives(circle),
        recommendedRestaurantId: restaurant.id,
        recommendedRestaurantName: restaurant.name,
        recommendedCouponCode: coupon.code,
        estimatedGroupTotal: Math.max(0, subtotal - coupon.savings),
        estimatedSavings: coupon.savings + deliverySaved,
        memberSuggestions: verifiedSuggestions,
        generatedAt: new Date().toISOString(),
    };
}
