import { useState } from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, MailCheck } from 'lucide-react';
import api from '../services/api';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import TurnstileWidget from '../components/ui/TurnstileWidget';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.post('/auth/forgot-password', { email, turnstileToken });
      setSubmitted(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to process request right now.');
      setTurnstileToken('');
      setTurnstileResetKey((k) => k + 1);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-outline-variant rounded-xl p-8">
        <div className="flex items-center gap-2.5 mb-6">
          <div className="w-9 h-9 rounded-lg bg-sage flex items-center justify-center">
            <GraduationCap size={18} className="text-white" aria-hidden="true" />
          </div>
          <span className="font-display font-semibold text-lg text-charcoal">AlumniSphere</span>
        </div>

        <h1 className="font-display text-2xl font-bold text-charcoal mb-2">Forgot password</h1>
        <p className="text-sm text-on-surface-variant mb-6">
          Enter your email address and we will send a single-use password reset link if an account exists.
        </p>

        {submitted ? (
          <div className="space-y-5 text-center py-2">
            <MailCheck size={36} className="text-sage mx-auto" aria-hidden="true" />
            <p className="text-sm text-charcoal">
              If an account exists for that email address, a password reset link has been sent.
            </p>
            <Link to="/login" className="block">
              <Button variant="outline" className="w-full">Back to sign in</Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Email address"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="Enter your email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <TurnstileWidget action="forgot_password" resetKey={turnstileResetKey} onVerify={setTurnstileToken} />

            {error && <p className="text-xs text-terracotta" role="alert">{error}</p>}

            <Button type="submit" loading={loading} className="w-full">
              Send reset link
            </Button>

            <p className="text-center text-xs text-on-surface-variant pt-1">
              Remembered your password?{' '}
              <Link to="/login" className="text-sage-dark font-medium hover:underline">
                Sign in
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
