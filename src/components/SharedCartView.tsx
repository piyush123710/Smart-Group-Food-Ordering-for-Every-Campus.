import { useEffect, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  CreditCard,
  Lock,
  MapPin,
  Minus,
  Phone,
  Plus,
  Receipt,
  Tag,
  Trash2,
  Truck,
  Unlock,
  XCircle,
} from 'lucide-react';
import type {
  CartItem,
  CouponOffer,
  DeliveryAddressType,
  FoodCircle,
  GroupOrder,
  OrderStage,
  PaymentMethod,
  StudentUser,
} from '../shared/types';
import { api } from '../services/api';

interface SharedCartViewProps {
  activeCircle: FoodCircle;
  orders: GroupOrder[];
  currentUser: StudentUser | null;
  authToken: string | null;
  onCircleUpdated: (circle: FoodCircle) => void;
  onOrderPlaced: (circle: FoodCircle, order: GroupOrder) => void;
  onOrderUpdated: (order: GroupOrder) => void;
  onGoToRestaurants: () => void;
  onRequireAuth: () => void;
}

const ORDER_STAGES: { key: OrderStage; label: string }[] = [
  { key: 'placed', label: 'Placed' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'picked_up', label: 'Picked Up' },
  { key: 'delivered', label: 'Delivered' },
];

