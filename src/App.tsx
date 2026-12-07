import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { io } from 'socket.io-client';
import type {
  AppNotification,
  FoodCircle,
  GroupOrder,
  StudentUser,
  SwiggyMcpStatus,
} from './shared/types';
import { api } from './services/api';
import { AuthModal } from './components/AuthModal';
import { CirclesView } from './components/CirclesView';
import { RestaurantsView } from './components/RestaurantsView';
import { SharedCartView } from './components/SharedCartView';
import { AiPlannerView } from './components/AiPlannerView';
import { PartnerAdminView } from './components/PartnerAdminView';
import { InsightsView } from './components/InsightsView';

type AppTab = 'circles' | 'restaurants' | 'cart' | 'ai' | 'partner' | 'insights';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('circles');
  const [currentUser, setCurrentUser] = useState<StudentUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [circles, setCircles] = useState<FoodCircle[]>([]);
  const [activeCircleId, setActiveCircleId] = useState<string>('');
  const [orders, setOrders] = useState<GroupOrder[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [mcpStatus, setMcpStatus] = useState<SwiggyMcpStatus | null>(null);
  const [realtimeMode, setRealtimeMode] = useState<'socketio' | 'polling' | null>(
    null
  );
  const [socketConnected, setSocketConnected] = useState(false);
  const [restaurantsVersion, setRestaurantsVersion] = useState(0);

  const [bootLoading, setBootLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);

  const refreshMcp = useCallback(async () => {
    try {
      const status = await api.getSwiggyStatus();
      setMcpStatus(status);
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      try {
        const [healthRes, demoAuth, circlesRes, ordersRes, mcpRes, ntfRes] =
          await Promise.all([
            api.getHealth().catch(() => ({
              status: 'ok',
              service: 'campusbite-ai',
              realtime: 'polling' as const,
            })),
            api.demoLogin('student'),
            api.getCircles(),
            api.getOrders(),
            api.getSwiggyStatus(),
            api.getNotifications(),
          ]);
        if (!mounted) return;
        setRealtimeMode(healthRes.realtime === 'socketio' ? 'socketio' : 'polling');
        setCurrentUser(demoAuth.user);
        setAuthToken(demoAuth.token);
        setCircles(circlesRes.circles);
        if (circlesRes.circles[0]) {
          setActiveCircleId(circlesRes.circles[0].id);
        }
        setOrders(ordersRes.orders);
        setMcpStatus(mcpRes);
        setNotifications(ntfRes.notifications);
      } catch (err) {
        if (mounted) {
          setBootError(
            err instanceof Error ? err.message : 'Failed loading CampusBite AI.'
          );
        }
      } finally {
        if (mounted) setBootLoading(false);
      }
    }
    bootstrap();
    return () => {
      mounted = false;
    };
  }, []);

  // Live sync: Socket.IO on stateful Node host, clean background polling on Vercel Serverless
  useEffect(() => {
    if (!realtimeMode) return;

    if (realtimeMode === 'polling') {
      const interval = setInterval(async () => {
        try {
          const [circlesRes, ordersRes, ntfRes] = await Promise.all([
            api.getCircles(),
            api.getOrders(),
            api.getNotifications(),
          ]);
          setCircles(circlesRes.circles);
          setOrders(ordersRes.orders);
          setNotifications(ntfRes.notifications);
        } catch {
          // Non-blocking background refresh
        }
      }, 15000);
      return () => clearInterval(interval);
    }

    const socket = io({
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      setSocketConnected(true);
      if (activeCircleId) {
        socket.emit('circle:join', activeCircleId);
      }
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('circle:updated', (updatedCircle: FoodCircle) => {
      setCircles((prev) => {
        const exists = prev.some((c) => c.id === updatedCircle.id);
        if (!exists) return [updatedCircle, ...prev];
        return prev.map((c) => (c.id === updatedCircle.id ? updatedCircle : c));
      });
    });

    socket.on('order:updated', (updatedOrder: GroupOrder) => {
      setOrders((prev) => {
        const exists = prev.some((o) => o.id === updatedOrder.id);
        if (!exists) return [updatedOrder, ...prev];
        return prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o));
      });
    });

    socket.on('restaurant:updated', () => {
      setRestaurantsVersion((v) => v + 1);
    });

    socket.on('notification:new', (ntf: AppNotification) => {
      setNotifications((prev) => {
        if (prev.some((existing) => existing.id === ntf.id)) return prev;
        return [ntf, ...prev].slice(0, 30);
      });
    });

    return () => {
      socket.disconnect();
    };
  }, [activeCircleId, realtimeMode]);

  const activeCircle =
    circles.find((c) => c.id === activeCircleId) || circles[0] || null;

  const handleCircleUpdated = (updated: FoodCircle) => {
    setCircles((prev) => {
      const exists = prev.some((c) => c.id === updated.id);
      if (!exists) return [updated, ...prev];
      return prev.map((c) => (c.id === updated.id ? updated : c));
    });
    refreshMcp();
  };

  const handleCircleCreated = (created: FoodCircle) => {
    setCircles((prev) => [created, ...prev]);
    setActiveCircleId(created.id);
  };

  const handleOrderPlaced = (updatedCircle: FoodCircle, newOrder: GroupOrder) => {
    handleCircleUpdated(updatedCircle);
    setOrders((prev) => {
      if (prev.some((o) => o.id === newOrder.id)) return prev;
      return [newOrder, ...prev];
    });
    refreshMcp();
  };

  const handleOrderUpdated = (updatedOrder: GroupOrder) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
    );
  };

  const handleMarkNotificationsRead = async () => {
    if (!authToken) {
      setAuthModalOpen(true);
      return;
    }
    try {
      const res = await api.markNotificationsRead(authToken);
      setNotifications(res.notifications);
    } catch {
      // Non-blocking
    }
  };

  const cartItemCount =
    activeCircle?.cart.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#141416]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-6 px-4 sm:px-6">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('circles')}
            className="shrink-0 whitespace-nowrap font-display text-xl font-extrabold tracking-tight text-[#141416]"
          >
            CampusBite
          </button>

          {/* Zone 2: Concise single-line nav links */}
          <nav
            aria-label="Primary workspace navigation"
            className="hidden items-center gap-5 md:flex"
          >
            {(
              [
                { id: 'circles', label: 'Circles' },
                { id: 'restaurants', label: 'Restaurants' },
                {
                  id: 'cart',
                  label:
                    cartItemCount > 0
                      ? `Shared Cart (${cartItemCount})`
                      : 'Shared Cart',
                },
                { id: 'ai', label: 'AI Planner' },
                { id: 'partner', label: 'Partner' },
                { id: 'insights', label: 'Insights' },
              ] as { id: AppTab; label: string }[]
            ).map((nav) => {
              const isActive = activeTab === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => setActiveTab(nav.id)}
                  className={`shrink-0 whitespace-nowrap border-b-2 py-5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'border-[#FC8019] font-semibold text-[#141416]'
                      : 'border-transparent text-neutral-600 hover:text-[#141416]'
                  }`}
                >
                  {nav.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="shrink-0 whitespace-nowrap rounded-lg bg-[#141416] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-neutral-800"
            >
              {currentUser ? currentUser.name : 'Account Sign In'}
            </button>
          </div>
        </div>

        {/* Mobile Secondary Tab Bar */}
        <div className="flex items-center gap-1 overflow-x-auto border-t border-neutral-200 px-3 py-1.5 md:hidden">
          {(
            [
              { id: 'circles', label: 'Circles' },
              { id: 'restaurants', label: 'Menus' },
              { id: 'cart', label: `Cart (${cartItemCount})` },
              { id: 'ai', label: 'AI Plan' },
              { id: 'partner', label: 'Partner' },
              { id: 'insights', label: 'Insights' },
            ] as { id: AppTab; label: string }[]
          ).map((nav) => (
            <button
              key={nav.id}
              type="button"
              onClick={() => setActiveTab(nav.id)}
              className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold ${
                activeTab === nav.id
                  ? 'bg-[#FC8019] text-white'
                  : 'text-neutral-600 hover:bg-neutral-100'
              }`}
            >
              {nav.label}
            </button>
          ))}
        </div>
      </header>

      {/* Slim Workspace Strip for Active Context & In-App Notifications */}
      <div className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-2 text-xs text-neutral-600 sm:px-6">
          <p className="truncate">
            Active Circle:{' '}
            <strong className="text-[#141416]">
              {activeCircle?.name || 'Loading'}
            </strong>{' '}
            · Role:{' '}
            <strong className="uppercase text-[#141416]">
              {currentUser?.role || 'guest'}
            </strong>{' '}
            · Live Sync:{' '}
            {socketConnected
              ? 'Socket.IO Connected'
              : realtimeMode === 'polling'
                ? 'Serverless Auto-Sync'
                : 'Connecting'}
          </p>

          <div className="relative">
            <button
              type="button"
              onClick={() => setNotificationsOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-neutral-300 bg-[#F7F7F5] px-2.5 py-1 text-xs font-semibold text-[#141416] hover:bg-neutral-200/70"
            >
              <Bell className="h-3.5 w-3.5 text-[#FC8019]" />
              Notifications
              {unreadCount > 0 && (
                <span className="font-mono font-bold text-[#FC8019]">
                  ({unreadCount})
                </span>
              )}
            </button>

            {notificationsOpen && (
              <div className="absolute right-0 top-9 z-30 w-80 rounded-xl border border-neutral-200 bg-white p-4 shadow-lg sm:w-96">
                <div className="flex items-center justify-between border-b border-neutral-200 pb-2.5">
                  <p className="text-xs font-bold text-[#141416]">
                    Campus Alerts &amp; Order Updates
                  </p>
                  <button
                    type="button"
                    onClick={handleMarkNotificationsRead}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#FC8019] hover:underline"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark All Read
                  </button>
                </div>

                {notifications.length === 0 ? (
                  <p className="py-6 text-center text-xs text-neutral-500">
                    No notifications yet.
                  </p>
                ) : (
                  <div className="mt-2 max-h-72 divide-y divide-neutral-200 overflow-y-auto">
                    {notifications.map((ntf) => (
                      <div
                        key={ntf.id}
                        className={`py-2.5 ${ntf.read ? 'opacity-70' : ''}`}
                      >
                        <p className="text-xs font-bold text-[#141416]">
                          {ntf.title}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-neutral-600">
                          {ntf.message}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Container */}
      <main className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6">
        {bootLoading ? (
          <div className="space-y-6">
            <div className="h-72 animate-pulse rounded-xl border border-neutral-200 bg-white" />
            <div className="h-32 animate-pulse rounded-xl border border-neutral-200 bg-white" />
          </div>
        ) : bootError || !activeCircle ? (
          <div className="rounded-xl border border-red-200 bg-white p-8 text-center">
            <p className="text-base font-bold text-[#141416]">
              Unable to load CampusBite AI workspace
            </p>
            <p className="mt-1 text-sm text-neutral-600">
              {bootError || 'No food circles available.'}
            </p>
          </div>
        ) : (
          <>
            {activeTab === 'circles' && (
              <CirclesView
                circles={circles}
                activeCircle={activeCircle}
                currentUser={currentUser}
                authToken={authToken}
                mcpStatus={mcpStatus}
                socketConnected={socketConnected || realtimeMode === 'polling'}
                onSelectCircle={(id) => setActiveCircleId(id)}
                onCircleUpdated={handleCircleUpdated}
                onCircleCreated={handleCircleCreated}
                onNavigateTab={(tab) => setActiveTab(tab)}
                onRequireAuth={() => setAuthModalOpen(true)}
              />
            )}

            {activeTab === 'restaurants' && (
              <RestaurantsView
                activeCircle={activeCircle}
                currentUser={currentUser}
                authToken={authToken}
                restaurantsVersion={restaurantsVersion}
                onCircleUpdated={handleCircleUpdated}
                onOpenCart={() => setActiveTab('cart')}
                onRequireAuth={() => setAuthModalOpen(true)}
              />
            )}

            {activeTab === 'cart' && (
              <SharedCartView
                activeCircle={activeCircle}
                orders={orders}
                currentUser={currentUser}
                authToken={authToken}
                onCircleUpdated={handleCircleUpdated}
                onOrderPlaced={handleOrderPlaced}
                onOrderUpdated={handleOrderUpdated}
                onGoToRestaurants={() => setActiveTab('restaurants')}
                onRequireAuth={() => setAuthModalOpen(true)}
              />
            )}

            {activeTab === 'ai' && (
              <AiPlannerView
                activeCircle={activeCircle}
                authToken={authToken}
                onCircleUpdated={handleCircleUpdated}
                onAppliedAndViewCart={() => setActiveTab('cart')}
                onRequireAuth={() => setAuthModalOpen(true)}
              />
            )}

            {activeTab === 'partner' && (
              <PartnerAdminView
                currentUser={currentUser}
                authToken={authToken}
                orders={orders}
                restaurantsVersion={restaurantsVersion}
                onAuthenticated={(user, token) => {
                  setCurrentUser(user);
                  setAuthToken(token);
                }}
                onOrderUpdated={handleOrderUpdated}
                onRestaurantUpdated={() => setRestaurantsVersion((v) => v + 1)}
              />
            )}

            {activeTab === 'insights' && (
              <InsightsView mcpStatus={mcpStatus} onRefreshMcp={refreshMcp} />
            )}
          </>
        )}
      </main>

      <footer className="border-t border-neutral-200 bg-white py-6">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-4 text-xs text-neutral-500 sm:px-6">
          <p>
            CampusBite AI · Built for Swiggy Food for Thought 2.0 (Simulated Payments &amp; Prototype Ordering)
          </p>
          <p>Eat Together. Save Together. Order Smarter.</p>
        </div>
      </footer>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        currentUser={currentUser}
        authToken={authToken}
        onAuthenticated={(user, token) => {
          setCurrentUser(user);
          setAuthToken(token);
        }}
        onSignOut={() => {
          setCurrentUser(null);
          setAuthToken(null);
        }}
      />
    </div>
  );
}
