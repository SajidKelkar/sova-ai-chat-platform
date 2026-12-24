import { useEffect, useState } from 'react';
import {
  Mail,
  Lock,
  User,
  Calendar,
  ArrowRight,
  AlertCircle,
  X,
  Eye,
  EyeOff,
  Check,
} from 'lucide-react';
import { signup, login } from '@/api/auth';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/api/client';
import { BrandMark } from './BrandMark';

interface SignupDialogProps {
  onClose: () => void;
  onNavigate: (page: 'login' | 'signup') => void;
  /** Called after a successful sign-in, just before the dialog closes. */
  onSuccess?: () => void;
}

export function SignupDialog({ onClose, onNavigate, onSuccess }: SignupDialogProps) {
  const { checkAuth } = useAuth();
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [loading, onClose]);

  // Shown live while typing, so people see what is missing before pressing the button.
  const passwordRules = [
    { label: '8+ characters', met: password.length >= 8 },
    { label: 'Uppercase letter', met: /[A-Z]/.test(password) },
    { label: 'Lowercase letter', met: /[a-z]/.test(password) },
    { label: 'A number', met: /[0-9]/.test(password) },
    { label: 'A special character', met: /[^A-Za-z0-9]/.test(password) },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName || !trimmedEmail || !password) {
      setError('Please fill in your name, email and password.');
      return;
    }

    if (trimmedName.length < 3 || trimmedName.length > 30) {
      setError('Name must be between 3 and 30 characters.');
      return;
    }

    // Age is optional. When given, it must be a sensible whole number.
    let ageNum: number | undefined;
    if (age.trim() !== '') {
      ageNum = Number(age);
      if (!Number.isInteger(ageNum) || ageNum < 10 || ageNum > 100) {
        setError('Age must be between 10 and 100, or left empty.');
        return;
      }
    }

    if (password.length < 8 || new TextEncoder().encode(password).length > 72) {
      setError('Password must be at least 8 characters and at most 72 bytes long.');
      return;
    }

    if (passwordRules.some((rule) => !rule.met)) {
      setError('Password must include uppercase, lowercase, number, and special characters.');
      return;
    }

    setError(null);
    setLoading(true);

    try {
      await signup({
        name: trimmedName,
        ...(ageNum !== undefined ? { age: ageNum } : {}),
        email: trimmedEmail,
        password,
      });

      try {
        await login(trimmedEmail, password);
      } catch {
        setError('Your account was created, but automatic sign-in failed. Please sign in manually.');
        return;
      }

      const authenticated = await checkAuth();
      if (!authenticated) {
        setError("Your account was created, but we couldn't verify the sign-in. Please try signing in again.");
        return;
      }

      onSuccess?.();
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to connect to the server. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signup-title"
    >
      <div className="absolute inset-0 bg-black/45 backdrop-blur-[10px]" onClick={onClose} />

      <div className="fade-up relative max-h-[calc(100dvh-2rem)] w-full max-w-[420px] overflow-y-auto rounded-[26px] border border-gray-200/80 bg-white/90 backdrop-blur-2xl p-7 shadow-[0_28px_90px_rgba(0,0,0,0.2)] dark:border-white/[0.1] dark:bg-[#1c1c1f]/85 sm:p-8">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-xl text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/[0.08] dark:hover:text-gray-200"
          aria-label="Close"
        >
          <X className="h-[18px] w-[18px]" />
        </button>

        <div className="mb-6 flex flex-col items-center">
          <BrandMark className="mb-4 h-12 w-12 rounded-[15px] shadow-[0_8px_22px_rgba(0,0,0,0.12)] ring-1 ring-black/5 dark:ring-white/10" />
          <h2 id="signup-title" className="text-[22px] font-semibold tracking-tight text-gray-900 dark:text-gray-50">
            Create your account
          </h2>
          <p className="mt-1 text-center text-sm text-gray-500 dark:text-gray-400">
            Save your chats and pick up right where you left off
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label
              htmlFor="signup-name"
              className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Name
            </label>
            <div className="relative">
              <User className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                id="signup-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                maxLength={30}
                className="input-field pl-10"
                autoComplete="name"
                disabled={loading}
                autoFocus
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="signup-age"
              className="mb-1.5 flex items-baseline justify-between text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              <span>Age</span>
              <span className="text-xs font-normal text-gray-400 dark:text-gray-500">Optional</span>
            </label>
            <div className="relative">
              <Calendar className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                id="signup-age"
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="Your age"
                className="input-field pl-10"
                min="10"
                max="100"
                step="1"
                inputMode="numeric"
                disabled={loading}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="signup-email"
              className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Email
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                id="signup-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input-field pl-10"
                autoComplete="email"
                disabled={loading}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="signup-password"
              className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="input-field pl-10 pr-11"
                autoComplete="new-password"
                maxLength={72}
                disabled={loading}
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-gray-400 transition-colors hover:text-gray-700 dark:hover:text-gray-200"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {password.length > 0 && (
              <ul className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1" aria-label="Password requirements">
                {passwordRules.map((rule) => (
                  <li
                    key={rule.label}
                    className={`flex items-center gap-1.5 text-xs transition-colors ${
                      rule.met
                        ? 'text-success-600 dark:text-success-500'
                        : 'text-gray-400 dark:text-gray-500'
                    }`}
                  >
                    <span
                      className={`flex h-3.5 w-3.5 flex-shrink-0 items-center justify-center rounded-full border ${
                        rule.met
                          ? 'border-success-500 bg-success-500 text-white'
                          : 'border-gray-300 dark:border-white/20'
                      }`}
                      aria-hidden="true"
                    >
                      {rule.met && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                    </span>
                    <span>{rule.label}</span>
                    <span className="sr-only">{rule.met ? '(done)' : '(missing)'}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {error && (
            <div
              className="flex items-start gap-2.5 rounded-xl border border-error-200 bg-error-50 px-3.5 py-2.5 text-sm text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-400"
              role="alert"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button type="submit" className="btn-primary w-full" disabled={loading}>
            {loading ? 'Creating account…' : 'Create account'}
            {!loading && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-gray-500 dark:text-gray-400">
          Already have an account?{' '}
          <button
            onClick={() => onNavigate('login')}
            className="font-medium text-primary-600 hover:underline dark:text-primary-400"
          >
            Sign in
          </button>
        </p>
      </div>
    </div>
  );
}
