import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Lock,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Star,
  Utensils,
} from 'lucide-react';
import type {
  AllergenTag,
  FoodCircle,
  MenuItem,
  Restaurant,
  SpiceLevel,
  StudentUser,
} from '../shared/types';
import { api } from '../services/api';

interface RestaurantsViewProps {
  activeCircle: FoodCircle;
  currentUser: StudentUser | null;
  authToken: string | null;
  restaurantsVersion: number;
  onCircleUpdated: (circle: FoodCircle) => void;
  onOpenCart: () => void;
  onRequireAuth: () => void;
}

const CUISINE_TABS = [
  'All',
  'Biryani',
  'Burgers',
  'Pizza',
  'Rolls',
  'Chinese',
  'South Indian',
  'Thalis',
  'Late-Night',
  'Healthy Bowls',
  'Desserts',
];

type DietFilter = 'all' | 'veg' | 'jain' | 'nonveg';
type SortMode = 'recommended' | 'price_asc' | 'rating_desc' | 'fastest';

export function RestaurantsView({
  activeCircle,
  currentUser,
  authToken,
  restaurantsVersion,
  onCircleUpdated,
  onOpenCart,
  onRequireAuth,
}: RestaurantsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCuisine, setSelectedCuisine] = useState('All');
  const [dietFilter, setDietFilter] = useState<DietFilter>('all');
  const [excludeAllergen, setExcludeAllergen] = useState<AllergenTag | 'none'>('none');
  const [spiceFilter, setSpiceFilter] = useState<SpiceLevel | 'all'>('all');
  const [maxPrice, setMaxPrice] = useState(0);
  const [sortMode, setSortMode] = useState<SortMode>('recommended');
  const [openOnly, setOpenOnly] = useState(false);

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [mcpMode, setMcpMode] = useState<'live_mcp' | 'demo_fallback'>('demo_fallback');
  const [loading, setLoading] = useState(true);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>(
    activeCircle.lockedRestaurantId || 'rest-biryani-craft'
  );
  const [actingAsUserId, setActingAsUserId] = useState<string>(
    currentUser?.id || activeCircle.members[0]?.userId || ''
  );
  const [cartNotice, setCartNotice] = useState<string | null>(null);
  const [pendingSwitchItem, setPendingSwitchItem] = useState<MenuItem | null>(null);

  useEffect(() => {
    if (currentUser && activeCircle.members.some((m) => m.userId === currentUser.id)) {
      setActingAsUserId((prev) => prev || currentUser.id);
    } else if (activeCircle.members[0]) {
      setActingAsUserId(activeCircle.members[0].userId);
    }
  }, [activeCircle, currentUser]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.getRestaurants(searchQuery, selectedCuisine);
        if (!active) return;
        setRestaurants(res.restaurants);
        setMcpMode(res.mode);
        if (
          res.restaurants.length > 0 &&
          !res.restaurants.some((r) => r.id === selectedRestaurantId)
        ) {
          setSelectedRestaurantId(res.restaurants[0].id);
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoading(false);
      }
    }, 140);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchQuery, selectedCuisine, selectedRestaurantId, restaurantsVersion]);

  const sortedRestaurants = [...restaurants]
    .filter((r) => (!openOnly ? true : r.isOpen))
    .sort((a, b) => {
      if (sortMode === 'rating_desc') return b.rating - a.rating;
      if (sortMode === 'fastest') return a.deliveryMins - b.deliveryMins;
      if (sortMode === 'price_asc') return a.avgCostForOne - b.avgCostForOne;
      return 0;
    });

  const activeRestaurant =
    sortedRestaurants.find((r) => r.id === selectedRestaurantId) ||
    sortedRestaurants[0] ||
    null;

  const actingMember =
    activeCircle.members.find((m) => m.userId === actingAsUserId) ||
    activeCircle.members[0];

  const getQtyForActingMember = (menuItemId: string): number => {
    const found = activeCircle.cart.find(
      (item) =>
        item.menuItemId === menuItemId && item.addedByUserId === actingAsUserId
    );
    return found?.quantity ?? 0;
  };

  const handleCartMutation = async (
    action: 'add' | 'increment' | 'decrement',
    item: MenuItem,
    replaceRestaurantIfDifferent = false
  ) => {
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setCartNotice(null);
    try {
      const res = await api.mutateCart(
        activeCircle.id,
        {
          action,
          restaurantId: item.restaurantId,
          menuItemId: item.id,
          forUserId: actingAsUserId,
          replaceRestaurantIfDifferent,
        },
        authToken
      );
      onCircleUpdated(res.circle);
      setPendingSwitchItem(null);
      if (action === 'add' || action === 'increment') {
        setCartNotice(
          `Added ${item.name} for ${actingMember?.name || 'member'}.`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not update cart.';
      if (msg.includes('currently has items from')) {
        setPendingSwitchItem(item);
      } else {
        setCartNotice(msg);
      }
    }
  };

  const totalDishesCount = sortedRestaurants.reduce((s, r) => s + r.menu.length, 0);

  const filteredMenu = activeRestaurant
    ? activeRestaurant.menu
        .filter((m) => {
          if (dietFilter === 'veg' && !m.isVeg) return false;
          if (dietFilter === 'jain' && (!m.isVeg || !m.isJainFriendly)) return false;
          if (dietFilter === 'nonveg' && m.isVeg) return false;
          if (excludeAllergen !== 'none' && m.allergens.includes(excludeAllergen)) {
            return false;
          }
          if (spiceFilter !== 'all' && m.spiceLevel !== spiceFilter) return false;
          if (maxPrice > 0 && m.price > maxPrice) return false;
          return true;
        })
        .sort((a, b) => (sortMode === 'price_asc' ? a.price - b.price : 0))
    : [];

  const subtotal = activeCircle.billSummary.itemsSubtotal;
  const minOrderShortfall = Math.max(
    0,
    activeCircle.billSummary.minOrderRequired - subtotal
  );
  const freeDelShortfall = Math.max(
    0,
    activeCircle.billSummary.freeDeliveryThreshold - subtotal
  );

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h1 className="text-xl font-bold text-[#141416]">
              Campus Food Discovery ({sortedRestaurants.length} kitchens · {totalDishesCount} dishes)
            </h1>
            <p className="mt-0.5 text-xs text-neutral-600">
              Source: {mcpMode === 'live_mcp' ? 'Live Swiggy MCP' : 'Swiggy MCP Demo Provider'} · Delivering to {activeCircle.dropPoint}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search dosa, momos, biryani..."
                className="w-60 rounded-lg border border-neutral-300 bg-white py-2 pl-9 pr-3 text-xs text-[#141416] focus:border-[#FC8019] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-neutral-300 bg-[#F7F7F5] px-3 py-1.5">
              <span className="text-xs font-medium text-neutral-600">
                Adding for:
              </span>
              <select
                value={actingAsUserId}
                onChange={(e) => setActingAsUserId(e.target.value)}
                aria-label="Select circle member to add items for"
                className="bg-transparent text-xs font-semibold text-[#141416] focus:outline-none"
              >
                {activeCircle.members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name} (Cap ₹{m.budget})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Cuisine Tabs */}
        <div className="mt-4 flex items-center gap-1 overflow-x-auto rounded-lg bg-neutral-100 p-1">
          {CUISINE_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setSelectedCuisine(tab)}
              className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                selectedCuisine === tab
                  ? 'bg-white text-[#141416] shadow-sm'
                  : 'text-neutral-600 hover:text-[#141416]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Student-Friendly Dietary, Allergen, Spice, Price & Sort Controls */}
        <div className="mt-3 flex flex-wrap items-center gap-2.5 border-t border-neutral-200 pt-3">
          <select
            value={dietFilter}
            onChange={(e) => setDietFilter(e.target.value as DietFilter)}
            aria-label="Filter by dietary rule"
            className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#141416]"
          >
            <option value="all">Dietary: All</option>
            <option value="veg">Pure Veg Only</option>
            <option value="jain">Jain Friendly</option>
            <option value="nonveg">Non-Veg Only</option>
          </select>

          <select
            value={excludeAllergen}
            onChange={(e) =>
              setExcludeAllergen(e.target.value as AllergenTag | 'none')
            }
            aria-label="Exclude allergen"
            className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#141416]"
          >
            <option value="none">Allergens: Show All</option>
            <option value="Nuts">Exclude Nuts</option>
            <option value="Dairy">Exclude Dairy</option>
            <option value="Gluten">Exclude Gluten</option>
            <option value="Egg">Exclude Egg</option>
            <option value="Soy">Exclude Soy</option>
          </select>

          <select
            value={spiceFilter}
            onChange={(e) => setSpiceFilter(e.target.value as SpiceLevel | 'all')}
            aria-label="Filter by spice level"
            className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#141416]"
          >
            <option value="all">Spice: Any</option>
            <option value="Mild">Mild</option>
            <option value="Medium">Medium</option>
            <option value="Spicy">Spicy</option>
          </select>

          <select
            value={maxPrice}
            onChange={(e) => setMaxPrice(Number(e.target.value))}
            aria-label="Filter by price cap"
            className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#141416]"
          >
            <option value={0}>Budget: Any Price</option>
            <option value={100}>Under ₹100</option>
            <option value={125}>Under ₹125</option>
            <option value={150}>Under ₹150</option>
          </select>

          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            aria-label="Sort restaurants and dishes"
            className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#141416]"
          >
            <option value="recommended">Sort: Recommended</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="rating_desc">Rating: High to Low</option>
            <option value="fastest">Fastest Delivery</option>
          </select>

          <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-xs font-medium text-neutral-700">
            <input
              type="checkbox"
              checked={openOnly}
              onChange={(e) => setOpenOnly(e.target.checked)}
              className="accent-[#FC8019]"
            />
            Open Now Only
          </label>
        </div>
      </section>

      {activeCircle.isCartLocked && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            Shared cart is currently locked by {activeCircle.lockedByName || 'host'} for checkout. Unlock it in Circles or Shared Cart to modify items.
          </span>
        </div>
      )}

      {pendingSwitchItem && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p>
            Shared cart currently has items from{' '}
            <strong>{activeCircle.lockedRestaurantName}</strong>. Replace cart with{' '}
            <strong>{pendingSwitchItem.name}</strong>?
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleCartMutation('add', pendingSwitchItem, true)}
              className="whitespace-nowrap rounded-lg bg-[#FC8019] px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              Replace Cart &amp; Add
            </button>
            <button
              type="button"
              onClick={() => setPendingSwitchItem(null)}
              className="whitespace-nowrap rounded-lg border border-amber-400 px-3.5 py-1.5 text-xs font-medium"
            >
              Keep Current
            </button>
          </div>
        </div>
      )}

      {cartNotice && (
        <div className="flex items-center justify-between rounded-lg border border-neutral-200 bg-white px-4 py-2.5 text-xs font-medium text-[#141416]">
          <span>{cartNotice}</span>
          <button
            type="button"
            onClick={onOpenCart}
            className="font-semibold text-[#FC8019] hover:underline"
          >
            View Split Cart
          </button>
        </div>
      )}

      {/* Split Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-44 animate-pulse rounded-xl border border-neutral-200 bg-white"
                />
              ))}
            </div>
          ) : sortedRestaurants.length === 0 ? (
            <div className="rounded-xl border border-neutral-200 bg-white p-10 text-center">
              <p className="text-base font-semibold text-[#141416]">
                No restaurants matched your filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCuisine('All');
                  setOpenOnly(false);
                }}
                className="mt-3 rounded-lg bg-[#FC8019] px-4 py-2 text-xs font-semibold text-white"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {sortedRestaurants.map((rest) => {
                const isSelected = activeRestaurant?.id === rest.id;
                const hasPhoto = Boolean(rest.imageUrl);
                return (
                  <button
                    key={rest.id}
                    type="button"
                    onClick={() => setSelectedRestaurantId(rest.id)}
                    className={`flex flex-col overflow-hidden rounded-xl border bg-white text-left transition-transform duration-150 hover:-translate-y-0.5 ${
                      isSelected
                        ? 'border-[#FC8019] ring-1 ring-[#FC8019]'
                        : 'border-neutral-200 hover:border-neutral-300'
                    } ${!rest.isOpen ? 'opacity-75' : ''}`}
                  >
                    {hasPhoto ? (
                      <div className="relative aspect-[16/9] w-full overflow-hidden bg-neutral-100">
                        <img
                          src={rest.imageUrl}
                          alt={rest.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                        <p className="absolute bottom-2.5 left-3 right-3 truncate text-xs font-medium text-white">
                          {rest.isOpen ? rest.offerBanner : 'Currently Closed'}
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col justify-between bg-[#18181B] px-4 py-4 text-white">
                        <p className="text-[11px] font-medium text-neutral-400">
                          {rest.cuisines.join(' · ')}
                        </p>
                        <p className="mt-1.5 truncate text-xs font-medium text-[#FC8019]">
                          {rest.isOpen ? rest.offerBanner : 'Currently Closed'}
                        </p>
                      </div>
                    )}

                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="line-clamp-1 font-display text-base font-bold text-[#141416]">
                            {rest.name}
                          </h2>
                          <span
                            className={`shrink-0 text-xs font-semibold ${
                              rest.isOpen ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {rest.isOpen ? 'Open' : 'Closed'}
                          </span>
                        </div>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-neutral-600">
                          <Star className="h-3.5 w-3.5 fill-[#FC8019] text-[#FC8019]" />
                          <span className="font-semibold text-[#141416]">
                            {rest.rating}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{rest.deliveryMins} mins</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">Min ₹{rest.minOrderValue}</span>
                        </p>
                      </div>
                      <p className="mt-2 truncate text-xs text-neutral-500">
                        Closes {rest.closingTime} · {rest.locality}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Selected Restaurant Menu Section */}
          {activeRestaurant && (
            <section className="rounded-xl border border-neutral-200 bg-white p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-neutral-200 pb-4">
                <div>
                  <p className="text-xs font-medium text-neutral-500">
                    {activeRestaurant.isOpen
                      ? `Open until ${activeRestaurant.closingTime}`
                      : 'Currently Closed'}{' '}
                    · Prep {activeRestaurant.prepMins} mins · Min order ₹
                    {activeRestaurant.minOrderValue}
                  </p>
                  <h2 className="mt-0.5 text-xl font-bold text-[#141416]">
                    {activeRestaurant.name}
                  </h2>
                </div>
                <p className="text-xs text-neutral-600">
                  Adding as{' '}
                  <strong className="text-[#141416]">
                    {actingMember?.name || 'Student'}
                  </strong>{' '}
                  ({actingMember?.dietaryPref} · ₹{actingMember?.budget} cap)
                </p>
              </div>

              <div className="divide-y divide-neutral-200">
                {filteredMenu.length === 0 ? (
                  <div className="py-10 text-center text-sm text-neutral-600">
                    <Utensils className="mx-auto mb-2 h-6 w-6 text-neutral-400" />
                    No dishes match your dietary, allergen, or budget filters at{' '}
                    {activeRestaurant.name}.
                  </div>
                ) : (
                  filteredMenu.map((item) => {
                    const qty = getQtyForActingMember(item.id);
                    const exceedsMemberBudget =
                      actingMember && item.price > actingMember.budget;
                    const disabledReason = !activeRestaurant.isOpen
                      ? 'Kitchen Closed'
                      : !item.isAvailable
                        ? 'Unavailable'
                        : activeCircle.isCartLocked
                          ? 'Cart Locked'
                          : null;

                    return (
                      <div
                        key={item.id}
                        className={`flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center ${
                          !item.isAvailable ? 'opacity-60' : ''
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              aria-label={item.isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
                              className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border ${
                                item.isVeg ? 'border-emerald-700' : 'border-red-700'
                              }`}
                            >
                              <span
                                className={`h-2 w-2 rounded-full ${
                                  item.isVeg ? 'bg-emerald-700' : 'bg-red-700'
                                }`}
                              />
                            </span>
                            <h3 className="text-sm font-bold text-[#141416]">
                              {item.name}
                            </h3>
                            {item.isJainFriendly && (
                              <span className="text-xs font-medium text-emerald-700">
                                · Jain
                              </span>
                            )}
                            {item.isBestseller && (
                              <span className="text-xs font-semibold text-[#FC8019]">
                                · Bestseller
                              </span>
                            )}
                          </div>

                          <p className="mt-1 text-xs leading-relaxed text-neutral-600">
                            {item.description}
                          </p>

                          <p className="mt-1.5 text-xs text-neutral-500">
                            <span className="font-mono font-semibold tabular-nums text-[#141416]">
                              ₹{item.price}
                            </span>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span>{item.spiceLevel} spice</span>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span>
                              {item.allergens.length > 0
                                ? `Contains: ${item.allergens.join(', ')}`
                                : 'No major allergens'}
                            </span>
                            {exceedsMemberBudget && (
                              <span className="ml-2 font-medium text-amber-700">
                                · Above ₹{actingMember.budget} cap
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-3">
                          {disabledReason ? (
                            <span className="whitespace-nowrap rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-xs font-semibold text-neutral-500">
                              {disabledReason}
                            </span>
                          ) : qty === 0 ? (
                            <button
                              type="button"
                              onClick={() => handleCartMutation('add', item)}
                              className="whitespace-nowrap rounded-lg border border-[#FC8019] bg-white px-4 py-2 text-xs font-bold text-[#FC8019] transition-colors hover:bg-[#FC8019] hover:text-white"
                            >
                              Add to Circle
                            </button>
                          ) : (
                            <div className="inline-flex items-center rounded-lg border border-[#FC8019] bg-[#FC8019] text-white">
                              <button
                                type="button"
                                onClick={() => handleCartMutation('decrement', item)}
                                aria-label={`Decrease quantity of ${item.name}`}
                                className="flex h-8 w-8 items-center justify-center hover:bg-[#E56D0B]"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="min-w-7 text-center font-mono text-xs font-bold tabular-nums">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCartMutation('increment', item)}
                                aria-label={`Increase quantity of ${item.name}`}
                                className="flex h-8 w-8 items-center justify-center hover:bg-[#E56D0B]"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}
        </div>

        {/* Sticky Live Shared Basket Panel */}
        <aside className="lg:col-span-4">
          <div className="sticky top-24 rounded-xl border border-neutral-200 bg-white p-5">
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3.5">
              <div>
                <h2 className="text-sm font-bold text-[#141416]">
                  Live Circle Basket
                </h2>
                <p className="text-xs text-neutral-500">{activeCircle.name}</p>
              </div>
              <ShoppingBag className="h-4 w-4 text-[#FC8019]" />
            </div>

            {activeCircle.cart.length === 0 ? (
              <p className="py-8 text-center text-xs text-neutral-500">
                No items yet. Add dishes on the left for any circle member.
              </p>
            ) : (
              <>
                {minOrderShortfall > 0 ? (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    Add <strong className="font-mono">₹{minOrderShortfall}</strong> more
                    to meet ₹{activeCircle.billSummary.minOrderRequired} minimum order.
                  </div>
                ) : freeDelShortfall > 0 ? (
                  <div className="mt-3 rounded-lg bg-[#F7F7F5] p-3 text-xs text-neutral-700">
                    Add <strong className="font-mono">₹{freeDelShortfall}</strong> more
                    for <strong>Free Delivery + CAMPUS60 (₹60 off)</strong>.
                  </div>
                ) : (
                  <div className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
                    Free campus delivery unlocked.
                  </div>
                )}

                <div className="mt-3 max-h-72 divide-y divide-neutral-200 overflow-y-auto pr-1">
                  {activeCircle.cart.map((it) => (
                    <div
                      key={it.id}
                      className="flex items-start justify-between gap-2 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#141416]">
                          {it.name} × {it.quantity}
                        </p>
                        <p className="text-[11px] text-neutral-500">
                          For {it.addedByName}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono font-semibold tabular-nums text-[#141416]">
                        ₹{it.price * it.quantity}
                      </span>
                    </div>
                  ))}
                </div>

                <dl className="mt-3 space-y-1.5 border-t border-neutral-200 pt-3 text-xs">
                  <div className="flex justify-between text-neutral-600">
                    <dt>Subtotal</dt>
                    <dd className="font-mono tabular-nums">
                      ₹{activeCircle.billSummary.itemsSubtotal}
                    </dd>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <dt>Group Savings</dt>
                    <dd className="font-mono tabular-nums">
                      ₹{activeCircle.billSummary.estimatedGroupSavings}
                    </dd>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-[#141416]">
                    <dt>Estimated Total</dt>
                    <dd className="font-mono tabular-nums">
                      ₹{activeCircle.billSummary.grandTotal}
                    </dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={onOpenCart}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#FC8019] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#E56D0B]"
                >
                  Split Bill &amp; Checkout
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
