import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { CampusAnalytics, SwiggyMcpStatus } from '../shared/types';
import { api } from '../services/api';

interface InsightsViewProps {
  mcpStatus: SwiggyMcpStatus | null;
  onRefreshMcp: () => Promise<void>;
}

const BUSINESS_CASE_SLIDES = [
  {
    id: 'slide-1',
    title: '01. Campus Insight',
    subtitle: 'Unmet student food-ordering friction validated on campus',
    points: [
      'Students often want to order together from hostels, but individual meal budgets (₹90–₹150) and dietary rules (Veg vs Non-Veg) differ.',
      'Solo ordering incurs repeated delivery charges and fails to cross minimum-order thresholds required for Swiggy coupons.',
      'Coordinating orders on WhatsApp and collecting individual UPI splits afterwards creates friction for hostel coordinators.',
    ],
  },
  {
    id: 'slide-2',
    title: '02. Proposed Solution',
    subtitle: 'CampusBite AI — the social group layer atop Swiggy Food',
    points: [
      'Recurring Campus Food Circles for hostel blocks, library study pods, and lunch breaks with shareable 6-character invite codes.',
      'Multi-member shared basket with automated proportional splitting of taxes, delivery charges, and coupon discounts.',
      'Gemini AI Group Budget Optimizer that selects one kitchen matching every friend’s dietary preference and individual rupee cap.',
    ],
  },
  {
    id: 'slide-3',
    title: '03. User Journey',
    subtitle: 'End-to-end flow from circle creation to campus gate drop',
    points: [
      'Create or join a Food Circle with a fixed drop point (e.g., Hostel Block A Gate) and order cutoff time.',
      'Each student sets a meal budget and dietary constraint, then adds dishes directly or applies Gemini AI picks.',
      'Members review exact rupee splits, mark UPI contributions settled, and one host confirms the consolidated Swiggy order.',
    ],
  },
  {
    id: 'slide-4',
    title: '04. Business Impact',
    subtitle: 'Measurable value for students, restaurants, and Swiggy',
    points: [
      'Higher Average Order Value (AOV): Consolidates 3–5 ₹120 student appetites into ₹380–₹500+ group baskets.',
      'Delivery fleet efficiency: Fewer fragmented single-item drops to the same hostel gate during peak dinner and late-night windows.',
      'Organic student acquisition & retention: Every invite code brings hostel peers into Swiggy’s ordering funnel.',
    ],
  },
  {
    id: 'slide-5',
    title: '05. Execution Plan',
    subtitle: 'Pilot rollout, Swiggy MCP architecture, and scale',
    points: [
      'Phase 1 Campus Pilot: Launch across 2–3 hostel blocks at Gandhi Engineering College, Bhubaneswar with campus gate drop points.',
      'Swiggy Food MCP Integration: Uses Streamable HTTP + OAuth 2.1 PKCE with dynamic tool discovery and graceful fallback.',
      'Key Success KPIs: Weekly active circles, group-to-solo AOV uplift, coupon conversion rate, and repeat weekly orders per student.',
    ],
  },
];

