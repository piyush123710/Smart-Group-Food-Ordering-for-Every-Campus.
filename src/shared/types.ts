export type UserRole = 'student' | 'partner' | 'admin';

export type DietaryPref = 'Any' | 'Veg' | 'Non-Veg' | 'Eggetarian' | 'Jain';

export type SpiceLevel = 'Mild' | 'Medium' | 'Spicy';

export type AllergenTag = 'Dairy' | 'Nuts' | 'Gluten' | 'Soy' | 'Egg';

export type DeliveryAddressType = 'Hostel' | 'Classroom' | 'Campus Gate';

export type PaymentMethod = 'UPI' | 'Card' | 'COD';

export interface StudentUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  partnerRestaurantId?: string;
  hostelBlock: string;
  phone: string;
  dietaryPref: DietaryPref;
  defaultBudget: number;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  name: string;
  description: string;
  category: string;
  price: number;
  isVeg: boolean;
  isJainFriendly: boolean;
  spiceLevel: SpiceLevel;
  allergens: AllergenTag[];
  isAvailable: boolean;
  isBestseller?: boolean;
  prepMins: number;
  calories: number;
}

export interface Restaurant {
  id: string;
  name: string;
  cuisines: string[];
  rating: number;
  deliveryMins: number;
  prepMins: number;
  distanceKm: number;
  avgCostForOne: number;
  minOrderValue: number;
  isOpen: boolean;
  closingTime: string;
  imageUrl: string;
  locality: string;
  offerBanner: string;
  menu: MenuItem[];
}

export interface CouponOffer {
  code: string;
  title: string;
  description: string;
  minOrder: number;
  discountType: 'flat' | 'percent' | 'free_delivery';
  discountValue: number;
  maxDiscount: number;
}

export interface CircleMember {
  userId: string;
  name: string;
  hostelBlock: string;
  budget: number;
  dietaryPref: DietaryPref;
  cravingNote: string;
  paidStatus: 'pending' | 'paid';
  joinedAt: string;
}

export interface CartItem {
  id: string;
  restaurantId: string;
  restaurantName: string;
  menuItemId: string;
  name: string;
  price: number;
  isVeg: boolean;
  quantity: number;
  addedByUserId: string;
  addedByName: string;
}

export interface MemberBillSplit {
  userId: string;
  name: string;
  budget: number;
  itemsSubtotal: number;
  shareOfDelivery: number;
  shareOfTaxes: number;
  shareOfDiscount: number;
  netPayable: number;
  withinBudget: boolean;
  paidStatus: 'pending' | 'paid';
  items: CartItem[];
}

export interface BillSummary {
  itemsSubtotal: number;
  minOrderRequired: number;
  meetsMinOrder: boolean;
  deliveryFee: number;
  deliveryWaived: boolean;
  freeDeliveryThreshold: number;
  taxesAndPackaging: number;
  couponCode: string | null;
  couponDiscount: number;
  grandTotal: number;
  soloComparisonFees: number;
  estimatedGroupSavings: number;
  memberSplits: MemberBillSplit[];
}

export type OrderStage =
  | 'placed'
  | 'accepted'
  | 'preparing'
  | 'picked_up'
  | 'delivered'
  | 'cancelled';

export interface OrderStatusEvent {
  stage: OrderStage;
  note: string;
  timestamp: string;
}

export interface GroupOrder {
  id: string;
  circleId: string;
  circleName: string;
  restaurantId: string;
  restaurantName: string;
  addressType: DeliveryAddressType;
  dropPoint: string;
  contactPhone: string;
  deliveryInstructions: string;
  paymentMethod: PaymentMethod;
  paymentStatus: 'paid_simulated' | 'cod_pending' | 'refunded_simulated';
  estimatedWindow: string;
  items: CartItem[];
  billSummary: BillSummary;
  placedByUserId: string;
  placedByName: string;
  placedAt: string;
  stage: OrderStage;
  cancellationReason?: string;
  statusHistory: OrderStatusEvent[];
  mcpMode: 'live_mcp' | 'demo_fallback';
  swiggyOrderRef: string;
}

export interface FoodCircle {
  id: string;
  name: string;
  inviteCode: string;
  campusName: string;
  addressType: DeliveryAddressType;
  dropPoint: string;
  occasion: 'Dinner' | 'Lunch' | 'Late-Night' | 'Snacks';
  orderDeadline: string;
  isRecurring: boolean;
  isCartLocked: boolean;
  lockedByName: string | null;
  hostUserId: string;
  lockedRestaurantId: string | null;
  lockedRestaurantName: string | null;
  appliedCouponCode: string | null;
  members: CircleMember[];
  cart: CartItem[];
  billSummary: BillSummary;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  circleId?: string;
  title: string;
  message: string;
  type: 'order' | 'cart' | 'reminder' | 'partner';
  read: boolean;
  createdAt: string;
}

export type AiOptimizationGoal =
  | 'balanced'
  | 'cheapest'
  | 'past_orders'
  | 'alternatives';

export interface AiMemberSuggestion {
  userId: string;
  memberName: string;
  restaurantId: string;
  menuItemId: string;
  itemName: string;
  price: number;
  withinBudget: boolean;
  reason: string;
}

export interface AiRecommendationPlan {
  mode: 'gemini' | 'local_rule';
  goal: AiOptimizationGoal;
  modelUsed: string;
  strategySummary: string;
  conflictsDetected: string[];
  alternativeSuggestions: string[];
  recommendedRestaurantId: string;
  recommendedRestaurantName: string;
  recommendedCouponCode: string | null;
  estimatedGroupTotal: number;
  estimatedSavings: number;
  memberSuggestions: AiMemberSuggestion[];
  generatedAt: string;
}

export interface SwiggyMcpToolCallLog {
  id: string;
  toolName: string;
  mode: 'live_mcp' | 'demo_fallback';
  latencyMs: number;
  summary: string;
  timestamp: string;
}

export interface SwiggyMcpStatus {
  mode: 'live_mcp' | 'demo_fallback';
  endpointConfigured: boolean;
  tokenConfigured: boolean;
  discoveredTools: string[];
  recentLogs: SwiggyMcpToolCallLog[];
}

export interface CampusAnalytics {
  totalCircles: number;
  totalOrdersPlaced: number;
  totalItemsOrdered: number;
  averageGroupSize: number;
  groupAov: number;
  soloBaselineAov: number;
  deliveriesConsolidated: number;
  totalStudentSavings: number;
  cuisineDemand: { cuisine: string; orders: number; sharePct: number }[];
  budgetDistribution: { bracket: string; studentsPct: number }[];
  peakSlots: { slot: string; orders: number }[];
}

export interface PartnerKitchenSummary {
  restaurant: Restaurant;
  totalOrders: number;
  pendingOrders: number;
  totalRevenue: number;
  popularDishes: { name: string; count: number; revenue: number }[];
}
