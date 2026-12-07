import { useState } from 'react';
import { AlertTriangle, ArrowRight, RefreshCw, Sparkles } from 'lucide-react';
import type {
  AiOptimizationGoal,
  AiRecommendationPlan,
  FoodCircle,
} from '../shared/types';
import { api } from '../services/api';

interface AiPlannerViewProps {
  activeCircle: FoodCircle;
  authToken: string | null;
  onCircleUpdated: (circle: FoodCircle) => void;
  onAppliedAndViewCart: () => void;
  onRequireAuth: () => void;
}

const OPTIMIZATION_GOALS: {
  id: AiOptimizationGoal;
  label: string;
  hint: string;
}[] = [
  {
    id: 'balanced',
    label: 'Balanced Budget & Ratings',
    hint: 'Best rating-to-price fit matching every diet',
  },
  {
    id: 'cheapest',
    label: 'Cheapest Group Combo',
    hint: 'Lowest total cost per student after coupons',
  },
  {
    id: 'past_orders',
    label: 'Past Order Favorites',
    hint: 'Prioritizes popular dishes from circle history',
  },
  {
    id: 'alternatives',
    label: 'Unavailable Dish Swaps',
    hint: 'Recommends open kitchens & in-stock swaps',
  },
];

const PRESET_PROMPTS = [
  'Best value dinner under each student budget with pure veg and Jain-safe choices',
  'Find the cheapest possible group combo maximizing Swiggy coupon savings',
  'Recommend familiar hostel favorites based on past group orders under ₹130',
];

