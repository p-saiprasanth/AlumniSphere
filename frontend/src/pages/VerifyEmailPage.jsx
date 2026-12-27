import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, AlertCircle, GraduationCap } from 'lucide-react';
import api from '../services/api';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import TurnstileWidget from '../components/ui/TurnstileWidget';

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [status, setStatus] = useState(token ? 'verifying' : 'error');
  const [message, setMessage] = useState(
    token ? 'Verifying your email address...' : 'Verification link is missing or invalid.'
  );

  // Resend verification state
  const [email, setEmail] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState('');
  const [resendError, setResendError] = useState('');

  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.post('/auth/verify-email', { token });
        if (!cancelled) {
          setStatus('success');
          setMessage(data.message || 'Email address verified successfully.');
        }
      } catch (err) {
        if (!cancelled) {
          setStatus('error');
          setMessage(err.response?.data?.message || 'Verification link is invalid or expired.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleResend = async (e) => {
    e.preventDefault();
    setResendError('');
    setResendNotice('');
    if (!email.trim()) {
      setResendError('Please enter your email address.');
      return;
    }
    setResending(true);
    try {
      const payload = { email: email.trim().toLowerCase() };
      if (turnstileToken) payload.turnstileToken = turnstileToken;
      const { data } = await api.post('/auth/resend-verification', payload);
      setResendNotice(
        data.message || 'If an unverified account matches this email, a verification link has been sent.'
      );
      setTurnstileToken('');
      setTurnstileResetKey((k) => k + 1);
    } catch (err) {
      setResendError(err.response?.data?.message || 'Unable to resend verification email right now.');
      setTurnstileToken('');
      setTurnstileResetKey((k) => k + 1);
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-ivory flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-outline-variant rounded-xl p-8 text-center">
        <div className="w-10 h-10 rounded-lg bg-sage-dark flex items-center justify-center mx-auto mb-4">
          <GraduationCap size={20} className="text-white" aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-bold text-charcoal mb-3">Email verification</h1>

        {status === 'verifying' && (
          <p className="text-sm text-on-surface-variant mb-6">{message}</p>
        )}

        {status === 'success' && (
          <div className="space-y-4">
            <CheckCircle2 size={36} className="text-sage-dark mx-auto" aria-hidden="true" />
            <p className="text-sm text-charcoal">{message}</p>
            <Link to="/dashboard" className="block">
              <Button className="w-full">Go to dashboard</Button>
            </Link>
          </div>
        )}

        {status === 'error' && (
          <div className="space-y-5">
            <div className="space-y-2">
              <AlertCircle size={36} className="text-terracotta mx-auto" aria-hidden="true" />
              <p className="text-sm text-charcoal">{message}</p>
            </div>

            <form onSubmit={handleResend} className="text-left space-y-3 pt-4 border-t border-outline-variant">
              <p className="text-xs font-medium text-on-surface-variant">
                Need a new verification link?
              </p>
              <Input
                id="resend-verify-email"
                name="email"
                label="Email address"
                type="email"
                required
                placeholder="Enter your email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <TurnstileWidget
                action="resend_verification"
                resetKey={turnstileResetKey}
                onVerify={setTurnstileToken}
              />
              {resendError && <p className="text-xs text-status-error" role="alert">{resendError}</p>}
              {resendNotice && <p className="text-xs text-sage-dark">{resendNotice}</p>}
              <Button type="submit" loading={resending} className="w-full">
                Resend verification link
              </Button>
            </form>

            <Link to="/login" className="block">
              <Button variant="secondary" className="w-full">Return to sign in</Button>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
