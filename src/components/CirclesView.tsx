import { useState } from 'react';
import { BellRing, Check, Copy, Lock, Plus, Unlock, UserPlus, Users } from 'lucide-react';
import type {
  DeliveryAddressType,
  DietaryPref,
  FoodCircle,
  StudentUser,
  SwiggyMcpStatus,
} from '../shared/types';
import { api } from '../services/api';

interface CirclesViewProps {
  circles: FoodCircle[];
  activeCircle: FoodCircle;
  currentUser: StudentUser | null;
  authToken: string | null;
  mcpStatus: SwiggyMcpStatus | null;
  socketConnected: boolean;
  onSelectCircle: (circleId: string) => void;
  onCircleUpdated: (circle: FoodCircle) => void;
  onCircleCreated: (circle: FoodCircle) => void;
  onNavigateTab: (tab: 'restaurants' | 'cart' | 'ai') => void;
  onRequireAuth: () => void;
}

export function CirclesView({
  circles,
  activeCircle,
  currentUser,
  authToken,
  mcpStatus,
  socketConnected,
  onSelectCircle,
  onCircleUpdated,
  onCircleCreated,
  onNavigateTab,
  onRequireAuth,
}: CirclesViewProps) {
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newAddressType, setNewAddressType] =
    useState<DeliveryAddressType>('Hostel');
  const [newDropPoint, setNewDropPoint] = useState('Hostel Block A Main Gate');
  const [newOccasion, setNewOccasion] = useState<
    'Dinner' | 'Lunch' | 'Late-Night' | 'Snacks'
  >('Dinner');
  const [newDeadline, setNewDeadline] = useState('09:15 PM');
  const [newRecurring, setNewRecurring] = useState(true);
  const [newBudget, setNewBudget] = useState(140);

  const [showAddMember, setShowAddMember] = useState(false);
  const [memberName, setMemberName] = useState('');
  const [memberBlock, setMemberBlock] = useState('Hostel Block A');
  const [memberBudget, setMemberBudget] = useState(120);
  const [memberDiet, setMemberDiet] = useState<DietaryPref>('Veg');
  const [memberNote, setMemberNote] = useState('');

  const [copiedCode, setCopiedCode] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editBudget, setEditBudget] = useState(140);
  const [editDiet, setEditDiet] = useState<DietaryPref>('Any');
  const [editNote, setEditNote] = useState('');

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(activeCircle.inviteCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setFeedback(`Invite code: ${activeCircle.inviteCode}`);
    }
  };

  const handleJoinCircle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setError(null);
    setFeedback(null);
    try {
      const res = await api.joinCircle(inviteCodeInput, authToken);
      onCircleUpdated(res.circle);
      onSelectCircle(res.circle.id);
      setInviteCodeInput('');
      setFeedback(`Joined "${res.circle.name}" successfully.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join circle.');
    }
  };

  const handleCreateCircle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setError(null);
    setFeedback(null);
    try {
      const res = await api.createCircle(
        {
          name: newName,
          addressType: newAddressType,
          dropPoint: newDropPoint,
          occasion: newOccasion,
          orderDeadline: newDeadline,
          isRecurring: newRecurring,
          budget: newBudget,
        },
        authToken
      );
      onCircleCreated(res.circle);
      setShowCreateForm(false);
      setNewName('');
      setFeedback(`Created "${res.circle.name}" (Code: ${res.circle.inviteCode}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create circle.');
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setError(null);
    setFeedback(null);
    try {
      const res = await api.addMember(
        activeCircle.id,
        {
          name: memberName,
          hostelBlock: memberBlock,
          budget: memberBudget,
          dietaryPref: memberDiet,
          cravingNote: memberNote,
        },
        authToken
      );
      onCircleUpdated(res.circle);
      setMemberName('');
      setMemberNote('');
      setShowAddMember(false);
      setFeedback(`Added ${memberName} to ${activeCircle.name}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed adding roommate.');
    }
  };

  const handleToggleLock = async () => {
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setError(null);
    try {
      const res = await api.toggleCartLock(activeCircle.id, authToken);
      onCircleUpdated(res.circle);
      setFeedback(
        res.circle.isCartLocked
          ? 'Shared cart locked for checkout.'
          : 'Shared cart unlocked for edits.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed toggling cart lock.');
    }
  };

  const handleSendReminder = async () => {
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setError(null);
    try {
      await api.sendCutoffReminder(activeCircle.id, authToken);
      setFeedback(
        `Sent cutoff reminder (${activeCircle.orderDeadline}) to all circle members.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reminder.');
    }
  };

  const startEditMember = (
    userId: string,
    budget: number,
    dietaryPref: DietaryPref,
    cravingNote: string
  ) => {
    setEditingMemberId(userId);
    setEditBudget(budget);
    setEditDiet(dietaryPref);
    setEditNote(cravingNote);
  };

  const saveMemberPref = async (userId: string) => {
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setError(null);
    try {
      const res = await api.updateMemberPreference(
        activeCircle.id,
        {
          targetUserId: userId,
          budget: editBudget,
          dietaryPref: editDiet,
          cravingNote: editNote,
        },
        authToken
      );
      onCircleUpdated(res.circle);
      setEditingMemberId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed saving member settings.');
    }
  };

  const totalMembersBudget = activeCircle.members.reduce((s, m) => s + m.budget, 0);
  const withinBudgetCount = activeCircle.billSummary.memberSplits.filter(
    (s) => s.withinBudget
  ).length;

  return (
    <div className="space-y-8">
      {/* Split Hero Focal Section */}
      <section className="grid grid-cols-1 items-stretch overflow-hidden rounded-xl border border-neutral-200 bg-white lg:grid-cols-12">
        <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-6">
          <div>
            <p className="text-xs font-medium text-neutral-500">
              {activeCircle.campusName} · Live Socket Sync:{' '}
              {socketConnected ? 'Connected' : 'Connecting'}
            </p>
            <h1 className="mt-3 max-w-xl text-3xl font-extrabold tracking-tight text-[#141416] text-balance sm:text-4xl">
              Eat together on campus, split bills to the exact rupee.
            </h1>
            <p className="mt-3 max-w-lg text-base leading-relaxed text-neutral-600">
              Combine hostel friends into one shared Swiggy basket, filter by Veg, Jain &amp; allergens, lock carts before checkout, and track orders from kitchen acceptance to campus gate drop.
            </p>
          </div>

          <div className="mt-6 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigateTab('restaurants')}
                className="whitespace-nowrap rounded-lg bg-[#FC8019] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#E56D0B]"
              >
                Browse 50+ Campus Dishes
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('ai')}
                className="whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-5 py-2.5 text-sm font-semibold text-[#141416] transition-colors hover:bg-neutral-50"
              >
                Optimize with Gemini AI
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 border-t border-neutral-200 pt-4 text-xs text-neutral-600">
              <div>
                <span className="font-mono font-bold text-[#FC8019]">01</span>
                <p className="mt-0.5 font-medium text-[#141416]">Join Circle</p>
              </div>
              <div>
                <span className="font-mono font-bold text-[#FC8019]">02</span>
                <p className="mt-0.5 font-medium text-[#141416]">Lock &amp; Split</p>
              </div>
              <div>
                <span className="font-mono font-bold text-[#FC8019]">03</span>
                <p className="mt-0.5 font-medium text-[#141416]">Track to Gate</p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative min-h-[280px] lg:col-span-6">
          <img
            src="/src/assets/images/hero_campus_feast_1796627172175.jpg"
            alt="Indian college students sharing biryani, pizza, and burgers around a hostel study table"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-6 text-white">
            <p className="text-xs font-medium text-neutral-200">
              {activeCircle.addressType} Delivery · {activeCircle.occasion} · Cutoff{' '}
              {activeCircle.orderDeadline}
            </p>
            <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-display text-lg font-bold">{activeCircle.name}</p>
              <span className="font-mono text-sm font-semibold tabular-nums text-[#FC8019]">
                Code {activeCircle.inviteCode}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column Metric Strip */}
      <section className="grid grid-cols-2 divide-y divide-neutral-200 rounded-xl border border-neutral-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <p className="text-xs font-medium text-neutral-500">Combined Basket</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#141416]">
            ₹{activeCircle.billSummary.grandTotal}
          </p>
          <p className="mt-1 truncate text-xs text-neutral-500">
            {activeCircle.cart.reduce((s, i) => s + i.quantity, 0)} items ·{' '}
            {activeCircle.isCartLocked ? 'Cart Locked' : 'Open for edits'}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-neutral-500">Group Savings</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-700">
            ₹{activeCircle.billSummary.estimatedGroupSavings}
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            Shared delivery &amp; {activeCircle.billSummary.couponCode || 'auto-waiver'}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-neutral-500">Circle Budget Fit</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#141416]">
            {withinBudgetCount} / {activeCircle.members.length}
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            Combined cap ₹{totalMembersBudget}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-neutral-500">Swiggy MCP Bridge</p>
          <p className="mt-1.5 text-lg font-bold text-[#141416]">
            {mcpStatus?.mode === 'live_mcp' ? 'Live Swiggy MCP' : 'Demo Fallback'}
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            {mcpStatus?.discoveredTools.length ?? 8} tools ready
          </p>
        </div>
      </section>

      {/* Circle Selector, Join & Create Toolbar */}
      <section className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-neutral-200 pb-5 lg:flex-row lg:items-center">
          <div>
            <h2 className="text-lg font-bold text-[#141416]">
              Campus Food Circles ({circles.length})
            </h2>
            <p className="mt-0.5 text-sm text-neutral-600">
              Switch circles, join via invite code, lock carts before checkout, or nudge members before deadline.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <form onSubmit={handleJoinCircle} className="flex items-center gap-2">
              <input
                type="text"
                value={inviteCodeInput}
                onChange={(e) => setInviteCodeInput(e.target.value)}
                placeholder="Code (e.g. LIB-918)"
                className="w-40 rounded-lg border border-neutral-300 px-3 py-2 font-mono text-xs uppercase text-[#141416] focus:border-[#FC8019] focus:outline-none"
              />
              <button
                type="submit"
                className="whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#141416] hover:bg-neutral-50"
              >
                Join Circle
              </button>
            </form>

            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#141416] px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800"
            >
              <Plus className="h-4 w-4" />
              New Food Circle
            </button>
          </div>
        </div>

        {feedback && (
          <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
            {feedback}
          </p>
        )}
        {error && (
          <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </p>
        )}

        {showCreateForm && (
          <form
            onSubmit={handleCreateCircle}
            className="mt-5 grid grid-cols-1 gap-4 rounded-lg border border-neutral-200 bg-[#F7F7F5] p-5 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-neutral-700">
                Circle Name
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Hostel C – Evening Chai"
                className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-[#FC8019] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700">
                Drop Type &amp; Address
              </label>
              <div className="mt-1 flex gap-2">
                <select
                  value={newAddressType}
                  onChange={(e) =>
                    setNewAddressType(e.target.value as DeliveryAddressType)
                  }
                  className="w-2/5 rounded-lg border border-neutral-300 bg-white px-2 py-2 text-xs"
                >
                  <option value="Hostel">Hostel</option>
                  <option value="Classroom">Classroom</option>
                  <option value="Campus Gate">Gate</option>
                </select>
                <input
                  type="text"
                  required
                  value={newDropPoint}
                  onChange={(e) => setNewDropPoint(e.target.value)}
                  className="w-3/5 rounded-lg border border-neutral-300 bg-white px-2.5 py-2 text-xs focus:border-[#FC8019] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700">
                Occasion &amp; Cutoff
              </label>
              <div className="mt-1 flex gap-2">
                <select
                  value={newOccasion}
                  onChange={(e) =>
                    setNewOccasion(
                      e.target.value as 'Dinner' | 'Lunch' | 'Late-Night' | 'Snacks'
                    )
                  }
                  className="w-1/2 rounded-lg border border-neutral-300 bg-white px-2 py-2 text-xs focus:border-[#FC8019] focus:outline-none"
                >
                  <option value="Dinner">Dinner</option>
                  <option value="Lunch">Lunch</option>
                  <option value="Late-Night">Late-Night</option>
                  <option value="Snacks">Snacks</option>
                </select>
                <input
                  type="text"
                  value={newDeadline}
                  onChange={(e) => setNewDeadline(e.target.value)}
                  className="w-1/2 rounded-lg border border-neutral-300 bg-white px-2 py-2 text-xs focus:border-[#FC8019] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col justify-end gap-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-neutral-700">
                  My Cap ₹
                </label>
                <input
                  type="number"
                  min={60}
                  max={1000}
                  value={newBudget}
                  onChange={(e) => setNewBudget(Number(e.target.value))}
                  className="w-20 rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-right font-mono text-xs tabular-nums"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-neutral-600">
                <input
                  type="checkbox"
                  checked={newRecurring}
                  onChange={(e) => setNewRecurring(e.target.checked)}
                />
                Recurring daily circle
              </label>
              <button
                type="submit"
                className="whitespace-nowrap rounded-lg bg-[#FC8019] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E56D0B]"
              >
                Create Circle
              </button>
            </div>
          </form>
        )}

        {/* Circle Cards */}
        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
          {circles.map((c) => {
            const isActive = c.id === activeCircle.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectCircle(c.id)}
                className={`flex flex-col justify-between rounded-lg border p-4 text-left transition-colors ${
                  isActive
                    ? 'border-[#FC8019] bg-[#FC8019]/5 ring-1 ring-[#FC8019]'
                    : 'border-neutral-200 bg-white hover:border-neutral-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-display text-sm font-bold text-[#141416]">
                    {c.name}
                  </p>
                  <span className="shrink-0 font-mono text-xs font-semibold text-neutral-600">
                    {c.inviteCode}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-neutral-600">
                  {c.members.length} students · {c.addressType}: {c.dropPoint}
                </p>
                <div className="mt-3 flex items-center justify-between border-t border-neutral-200/70 pt-2.5 text-xs">
                  <span className="text-neutral-500">
                    {c.occasion} · {c.orderDeadline}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-[#141416]">
                    ₹{c.billSummary.grandTotal} basket
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Circle Roster & Quick Actions */}
        <div className="mt-8 border-t border-neutral-200 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Users className="h-5 w-5 text-neutral-700" />
              <div>
                <h3 className="text-base font-bold text-[#141416]">
                  {activeCircle.name} — Member Budgets &amp; Dietary Rules
                </h3>
                <p className="text-xs text-neutral-600">
                  {activeCircle.addressType}: {activeCircle.dropPoint} · Cutoff{' '}
                  {activeCircle.orderDeadline}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSendReminder}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-[#141416] hover:bg-neutral-50"
              >
                <BellRing className="h-3.5 w-3.5 text-[#FC8019]" />
                Send Reminder
              </button>
              <button
                type="button"
                onClick={handleToggleLock}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-semibold ${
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
              <button
                type="button"
                onClick={() => setShowAddMember((v) => !v)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-[#141416] hover:bg-neutral-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Add Roommate
              </button>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs font-semibold text-[#141416] hover:bg-neutral-50"
              >
                {copiedCode ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    {activeCircle.inviteCode}
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('cart')}
                className="whitespace-nowrap rounded-lg bg-[#FC8019] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#E56D0B]"
              >
                Open Shared Cart
              </button>
            </div>
          </div>

          {showAddMember && (
            <form
              onSubmit={handleAddMember}
              className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-neutral-200 bg-[#F7F7F5] p-4 sm:grid-cols-2 lg:grid-cols-5"
            >
              <input
                type="text"
                required
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="Roommate name"
                className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs focus:border-[#FC8019] focus:outline-none"
              />
              <input
                type="text"
                value={memberBlock}
                onChange={(e) => setMemberBlock(e.target.value)}
                placeholder="Hostel / Room"
                className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs focus:border-[#FC8019] focus:outline-none"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min={60}
                  max={1000}
                  value={memberBudget}
                  onChange={(e) => setMemberBudget(Number(e.target.value))}
                  aria-label="Roommate budget cap"
                  className="w-1/2 rounded-lg border border-neutral-300 bg-white px-2.5 py-2 font-mono text-xs tabular-nums focus:border-[#FC8019] focus:outline-none"
                />
                <select
                  value={memberDiet}
                  onChange={(e) => setMemberDiet(e.target.value as DietaryPref)}
                  aria-label="Roommate dietary preference"
                  className="w-1/2 rounded-lg border border-neutral-300 bg-white px-2 py-2 text-xs focus:border-[#FC8019] focus:outline-none"
                >
                  <option value="Any">Any</option>
                  <option value="Veg">Veg</option>
                  <option value="Jain">Jain</option>
                  <option value="Eggetarian">Eggetarian</option>
                  <option value="Non-Veg">Non-Veg</option>
                </select>
              </div>
              <input
                type="text"
                value={memberNote}
                onChange={(e) => setMemberNote(e.target.value)}
                placeholder="Craving note"
                className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs focus:border-[#FC8019] focus:outline-none"
              />
              <button
                type="submit"
                className="whitespace-nowrap rounded-lg bg-[#141416] px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800"
              >
                Add to Circle
              </button>
            </form>
          )}

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-200 text-xs font-medium text-neutral-500">
                  <th className="py-3 pr-4">Student</th>
                  <th className="py-3 pr-4">Hostel</th>
                  <th className="py-3 pr-4">Dietary</th>
                  <th className="py-3 pr-4">Craving Note</th>
                  <th className="py-3 pr-4 text-right">Budget Cap</th>
                  <th className="py-3 text-right">Preferences</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {activeCircle.members.map((member) => {
                  const isEditing = editingMemberId === member.userId;
                  const isSelf = currentUser?.id === member.userId;
                  return (
                    <tr key={member.userId} className="hover:bg-neutral-50/70">
                      <td className="py-3.5 pr-4 font-medium text-[#141416]">
                        {member.name}
                        {isSelf && (
                          <span className="ml-2 text-xs font-normal text-neutral-500">
                            (You)
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-neutral-600">
                        {member.hostelBlock}
                      </td>
                      <td className="py-3.5 pr-4 text-xs font-medium text-neutral-800">
                        {isEditing ? (
                          <select
                            value={editDiet}
                            onChange={(e) => setEditDiet(e.target.value as DietaryPref)}
                            className="rounded border border-neutral-300 bg-white px-2 py-1 text-xs"
                          >
                            <option value="Any">Any</option>
                            <option value="Veg">Veg</option>
                            <option value="Jain">Jain</option>
                            <option value="Eggetarian">Eggetarian</option>
                            <option value="Non-Veg">Non-Veg</option>
                          </select>
                        ) : (
                          member.dietaryPref
                        )}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-neutral-600">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editNote}
                            onChange={(e) => setEditNote(e.target.value)}
                            className="w-full rounded border border-neutral-300 px-2 py-1 text-xs"
                          />
                        ) : (
                          member.cravingNote
                        )}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono text-sm font-semibold tabular-nums text-[#141416]">
                        {isEditing ? (
                          <input
                            type="number"
                            min={60}
                            max={1000}
                            value={editBudget}
                            onChange={(e) => setEditBudget(Number(e.target.value))}
                            className="w-20 rounded border border-neutral-300 px-2 py-1 text-right font-mono text-xs tabular-nums"
                          />
                        ) : (
                          `₹${member.budget}`
                        )}
                      </td>
                      <td className="py-3.5 text-right">
                        {isEditing ? (
                          <div className="inline-flex gap-2">
                            <button
                              type="button"
                              onClick={() => saveMemberPref(member.userId)}
                              className="whitespace-nowrap rounded bg-[#FC8019] px-2.5 py-1 text-xs font-semibold text-white"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMemberId(null)}
                              className="whitespace-nowrap rounded border border-neutral-300 px-2.5 py-1 text-xs text-neutral-700"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              startEditMember(
                                member.userId,
                                member.budget,
                                member.dietaryPref,
                                member.cravingNote
                              )
                            }
                            className="whitespace-nowrap text-xs font-semibold text-[#FC8019] hover:underline"
                          >
                            Edit
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
