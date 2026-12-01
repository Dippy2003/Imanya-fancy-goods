import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Eye, EyeOff, KeyRound, MailCheck } from 'lucide-react';
import { authApi } from '../../services/endpoints';
import { Button } from '../../components/ui/Button';

const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#2C6291] focus:border-transparent transition-all shadow-xs';
const labelClass = 'block text-xs font-semibold uppercase tracking-wider text-gray-700 mb-1';

const errorMessage = (err: any, fallback: string): string =>
  err?.response?.data?.error?.message || fallback;

/** Customer password reset: email → 6-digit code + new password → back to sign in. */
export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [step, setStep] = useState<'email' | 'reset'>('email');
  const [email, setEmail] = useState(() => searchParams.get('email') || '');
  const [verificationId, setVerificationId] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Resend countdown
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const sendCode = async (isResend: boolean) => {
    setError(null);
    setNotice(null);
    setIsLoading(true);
    try {
      const res = await authApi.requestPasswordReset(email.trim());
      if (res.success && res.data) {
        setVerificationId(res.data.verification_id);
        setEmail(res.data.email);
        setCooldown(res.data.resend_cooldown_seconds || 60);
        setStep('reset');
        setOtp('');
        setNotice(
          isResend
            ? 'If an account exists for this email, a new code has been sent. Earlier codes no longer work.'
            : null
        );
      }
    } catch (err: any) {
      setError(errorMessage(err, 'We could not send a reset code right now. Please try again.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendCode(false);
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!/^\d{6}$/.test(otp)) {
      setError('Please enter the 6-digit code from the email.');
      return;
    }
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('The two passwords do not match.');
      return;
    }

    setIsLoading(true);
    try {
      await authApi.resetPassword({
        verification_id: verificationId,
        email,
        otp,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      navigate(`/login?email=${encodeURIComponent(email)}&reset=1`, { replace: true });
    } catch (err: any) {
      setError(errorMessage(err, 'Could not reset your password. Please check the code and try again.'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div>
      <div className="mb-6 text-center">
        <div className="h-12 w-12 rounded-2xl bg-[#EBF2F7] text-[#2C6291] flex items-center justify-center mx-auto mb-3 shadow-inner">
          {step === 'email' ? <KeyRound className="h-6 w-6" /> : <MailCheck className="h-6 w-6" />}
        </div>
        <h1 className="text-xl font-bold text-gray-900 tracking-tight">
          {step === 'email' ? 'Forgot Your Password?' : 'Check Your Email'}
        </h1>
        <p className="text-xs text-gray-500 mt-1 leading-relaxed">
          {step === 'email' ? (
            "Enter your account email and we'll send you a 6-digit code to reset your password."
          ) : (
            <>
              If an account exists for <strong className="text-gray-700">{email}</strong>, we've sent a 6-digit
              code. It expires in 5 minutes.
            </>
          )}
        </p>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2 font-medium">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl font-medium">
          {notice}
        </div>
      )}

      {step === 'email' ? (
        <form onSubmit={handleEmailSubmit} className="space-y-4">
          <div>
            <label htmlFor="reset-email" className={labelClass}>
              Email Address *
            </label>
            <input
              id="reset-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              className={inputClass}
            />
          </div>
          <Button
            type="submit"
            isLoading={isLoading}
            className="w-full py-2.5 bg-[#2C6291] hover:bg-[#235077] text-white font-bold rounded-xl shadow-xs"
          >
            Send Reset Code
          </Button>
          <p className="text-[11px] text-gray-500 leading-relaxed">
            Staff accounts are reset by an administrator. Contact your Super Administrator if you are staff.
          </p>
        </form>
      ) : (
        <form onSubmit={handleResetSubmit} className="space-y-4">
          <div>
            <label htmlFor="reset-otp" className={labelClass}>
              6-Digit Code *
            </label>
            <input
              id="reset-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
              className={`${inputClass} text-center text-lg font-bold tracking-[0.5em]`}
            />
          </div>

          <div>
            <label htmlFor="reset-new-password" className={labelClass}>
              New Password *
            </label>
            <div className="relative">
              <input
                id="reset-new-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 6 characters"
                autoComplete="new-password"
                className={`${inputClass} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-700 rounded-md"
                title={showPassword ? 'Hide password' : 'Show password'}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="reset-confirm-password" className={labelClass}>
              Confirm New Password *
            </label>
            <input
              id="reset-confirm-password"
              type={showPassword ? 'text' : 'password'}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Type the new password again"
              autoComplete="new-password"
              className={inputClass}
            />
          </div>

          <Button
            type="submit"
            isLoading={isLoading}
            className="w-full py-2.5 bg-[#2C6291] hover:bg-[#235077] text-white font-bold rounded-xl shadow-xs"
          >
            Reset Password
          </Button>

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => {
                setStep('email');
                setError(null);
                setNotice(null);
              }}
              className="text-gray-500 hover:text-gray-800 font-semibold"
            >
              Use a different email
            </button>
            <button
              type="button"
              onClick={() => void sendCode(true)}
              disabled={cooldown > 0 || isLoading}
              className="text-[#2C6291] hover:text-[#235077] font-semibold disabled:text-gray-400"
            >
              {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
            </button>
          </div>
        </form>
      )}

      <div className="mt-6 pt-5 border-t border-gray-100 text-center">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs text-[#2C6291] hover:text-[#235077] font-bold"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
        </Link>
      </div>
    </div>
  );
};
