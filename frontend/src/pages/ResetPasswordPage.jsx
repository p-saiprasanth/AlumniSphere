import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { GraduationCap, CheckCircle2 } from 'lucide-react';
import api from '../services/api';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!token) {
      setError('Password reset link is missing or invalid.');
      return;
    }
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await api.post('/auth/reset-password', { token, newPassword });
      setDone(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to reset password. The link may have expired.');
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

        <h1 className="font-display text-2xl font-bold text-charcoal mb-2">Set a new password</h1>
        <p className="text-sm text-on-surface-variant mb-6">
          Choose a strong password. All active sessions will be signed out after resetting.
        </p>

        {done ? (
          <div className="space-y-4 text-center py-2">
            <CheckCircle2 size={36} className="text-sage mx-auto" aria-hidden="true" />
            <p className="text-sm text-charcoal">
              Your password has been updated. Please sign in with your new password.
            </p>
            <Link to="/login" className="block">
              <Button className="w-full">Go to sign in</Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="New password"
              name="newPassword"
              type="password"
              required
              autoComplete="new-password"
              placeholder="Enter a new password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Input
              label="Confirm password"
              name="confirmPassword"
              type="password"
              required
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />

            {error && <p className="text-xs text-terracotta" role="alert">{error}</p>}

            <Button type="submit" loading={loading} className="w-full">
              Reset password
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