export function InsightsView({ mcpStatus, onRefreshMcp }: InsightsViewProps) {
  const [analytics, setAnalytics] = useState<CampusAnalytics | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [activeSlideId, setActiveSlideId] = useState('slide-1');

  useEffect(() => {
    api
      .getCampusAnalytics()
      .then((res) => setAnalytics(res.analytics))
      .catch(() => {});
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshMcp();
      const res = await api.getCampusAnalytics();
      setAnalytics(res.analytics);
    } finally {
      setRefreshing(false);
    }
  };

  const activeSlide =
    BUSINESS_CASE_SLIDES.find((s) => s.id === activeSlideId) ||
    BUSINESS_CASE_SLIDES[0];

  return (
    <div className="space-y-8">
      {/* Campus Demand Analytics */}
      <section className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-4">
          <div>
            <h1 className="text-xl font-bold text-[#141416]">
              Campus Food Demand Insights
            </h1>
            <p className="mt-0.5 text-xs text-neutral-600">
              Anonymized order aggregation helping Swiggy teams spot hostel peak demand, price sensitivity, and consolidated basket uplift.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#141416] hover:bg-neutral-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh Telemetry
          </button>
        </div>

        {analytics ? (
          <>
            <div className="mt-5 grid grid-cols-2 divide-y divide-neutral-200 rounded-lg border border-neutral-200 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              <div className="p-4">
                <p className="text-xs text-neutral-500">Group AOV vs Solo</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#141416]">
                  ₹{analytics.groupAov}
                </p>
                <p className="mt-0.5 text-xs text-emerald-700">
                  vs ₹{analytics.soloBaselineAov} solo baseline
                </p>
              </div>
              <div className="p-4">
                <p className="text-xs text-neutral-500">Active Food Circles</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#141416]">
                  {analytics.totalCircles}
                </p>
                <p className="mt-0.5 text-xs text-neutral-500">
                  Avg {analytics.averageGroupSize} students / circle
                </p>
              </div>
              <div className="p-4">
                <p className="text-xs text-neutral-500">Deliveries Consolidated</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#141416]">
                  {analytics.deliveriesConsolidated}
                </p>
                <p className="mt-0.5 text-xs text-neutral-500">
                  Across {analytics.totalOrdersPlaced} group orders
                </p>
              </div>
              <div className="p-4">
                <p className="text-xs text-neutral-500">Total Student Savings</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#FC8019]">
                  ₹{analytics.totalStudentSavings}
                </p>
                <p className="mt-0.5 text-xs text-neutral-500">
                  Fees + coupons combined
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Cuisine Demand */}
              <div className="space-y-3 border-t border-neutral-200 pt-4">
                <h2 className="text-sm font-bold text-[#141416]">
                  Cuisine Demand Share
                </h2>
                <div className="space-y-3">
                  {analytics.cuisineDemand.map((row) => (
                    <div key={row.cuisine}>
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-neutral-800">
                          {row.cuisine}
                        </span>
                        <span className="font-mono tabular-nums text-neutral-600">
                          {row.sharePct}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-neutral-100">
                        <div
                          className="h-full rounded-full bg-[#FC8019]"
                          style={{ width: `${row.sharePct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Budget Distribution */}
              <div className="space-y-3 border-t border-neutral-200 pt-4">
                <h2 className="text-sm font-bold text-[#141416]">
                  Student Meal Budget Brackets
                </h2>
                <div className="space-y-3">
                  {analytics.budgetDistribution.map((row) => (
                    <div key={row.bracket}>
                      <div className="flex justify-between text-xs">
                        <span className="font-mono font-medium text-neutral-800">
                          {row.bracket}
                        </span>
                        <span className="font-mono tabular-nums text-neutral-600">
                          {row.studentsPct}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-neutral-100">
                        <div
                          className="h-full rounded-full bg-[#141416]"
                          style={{ width: `${row.studentsPct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Peak Windows */}
              <div className="space-y-3 border-t border-neutral-200 pt-4">
                <h2 className="text-sm font-bold text-[#141416]">
                  Peak Campus Ordering Windows
                </h2>
                <div className="space-y-3">
                  {analytics.peakSlots.map((row) => {
                    const widthPct = Math.min(100, Math.round((row.orders / 60) * 100));
                    return (
                      <div key={row.slot}>
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-neutral-800">
                            {row.slot}
                          </span>
                          <span className="font-mono tabular-nums text-neutral-600">
                            {row.orders} baskets
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-neutral-100">
                          <div
                            className="h-full rounded-full bg-emerald-700"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="py-10 text-center text-sm text-neutral-500">
            Loading campus analytics...
          </div>
        )}
      </section>

      {/* Swiggy Food MCP Architecture & Live Tool Log */}
      <section className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-neutral-200 pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#141416]">
              Swiggy Food MCP Integration Layer
            </h2>
            <p className="mt-0.5 text-xs text-neutral-600">
              Streamable HTTP + OAuth 2.1 PKCE backend adapter with dynamic tool discovery and automatic demo fallback.
            </p>
          </div>
          <p className="font-mono text-xs font-semibold text-[#141416]">
            Active Mode:{' '}
            <span className="text-[#FC8019]">
              {mcpStatus?.mode === 'live_mcp' ? 'LIVE_MCP' : 'DEMO_FALLBACK'}
            </span>
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <p className="text-xs font-semibold text-neutral-700">
              Supported Swiggy Food MCP Tools
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(mcpStatus?.discoveredTools || []).map((tool) => (
                <div
                  key={tool}
                  className="rounded-lg border border-neutral-200 bg-[#F7F7F5] px-3 py-2 font-mono text-xs text-[#141416]"
                >
                  {tool}
                </div>
              ))}
            </div>
            <p className="text-xs leading-relaxed text-neutral-500">
              Endpoint configured: {mcpStatus?.endpointConfigured ? 'Yes' : 'No'} · OAuth token configured: {mcpStatus?.tokenConfigured ? 'Yes (Live)' : 'No (Using realistic campus fallback)'}
            </p>
          </div>

          <div className="lg:col-span-7">
            <p className="mb-2 text-xs font-semibold text-neutral-700">
              Recent MCP Tool Invocations
            </p>
            {mcpStatus && mcpStatus.recentLogs.length > 0 ? (
              <div className="overflow-x-auto rounded-lg border border-neutral-200">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-[#F7F7F5] text-neutral-600">
                    <tr>
                      <th className="px-3 py-2 font-medium">Tool</th>
                      <th className="px-3 py-2 font-medium">Mode</th>
                      <th className="px-3 py-2 text-right font-medium">Time</th>
                      <th className="px-3 py-2 font-medium">Result Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {mcpStatus.recentLogs.slice(0, 6).map((log) => (
                      <tr key={log.id}>
                        <td className="px-3 py-2 font-mono font-semibold text-[#141416]">
                          {log.toolName}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-neutral-600">
                          {log.mode}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-neutral-600">
                          {log.latencyMs}ms
                        </td>
                        <td className="px-3 py-2 text-neutral-700">{log.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="rounded-lg border border-neutral-200 bg-[#F7F7F5] p-4 text-xs text-neutral-600">
                Browse restaurants, fetch coupons, or place a demo group order to record live Swiggy MCP tool calls here.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* 5-Slide Competition Case Structure */}
      <section className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="border-b border-neutral-200 pb-4">
          <h2 className="text-lg font-bold text-[#141416]">
            Swiggy Food for Thought 2.0 — 5-Slide Case Structure
          </h2>
          <p className="mt-0.5 text-xs text-neutral-600">
            Reference alignment between this working prototype and the 5-slide competition submission.
          </p>
        </div>

        <div className="mt-4 flex flex-wrap gap-1 rounded-lg bg-neutral-100 p-1">
          {BUSINESS_CASE_SLIDES.map((slide) => (
            <button
              key={slide.id}
              type="button"
              onClick={() => setActiveSlideId(slide.id)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeSlideId === slide.id
                  ? 'bg-white text-[#141416] shadow-sm'
                  : 'text-neutral-600 hover:text-[#141416]'
              }`}
            >
              {slide.title}
            </button>
          ))}
        </div>

        <div className="mt-5">
          <h3 className="text-base font-bold text-[#141416]">{activeSlide.title}</h3>
          <p className="mt-0.5 text-xs text-neutral-500">{activeSlide.subtitle}</p>
          <ul className="mt-4 space-y-2.5 text-sm text-neutral-700">
            {activeSlide.points.map((pt, i) => (
              <li key={i} className="flex gap-3">
                <span className="font-mono text-xs font-bold text-[#FC8019]">
                  0{i + 1}
                </span>
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
