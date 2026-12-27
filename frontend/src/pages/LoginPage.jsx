import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, GraduationCap } from 'lucide-react';
import { useAuth } from '../context/contexts';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import TurnstileWidget from '../components/ui/TurnstileWidget';
import toast from 'react-hot-toast';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const validate = () => {
    const e = {};
    if (!form.email.trim()) e.email = 'Email address is required';
    if (!form.password) e.password = 'Password is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      await login(form.email.trim(), form.password, rememberMe, turnstileToken);
      navigate('/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Sign in failed');
      setTurnstileToken('');
      setTurnstileResetKey((k) => k + 1);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-ivory text-charcoal flex flex-col">
      {/* Minimal Top Bar */}
      <header className="max-w-[1120px] w-full mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-sage-dark flex items-center justify-center shrink-0">
            <GraduationCap size={18} className="text-white" aria-hidden="true" />
          </div>
          <span className="font-display font-semibold text-base text-charcoal tracking-tight">
            AlumniSphere
          </span>
        </Link>
        <Link
          to="/register"
          className="text-sm font-medium text-charcoal hover:text-sage-dark transition-colors"
        >
          Create an account
        </Link>
      </header>

      {/* Centered Auth Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white border border-outline-variant rounded-xl p-6 sm:p-8">
          <h1 className="text-2xl font-display font-semibold text-charcoal tracking-tight">
            Sign in to AlumniSphere
          </h1>
          <p className="text-sm text-on-surface-variant mt-1.5 leading-relaxed">
            Access your alumni network, mentorship requests, and messages.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <Input
              id="login-email"
              name="email"
              label="Email address"
              type="email"
              placeholder="Enter your email address"
              value={form.email}
              onChange={(e) => {
                setForm({ ...form, email: e.target.value });
                if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
              }}
              error={errors.email}
              autoComplete="username"
              required
            />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="block text-sm font-medium text-charcoal">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-on-surface-variant hover:text-sage-dark transition-colors"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={form.password}
                  onChange={(e) => {
                    setForm({ ...form, password: e.target.value });
                    if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                  }}
                  autoComplete="current-password"
                  aria-invalid={errors.password ? 'true' : undefined}
                  required
                  className={`input-field pr-10 ${
                    errors.password ? 'border-status-error focus:border-status-error focus:ring-status-error/20' : ''
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-on-surface-variant hover:text-charcoal transition-colors"
                >
                  {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                </button>
              </div>
              {errors.password && (
                <p className="text-xs text-status-error" role="alert">
                  {errors.password}
                </p>
              )}
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer select-none text-sm text-on-surface-variant pt-1">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded border-outline-variant text-sage-dark focus:ring-sage-dark"
              />
              Keep me signed in on this device
            </label>

            <TurnstileWidget action="login" resetKey={turnstileResetKey} onVerify={setTurnstileToken} />

            <Button type="submit" loading={loading} className="w-full mt-2" size="lg">
              Sign in
            </Button>
          </form>

          <div className="mt-6 pt-5 border-t border-outline-variant text-center text-xs text-on-surface-variant">
            New to AlumniSphere?{' '}
            <Link to="/register" className="font-medium text-sage-dark hover:underline">
              Register as a student or alumni
            </Link>
          </div>
        </div>
      </main>

      {/* Subtle Footer */}
      <footer className="max-w-[1120px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-on-surface-variant">
        <span>AlumniSphere Platform</span>
        <span>Student & alumni network</span>
      </footer>
    </div>
  );
}