export function SharedCartView({
  activeCircle,
  orders,
  currentUser,
  authToken,
  onCircleUpdated,
  onOrderPlaced,
  onOrderUpdated,
  onGoToRestaurants,
  onRequireAuth,
}: SharedCartViewProps) {
  const [coupons, setCoupons] = useState<
    (CouponOffer & { eligible: boolean; shortfall: number })[]
  >([]);

  const [addressType, setAddressType] = useState<DeliveryAddressType>(
    activeCircle.addressType || 'Hostel'
  );
  const [dropPoint, setDropPoint] = useState(activeCircle.dropPoint);
  const [contactPhone, setContactPhone] = useState(
    currentUser?.phone || '9876543210'
  );
  const [deliveryInstructions, setDeliveryInstructions] = useState(
    'Call on arrival at drop gate.'
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [confirmChecked, setConfirmChecked] = useState(false);

  const [checkingOut, setCheckingOut] = useState(false);
  const [togglingLock, setTogglingLock] = useState(false);
  const [sendingReminder, setSendingReminder] = useState(false);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [orderNotice, setOrderNotice] = useState<string | null>(null);

  useEffect(() => {
    setAddressType(activeCircle.addressType || 'Hostel');
    setDropPoint(activeCircle.dropPoint);
  }, [activeCircle.id, activeCircle.addressType, activeCircle.dropPoint]);

  useEffect(() => {
    if (currentUser?.phone) {
      setContactPhone(currentUser.phone);
    }
  }, [currentUser?.phone]);

  useEffect(() => {
    api
      .getCoupons(activeCircle.billSummary.itemsSubtotal)
      .then((res) => setCoupons(res.coupons))
      .catch(() => {});
  }, [activeCircle.billSummary.itemsSubtotal]);

  const canClearBasket =
    Boolean(currentUser) &&
    (currentUser!.id === activeCircle.hostUserId || currentUser!.role === 'admin');

  const canModifyItem = (addedByUserId: string) => {
    if (!currentUser) return false;
    return (
      addedByUserId === currentUser.id ||
      activeCircle.hostUserId === currentUser.id ||
      currentUser.role === 'admin'
    );
  };

  const mutateCart = async (
    action: 'increment' | 'decrement' | 'remove' | 'clear',
    restaurantId?: string,
    menuItemId?: string,
    forUserId?: string
  ) => {
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setError(null);
    try {
      const res = await api.mutateCart(
        activeCircle.id,
        { action, restaurantId, menuItemId, forUserId },
        authToken
      );
      onCircleUpdated(res.circle);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cart update failed.');
    }
  };

  const handleToggleLock = async () => {
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setError(null);
    setTogglingLock(true);
    try {
      const res = await api.toggleCartLock(activeCircle.id, authToken);
      onCircleUpdated(res.circle);
      setOrderNotice(
        res.circle.isCartLocked
          ? `Shared cart locked by ${res.circle.lockedByName || 'host'} for checkout.`
          : 'Shared cart unlocked for member edits.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not toggle cart lock.');
    } finally {
      setTogglingLock(false);
    }
  };

  const handleSendReminder = async () => {
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setError(null);
    setSendingReminder(true);
    try {
      await api.sendCutoffReminder(activeCircle.id, authToken);
      setOrderNotice(
        `Sent cutoff reminder (${activeCircle.orderDeadline}) to all ${activeCircle.members.length} circle members.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reminder.');
    } finally {
      setSendingReminder(false);
    }
  };

  const handleCouponToggle = async (code: string | null) => {
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setError(null);
    try {
      const res = await api.applyCoupon(activeCircle.id, code, authToken);
      onCircleUpdated(res.circle);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed applying coupon.');
    }
  };

  const handleTogglePaid = async (userId: string) => {
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setError(null);
    try {
      const res = await api.toggleContribution(activeCircle.id, userId, authToken);
      onCircleUpdated(res.circle);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating split status.');
    }
  };

  const handleCheckout = async () => {
    if (!authToken) {
      onRequireAuth();
      return;
    }
    if (!activeCircle.billSummary.meetsMinOrder) {
      setError(
        `Minimum order value is ₹${activeCircle.billSummary.minOrderRequired}. Add ₹${
          activeCircle.billSummary.minOrderRequired -
          activeCircle.billSummary.itemsSubtotal
        } more to checkout.`
      );
      return;
    }
    const cleanPhone = contactPhone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      setError('Enter a valid 10-digit campus contact number.');
      return;
    }
    if (!dropPoint.trim()) {
      setError('Enter your hostel, classroom, or gate drop point.');
      return;
    }
    if (!confirmChecked) {
      setError('Please check the order confirmation box before placing.');
      return;
    }

    setError(null);
    setCheckingOut(true);
    try {
      const res = await api.checkoutCircle(
        activeCircle.id,
        {
          addressType,
          dropPoint: dropPoint.trim(),
          contactPhone: cleanPhone.slice(-10),
          deliveryInstructions: deliveryInstructions.trim(),
          paymentMethod,
        },
        authToken
      );
      onOrderPlaced(res.circle, res.order);
      setConfirmChecked(false);
      setOrderNotice(
        `Simulated ${res.order.paymentMethod} order ${res.order.swiggyOrderRef} placed for ${res.order.addressType}: ${res.order.dropPoint}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setCheckingOut(false);
    }
  };

  const handleAdvanceStage = async (orderId: string) => {
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setError(null);
    try {
      const res = await api.advanceOrder(orderId, authToken);
      onOrderUpdated(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not advance stage.');
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setError(null);
    setCancellingOrderId(orderId);
    try {
      const res = await api.cancelOrder(
        orderId,
        `Cancelled from student checkout view by ${currentUser?.name || 'member'}`,
        authToken
      );
      onOrderUpdated(res.order);
      setOrderNotice(
        `Order ${res.order.swiggyOrderRef} cancelled. Simulated refund initiated.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel order.');
    } finally {
      setCancellingOrderId(null);
    }
  };

  const { billSummary } = activeCircle;
  const minOrderShortfall = Math.max(
    0,
    billSummary.minOrderRequired - billSummary.itemsSubtotal
  );
  const freeDeliveryShortfall = Math.max(
    0,
    billSummary.freeDeliveryThreshold - billSummary.itemsSubtotal
  );

  const groupedByMember = activeCircle.cart.reduce<
    Record<string, { memberName: string; items: CartItem[]; subtotal: number }>
  >((acc, item) => {
    if (!acc[item.addedByUserId]) {
      acc[item.addedByUserId] = {
        memberName: item.addedByName,
        items: [],
        subtotal: 0,
      };
    }
    acc[item.addedByUserId].items.push(item);
    acc[item.addedByUserId].subtotal += item.price * item.quantity;
    return acc;
  }, {});

  const computeSavingsPreview = (c: CouponOffer): number => {
    const sub = billSummary.itemsSubtotal;
    if (c.discountType === 'flat') return Math.min(c.discountValue, sub);
    if (c.discountType === 'percent') {
      return Math.min(Math.round((sub * c.discountValue) / 100), c.maxDiscount);
    }
    return c.discountValue;
  };

  return (
    <div className="space-y-8">
      {orderNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>{orderNotice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Member-Grouped Basket & Individual Split Ledger */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-xl border border-neutral-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4">
              <div>
                <h1 className="text-lg font-bold text-[#141416]">
                  Shared Basket · {activeCircle.name}
                </h1>
                <p className="mt-0.5 text-xs text-neutral-600">
                  {activeCircle.lockedRestaurantName
                    ? `Kitchen: ${activeCircle.lockedRestaurantName}`
                    : 'No restaurant selected yet'}{' '}
                  · Cutoff {activeCircle.orderDeadline}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={sendingReminder}
                  onClick={handleSendReminder}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#141416] hover:bg-neutral-50 disabled:opacity-60"
                >
                  <BellRing className="h-3.5 w-3.5 text-[#FC8019]" />
                  Nudge Circle
                </button>

                <button
                  type="button"
                  disabled={togglingLock}
                  onClick={handleToggleLock}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    activeCircle.isCartLocked
                      ? 'border-amber-300 bg-amber-50 text-amber-900'
                      : 'border-neutral-300 bg-white text-[#141416] hover:bg-neutral-50'
                  }`}
                >
                  {activeCircle.isCartLocked ? (
                    <>
                      <Unlock className="h-3.5 w-3.5" />
                      Unlock Cart
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      Lock Cart
                    </>
                  )}
                </button>

                {activeCircle.cart.length > 0 && canClearBasket && !activeCircle.isCartLocked && (
                  <button
                    type="button"
                    onClick={() => mutateCart('clear')}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-neutral-500 hover:text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* Threshold & Cart Lock Notices */}
            <div className="mt-4 space-y-2">
              {activeCircle.isCartLocked && (
                <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-amber-800" />
                  <span>
                    Basket locked by {activeCircle.lockedByName || 'circle host'} before checkout. Unlock to add or edit items.
                  </span>
                </div>
              )}

              {activeCircle.cart.length > 0 && minOrderShortfall > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                  Minimum order rule: add{' '}
                  <strong className="font-mono tabular-nums">₹{minOrderShortfall}</strong>{' '}
                  more to reach ₹{billSummary.minOrderRequired}.
                </div>
              )}

              {activeCircle.cart.length > 0 &&
                minOrderShortfall === 0 &&
                freeDeliveryShortfall > 0 && (
                  <div className="rounded-lg border border-neutral-200 bg-[#F7F7F5] px-3.5 py-2.5 text-xs text-neutral-700">
                    Add{' '}
                    <strong className="font-mono tabular-nums">
                      ₹{freeDeliveryShortfall}
                    </strong>{' '}
                    more to cross ₹{billSummary.freeDeliveryThreshold} and waive the ₹35 delivery fee.
                  </div>
                )}
            </div>

            {activeCircle.cart.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm font-medium text-neutral-700">
                  Your circle&apos;s shared basket is empty.
                </p>
                <p className="mt-1 text-xs text-neutral-500">
                  Browse 50+ campus dishes or run the Gemini AI Planner to populate items for everyone.
                </p>
                <button
                  type="button"
                  onClick={onGoToRestaurants}
                  className="mt-4 whitespace-nowrap rounded-lg bg-[#FC8019] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E56D0B]"
                >
                  Browse Menus
                </button>
              </div>
            ) : (
              <div className="mt-2 divide-y divide-neutral-200">
                {Object.entries(groupedByMember).map(([userId, group]) => {
                  const editable = canModifyItem(userId) && !activeCircle.isCartLocked;
                  return (
                    <div key={userId} className="py-4 first:pt-3 last:pb-0">
                      <div className="mb-2 flex items-baseline justify-between">
                        <p className="text-xs font-bold text-[#141416]">
                          {group.memberName}
                          {currentUser?.id === userId ? ' (You)' : ''}
                        </p>
                        <span className="font-mono text-xs font-semibold tabular-nums text-neutral-600">
                          Subtotal ₹{group.subtotal}
                        </span>
                      </div>

                      <div className="space-y-3">
                        {group.items.map((item) => (
                          <div
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border ${
                                    item.isVeg ? 'border-emerald-700' : 'border-red-700'
                                  }`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      item.isVeg ? 'bg-emerald-700' : 'bg-red-700'
                                    }`}
                                  />
                                </span>
                                <p className="truncate text-sm font-medium text-[#141416]">
                                  {item.name}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-3">
                              {editable ? (
                                <div className="inline-flex items-center rounded-lg border border-neutral-300 bg-white">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      mutateCart(
                                        'decrement',
                                        item.restaurantId,
                                        item.menuItemId,
                                        item.addedByUserId
                                      )
                                    }
                                    aria-label={`Decrease quantity of ${item.name}`}
                                    className="flex h-7 w-7 items-center justify-center text-neutral-700 hover:bg-neutral-100"
                                  >
                                    <Minus className="h-3 w-3" />
                                  </button>
                                  <span className="min-w-6 text-center font-mono text-xs font-bold tabular-nums">
                                    {item.quantity}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      mutateCart(
                                        'increment',
                                        item.restaurantId,
                                        item.menuItemId,
                                        item.addedByUserId
                                      )
                                    }
                                    aria-label={`Increase quantity of ${item.name}`}
                                    className="flex h-7 w-7 items-center justify-center text-neutral-700 hover:bg-neutral-100"
                                  >
                                    <Plus className="h-3 w-3" />
                                  </button>
                                </div>
                              ) : (
                                <span className="font-mono text-xs text-neutral-500 tabular-nums">
                                  Qty {item.quantity}
                                </span>
                              )}

                              <span className="w-14 text-right font-mono text-sm font-bold tabular-nums text-[#141416]">
                                ₹{item.price * item.quantity}
                              </span>

                              {editable && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    mutateCart(
                                      'remove',
                                      item.restaurantId,
                                      item.menuItemId,
                                      item.addedByUserId
                                    )
                                  }
                                  aria-label={`Remove ${item.name}`}
                                  className="text-neutral-400 hover:text-red-700"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Member-Wise Split Ledger */}
          <section className="rounded-xl border border-neutral-200 bg-white p-6">
            <div className="border-b border-neutral-200 pb-4">
              <h2 className="text-base font-bold text-[#141416]">
                Individual Payment Breakdown
              </h2>
              <p className="mt-0.5 text-xs text-neutral-600">
                Taxes, delivery share, and coupon savings are split proportionally by each student&apos;s item subtotal.
              </p>
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 text-neutral-500">
                    <th className="py-2.5 pr-3 font-medium">Student</th>
                    <th className="py-2.5 pr-3 text-right font-medium">Items</th>
                    <th className="py-2.5 pr-3 text-right font-medium">Tax/Del</th>
                    <th className="py-2.5 pr-3 text-right font-medium">Discount</th>
                    <th className="py-2.5 pr-3 text-right font-medium">Net Payable</th>
                    <th className="py-2.5 text-right font-medium">Settlement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {billSummary.memberSplits.map((split) => (
                    <tr key={split.userId}>
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-[#141416]">{split.name}</p>
                        <p className="text-[11px] text-neutral-500">
                          Cap ₹{split.budget} ·{' '}
                          {split.netPayable === 0
                            ? 'No items yet'
                            : split.withinBudget
                              ? 'Within budget'
                              : `Over by ₹${split.netPayable - split.budget}`}
                        </p>
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-neutral-800">
                        ₹{split.itemsSubtotal}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-neutral-600">
                        ₹{split.shareOfDelivery + split.shareOfTaxes}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-emerald-700">
                        −₹{split.shareOfDiscount}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono text-sm font-bold tabular-nums text-[#141416]">
                        ₹{split.netPayable}
                      </td>
                      <td className="py-3 text-right">
                        {split.netPayable > 0 ? (
                          <button
                            type="button"
                            onClick={() => handleTogglePaid(split.userId)}
                            className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                              split.paidStatus === 'paid'
                                ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                                : 'bg-neutral-100 text-neutral-800 hover:bg-neutral-200'
                            }`}
                          >
                            {split.paidStatus === 'paid'
                              ? 'Paid (UPI Sim)'
                              : 'Mark Paid'}
                          </button>
                        ) : (
                          <span className="text-[11px] text-neutral-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right Column: Offers + Realistic Checkout Form */}
        <div className="space-y-6 lg:col-span-5">
          {/* Coupons */}
          <section className="rounded-xl border border-neutral-200 bg-white p-5">
            <div className="flex items-center gap-2 border-b border-neutral-200 pb-3">
              <Tag className="h-4 w-4 text-[#FC8019]" />
              <h2 className="text-sm font-bold text-[#141416]">
                Coupon Validation &amp; Campus Offers
              </h2>
            </div>

            <div className="mt-3 divide-y divide-neutral-200">
              {coupons.map((c) => {
                const isApplied = billSummary.couponCode === c.code;
                const savingsAmt = computeSavingsPreview(c);
                return (
                  <div
                    key={c.code}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-[#141416]">
                        {c.code} · {c.eligible ? `Save ₹${savingsAmt}` : c.title}
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-600">
                        {c.eligible
                          ? c.description
                          : `Add ₹${c.shortfall} more to unlock (min ₹${c.minOrder})`}
                      </p>
                    </div>

                    {isApplied ? (
                      <button
                        type="button"
                        onClick={() => handleCouponToggle(null)}
                        className="shrink-0 whitespace-nowrap rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                      >
                        Remove
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!c.eligible}
                        onClick={() => handleCouponToggle(c.code)}
                        className="shrink-0 whitespace-nowrap rounded-lg bg-[#FC8019] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#E56D0B] disabled:bg-neutral-200 disabled:text-neutral-500"
                      >
                        Apply
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Realistic Campus Delivery & Payment Panel */}
          <section className="rounded-xl bg-[#18181B] p-6 text-white">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <p className="text-xs text-neutral-400">Campus Checkout</p>
                <p className="mt-0.5 text-sm font-semibold">
                  Delivery Address &amp; Payment
                </p>
              </div>
              <Receipt className="h-5 w-5 text-[#FC8019]" />
            </div>

            {/* Address Type Selector */}
            <div className="mt-4 space-y-3">
              <div>
                <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-neutral-300">
                  <MapPin className="h-3.5 w-3.5 text-[#FC8019]" />
                  Delivery Location Type
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(['Hostel', 'Classroom', 'Campus Gate'] as DeliveryAddressType[]).map(
                    (type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setAddressType(type)}
                        className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                          addressType === type
                            ? 'border-[#FC8019] bg-[#FC8019]/20 text-white'
                            : 'border-white/15 bg-white/5 text-neutral-300 hover:bg-white/10'
                        }`}
                      >
                        {type}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs text-neutral-300">
                  Exact {addressType} Drop Point
                </label>
                <input
                  type="text"
                  value={dropPoint}
                  onChange={(e) => setDropPoint(e.target.value)}
                  placeholder="e.g. Hostel Block A Porch / Academic Block Room 204"
                  className="mt-1 w-full rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:border-[#FC8019] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="flex items-center gap-1 text-xs text-neutral-300">
                    <Phone className="h-3 w-3 text-[#FC8019]" />
                    Contact Phone (10 digits)
                  </label>
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="9876543210"
                    className="mt-1 w-full rounded-lg border border-white/15 bg-white/10 px-3 py-2 font-mono text-xs text-white placeholder:text-neutral-500 focus:border-[#FC8019] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-300">
                    Delivery Instructions
                  </label>
                  <input
                    type="text"
                    value={deliveryInstructions}
                    onChange={(e) => setDeliveryInstructions(e.target.value)}
                    placeholder="Call at security desk"
                    className="mt-1 w-full rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:border-[#FC8019] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-neutral-300">
                  <CreditCard className="h-3.5 w-3.5 text-[#FC8019]" />
                  Payment Method (Test / Simulated Only)
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'UPI', label: 'UPI Sim' },
                      { id: 'Card', label: 'Card Sim' },
                      { id: 'COD', label: 'Cash (COD)' },
                    ] as { id: PaymentMethod; label: string }[]
                  ).map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id)}
                      className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                        paymentMethod === pm.id
                          ? 'border-[#FC8019] bg-[#FC8019]/20 text-white'
                          : 'border-white/15 bg-white/5 text-neutral-300 hover:bg-white/10'
                      }`}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <dl className="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-neutral-400">Items Subtotal</dt>
                <dd className="font-mono tabular-nums">₹{billSummary.itemsSubtotal}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-400">
                  Delivery Fee {billSummary.deliveryWaived ? '(Waived ≥ ₹299)' : ''}
                </dt>
                <dd className="font-mono tabular-nums">
                  {billSummary.deliveryFee === 0 ? '₹0' : `₹${billSummary.deliveryFee}`}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-400">GST &amp; Packaging</dt>
                <dd className="font-mono tabular-nums">
                  ₹{billSummary.taxesAndPackaging}
                </dd>
              </div>
              <div className="flex justify-between text-emerald-400">
                <dt>
                  Coupon Discount{' '}
                  {billSummary.couponCode ? `(${billSummary.couponCode})` : ''}
                </dt>
                <dd className="font-mono tabular-nums">
                  −₹{billSummary.couponDiscount}
                </dd>
              </div>
              <div className="flex justify-between border-t border-white/15 pt-3 text-base font-bold">
                <dt>Group Total</dt>
                <dd className="font-mono text-xl tabular-nums text-[#FC8019]">
                  ₹{billSummary.grandTotal}
                </dd>
              </div>
            </dl>

            <div className="mt-4 rounded-lg bg-white/5 p-3 text-xs leading-relaxed text-neutral-300">
              Live payments and real Swiggy order placement are safely disabled in prototype mode. Solo fees avoided: ₹{billSummary.soloComparisonFees} (saves{' '}
              <strong className="text-white">
                ₹{billSummary.estimatedGroupSavings}
              </strong>
              ).
            </div>

            <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-xs text-neutral-300">
              <input
                type="checkbox"
                checked={confirmChecked}
                onChange={(e) => setConfirmChecked(e.target.checked)}
                className="mt-0.5 accent-[#FC8019]"
              />
              <span>
                Confirm simulated {paymentMethod} group order ({activeCircle.cart.reduce((s, i) => s + i.quantity, 0)} items) to {addressType}: {dropPoint || activeCircle.dropPoint}.
              </span>
            </label>

            <button
              type="button"
              disabled={
                checkingOut ||
                activeCircle.cart.length === 0 ||
                !billSummary.meetsMinOrder
              }
              onClick={handleCheckout}
              className="mt-5 w-full whitespace-nowrap rounded-lg bg-[#FC8019] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#E56D0B] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {checkingOut
                ? 'Placing Simulated Order...'
                : !billSummary.meetsMinOrder && activeCircle.cart.length > 0
                  ? `Add ₹${minOrderShortfall} to Meet ₹${billSummary.minOrderRequired} Min`
                  : `Place Simulated Order (${paymentMethod}) · ₹${billSummary.grandTotal}`}
            </button>
          </section>
        </div>
      </div>

      {/* 5-Stage Live Order Tracking & History */}
      <section className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="flex items-center gap-2 border-b border-neutral-200 pb-4">
          <Truck className="h-5 w-5 text-[#FC8019]" />
          <div>
            <h2 className="text-base font-bold text-[#141416]">
              Campus Group Order Tracking &amp; History ({orders.length} Orders)
            </h2>
            <p className="text-xs text-neutral-600">
              5-stage live lifecycle synced over Socket.IO with estimated delivery windows and cancellation support.
            </p>
          </div>
        </div>

        <div className="mt-4 divide-y divide-neutral-200">
          {orders.map((order) => {
            const isCancelled = order.stage === 'cancelled';
            const currentIdx = ORDER_STAGES.findIndex((s) => s.key === order.stage);
            const canCancel =
              order.stage === 'placed' || order.stage === 'accepted';
            const canAdvance = !isCancelled && order.stage !== 'delivered';

            return (
              <div key={order.id} className="py-5 first:pt-2 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-sm font-bold text-[#141416]">
                      {order.restaurantName} · {order.circleName}
                    </p>
                    <p className="mt-0.5 text-xs text-neutral-600">
                      <span className="font-mono font-semibold">{order.swiggyOrderRef}</span>
                      <span className="mx-1.5">·</span>
                      {order.addressType}: {order.dropPoint}
                      <span className="mx-1.5">·</span>
                      ETA {order.estimatedWindow}
                      <span className="mx-1.5">·</span>
                      <span className="font-mono tabular-nums">
                        ₹{order.billSummary.grandTotal}
                      </span>{' '}
                      ({order.paymentMethod})
                    </p>
                    {order.deliveryInstructions && (
                      <p className="mt-1 text-[11px] text-neutral-500">
                        Instructions: {order.deliveryInstructions} · Contact: {order.contactPhone}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canCancel && (
                      <button
                        type="button"
                        disabled={cancellingOrderId === order.id}
                        onClick={() => handleCancelOrder(order.id)}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel Order
                      </button>
                    )}
                    {canAdvance && (
                      <button
                        type="button"
                        onClick={() => handleAdvanceStage(order.id)}
                        className="whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#141416] hover:bg-neutral-50"
                      >
                        Advance Stage
                      </button>
                    )}
                  </div>
                </div>

                {isCancelled ? (
                  <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                    Order Cancelled · {order.cancellationReason || 'Refunded (Simulated)'}
                  </div>
                ) : (
                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {ORDER_STAGES.map((st, idx) => {
                      const completed = idx <= currentIdx;
                      return (
                        <div
                          key={st.key}
                          className={`rounded-lg border px-3 py-2 text-xs ${
                            completed
                              ? 'border-emerald-200 bg-emerald-50 font-semibold text-emerald-900'
                              : 'border-neutral-200 bg-neutral-50 text-neutral-500'
                          }`}
                        >
                          <span className="mr-1 font-mono">0{idx + 1}.</span>
                          {st.label}
                        </div>
                      );
                    })}
                  </div>
                )}

                {order.statusHistory && order.statusHistory.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-neutral-500">
                    {order.statusHistory.map((ev, i) => (
                      <span key={`${order.id}-hist-${i}`}>
                        {ev.stage.replace('_', ' ')}: {ev.note}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
