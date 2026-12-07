import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Power,
  ShieldCheck,
  Store,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import type {
  GroupOrder,
  PartnerKitchenSummary,
  StudentUser,
  UserRole,
} from '../shared/types';
import { api } from '../services/api';

interface PartnerAdminViewProps {
  currentUser: StudentUser | null;
  authToken: string | null;
  orders: GroupOrder[];
  restaurantsVersion: number;
  onAuthenticated: (user: StudentUser, token: string) => void;
  onOrderUpdated: (order: GroupOrder) => void;
  onRestaurantUpdated: () => void;
}

export function PartnerAdminView({
  currentUser,
  authToken,
  orders,
  restaurantsVersion,
  onAuthenticated,
  onOrderUpdated,
  onRestaurantUpdated,
}: PartnerAdminViewProps) {
  const [kitchens, setKitchens] = useState<PartnerKitchenSummary[]>([]);
  const [selectedKitchenId, setSelectedKitchenId] = useState<string>('');
  const [prepInput, setPrepInput] = useState<number>(20);
  const [bannerInput, setBannerInput] = useState<string>('');
  const [priceEdits, setPriceEdits] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [switchingRole, setSwitchingRole] = useState<UserRole | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isAuthorized =
    Boolean(currentUser) &&
    Boolean(authToken) &&
    (currentUser!.role === 'partner' || currentUser!.role === 'admin');

  const fetchKitchens = useCallback(async () => {
    if (!authToken || !isAuthorized) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getPartnerKitchens(authToken);
      setKitchens(res.kitchens);
      if (res.kitchens.length > 0) {
        const chosen =
          res.kitchens.find((k) => k.restaurant.id === selectedKitchenId) ||
          res.kitchens[0];
        setSelectedKitchenId(chosen.restaurant.id);
        setPrepInput(chosen.restaurant.prepMins);
        setBannerInput(chosen.restaurant.offerBanner);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed loading partner data.');
    } finally {
      setLoading(false);
    }
  }, [authToken, isAuthorized, selectedKitchenId]);

  useEffect(() => {
    fetchKitchens();
  }, [fetchKitchens, restaurantsVersion, orders.length]);

  const activeKitchen =
    kitchens.find((k) => k.restaurant.id === selectedKitchenId) ||
    kitchens[0] ||
    null;

  useEffect(() => {
    if (activeKitchen) {
      setPrepInput(activeKitchen.restaurant.prepMins);
      setBannerInput(activeKitchen.restaurant.offerBanner);
    }
  }, [activeKitchen?.restaurant.id]);

  const handleQuickRoleSwitch = async (role: 'partner' | 'admin') => {
    setSwitchingRole(role);
    setError(null);
    try {
      const res = await api.demoLogin(role);
      onAuthenticated(res.user, res.token);
      setNotice(
        `Signed in as ${res.user.name} (${res.user.role.toUpperCase()}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Role switch failed.');
    } finally {
      setSwitchingRole(null);
    }
  };

  const handleToggleKitchenOpen = async () => {
    if (!authToken || !activeKitchen) return;
    setError(null);
    setNotice(null);
    try {
      const res = await api.updatePartnerRestaurant(
        activeKitchen.restaurant.id,
        { isOpen: !activeKitchen.restaurant.isOpen },
        authToken
      );
      onRestaurantUpdated();
      await fetchKitchens();
      setNotice(
        `${res.restaurant.name} is now ${res.restaurant.isOpen ? 'OPEN' : 'CLOSED'} for campus orders.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update kitchen status.');
    }
  };

  const handleSaveKitchenMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !activeKitchen) return;
    setError(null);
    setNotice(null);
    try {
      const res = await api.updatePartnerRestaurant(
        activeKitchen.restaurant.id,
        { prepMins: prepInput, offerBanner: bannerInput },
        authToken
      );
      onRestaurantUpdated();
      await fetchKitchens();
      setNotice(
        `Updated ${res.restaurant.name} prep time (${res.restaurant.prepMins} mins) and offer banner.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating kitchen details.');
    }
  };

  const handleToggleDishAvailability = async (
    itemId: string,
    currentAvailable: boolean
  ) => {
    if (!authToken || !activeKitchen) return;
    setError(null);
    try {
      await api.updatePartnerMenuItem(
        activeKitchen.restaurant.id,
        itemId,
        { isAvailable: !currentAvailable },
        authToken
      );
      onRestaurantUpdated();
      await fetchKitchens();
      setNotice('Menu item availability synced live to student discovery.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating dish.');
    }
  };

  const handleSaveDishPrice = async (itemId: string) => {
    if (!authToken || !activeKitchen) return;
    const newPrice = priceEdits[itemId];
    if (typeof newPrice !== 'number' || Number.isNaN(newPrice)) return;
    setError(null);
    try {
      await api.updatePartnerMenuItem(
        activeKitchen.restaurant.id,
        itemId,
        { price: newPrice },
        authToken
      );
      onRestaurantUpdated();
      await fetchKitchens();
      setNotice(`Updated dish price to ₹${newPrice}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed updating price.');
    }
  };

  const handleOrderAction = async (
    orderId: string,
    action: 'advance' | 'reject'
  ) => {
    if (!authToken) return;
    setError(null);
    try {
      const res = await api.partnerOrderAction(
        orderId,
        action,
        authToken,
        action === 'reject' ? 'Rejected by kitchen partner due to rush' : undefined
      );
      onOrderUpdated(res.order);
      await fetchKitchens();
      setNotice(
        action === 'reject'
          ? `Rejected order ${res.order.swiggyOrderRef}.`
          : `Order ${res.order.swiggyOrderRef} moved to ${res.order.stage.replace('_', ' ')}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order action failed.');
    }
  };

  if (!isAuthorized) {
    return (
      <section className="rounded-xl border border-neutral-200 bg-white p-8">
        <div className="mx-auto max-w-xl text-center">
          <Store className="mx-auto h-8 w-8 text-[#FC8019]" />
          <h1 className="mt-3 text-xl font-bold text-[#141416]">
            Restaurant Partner &amp; Campus Admin Portal
          </h1>
          <p className="mt-2 text-sm text-neutral-600">
            Role-based access control is enforced on partner kitchen controls, live menu pricing, and order acceptance queues. Currently signed in as{' '}
            <strong className="text-[#141416]">
              {currentUser ? `${currentUser.name} (${currentUser.role})` : 'Guest'}
            </strong>
            .
          </p>

          {error && (
            <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          )}

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              disabled={switchingRole !== null}
              onClick={() => handleQuickRoleSwitch('partner')}
              className="whitespace-nowrap rounded-lg bg-[#FC8019] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#E56D0B] disabled:opacity-60"
            >
              {switchingRole === 'partner'
                ? 'Switching...'
                : 'Switch to Partner Demo (Nizam Handi)'}
            </button>
            <button
              type="button"
              disabled={switchingRole !== null}
              onClick={() => handleQuickRoleSwitch('admin')}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-5 py-2.5 text-xs font-bold text-[#141416] hover:bg-neutral-50 disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4 text-[#FC8019]" />
              {switchingRole === 'admin'
                ? 'Switching...'
                : 'Switch to Campus Admin Demo'}
            </button>
          </div>
        </div>
      </section>
    );
  }

  const kitchenOrders = activeKitchen
    ? orders.filter((o) => o.restaurantId === activeKitchen.restaurant.id)
    : [];

  return (
    <div className="space-y-6">
      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {/* Header & Kitchen Selector */}
      <section className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-neutral-200 pb-5 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-medium text-neutral-500">
              {currentUser?.role === 'admin'
                ? 'Campus Operations Admin · All Partner Kitchens'
                : `Restaurant Partner Portal · ${currentUser?.name}`}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#141416]">
              {activeKitchen?.restaurant.name || 'Kitchen Control Center'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {kitchens.length > 1 && (
              <select
                value={activeKitchen?.restaurant.id || ''}
                onChange={(e) => setSelectedKitchenId(e.target.value)}
                aria-label="Select managed kitchen"
                className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-[#141416]"
              >
                {kitchens.map((k) => (
                  <option key={k.restaurant.id} value={k.restaurant.id}>
                    {k.restaurant.name} ({k.restaurant.isOpen ? 'Open' : 'Closed'})
                  </option>
                ))}
              </select>
            )}

            {activeKitchen && (
              <button
                type="button"
                onClick={handleToggleKitchenOpen}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-4 py-2 text-xs font-bold text-white transition-colors ${
                  activeKitchen.restaurant.isOpen
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : 'bg-red-700 hover:bg-red-800'
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                {activeKitchen.restaurant.isOpen
                  ? 'Kitchen Open (Click to Close)'
                  : 'Kitchen Closed (Click to Reopen)'}
              </button>
            )}
          </div>
        </div>

        {/* Metrics Strip */}
        {activeKitchen && (
          <div className="mt-5 grid grid-cols-2 divide-y divide-neutral-200 rounded-xl border border-neutral-200 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-4">
              <p className="text-xs text-neutral-500">Kitchen Food Sales</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#141416]">
                ₹{activeKitchen.totalRevenue.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs text-neutral-500">Active / Pending Orders</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#FC8019]">
                {activeKitchen.pendingOrders}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs text-neutral-500">Total Group Orders</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#141416]">
                {activeKitchen.totalOrders}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs text-neutral-500">Prep SLA</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#141416]">
                {activeKitchen.restaurant.prepMins} mins
              </p>
            </div>
          </div>
        )}

        {/* Prep Time & Offer Editor */}
        {activeKitchen && (
          <form
            onSubmit={handleSaveKitchenMeta}
            className="mt-5 grid grid-cols-1 gap-3 rounded-lg border border-neutral-200 bg-[#F7F7F5] p-4 sm:grid-cols-12 sm:items-end"
          >
            <div className="sm:col-span-3">
              <label className="flex items-center gap-1 text-xs font-semibold text-neutral-700">
                <Clock className="h-3.5 w-3.5 text-[#FC8019]" />
                Prep Time (mins)
              </label>
              <input
                type="number"
                min={5}
                max={60}
                value={prepInput}
                onChange={(e) => setPrepInput(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs tabular-nums"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-xs font-semibold text-neutral-700">
                Campus Offer Banner
              </label>
              <input
                type="text"
                value={bannerInput}
                onChange={(e) => setBannerInput(e.target.value)}
                className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs"
              />
            </div>

            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={loading}
                className="w-full whitespace-nowrap rounded-lg bg-[#141416] px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800"
              >
                Save Kitchen Settings
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Incoming Orders & Popular Dishes */}
      {activeKitchen && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-neutral-200 bg-white p-6 lg:col-span-8">
            <h2 className="border-b border-neutral-200 pb-3 text-base font-bold text-[#141416]">
              Incoming Kitchen Orders ({kitchenOrders.length})
            </h2>

            {kitchenOrders.length === 0 ? (
              <p className="py-8 text-center text-xs text-neutral-500">
                No orders yet for {activeKitchen.restaurant.name}.
              </p>
            ) : (
              <div className="divide-y divide-neutral-200">
                {kitchenOrders.map((order) => (
                  <div
                    key={order.id}
                    className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-[#141416]">
                        {order.swiggyOrderRef} · {order.circleName} ·{' '}
                        <span className="uppercase text-[#FC8019]">
                          {order.stage.replace('_', ' ')}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-neutral-600">
                        {order.items
                          .map((it) => `${it.name} × ${it.quantity}`)
                          .join(', ')}
                      </p>
                      <p className="mt-1 text-[11px] text-neutral-500">
                        Drop: {order.addressType} ({order.dropPoint}) ·{' '}
                        {order.paymentMethod} ·{' '}
                        <span className="font-mono font-semibold tabular-nums">
                          ₹{order.billSummary.itemsSubtotal}
                        </span>
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {order.stage === 'placed' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOrderAction(order.id, 'advance')}
                            className="whitespace-nowrap rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            Accept Order
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOrderAction(order.id, 'reject')}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </>
                      )}

                      {(order.stage === 'accepted' ||
                        order.stage === 'preparing' ||
                        order.stage === 'picked_up') && (
                        <button
                          type="button"
                          onClick={() => handleOrderAction(order.id, 'advance')}
                          className="whitespace-nowrap rounded-lg bg-[#FC8019] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#E56D0B]"
                        >
                          {order.stage === 'accepted'
                            ? 'Mark Preparing'
                            : order.stage === 'preparing'
                              ? 'Mark Picked Up'
                              : 'Mark Delivered'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-neutral-200 bg-white p-6 lg:col-span-4">
            <h2 className="flex items-center gap-2 border-b border-neutral-200 pb-3 text-base font-bold text-[#141416]">
              <TrendingUp className="h-4 w-4 text-[#FC8019]" />
              Popular Dishes
            </h2>
            {activeKitchen.popularDishes.length === 0 ? (
              <p className="py-8 text-center text-xs text-neutral-500">
                No sales volume recorded yet.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-neutral-200">
                {activeKitchen.popularDishes.map((dish) => (
                  <div
                    key={dish.name}
                    className="flex items-center justify-between gap-2 py-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#141416]">
                        {dish.name}
                      </p>
                      <p className="text-[11px] text-neutral-500">
                        {dish.count} plates ordered
                      </p>
                    </div>
                    <span className="shrink-0 font-mono font-bold tabular-nums text-[#141416]">
                      ₹{dish.revenue}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Live Menu Availability & Price Manager */}
      {activeKitchen && (
        <section className="rounded-xl border border-neutral-200 bg-white p-6">
          <div className="border-b border-neutral-200 pb-4">
            <h2 className="text-base font-bold text-[#141416]">
              Live Menu Availability &amp; Price Controls
            </h2>
            <p className="mt-0.5 text-xs text-neutral-600">
              Updates sync immediately via Socket.IO to student menus and the AI substitute planner.
            </p>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-neutral-200 text-neutral-500">
                  <th className="py-2.5 pr-3 font-medium">Dish</th>
                  <th className="py-2.5 pr-3 font-medium">Dietary &amp; Spice</th>
                  <th className="py-2.5 pr-3 font-medium">Status</th>
                  <th className="py-2.5 pr-3 font-medium">Price (₹)</th>
                  <th className="py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {activeKitchen.restaurant.menu.map((item) => {
                  const editedPrice = priceEdits[item.id] ?? item.price;
                  return (
                    <tr key={item.id}>
                      <td className="py-3 pr-3 font-semibold text-[#141416]">
                        {item.name}
                      </td>
                      <td className="py-3 pr-3 text-neutral-600">
                        {item.isVeg ? 'Veg' : 'Non-Veg'}
                        {item.isJainFriendly ? ' · Jain' : ''} · {item.spiceLevel}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`font-semibold ${
                            item.isAvailable ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {item.isAvailable ? 'In Stock' : 'Out of Stock'}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={20}
                            max={2000}
                            value={editedPrice}
                            onChange={(e) =>
                              setPriceEdits((prev) => ({
                                ...prev,
                                [item.id]: Number(e.target.value),
                              }))
                            }
                            aria-label={`Price for ${item.name}`}
                            className="w-20 rounded border border-neutral-300 px-2 py-1 font-mono text-xs tabular-nums"
                          />
                          {editedPrice !== item.price && (
                            <button
                              type="button"
                              onClick={() => handleSaveDishPrice(item.id)}
                              className="rounded bg-[#141416] px-2 py-1 text-[11px] font-semibold text-white"
                            >
                              Save
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleDishAvailability(item.id, item.isAvailable)
                          }
                          className={`whitespace-nowrap rounded-lg border px-3 py-1 text-xs font-semibold ${
                            item.isAvailable
                              ? 'border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-50'
                              : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          }`}
                        >
                          {item.isAvailable ? 'Mark Unavailable' : 'Mark In Stock'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
