import { useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import type { DietaryPref, StudentUser, UserRole } from '../shared/types';
import { api } from '../services/api';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: StudentUser | null;
  authToken: string | null;
  onAuthenticated: (user: StudentUser, token: string) => void;
  onSignOut: () => void;
}

export function AuthModal({
  isOpen,
  onClose,
  currentUser,
  authToken,
  onAuthenticated,
  onSignOut,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'student' | 'partner'>('student');
  const [hostelBlock, setHostelBlock] = useState('Hostel Block A');
  const [phone, setPhone] = useState('9876543210');
  const [dietaryPref, setDietaryPref] = useState<DietaryPref>('Any');
  const [defaultBudget, setDefaultBudget] = useState(140);

  const [resetCodeSent, setResetCodeSent] = useState<string | null>(null);
  const [resetCodeInput, setResetCodeInput] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      if (mode === 'register') {
        const res = await api.register({
          name,
          email,
          password,
          role,
          hostelBlock,
          phone,
          dietaryPref,
          defaultBudget,
        });
        onAuthenticated(res.user, res.token);
        onClose();
      } else if (mode === 'login') {
        const res = await api.login({ email, password });
        onAuthenticated(res.user, res.token);
        onClose();
      } else if (mode === 'reset') {
        if (!resetCodeSent) {
          const res = await api.requestPasswordReset(email);
          setResetCodeSent(res.resetCode);
          setResetCodeInput(res.resetCode);
          setMessage(res.message);
        } else {
          const res = await api.confirmPasswordReset(
            email,
            resetCodeInput,
            newPassword
          );
          setMessage(res.message);
          setResetCodeSent(null);
          setMode('login');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoRole = async (targetRole: UserRole) => {
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const res = await api.demoLogin(targetRole);
      onAuthenticated(res.user, res.token);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed role sign-in');
    } finally {
      setLoading(false);
    }
  };

  const handleRefreshToken = async () => {
    if (!authToken) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.refreshToken(authToken);
      onAuthenticated(res.user, res.token);
      setMessage('Session token refreshed cleanly.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refresh token');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-xl border border-neutral-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-neutral-200 pb-4">
          <div>
            <h2 id="account-modal-title" className="text-lg font-bold text-[#141416]">
              CampusBite Account &amp; Roles
            </h2>
            <p className="mt-1 text-xs text-neutral-600">
              Sign in as Student, Restaurant Partner, or Campus Admin.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account dialog"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {currentUser && (
          <div className="mt-4 space-y-2 rounded-lg border border-neutral-200 bg-[#F7F7F5] p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#141416]">
                  {currentUser.name}
                </p>
                <p className="truncate text-xs text-neutral-600">
                  {currentUser.email} · Role: {currentUser.role}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSignOut();
                  onClose();
                }}
                className="shrink-0 whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
              >
                Sign Out
              </button>
            </div>
            <button
              type="button"
              onClick={handleRefreshToken}
              disabled={loading}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FC8019] hover:underline"
            >
              <RefreshCw className="h-3 w-3" />
              Refresh Session Token
            </button>
          </div>
        )}

        <div className="mt-4 flex gap-1 rounded-lg bg-neutral-100 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
              setMessage(null);
            }}
            className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
              mode === 'register'
                ? 'bg-white text-[#141416] shadow-sm'
                : 'text-neutral-600 hover:text-[#141416]'
            }`}
          >
            Register
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
              setMessage(null);
            }}
            className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
              mode === 'login'
                ? 'bg-white text-[#141416] shadow-sm'
                : 'text-neutral-600 hover:text-[#141416]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('reset');
              setError(null);
              setMessage(null);
            }}
            className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
              mode === 'reset'
                ? 'bg-white text-[#141416] shadow-sm'
                : 'text-neutral-600 hover:text-[#141416]'
            }`}
          >
            Reset Password
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {mode === 'register' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-700">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Aarav Sahoo"
                    className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-[#141416] focus:border-[#FC8019] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700">
                    Account Role
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'student' | 'partner')}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-[#141416] focus:border-[#FC8019] focus:outline-none"
                  >
                    <option value="student">Student</option>
                    <option value="partner">Restaurant Partner</option>
                  </select>
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-neutral-700">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@gec.edu.in"
              className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-[#141416] focus:border-[#FC8019] focus:outline-none"
            />
          </div>

          {mode !== 'reset' && (
            <div>
              <label className="block text-xs font-medium text-neutral-700">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-[#141416] focus:border-[#FC8019] focus:outline-none"
              />
            </div>
          )}

          {mode === 'reset' && resetCodeSent && (
            <>
              <div>
                <label className="block text-xs font-medium text-neutral-700">
                  Reset Code (Preview Verification: {resetCodeSent})
                </label>
                <input
                  type="text"
                  required
                  value={resetCodeInput}
                  onChange={(e) => setResetCodeInput(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono text-sm uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
                />
              </div>
            </>
          )}

          {mode === 'register' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-700">
                    Hostel / Kitchen
                  </label>
                  <input
                    type="text"
                    value={hostelBlock}
                    onChange={(e) => setHostelBlock(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-[#FC8019] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700">
                    Contact Phone
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono text-sm focus:border-[#FC8019] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-700">
                    Dietary Rule
                  </label>
                  <select
                    value={dietaryPref}
                    onChange={(e) => setDietaryPref(e.target.value as DietaryPref)}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Any">Any</option>
                    <option value="Veg">Pure Veg</option>
                    <option value="Jain">Jain (No Onion/Garlic)</option>
                    <option value="Eggetarian">Eggetarian</option>
                    <option value="Non-Veg">Non-Veg</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700">
                    Meal Budget (₹)
                  </label>
                  <input
                    type="number"
                    min={60}
                    max={1000}
                    value={defaultBudget}
                    onChange={(e) => setDefaultBudget(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono text-sm tabular-nums"
                  />
                </div>
              </div>
            </>
          )}

          {message && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              {message}
            </p>
          )}
          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full whitespace-nowrap rounded-lg bg-[#FC8019] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#E56D0B] disabled:opacity-60"
          >
            {loading
              ? 'Please wait...'
              : mode === 'register'
                ? 'Create Account'
                : mode === 'login'
                  ? 'Sign In'
                  : resetCodeSent
                    ? 'Confirm New Password'
                    : 'Request Reset Code'}
          </button>
        </form>

        <div className="mt-4 space-y-2 border-t border-neutral-200 pt-4">
          <p className="text-[11px] font-semibold text-neutral-500">
            Quick Demo Role Switcher
          </p>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handleDemoRole('student')}
              disabled={loading}
              className="whitespace-nowrap rounded-lg border border-neutral-300 bg-[#F7F7F5] px-2.5 py-2 text-xs font-semibold text-[#141416] hover:bg-neutral-200/70"
            >
              Student
            </button>
            <button
              type="button"
              onClick={() => handleDemoRole('partner')}
              disabled={loading}
              className="whitespace-nowrap rounded-lg border border-neutral-300 bg-[#F7F7F5] px-2.5 py-2 text-xs font-semibold text-[#141416] hover:bg-neutral-200/70"
            >
              Partner
            </button>
            <button
              type="button"
              onClick={() => handleDemoRole('admin')}
              disabled={loading}
              className="whitespace-nowrap rounded-lg border border-neutral-300 bg-[#F7F7F5] px-2.5 py-2 text-xs font-semibold text-[#141416] hover:bg-neutral-200/70"
            >
              Admin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
