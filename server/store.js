import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CAMPUS_COUPONS, INITIAL_CAMPUS_RESTAURANTS } from './data.js';
const CURRENT_SEED_VERSION = 3;
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = IS_SERVERLESS
    ? path.join(os.tmpdir(), 'campusbite-data')
    : path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'campusbite-db.json');
const SESSION_KEY = process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : IS_SERVERLESS
        ? crypto
            .createHash('sha256')
            .update(`${process.env.VERCEL_PROJECT_ID || 'campusbite'}:${process.env.VERCEL_GIT_REPO_SLUG || 'vercel'}:${process.env.GEMINI_API_KEY ? 'ai' : 'demo'}`)
            .digest('hex')
        : crypto.randomBytes(32).toString('hex');
const passwordResetTokens = new Map();
export function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
}
export function verifyPassword(password, storedHash) {
    const parts = storedHash.split(':');
    if (parts.length !== 2)
        return false;
    const [salt, keyHex] = parts;
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derived.length)
        return false;
    return crypto.timingSafeEqual(keyBuf, derived);
}
export function signAuthToken(userId, role) {
    const payload = Buffer.from(JSON.stringify({
        sub: userId,
        role,
        iat: Date.now(),
        exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    })).toString('base64url');
    const sig = crypto
        .createHmac('sha256', SESSION_KEY)
        .update(payload)
        .digest('base64url');
    return `${payload}.${sig}`;
}
export function verifyAuthToken(token) {
    const parts = token.split('.');
    if (parts.length !== 2)
        return null;
    const [payload, sig] = parts;
    const expectedSig = crypto
        .createHmac('sha256', SESSION_KEY)
        .update(payload)
        .digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        return null;
    }
    try {
        const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        if (typeof parsed.sub !== 'string' || typeof parsed.exp !== 'number')
            return null;
        if (Date.now() > parsed.exp)
            return null;
        return parsed.sub;
    }
    catch {
        return null;
    }
}
export function computeBillSummary(members, cart, appliedCouponCode, minOrderRequired = 149) {
    const itemsSubtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const freeDeliveryThreshold = 299;
    const activeMembersCount = Math.max(1, new Set(cart.map((item) => item.addedByUserId)).size || members.length);
    let deliveryFee = itemsSubtotal === 0 ? 0 : 35;
    let deliveryWaived = false;
    let couponDiscount = 0;
    let validCouponCode = null;
    if (appliedCouponCode && itemsSubtotal > 0) {
        const coupon = CAMPUS_COUPONS.find((c) => c.code.toUpperCase() === appliedCouponCode.toUpperCase());
        if (coupon && itemsSubtotal >= coupon.minOrder) {
            validCouponCode = coupon.code;
            if (coupon.discountType === 'flat') {
                couponDiscount = Math.min(coupon.discountValue, itemsSubtotal);
            }
            else if (coupon.discountType === 'percent') {
                couponDiscount = Math.min(Math.round((itemsSubtotal * coupon.discountValue) / 100), coupon.maxDiscount);
            }
            else if (coupon.discountType === 'free_delivery') {
                deliveryFee = 0;
                deliveryWaived = true;
            }
        }
    }
    if (itemsSubtotal >= freeDeliveryThreshold && deliveryFee > 0) {
        deliveryFee = 0;
        deliveryWaived = true;
    }
    const taxesAndPackaging = itemsSubtotal > 0 ? Math.round(itemsSubtotal * 0.05) + 12 : 0;
    const grandTotal = Math.max(0, itemsSubtotal + deliveryFee + taxesAndPackaging - couponDiscount);
    const soloComparisonFees = itemsSubtotal > 0 ? activeMembersCount * 35 : 0;
    const estimatedGroupSavings = Math.max(0, soloComparisonFees - deliveryFee + couponDiscount);
    const memberSplits = members.map((member) => {
        const memberItems = cart.filter((item) => item.addedByUserId === member.userId);
        const memberSubtotal = memberItems.reduce((s, it) => s + it.price * it.quantity, 0);
        const ratio = itemsSubtotal > 0 ? memberSubtotal / itemsSubtotal : 0;
        const shareOfDelivery = memberSubtotal > 0 && activeMembersCount > 0
            ? Math.round(deliveryFee * ratio)
            : 0;
        const shareOfTaxes = memberSubtotal > 0 ? Math.round(taxesAndPackaging * ratio) : 0;
        const shareOfDiscount = memberSubtotal > 0 ? Math.round(couponDiscount * ratio) : 0;
        const netPayable = Math.max(0, memberSubtotal + shareOfDelivery + shareOfTaxes - shareOfDiscount);
        return {
            userId: member.userId,
            name: member.name,
            budget: member.budget,
            itemsSubtotal: memberSubtotal,
            shareOfDelivery,
            shareOfTaxes,
            shareOfDiscount,
            netPayable,
            withinBudget: netPayable <= member.budget,
            paidStatus: member.paidStatus,
            items: memberItems,
        };
    });
    const splitSum = memberSplits.reduce((s, m) => s + m.netPayable, 0);
    const drift = grandTotal - splitSum;
    if (drift !== 0) {
        const firstActive = memberSplits.find((m) => m.itemsSubtotal > 0);
        if (firstActive) {
            firstActive.netPayable = Math.max(0, firstActive.netPayable + drift);
        }
    }
    return {
        itemsSubtotal,
        minOrderRequired,
        meetsMinOrder: itemsSubtotal >= minOrderRequired,
        deliveryFee,
        deliveryWaived,
        freeDeliveryThreshold,
        taxesAndPackaging,
        couponCode: validCouponCode,
        couponDiscount,
        grandTotal,
        soloComparisonFees,
        estimatedGroupSavings,
        memberSplits,
    };
}
function makeOrder(restaurants, id, circleId, circleName, restaurantId, addressType, dropPoint, itemSpecs, couponCode, placedByUserId, placedByName, hoursAgo, stage) {
    const rest = restaurants.find((r) => r.id === restaurantId) || restaurants[0];
    const items = itemSpecs.map((spec, idx) => {
        const m = rest.menu.find((mi) => mi.id === spec.menuItemId) || rest.menu[0];
        return {
            id: `${id}-it-${idx}`,
            restaurantId: rest.id,
            restaurantName: rest.name,
            menuItemId: m.id,
            name: m.name,
            price: m.price,
            isVeg: m.isVeg,
            quantity: spec.qty ?? 1,
            addedByUserId: spec.userId,
            addedByName: spec.userName,
        };
    });
    const pseudoMembers = Array.from(new Map(itemSpecs.map((s) => [
        s.userId,
        {
            userId: s.userId,
            name: s.userName,
            hostelBlock: 'GEC Hostel',
            budget: 140,
            dietaryPref: 'Any',
            cravingNote: '',
            paidStatus: 'paid',
            joinedAt: new Date().toISOString(),
        },
    ])).values());
    const placedAt = new Date(Date.now() - 1000 * 60 * 60 * hoursAgo).toISOString();
    return {
        id,
        circleId,
        circleName,
        restaurantId: rest.id,
        restaurantName: rest.name,
        addressType,
        dropPoint,
        contactPhone: '9876543210',
        deliveryInstructions: 'Call on arrival at gate.',
        paymentMethod: 'UPI',
        paymentStatus: 'paid_simulated',
        estimatedWindow: `${rest.deliveryMins}-${rest.deliveryMins + 6} mins`,
        items,
        billSummary: computeBillSummary(pseudoMembers, items, couponCode, rest.minOrderValue),
        placedByUserId,
        placedByName,
        placedAt,
        stage,
        statusHistory: [
            { stage: 'placed', note: 'Group order submitted by host', timestamp: placedAt },
            ...(stage !== 'placed'
                ? [
                    {
                        stage,
                        note: stage === 'delivered'
                            ? 'Delivered at campus drop point'
                            : 'Kitchen confirmed and preparing basket',
                        timestamp: placedAt,
                    },
                ]
                : []),
        ],
        mcpMode: 'demo_fallback',
        swiggyOrderRef: `SWG-GEC-${id.replace('ord-', '')}`,
    };
}
function createInitialSeedData() {
    const now = new Date().toISOString();
    const restaurants = structuredClone(INITIAL_CAMPUS_RESTAURANTS);
    const demoUsers = [
        {
            id: 'stu-piyush',
            name: 'Piyush Kumar',
            email: 'piyush@gec.edu.in',
            role: 'student',
            hostelBlock: 'Hostel Block A · Room 204',
            phone: '9876543210',
            dietaryPref: 'Non-Veg',
            defaultBudget: 140,
            passwordHash: null,
            isDemoPersona: true,
        },
        {
            id: 'prt-nizam',
            name: 'Nizam Handi Manager',
            email: 'partner@nizamhandi.in',
            role: 'partner',
            partnerRestaurantId: 'rest-biryani-craft',
            hostelBlock: 'Infocity Road Kitchen',
            phone: '9861011223',
            dietaryPref: 'Any',
            defaultBudget: 200,
            passwordHash: null,
            isDemoPersona: true,
        },
        {
            id: 'adm-campus',
            name: 'Campus Operations Admin',
            email: 'admin@campusbite.in',
            role: 'admin',
            hostelBlock: 'GEC Campus Ops Desk',
            phone: '9861099887',
            dietaryPref: 'Any',
            defaultBudget: 200,
            passwordHash: null,
            isDemoPersona: true,
        },
        {
            id: 'stu-ananya',
            name: 'Ananya Mishra',
            email: 'ananya@gec.edu.in',
            role: 'student',
            hostelBlock: 'Girls Hostel 2 · Room 118',
            phone: '9876543211',
            dietaryPref: 'Veg',
            defaultBudget: 120,
            passwordHash: null,
            isDemoPersona: true,
        },
        {
            id: 'stu-rohan',
            name: 'Rohan Das',
            email: 'rohan@gec.edu.in',
            role: 'student',
            hostelBlock: 'Hostel Block A · Room 209',
            phone: '9876543212',
            dietaryPref: 'Any',
            defaultBudget: 150,
            passwordHash: null,
            isDemoPersona: true,
        },
        {
            id: 'stu-sneha',
            name: 'Sneha Panda',
            email: 'sneha@gec.edu.in',
            role: 'student',
            hostelBlock: 'Hostel Block B · Room 312',
            phone: '9876543213',
            dietaryPref: 'Eggetarian',
            defaultBudget: 110,
            passwordHash: null,
            isDemoPersona: true,
        },
    ];
    const circle1Members = [
        {
            userId: 'stu-piyush',
            name: 'Piyush Kumar',
            hostelBlock: 'Hostel Block A · Room 204',
            budget: 140,
            dietaryPref: 'Non-Veg',
            cravingNote: 'Spicy biryani or chicken burger under ₹140',
            paidStatus: 'paid',
            joinedAt: now,
        },
        {
            userId: 'stu-ananya',
            name: 'Ananya Mishra',
            hostelBlock: 'Girls Hostel 2 · Room 118',
            budget: 120,
            dietaryPref: 'Veg',
            cravingNote: 'Paneer dish, pure veg only',
            paidStatus: 'paid',
            joinedAt: now,
        },
        {
            userId: 'stu-rohan',
            name: 'Rohan Das',
            hostelBlock: 'Hostel Block A · Room 209',
            budget: 150,
            dietaryPref: 'Any',
            cravingNote: 'Filling dinner combo',
            paidStatus: 'pending',
            joinedAt: now,
        },
        {
            userId: 'stu-sneha',
            name: 'Sneha Panda',
            hostelBlock: 'Hostel Block B · Room 312',
            budget: 110,
            dietaryPref: 'Eggetarian',
            cravingNote: 'Egg biryani or roll under ₹110',
            paidStatus: 'pending',
            joinedAt: now,
        },
    ];
    const circle1Cart = [
        {
            id: 'ci-1',
            restaurantId: 'rest-biryani-craft',
            restaurantName: 'Nizam Handi Biryani House',
            menuItemId: 'bh-1',
            name: 'Student Mini Chicken Dum Biryani',
            price: 119,
            isVeg: false,
            quantity: 1,
            addedByUserId: 'stu-piyush',
            addedByName: 'Piyush Kumar',
        },
        {
            id: 'ci-2',
            restaurantId: 'rest-biryani-craft',
            restaurantName: 'Nizam Handi Biryani House',
            menuItemId: 'bh-2',
            name: 'Subz Paneer Dum Biryani',
            price: 109,
            isVeg: true,
            quantity: 1,
            addedByUserId: 'stu-ananya',
            addedByName: 'Ananya Mishra',
        },
        {
            id: 'ci-3',
            restaurantId: 'rest-biryani-craft',
            restaurantName: 'Nizam Handi Biryani House',
            menuItemId: 'bh-3',
            name: 'Double Egg Masala Biryani',
            price: 99,
            isVeg: false,
            quantity: 1,
            addedByUserId: 'stu-sneha',
            addedByName: 'Sneha Panda',
        },
    ];
    const circle2Members = [
        {
            userId: 'stu-piyush',
            name: 'Piyush Kumar',
            hostelBlock: 'Hostel Block A · Room 204',
            budget: 130,
            dietaryPref: 'Any',
            cravingNote: 'Maggi or cold coffee for exam prep',
            paidStatus: 'pending',
            joinedAt: now,
        },
        {
            userId: 'stu-rohan',
            name: 'Rohan Das',
            hostelBlock: 'Hostel Block A · Room 209',
            budget: 130,
            dietaryPref: 'Veg',
            cravingNote: 'Cheese Maggi or grilled toastie',
            paidStatus: 'pending',
            joinedAt: now,
        },
    ];
    const circle3Members = [
        {
            userId: 'stu-piyush',
            name: 'Piyush Kumar',
            hostelBlock: 'Hostel Block A · Room 204',
            budget: 140,
            dietaryPref: 'Non-Veg',
            cravingNote: 'High protein chicken bowl',
            paidStatus: 'pending',
            joinedAt: now,
        },
        {
            userId: 'stu-ananya',
            name: 'Ananya Mishra',
            hostelBlock: 'Girls Hostel 2 · Room 118',
            budget: 120,
            dietaryPref: 'Jain',
            cravingNote: 'Jain friendly paneer bowl',
            paidStatus: 'pending',
            joinedAt: now,
        },
    ];
    const seedOrders = [
        makeOrder(restaurants, 'ord-9051', 'cir-block-a-dinner', 'Hostel Block A – Dinner', 'rest-biryani-craft', 'Campus Gate', 'Hostel Block A Main Gate', [
            { menuItemId: 'bh-1', userId: 'stu-piyush', userName: 'Piyush Kumar', qty: 1 },
            { menuItemId: 'bh-2', userId: 'stu-ananya', userName: 'Ananya Mishra', qty: 1 },
            { menuItemId: 'bh-3', userId: 'stu-sneha', userName: 'Sneha Panda', qty: 1 },
        ], 'CAMPUS60', 'stu-piyush', 'Piyush Kumar', 0.3, 'placed'),
        makeOrder(restaurants, 'ord-9048', 'cir-block-a-dinner', 'Hostel Block A – Dinner', 'rest-campus-grill', 'Hostel', 'Hostel Block A · Room 204', [
            { menuItemId: 'cg-1', userId: 'stu-piyush', userName: 'Piyush Kumar', qty: 1 },
            { menuItemId: 'cg-3', userId: 'stu-ananya', userName: 'Ananya Mishra', qty: 1 },
            { menuItemId: 'cg-4', userId: 'stu-rohan', userName: 'Rohan Das', qty: 1 },
            { menuItemId: 'cg-2', userId: 'stu-sneha', userName: 'Sneha Panda', qty: 1 },
        ], 'HOSTELPARTY', 'stu-piyush', 'Piyush Kumar', 2, 'picked_up'),
        makeOrder(restaurants, 'ord-9045', 'cir-library-night', 'Central Library – Late Night Study', 'rest-chai-night', 'Classroom', 'Central Library Porch', [
            { menuItemId: 'cn-1', userId: 'stu-rohan', userName: 'Rohan Das', qty: 1 },
            { menuItemId: 'cn-2', userId: 'stu-piyush', userName: 'Piyush Kumar', qty: 1 },
            { menuItemId: 'cn-3', userId: 'stu-piyush', userName: 'Piyush Kumar', qty: 2 },
        ], 'NIGHTFUEL40', 'stu-piyush', 'Piyush Kumar', 10, 'delivered'),
        makeOrder(restaurants, 'ord-9042', 'cir-placement-lunch', 'Placement Cell – Lunch Break', 'rest-kathi-bowls', 'Classroom', 'Academic Block B · Room 302', [
            { menuItemId: 'kb-1', userId: 'stu-piyush', userName: 'Piyush Kumar', qty: 1 },
            { menuItemId: 'kb-3', userId: 'stu-ananya', userName: 'Ananya Mishra', qty: 1 },
            { menuItemId: 'kb-4', userId: 'stu-rohan', userName: 'Rohan Das', qty: 1 },
        ], 'CAMPUS60', 'stu-piyush', 'Piyush Kumar', 26, 'delivered'),
        makeOrder(restaurants, 'ord-9039', 'cir-block-a-dinner', 'Hostel Block A – Dinner', 'rest-woodfire-slice', 'Campus Gate', 'Hostel Block A Main Gate', [
            { menuItemId: 'oc-2', userId: 'stu-ananya', userName: 'Ananya Mishra', qty: 1 },
            { menuItemId: 'oc-3', userId: 'stu-piyush', userName: 'Piyush Kumar', qty: 1 },
            { menuItemId: 'oc-4', userId: 'stu-sneha', userName: 'Sneha Panda', qty: 1 },
        ], 'HOSTELPARTY', 'stu-piyush', 'Piyush Kumar', 52, 'delivered'),
    ];
    const seedNotifications = [
        {
            id: 'ntf-1',
            circleId: 'cir-block-a-dinner',
            title: 'Order SWG-GEC-9048 Picked Up',
            message: 'Rider has picked up your Hostel Smash Burger group order. Arriving in ~12 mins.',
            type: 'order',
            read: false,
            createdAt: now,
        },
        {
            id: 'ntf-2',
            circleId: 'cir-block-a-dinner',
            title: 'New Incoming Order for Nizam Handi',
            message: 'Order SWG-GEC-9051 (₹302) is awaiting restaurant partner confirmation.',
            type: 'partner',
            read: false,
            createdAt: now,
        },
    ];
    return {
        seedVersion: CURRENT_SEED_VERSION,
        users: demoUsers,
        restaurants,
        circles: [
            {
                id: 'cir-block-a-dinner',
                name: 'Hostel Block A – Dinner',
                inviteCode: 'GEC-402',
                campusName: 'Gandhi Engineering College, Bhubaneswar',
                addressType: 'Campus Gate',
                dropPoint: 'Hostel Block A Main Gate',
                occasion: 'Dinner',
                orderDeadline: '09:15 PM',
                isRecurring: true,
                isCartLocked: false,
                lockedByName: null,
                hostUserId: 'stu-piyush',
                lockedRestaurantId: 'rest-biryani-craft',
                lockedRestaurantName: 'Nizam Handi Biryani House',
                appliedCouponCode: 'CAMPUS60',
                members: circle1Members,
                cart: circle1Cart,
                createdAt: now,
            },
            {
                id: 'cir-library-night',
                name: 'Central Library – Late Night Study',
                inviteCode: 'LIB-918',
                campusName: 'Gandhi Engineering College, Bhubaneswar',
                addressType: 'Classroom',
                dropPoint: 'Central Library Porch',
                occasion: 'Late-Night',
                orderDeadline: '11:45 PM',
                isRecurring: true,
                isCartLocked: false,
                lockedByName: null,
                hostUserId: 'stu-piyush',
                lockedRestaurantId: null,
                lockedRestaurantName: null,
                appliedCouponCode: null,
                members: circle2Members,
                cart: [],
                createdAt: now,
            },
            {
                id: 'cir-placement-lunch',
                name: 'Placement Cell – Lunch Break',
                inviteCode: 'PLC-214',
                campusName: 'Gandhi Engineering College, Bhubaneswar',
                addressType: 'Classroom',
                dropPoint: 'Academic Block B · Room 302',
                occasion: 'Lunch',
                orderDeadline: '01:05 PM',
                isRecurring: true,
                isCartLocked: false,
                lockedByName: null,
                hostUserId: 'stu-piyush',
                lockedRestaurantId: null,
                lockedRestaurantName: null,
                appliedCouponCode: null,
                members: circle3Members,
                cart: [],
                createdAt: now,
            },
        ],
        orders: seedOrders,
        notifications: seedNotifications,
    };
}
class CampusStore {
    db;
    constructor() {
        this.db = this.load();
    }
    load() {
        try {
            if (!fs.existsSync(DATA_DIR)) {
                fs.mkdirSync(DATA_DIR, { recursive: true });
            }
            if (fs.existsSync(DB_FILE)) {
                const raw = fs.readFileSync(DB_FILE, 'utf8');
                const parsed = JSON.parse(raw);
                if (parsed &&
                    parsed.seedVersion === CURRENT_SEED_VERSION &&
                    Array.isArray(parsed.users) &&
                    Array.isArray(parsed.restaurants) &&
                    Array.isArray(parsed.circles)) {
                    return parsed;
                }
            }
        }
        catch (err) {
            console.error('Failed loading store, seeding fresh data:', err);
        }
        const seed = createInitialSeedData();
        this.persist(seed);
        return seed;
    }
    persist(data = this.db) {
        try {
            if (!fs.existsSync(DATA_DIR)) {
                fs.mkdirSync(DATA_DIR, { recursive: true });
            }
            fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
        }
        catch (err) {
            console.warn('Database persistence skipped (non-writable fs):', err);
        }
    }
    sanitizeUser(user) {
        return {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            partnerRestaurantId: user.partnerRestaurantId,
            hostelBlock: user.hostelBlock,
            phone: user.phone,
            dietaryPref: user.dietaryPref,
            defaultBudget: user.defaultBudget,
        };
    }
    hydrateCircle(circle) {
        const lockedRest = circle.lockedRestaurantId
            ? this.db.restaurants.find((r) => r.id === circle.lockedRestaurantId)
            : null;
        return {
            ...circle,
            billSummary: computeBillSummary(circle.members, circle.cart, circle.appliedCouponCode, lockedRest?.minOrderValue ?? 149),
        };
    }
    addNotification(input) {
        const ntf = {
            id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
            circleId: input.circleId,
            title: input.title,
            message: input.message,
            type: input.type,
            read: false,
            createdAt: new Date().toISOString(),
        };
        this.db.notifications.unshift(ntf);
        if (this.db.notifications.length > 40) {
            this.db.notifications.length = 40;
        }
        this.persist();
        return ntf;
    }
    listNotifications() {
        return this.db.notifications;
    }
    markAllNotificationsRead() {
        this.db.notifications.forEach((n) => {
            n.read = true;
        });
        this.persist();
        return this.db.notifications;
    }
    getDemoUserByRole(role = 'student') {
        const found = this.db.users.find((u) => u.role === role && u.isDemoPersona) ||
            this.db.users[0];
        return this.sanitizeUser(found);
    }
    getUserById(id) {
        const found = this.db.users.find((u) => u.id === id);
        return found ? this.sanitizeUser(found) : null;
    }
    registerStudent(input) {
        const normalizedEmail = input.email.trim().toLowerCase();
        const existing = this.db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
        if (existing) {
            throw new Error('An account with this email already exists.');
        }
        const role = input.role === 'partner' ? 'partner' : 'student';
        const newUser = {
            id: `${role === 'partner' ? 'prt' : 'stu'}-${crypto.randomUUID().slice(0, 8)}`,
            name: input.name.trim(),
            email: normalizedEmail,
            role,
            partnerRestaurantId: role === 'partner'
                ? input.partnerRestaurantId || this.db.restaurants[0].id
                : undefined,
            hostelBlock: input.hostelBlock.trim() || 'Campus Hostel',
            phone: (input.phone || '9876543210').replace(/\D/g, '').slice(0, 10) || '9876543210',
            dietaryPref: input.dietaryPref,
            defaultBudget: Math.max(50, Math.min(2000, Math.round(input.defaultBudget))),
            passwordHash: hashPassword(input.password),
        };
        this.db.users.push(newUser);
        this.persist();
        return {
            user: this.sanitizeUser(newUser),
            token: signAuthToken(newUser.id, newUser.role),
        };
    }
    loginStudent(email, password) {
        const normalizedEmail = email.trim().toLowerCase();
        const found = this.db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
        if (!found || !found.passwordHash || !verifyPassword(password, found.passwordHash)) {
            throw new Error('Invalid email or password.');
        }
        return {
            user: this.sanitizeUser(found),
            token: signAuthToken(found.id, found.role),
        };
    }
    createPasswordResetToken(email) {
        const normalized = email.trim().toLowerCase();
        const found = this.db.users.find((u) => u.email.toLowerCase() === normalized);
        if (!found) {
            throw new Error('No account registered with that email.');
        }
        if (found.isDemoPersona) {
            throw new Error('Built-in demo personas cannot reset passwords; register a new account to test reset.');
        }
        const resetCode = crypto.randomBytes(4).toString('hex').toUpperCase();
        const tokenHash = crypto.createHash('sha256').update(resetCode).digest('hex');
        passwordResetTokens.set(normalized, {
            email: normalized,
            tokenHash,
            expiresAt: Date.now() + 1000 * 60 * 15,
        });
        return { resetCode };
    }
    confirmPasswordReset(email, resetCode, newPassword) {
        const normalized = email.trim().toLowerCase();
        const record = passwordResetTokens.get(normalized);
        if (!record || Date.now() > record.expiresAt) {
            throw new Error('Reset code expired or not requested.');
        }
        const candidateHash = crypto
            .createHash('sha256')
            .update(resetCode.trim().toUpperCase())
            .digest('hex');
        if (candidateHash !== record.tokenHash) {
            throw new Error('Invalid reset code.');
        }
        const user = this.db.users.find((u) => u.email.toLowerCase() === normalized);
        if (!user)
            throw new Error('Account not found.');
        user.passwordHash = hashPassword(newPassword);
        passwordResetTokens.delete(normalized);
        this.persist();
    }
    listRestaurants() {
        return this.db.restaurants;
    }
    getRestaurantById(restaurantId) {
        return this.db.restaurants.find((r) => r.id === restaurantId) || null;
    }
    updateRestaurantSettings(restaurantId, updates) {
        const rest = this.db.restaurants.find((r) => r.id === restaurantId);
        if (!rest)
            throw new Error('Restaurant not found.');
        if (typeof updates.isOpen === 'boolean')
            rest.isOpen = updates.isOpen;
        if (typeof updates.prepMins === 'number' && !Number.isNaN(updates.prepMins)) {
            rest.prepMins = Math.max(5, Math.min(60, Math.round(updates.prepMins)));
            rest.deliveryMins = rest.prepMins + 8;
        }
        if (typeof updates.offerBanner === 'string' && updates.offerBanner.trim()) {
            rest.offerBanner = updates.offerBanner.trim().slice(0, 80);
        }
        this.persist();
        return rest;
    }
    updateMenuItem(restaurantId, menuItemId, updates) {
        const rest = this.db.restaurants.find((r) => r.id === restaurantId);
        if (!rest)
            throw new Error('Restaurant not found.');
        const item = rest.menu.find((m) => m.id === menuItemId);
        if (!item)
            throw new Error('Menu item not found.');
        if (typeof updates.isAvailable === 'boolean')
            item.isAvailable = updates.isAvailable;
        if (typeof updates.price === 'number' && !Number.isNaN(updates.price)) {
            item.price = Math.max(20, Math.min(2000, Math.round(updates.price)));
        }
        this.persist();
        return rest;
    }
    getPartnerKitchenSummary(restaurantId) {
        const restaurant = this.getRestaurantById(restaurantId) || this.db.restaurants[0];
        const kitchenOrders = this.db.orders.filter((o) => o.restaurantId === restaurant.id);
        const activeNonCancelled = kitchenOrders.filter((o) => o.stage !== 'cancelled');
        const totalRevenue = activeNonCancelled.reduce((s, o) => s + o.billSummary.itemsSubtotal, 0);
        const pendingOrders = kitchenOrders.filter((o) => o.stage === 'placed' || o.stage === 'accepted' || o.stage === 'preparing').length;
        const dishStats = new Map();
        for (const order of activeNonCancelled) {
            for (const item of order.items) {
                const cur = dishStats.get(item.name) || {
                    name: item.name,
                    count: 0,
                    revenue: 0,
                };
                cur.count += item.quantity;
                cur.revenue += item.price * item.quantity;
                dishStats.set(item.name, cur);
            }
        }
        const popularDishes = Array.from(dishStats.values())
            .sort((a, b) => b.count - a.count)
            .slice(0, 5);
        return {
            restaurant,
            totalOrders: kitchenOrders.length,
            pendingOrders,
            totalRevenue,
            popularDishes,
        };
    }
    listCirclesForUser() {
        return this.db.circles.map((c) => this.hydrateCircle(c));
    }
    getCircleById(circleId) {
        const circle = this.db.circles.find((c) => c.id === circleId);
        return circle ? this.hydrateCircle(circle) : null;
    }
    createCircle(hostUser, input) {
        const codePrefix = input.occasion === 'Late-Night' ? 'NIT' : 'GEC';
        const randomNum = Math.floor(100 + Math.random() * 899);
        const inviteCode = `${codePrefix}-${randomNum}`;
        const newCircle = {
            id: `cir-${crypto.randomUUID().slice(0, 8)}`,
            name: input.name.trim(),
            inviteCode,
            campusName: 'Gandhi Engineering College, Bhubaneswar',
            addressType: input.addressType || 'Campus Gate',
            dropPoint: input.dropPoint.trim() || 'Main Hostel Gate',
            occasion: input.occasion,
            orderDeadline: input.orderDeadline.trim() || '09:30 PM',
            isRecurring: Boolean(input.isRecurring),
            isCartLocked: false,
            lockedByName: null,
            hostUserId: hostUser.id,
            lockedRestaurantId: null,
            lockedRestaurantName: null,
            appliedCouponCode: null,
            members: [
                {
                    userId: hostUser.id,
                    name: hostUser.name,
                    hostelBlock: hostUser.hostelBlock,
                    budget: input.budget || hostUser.defaultBudget,
                    dietaryPref: hostUser.dietaryPref,
                    cravingNote: 'Looking for good campus deals',
                    paidStatus: 'pending',
                    joinedAt: new Date().toISOString(),
                },
            ],
            cart: [],
            createdAt: new Date().toISOString(),
        };
        this.db.circles.unshift(newCircle);
        this.persist();
        return this.hydrateCircle(newCircle);
    }
    joinCircleByCode(user, inviteCode) {
        const normalized = inviteCode.trim().toUpperCase();
        const circle = this.db.circles.find((c) => c.inviteCode.toUpperCase() === normalized);
        if (!circle) {
            throw new Error(`No campus food circle found with code "${inviteCode}".`);
        }
        const alreadyMember = circle.members.some((m) => m.userId === user.id);
        if (!alreadyMember) {
            circle.members.push({
                userId: user.id,
                name: user.name,
                hostelBlock: user.hostelBlock,
                budget: user.defaultBudget,
                dietaryPref: user.dietaryPref,
                cravingNote: 'Joined via invite code',
                paidStatus: 'pending',
                joinedAt: new Date().toISOString(),
            });
            this.persist();
        }
        return this.hydrateCircle(circle);
    }
    addMemberToCircle(circleId, input) {
        const circle = this.db.circles.find((c) => c.id === circleId);
        if (!circle)
            throw new Error('Circle not found.');
        const member = {
            userId: `stu-${crypto.randomUUID().slice(0, 8)}`,
            name: input.name.trim(),
            hostelBlock: input.hostelBlock.trim() || 'Hostel Block A',
            budget: Math.max(50, Math.min(2000, Math.round(input.budget))),
            dietaryPref: input.dietaryPref,
            cravingNote: input.cravingNote.trim() || 'Ready to order',
            paidStatus: 'pending',
            joinedAt: new Date().toISOString(),
        };
        circle.members.push(member);
        this.persist();
        return this.hydrateCircle(circle);
    }
    toggleCartLock(circleId, actor) {
        const circle = this.db.circles.find((c) => c.id === circleId);
        if (!circle)
            throw new Error('Circle not found.');
        circle.isCartLocked = !circle.isCartLocked;
        circle.lockedByName = circle.isCartLocked ? actor.name : null;
        this.persist();
        return this.hydrateCircle(circle);
    }
    updateMemberPreference(circleId, targetUserId, updates) {
        const circle = this.db.circles.find((c) => c.id === circleId);
        if (!circle)
            throw new Error('Circle not found.');
        const member = circle.members.find((m) => m.userId === targetUserId);
        if (!member)
            throw new Error('Member not found in circle.');
        if (typeof updates.budget === 'number' && !Number.isNaN(updates.budget)) {
            member.budget = Math.max(50, Math.min(2000, Math.round(updates.budget)));
        }
        if (updates.dietaryPref) {
            member.dietaryPref = updates.dietaryPref;
        }
        if (typeof updates.cravingNote === 'string') {
            member.cravingNote = updates.cravingNote.slice(0, 120);
        }
        this.persist();
        return this.hydrateCircle(circle);
    }
    mutateCartItem(circleId, params) {
        const circle = this.db.circles.find((c) => c.id === circleId);
        if (!circle)
            throw new Error('Circle not found.');
        if (circle.isCartLocked) {
            throw new Error(`Shared cart is locked by ${circle.lockedByName || 'circle host'} before checkout.`);
        }
        if (params.action === 'clear') {
            if (circle.hostUserId !== params.actor.id && params.actor.role !== 'admin') {
                throw new Error('Only the circle host can clear the entire shared basket.');
            }
            circle.cart = [];
            circle.lockedRestaurantId = null;
            circle.lockedRestaurantName = null;
            circle.appliedCouponCode = null;
            this.persist();
            return this.hydrateCircle(circle);
        }
        if (!params.restaurantId || !params.menuItemId) {
            throw new Error('restaurantId and menuItemId are required.');
        }
        const restaurant = this.db.restaurants.find((r) => r.id === params.restaurantId);
        if (!restaurant)
            throw new Error('Restaurant not found.');
        if (!restaurant.isOpen && (params.action === 'add' || params.action === 'increment')) {
            throw new Error(`${restaurant.name} is currently closed.`);
        }
        const menuItem = restaurant.menu.find((m) => m.id === params.menuItemId);
        if (!menuItem)
            throw new Error('Menu item not found.');
        if (!menuItem.isAvailable && (params.action === 'add' || params.action === 'increment')) {
            throw new Error(`${menuItem.name} is currently marked unavailable by the kitchen.`);
        }
        if (circle.lockedRestaurantId &&
            circle.lockedRestaurantId !== restaurant.id &&
            circle.cart.length > 0) {
            if (params.replaceRestaurantIfDifferent) {
                circle.cart = [];
                circle.appliedCouponCode = null;
            }
            else {
                throw new Error(`Shared cart currently has items from ${circle.lockedRestaurantName}. Switch restaurant or clear cart first.`);
            }
        }
        const existingIdx = circle.cart.findIndex((item) => item.menuItemId === menuItem.id && item.addedByUserId === params.forUserId);
        if (params.action === 'add' || params.action === 'increment') {
            if (existingIdx >= 0) {
                circle.cart[existingIdx].quantity += 1;
            }
            else {
                circle.cart.push({
                    id: `ci-${crypto.randomUUID().slice(0, 8)}`,
                    restaurantId: restaurant.id,
                    restaurantName: restaurant.name,
                    menuItemId: menuItem.id,
                    name: menuItem.name,
                    price: menuItem.price,
                    isVeg: menuItem.isVeg,
                    quantity: 1,
                    addedByUserId: params.forUserId,
                    addedByName: params.forUserName,
                });
            }
            circle.lockedRestaurantId = restaurant.id;
            circle.lockedRestaurantName = restaurant.name;
        }
        else if (params.action === 'decrement' || params.action === 'remove') {
            if (existingIdx >= 0) {
                const ownerId = circle.cart[existingIdx].addedByUserId;
                const canModify = ownerId === params.actor.id ||
                    circle.hostUserId === params.actor.id ||
                    params.actor.role === 'admin';
                if (!canModify) {
                    throw new Error('You can only edit or remove your own items.');
                }
                if (params.action === 'decrement' && circle.cart[existingIdx].quantity > 1) {
                    circle.cart[existingIdx].quantity -= 1;
                }
                else {
                    circle.cart.splice(existingIdx, 1);
                }
            }
        }
        if (circle.cart.length === 0) {
            circle.lockedRestaurantId = null;
            circle.lockedRestaurantName = null;
            circle.appliedCouponCode = null;
        }
        this.persist();
        return this.hydrateCircle(circle);
    }
    applyAiPlanToCircle(circleId, restaurantId, couponCode, selections) {
        const circle = this.db.circles.find((c) => c.id === circleId);
        if (!circle)
            throw new Error('Circle not found.');
        if (circle.isCartLocked) {
            throw new Error('Unlock the shared cart before applying an AI plan.');
        }
        const restaurant = this.db.restaurants.find((r) => r.id === restaurantId);
        if (!restaurant)
            throw new Error('Recommended restaurant not found.');
        if (!restaurant.isOpen)
            throw new Error(`${restaurant.name} is currently closed.`);
        circle.cart = [];
        circle.lockedRestaurantId = restaurant.id;
        circle.lockedRestaurantName = restaurant.name;
        for (const sel of selections) {
            const menuItem = restaurant.menu.find((m) => m.id === sel.menuItemId && m.isAvailable);
            if (!menuItem)
                continue;
            circle.cart.push({
                id: `ci-${crypto.randomUUID().slice(0, 8)}`,
                restaurantId: restaurant.id,
                restaurantName: restaurant.name,
                menuItemId: menuItem.id,
                name: menuItem.name,
                price: menuItem.price,
                isVeg: menuItem.isVeg,
                quantity: 1,
                addedByUserId: sel.userId,
                addedByName: sel.userName,
            });
        }
        circle.appliedCouponCode = couponCode;
        this.persist();
        return this.hydrateCircle(circle);
    }
    applyCoupon(circleId, couponCode) {
        const circle = this.db.circles.find((c) => c.id === circleId);
        if (!circle)
            throw new Error('Circle not found.');
        if (!couponCode) {
            circle.appliedCouponCode = null;
            this.persist();
            return this.hydrateCircle(circle);
        }
        const coupon = CAMPUS_COUPONS.find((c) => c.code.toUpperCase() === couponCode.toUpperCase());
        if (!coupon)
            throw new Error('Invalid coupon code.');
        const subtotal = circle.cart.reduce((s, it) => s + it.price * it.quantity, 0);
        if (subtotal < coupon.minOrder) {
            throw new Error(`${coupon.code} requires a minimum basket of ₹${coupon.minOrder} (current: ₹${subtotal}).`);
        }
        circle.appliedCouponCode = coupon.code;
        this.persist();
        return this.hydrateCircle(circle);
    }
    toggleMemberContribution(circleId, targetUserId) {
        const circle = this.db.circles.find((c) => c.id === circleId);
        if (!circle)
            throw new Error('Circle not found.');
        const member = circle.members.find((m) => m.userId === targetUserId);
        if (!member)
            throw new Error('Member not found.');
        member.paidStatus = member.paidStatus === 'paid' ? 'pending' : 'paid';
        this.persist();
        return this.hydrateCircle(circle);
    }
    placeGroupOrder(circleId, placedByUser, checkoutInput, mcpMode, swiggyOrderRef) {
        const circle = this.db.circles.find((c) => c.id === circleId);
        if (!circle)
            throw new Error('Circle not found.');
        if (circle.cart.length === 0) {
            throw new Error('Cannot place order with an empty shared cart.');
        }
        const restaurantId = circle.lockedRestaurantId || circle.cart[0].restaurantId;
        const restaurant = this.db.restaurants.find((r) => r.id === restaurantId);
        if (restaurant && !restaurant.isOpen) {
            throw new Error(`${restaurant.name} is currently closed.`);
        }
        const minOrder = restaurant?.minOrderValue ?? 149;
        const billSummary = computeBillSummary(circle.members, circle.cart, circle.appliedCouponCode, minOrder);
        if (!billSummary.meetsMinOrder) {
            throw new Error(`Minimum order value is ₹${minOrder} (current items subtotal: ₹${billSummary.itemsSubtotal}).`);
        }
        const cleanPhone = checkoutInput.contactPhone.replace(/\D/g, '');
        if (cleanPhone.length < 10) {
            throw new Error('Please enter a valid 10-digit student contact number.');
        }
        const now = new Date().toISOString();
        const deliveryMins = restaurant?.deliveryMins ?? 24;
        const newOrder = {
            id: `ord-${Math.floor(1000 + Math.random() * 8999)}`,
            circleId: circle.id,
            circleName: circle.name,
            restaurantId,
            restaurantName: circle.lockedRestaurantName || circle.cart[0].restaurantName,
            addressType: checkoutInput.addressType,
            dropPoint: checkoutInput.dropPoint.trim() || circle.dropPoint,
            contactPhone: cleanPhone.slice(-10),
            deliveryInstructions: checkoutInput.deliveryInstructions.trim() || 'Call upon arrival at drop point.',
            paymentMethod: checkoutInput.paymentMethod,
            paymentStatus: checkoutInput.paymentMethod === 'COD' ? 'cod_pending' : 'paid_simulated',
            estimatedWindow: `${deliveryMins}-${deliveryMins + 6} mins`,
            items: [...circle.cart],
            billSummary,
            placedByUserId: placedByUser.id,
            placedByName: placedByUser.name,
            placedAt: now,
            stage: 'placed',
            statusHistory: [
                {
                    stage: 'placed',
                    note: `Order placed via ${checkoutInput.paymentMethod} (${checkoutInput.paymentMethod === 'COD' ? 'Pay on delivery' : 'Simulated test payment'})`,
                    timestamp: now,
                },
            ],
            mcpMode,
            swiggyOrderRef,
        };
        this.db.orders.unshift(newOrder);
        circle.cart = [];
        circle.isCartLocked = false;
        circle.lockedByName = null;
        circle.lockedRestaurantId = null;
        circle.lockedRestaurantName = null;
        circle.appliedCouponCode = null;
        circle.members.forEach((m) => {
            m.paidStatus = 'pending';
        });
        this.persist();
        return { circle: this.hydrateCircle(circle), order: newOrder };
    }
    listOrders() {
        return this.db.orders;
    }
    advanceOrderStage(orderId, note) {
        const order = this.db.orders.find((o) => o.id === orderId);
        if (!order)
            throw new Error('Order not found.');
        if (order.stage === 'cancelled' || order.stage === 'delivered') {
            throw new Error(`Order is already ${order.stage}.`);
        }
        const sequence = [
            'placed',
            'accepted',
            'preparing',
            'picked_up',
            'delivered',
        ];
        const idx = sequence.indexOf(order.stage);
        if (idx >= 0 && idx < sequence.length - 1) {
            const nextStage = sequence[idx + 1];
            order.stage = nextStage;
            const defaultNotes = {
                accepted: 'Restaurant partner accepted the order',
                preparing: 'Kitchen is preparing the group dishes',
                picked_up: 'Delivery partner picked up order, en route to campus',
                delivered: `Delivered to ${order.dropPoint}`,
            };
            order.statusHistory.push({
                stage: nextStage,
                note: note || defaultNotes[nextStage] || `Moved to ${nextStage}`,
                timestamp: new Date().toISOString(),
            });
            this.persist();
        }
        return order;
    }
    cancelOrder(orderId, reason) {
        const order = this.db.orders.find((o) => o.id === orderId);
        if (!order)
            throw new Error('Order not found.');
        if (order.stage !== 'placed' && order.stage !== 'accepted') {
            throw new Error(`Cannot cancel order once kitchen has started "${order.stage}".`);
        }
        order.stage = 'cancelled';
        order.cancellationReason = reason.trim() || 'Cancelled by request';
        if (order.paymentStatus === 'paid_simulated') {
            order.paymentStatus = 'refunded_simulated';
        }
        order.statusHistory.push({
            stage: 'cancelled',
            note: order.cancellationReason,
            timestamp: new Date().toISOString(),
        });
        this.persist();
        return order;
    }
    getAnalytics() {
        const circles = this.db.circles;
        const orders = this.db.orders.filter((o) => o.stage !== 'cancelled');
        const totalOrdersPlaced = orders.length;
        const totalItemsOrdered = orders.reduce((s, o) => s + o.items.reduce((is, it) => is + it.quantity, 0), 0);
        const avgGroupSize = circles.length > 0
            ? Number((circles.reduce((s, c) => s + c.members.length, 0) / circles.length).toFixed(1))
            : 3.4;
        const groupAov = orders.length > 0
            ? Math.round(orders.reduce((s, o) => s + o.billSummary.grandTotal, 0) / orders.length)
            : 365;
        const totalStudentSavings = orders.reduce((s, o) => s + o.billSummary.estimatedGroupSavings, 0);
        const deliveriesConsolidated = orders.reduce((s, o) => s +
            Math.max(1, new Set(o.items.map((it) => it.addedByUserId)).size - 1), 0);
        return {
            totalCircles: circles.length,
            totalOrdersPlaced,
            totalItemsOrdered,
            averageGroupSize: avgGroupSize,
            groupAov,
            soloBaselineAov: 132,
            deliveriesConsolidated,
            totalStudentSavings,
            cuisineDemand: [
                { cuisine: 'Biryani & Mughlai', orders: 42, sharePct: 31 },
                { cuisine: 'Burgers, Pizza & Rolls', orders: 38, sharePct: 28 },
                { cuisine: 'Chinese & Momos', orders: 27, sharePct: 20 },
                { cuisine: 'South Indian & Thalis', orders: 20, sharePct: 14 },
                { cuisine: 'Midnight Maggi & Desserts', orders: 10, sharePct: 7 },
            ],
            budgetDistribution: [
                { bracket: '₹75 – ₹110', studentsPct: 36 },
                { bracket: '₹111 – ₹145', studentsPct: 46 },
                { bracket: '₹146 – ₹180', studentsPct: 14 },
                { bracket: '₹180+', studentsPct: 4 },
            ],
            peakSlots: [
                { slot: '1:00 PM Lunch', orders: 28 },
                { slot: '5:30 PM Snacks', orders: 19 },
                { slot: '8:30 PM Hostel Dinner', orders: 54 },
                { slot: '11:30 PM Study Night', orders: 37 },
            ],
        };
    }
}
export const campusStore = new CampusStore();