export function AiPlannerView({
  activeCircle,
  authToken,
  onCircleUpdated,
  onAppliedAndViewCart,
  onRequireAuth,
}: AiPlannerViewProps) {
  const [cravingPrompt, setCravingPrompt] = useState(
    'Best value group dinner matching everyone’s dietary preferences and unlocking maximum discount'
  );
  const [goal, setGoal] = useState<AiOptimizationGoal>('balanced');
  const [plan, setPlan] = useState<AiRecommendationPlan | null>(null);
  const [loadingMode, setLoadingMode] = useState<'gemini' | 'local_rule' | null>(
    null
  );
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async (mode: 'gemini' | 'local_rule') => {
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setError(null);
    setLoadingMode(mode);
    try {
      const res = await api.generateAiPlan(
        activeCircle.id,
        cravingPrompt,
        mode,
        goal,
        authToken
      );
      setPlan(res.plan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed generating AI plan.');
    } finally {
      setLoadingMode(null);
    }
  };

  const handleApplyPlan = async () => {
    if (!plan) return;
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setApplying(true);
    setError(null);
    try {
      const res = await api.applyAiPlan(activeCircle.id, plan, authToken);
      onCircleUpdated(res.circle);
      onAppliedAndViewCart();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not apply AI plan.');
    } finally {
      setApplying(false);
    }
  };

  const combinedBudget = activeCircle.members.reduce((s, m) => s + m.budget, 0);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-neutral-200 pb-5 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-neutral-500">
              AI Group Budget Optimizer · Active Circle: {activeCircle.name}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#141416] text-balance">
              Match budgets, dietary conflicts, and Swiggy coupons automatically.
            </h1>
            <p className="mt-2 text-sm text-neutral-600">
              Evaluates {activeCircle.members.length} members (combined cap ₹{combinedBudget}) across open campus kitchens, checks dietary conflicts and past favorites, and detects out-of-stock substitutes.
            </p>
          </div>
          <div className="shrink-0 font-mono text-xs text-neutral-600 tabular-nums">
            {activeCircle.addressType}: {activeCircle.dropPoint}
          </div>
        </div>

        {/* Member Constraints Summary */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {activeCircle.members.map((m) => (
            <div
              key={m.userId}
              className="rounded-lg border border-neutral-200 bg-[#F7F7F5] p-3.5"
            >
              <div className="flex items-baseline justify-between gap-2">
                <p className="truncate text-sm font-bold text-[#141416]">
                  {m.name}
                </p>
                <span className="font-mono text-xs font-bold tabular-nums text-[#FC8019]">
                  ₹{m.budget}
                </span>
              </div>
              <p className="mt-1 text-xs font-medium text-neutral-700">
                {m.dietaryPref}
              </p>
              <p className="mt-1 line-clamp-1 text-xs text-neutral-500">
                {m.cravingNote}
              </p>
            </div>
          ))}
        </div>

        {/* Optimization Goal Selector */}
        <div className="mt-6">
          <p className="mb-2 text-xs font-semibold text-neutral-700">
            Optimization Mode
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {OPTIMIZATION_GOALS.map((g) => {
              const active = goal === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGoal(g.id)}
                  className={`rounded-lg border p-3 text-left transition-colors ${
                    active
                      ? 'border-[#FC8019] bg-[#FC8019]/5 ring-1 ring-[#FC8019]'
                      : 'border-neutral-200 bg-white hover:border-neutral-300'
                  }`}
                >
                  <p className="text-xs font-bold text-[#141416]">{g.label}</p>
                  <p className="mt-1 text-[11px] text-neutral-600">{g.hint}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Prompt Input & Trigger Buttons */}
        <div className="mt-5 space-y-3">
          <label className="block text-xs font-semibold text-neutral-700">
            Group Craving or Extra Constraints
          </label>
          <textarea
            rows={2}
            value={cravingPrompt}
            onChange={(e) => setCravingPrompt(e.target.value)}
            placeholder="Describe what the group wants (e.g., spicy dinner under ₹140 each, high protein, Jain friendly)..."
            className="w-full rounded-lg border border-neutral-300 px-3.5 py-2.5 text-sm text-[#141416] focus:border-[#FC8019] focus:outline-none"
          />

          <div className="flex flex-wrap gap-2">
            {PRESET_PROMPTS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setCravingPrompt(preset)}
                className="rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-xs text-neutral-700 hover:border-neutral-300 hover:bg-neutral-100"
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              disabled={loadingMode !== null}
              onClick={() => handleGenerate('gemini')}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#FC8019] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#E56D0B] disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" />
              {loadingMode === 'gemini'
                ? 'Optimizing with Gemini...'
                : 'Optimize Group Order with Gemini AI'}
            </button>

            <button
              type="button"
              disabled={loadingMode !== null}
              onClick={() => handleGenerate('local_rule')}
              className="whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-xs font-semibold text-[#141416] hover:bg-neutral-50 disabled:opacity-60"
            >
              {loadingMode === 'local_rule'
                ? 'Running Matcher...'
                : 'Run Local Rule-Based Matcher'}
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-xs leading-relaxed text-red-800">
            <p className="font-semibold">Gemini AI Request Notice</p>
            <p className="mt-1">{error}</p>
          </div>
        )}
      </section>

      {/* AI Output Card */}
      {plan && (
        <section className="rounded-xl border border-neutral-200 bg-white p-6">
          <div className="flex flex-col justify-between gap-4 border-b border-neutral-200 pb-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-medium text-neutral-500">
                Engine: {plan.modelUsed} · Goal: {plan.goal.replace('_', ' ')}
              </p>
              <h2 className="mt-1 text-xl font-bold text-[#141416]">
                Recommended Kitchen: {plan.recommendedRestaurantName}
              </h2>
              <p className="mt-1.5 text-sm text-neutral-700">{plan.strategySummary}</p>
            </div>

            <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
              <p className="font-mono text-2xl font-bold tabular-nums text-[#141416]">
                ₹{plan.estimatedGroupTotal}
              </p>
              <p className="text-xs font-semibold text-emerald-700">
                Saves ~₹{plan.estimatedSavings}{' '}
                {plan.recommendedCouponCode ? `with ${plan.recommendedCouponCode}` : ''}
              </p>
            </div>
          </div>

          {/* Conflict Detection & Unavailable Dish Alternatives */}
          {(plan.conflictsDetected.length > 0 ||
            plan.alternativeSuggestions.length > 0) && (
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              {plan.conflictsDetected.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
                  <p className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-800" />
                    Dietary &amp; Group Conflicts Handled
                  </p>
                  <ul className="mt-1.5 space-y-1 text-amber-900">
                    {plan.conflictsDetected.map((c, idx) => (
                      <li key={idx}>· {c}</li>
                    ))}
                  </ul>
                </div>
              )}

              {plan.alternativeSuggestions.length > 0 && (
                <div className="rounded-lg border border-neutral-200 bg-[#F7F7F5] p-3.5 text-xs text-neutral-800">
                  <p className="flex items-center gap-1.5 font-bold text-[#141416]">
                    <RefreshCw className="h-3.5 w-3.5 text-[#FC8019]" />
                    Unavailable Dish Substitutions
                  </p>
                  <ul className="mt-1.5 space-y-1 text-neutral-700">
                    {plan.alternativeSuggestions.map((alt, idx) => (
                      <li key={idx}>· {alt}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="mt-4 divide-y divide-neutral-200">
            {plan.memberSuggestions.map((item) => (
              <div
                key={item.userId}
                className="flex flex-col justify-between gap-2 py-3.5 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-bold text-[#141416]">
                    {item.memberName} → {item.itemName}
                  </p>
                  <p className="mt-0.5 text-xs text-neutral-600">{item.reason}</p>
                </div>
                <div className="flex shrink-0 items-center gap-4">
                  <span
                    className={`text-xs font-semibold ${
                      item.withinBudget ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {item.withinBudget ? 'Within Budget' : 'Slightly Above Cap'}
                  </span>
                  <span className="w-16 text-right font-mono text-sm font-bold tabular-nums text-[#141416]">
                    ₹{item.price}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-neutral-200 pt-5">
            <p className="text-xs text-neutral-500">
              Applying replaces the current shared basket with these {plan.memberSuggestions.length} verified available menu items and applies{' '}
              {plan.recommendedCouponCode || 'best available savings'}.
            </p>
            <button
              type="button"
              disabled={applying}
              onClick={handleApplyPlan}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#141416] px-5 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-60"
            >
              {applying ? 'Applying to Basket...' : 'Apply AI Plan to Shared Cart'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
