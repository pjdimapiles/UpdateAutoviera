import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  CreditCard,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
  Smartphone,
  Store,
  UserCheck,
  X as XIcon,
} from 'lucide-react';
import { COUNTRIES_LIST, formatConvertedPrice } from '../data/initialData';
import {
  AuthSession,
  BotChallengeProof,
  CurrencyCode,
  FeeConfig,
  MemberProfile,
  MembershipTierConfig,
  MembershipTierId,
  PaymentPurpose,
} from '../types/marketplace';
import {
  DeviceFingerprintPayload,
  getDeviceFingerprint,
} from '../utils/deviceFingerprint';
import { AntiBotCheck } from './AntiBotCheck';
import { PaymentPortalModal } from './PaymentPortalModal';

interface MembershipAuthViewProps {
  session: AuthSession | null;
  feeConfig: FeeConfig;
  tiers: MembershipTierConfig[];
  buyerCurrency: CurrencyCode;
  exchangeRates: Record<CurrencyCode, number>;
  initialTab?: 'signup' | 'login' | 'admin';
  resetTokenFromUrl?: string | null;
  onClearResetToken?: () => void;
  onAuthenticated: (session: AuthSession) => void;
  onUpdateMember?: (updated: MemberProfile) => void;
  onSignOut: () => void;
  onOpenAdminConsole: () => void;
  onOpenMemberPortal: () => void;
  onOpenSellModal: () => void;
  formAntiBotEnabled?: boolean;
}

export const MembershipAuthView: React.FC<MembershipAuthViewProps> = ({
  session,
  feeConfig,
  tiers,
  buyerCurrency,
  exchangeRates,
  initialTab = 'signup',
  resetTokenFromUrl = null,
  onClearResetToken,
  onAuthenticated,
  onUpdateMember,
  onSignOut,
  onOpenAdminConsole,
  onOpenMemberPortal,
  onOpenSellModal,
  formAntiBotEnabled = true,
}) => {
  const [tab, setTab] = useState<'signup' | 'login' | 'admin'>(initialTab);
  const [payPlanModalOpen, setPayPlanModalOpen] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState<DeviceFingerprintPayload | null>(null);
  const [trialEligible, setTrialEligible] = useState<boolean>(true);
  const [trialStatusReason, setTrialStatusReason] = useState<string>(
    'Verifying device eligibility...'
  );

  // Sign Up state (Small / Medium / Large Tiers)
  const [selectedTierId, setSelectedTierId] = useState<MembershipTierId>('medium');
  const [useTrial, setUseTrial] = useState(true);
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accountType, setAccountType] = useState<'Private Seller' | 'Dealership'>('Dealership');
  const [companyName, setCompanyName] = useState('');
  const [country, setCountry] = useState('United States');
  const [city, setCity] = useState('');
  const [signupError, setSignupError] = useState('');
  const [signupBusy, setSignupBusy] = useState(false);
  const [signupBotProof, setSignupBotProof] = useState<BotChallengeProof | null>(null);
  const [signupBotResetKey, setSignupBotResetKey] = useState(0);

  // Member Login state (Username OR Email)
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  // Forgot Password / Reset Password state
  const [loginMode, setLoginMode] = useState<'login' | 'forgot' | 'reset'>(
    resetTokenFromUrl ? 'reset' : 'login'
  );
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotSuccessMsg, setForgotSuccessMsg] = useState('');
  const [forgotDeliveryMode, setForgotDeliveryMode] = useState<'email' | 'preview-outbox' | null>(
    null
  );
  const [forgotBotProof, setForgotBotProof] = useState<BotChallengeProof | null>(null);
  const [forgotBotResetKey, setForgotBotResetKey] = useState(0);

  const [resetTokenInput, setResetTokenInput] = useState(resetTokenFromUrl || '');
  const [resetTokenMeta, setResetTokenMeta] = useState<{
    checking: boolean;
    valid: boolean;
    username?: string;
    maskedEmail?: string;
    error?: string;
  }>({ checking: false, valid: false });
  const [newResetPassword, setNewResetPassword] = useState('');
  const [confirmResetPassword, setConfirmResetPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSuccessMsg, setResetSuccessMsg] = useState('');

  // Admin Access state (Username + Password + TOTP 2FA)
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [adminTotpCode, setAdminTotpCode] = useState('');
  const [adminMfaPrompt, setAdminMfaPrompt] = useState(false);
  const [adminMfaActive, setAdminMfaActive] = useState(false);
  const [adminConfigured, setAdminConfigured] = useState(true);
  const [expectedAdminUser, setExpectedAdminUser] = useState('PeteCetera99');
  const [adminError, setAdminError] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (resetTokenFromUrl) {
      setTab('login');
      setLoginMode('reset');
      setResetTokenInput(resetTokenFromUrl);
      setResetSuccessMsg('');
      setResetError('');
    }
  }, [resetTokenFromUrl]);

  useEffect(() => {
    if (loginMode !== 'reset' || !resetTokenInput.trim()) {
      setResetTokenMeta({ checking: false, valid: false });
      return;
    }
    let active = true;
    setResetTokenMeta({ checking: true, valid: false });
    (async () => {
      try {
        const res = await fetch(
          `/api/auth/reset-password/verify?token=${encodeURIComponent(resetTokenInput.trim())}`
        );
        const data = (await res.json()) as {
          valid?: boolean;
          username?: string;
          maskedEmail?: string;
          error?: string;
        };
        if (!active) return;
        if (res.ok && data.valid) {
          setResetTokenMeta({
            checking: false,
            valid: true,
            username: data.username,
            maskedEmail: data.maskedEmail,
          });
        } else {
          setResetTokenMeta({
            checking: false,
            valid: false,
            error: data.error || 'This password reset link is invalid or has expired.',
          });
        }
      } catch {
        if (!active) return;
        setResetTokenMeta({
          checking: false,
          valid: false,
          error: 'Could not verify reset link right now.',
        });
      }
    })();
    return () => {
      active = false;
    };
  }, [loginMode, resetTokenInput]);

  useEffect(() => {
    let active = true;
    (async () => {
      const fp = await getDeviceFingerprint();
      if (!active) return;
      setDeviceInfo(fp);
      try {
        const res = await fetch('/api/auth/trial-eligibility', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deviceFingerprint: fp.deviceFingerprint,
            deviceToken: fp.deviceToken,
          }),
        });
        const data = (await res.json()) as {
          eligibleForTrial?: boolean;
          reason?: string;
        };
        if (!active) return;
        const eligible = Boolean(data.eligibleForTrial);
        setTrialEligible(eligible);
        if (!eligible) setUseTrial(false);
        setTrialStatusReason(
          data.reason ||
            (eligible
              ? `This computer/device is eligible for a ${feeConfig.trialDays}-day free trial.`
              : `This device has already used its ${feeConfig.trialDays}-day free trial.`)
        );
      } catch {
        if (!active) return;
        setTrialStatusReason('Device fingerprint ready.');
      }
    })();
    return () => {
      active = false;
    };
  }, [session, feeConfig.trialDays]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/admin/status');
        const data = (await res.json()) as {
          configured?: boolean;
          mfaEnabled?: boolean;
          expectedUsername?: string;
        };
        if (!active) return;
        setAdminMfaActive(Boolean(data.mfaEnabled));
        if (typeof data.configured === 'boolean') {
          setAdminConfigured(data.configured);
        }
        if (data.expectedUsername) {
          setExpectedAdminUser(data.expectedUsername);
        }
      } catch {
        // ignore network warning
      }
    })();
    return () => {
      active = false;
    };
  }, [session]);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignupError('');
    if (formAntiBotEnabled && !signupBotProof) {
      setSignupError('Please answer the Anti-Bot verification check before creating your account.');
      return;
    }
    setSignupBusy(true);
    try {
      const fp = deviceInfo || (await getDeviceFingerprint());
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim() || undefined,
          email,
          password,
          fullName,
          accountType,
          companyName,
          country,
          city,
          tier: selectedTierId,
          plan: 'monthly',
          useTrial,
          deviceFingerprint: fp.deviceFingerprint,
          deviceToken: fp.deviceToken,
          deviceSummary: fp.deviceSummary,
          botProof: signupBotProof,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSignupError(data.error || 'Could not complete sign up.');
        setSignupBotResetKey((k) => k + 1);
        if (data.code === 'TRIAL_ALREADY_USED_ON_DEVICE') {
          setTrialEligible(false);
          setUseTrial(false);
          setTrialStatusReason(data.error);
        }
        return;
      }
      onAuthenticated({
        token: data.token,
        role: 'member',
        member: data.member,
      });
      if (!useTrial) {
        setPayPlanModalOpen(true);
      }
    } catch {
      setSignupError('Network error while creating your account.');
      setSignupBotResetKey((k) => k + 1);
    } finally {
      setSignupBusy(false);
    }
  };

  const handleMemberLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginBusy(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: loginIdentifier, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || 'Invalid username/email or password.');
        return;
      }
      onAuthenticated({
        token: data.token,
        role: 'member',
        member: data.member,
      });
    } catch {
      setLoginError('Network error during login.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleRequestPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setForgotSuccessMsg('');
    setForgotDeliveryMode(null);
    if (formAntiBotEnabled && !forgotBotProof) {
      setForgotError('Please answer the Anti-Bot verification check before requesting a reset link.');
      return;
    }
    setForgotBusy(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: forgotIdentifier,
          botProof: forgotBotProof,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        deliveryMode?: 'email' | 'preview-outbox';
        message?: string;
        error?: string;
      };
      setForgotBotResetKey((k) => k + 1);
      if (!res.ok) {
        setForgotError(data.error || 'Could not process password reset request.');
        return;
      }
      setForgotDeliveryMode(data.deliveryMode || null);
      setForgotSuccessMsg(
        data.message ||
          'If a member account matches that email or username, a password reset link has been sent.'
      );
    } catch {
      setForgotError('Network error while requesting password reset.');
      setForgotBotResetKey((k) => k + 1);
    } finally {
      setForgotBusy(false);
    }
  };

  const handleCompletePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    setResetSuccessMsg('');

    if (newResetPassword.length < 8) {
      setResetError('New password must be at least 8 characters long.');
      return;
    }
    if (newResetPassword !== confirmResetPassword) {
      setResetError('New password and confirmation do not match.');
      return;
    }

    setResetBusy(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: resetTokenInput.trim(),
          newPassword: newResetPassword,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        username?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setResetError(data.error || 'Could not reset password.');
        return;
      }
      setResetSuccessMsg(data.message || 'Your password has been reset. You can now log in.');
      if (data.username) {
        setLoginIdentifier(data.username);
      }
      setNewResetPassword('');
      setConfirmResetPassword('');
      setResetTokenInput('');
      onClearResetToken?.();
    } catch {
      setResetError('Network error resetting your password.');
    } finally {
      setResetBusy(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError('');
    setAdminBusy(true);
    try {
      const endpoint = adminConfigured ? '/api/admin/login' : '/api/admin/claim';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: adminUsername || expectedAdminUser,
          passcode: adminPasscode,
          totpCode: adminMfaPrompt ? adminTotpCode : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAdminError(data.error || 'Invalid admin credentials.');
        return;
      }
      if (data.mfaRequired) {
        setAdminMfaPrompt(true);
        return;
      }
      setAdminConfigured(true);
      setAdminPasscode('');
      setAdminTotpCode('');
      setAdminMfaPrompt(false);
      onAuthenticated({
        token: data.token,
        role: 'admin',
        username: data.username,
        email: data.email,
      });
    } catch {
      setAdminError('Network error signing into Admin Console.');
    } finally {
      setAdminBusy(false);
    }
  };

  const activeSelectedTier =
    tiers.find((t) => t.id === selectedTierId) || tiers[0];

  return (
    <div className="mx-auto max-w-[1120px] space-y-8 py-4">
      {/* Active Session Card */}
      {session && (
        <section
          className="border p-5 sm:p-6 space-y-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                <UserCheck className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                <span>{session.role === 'admin' ? 'Site Administrator' : 'Active Member'}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {session.role === 'admin'
                    ? `${session.username} (${session.email})`
                    : `@${session.member.username} · ${session.member.email}`}
                </span>
              </div>
              <h2 className="font-display text-2xl" style={{ color: 'var(--text-primary)' }}>
                {session.role === 'admin'
                  ? `Welcome, ${session.username}`
                  : `Welcome, ${session.member.fullName}`}
              </h2>
            </div>

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-medium cursor-pointer min-h-[40px]"
              style={{
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>

          {session.role === 'member' ? (
            <div
              className="grid grid-cols-1 gap-4 border-t pt-4 sm:grid-cols-3 text-sm"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <div>
                <span className="block text-xs" style={{ color: 'var(--text-muted)' }}>
                  Membership Tier
                </span>
                <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {session.member.tierName} ({formatConvertedPrice(session.member.priceUsd, buyerCurrency, exchangeRates)}/mo)
                </span>
              </div>
              <div>
                <span className="block text-xs" style={{ color: 'var(--text-muted)' }}>
                  Subscription Status
                </span>
                <span className="font-semibold tabular-nums" style={{ color: 'var(--accent)' }}>
                  {session.member.status === 'trialing'
                    ? `${feeConfig.trialDays}-Day Free Trial · ${session.member.trialDaysRemaining} day(s) left`
                    : session.member.status === 'active'
                      ? 'Active · PayPal Recurring Monthly'
                      : session.member.status}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                <button
                  type="button"
                  onClick={() => setPayPlanModalOpen(true)}
                  className="inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-medium cursor-pointer min-h-[40px]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: '#0070ba',
                    color: '#0070ba',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  <span>Pay / Subscribe via PayPal</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenMemberPortal}
                  className="inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-medium cursor-pointer min-h-[40px]"
                  style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <Store className="h-3.5 w-3.5" />
                  <span>Open Dashboard</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenSellModal}
                  className="px-4 py-2 text-xs font-medium cursor-pointer min-h-[40px]"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  List a Vehicle
                </button>
              </div>
            </div>
          ) : (
            <div
              className="flex flex-wrap items-center justify-between gap-4 border-t pt-4"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                You have owner access to Membership Tiers, PayPal Billing, Analytics, Email Workflows, Theme Studio, and 2FA Security.
              </p>
              <button
                type="button"
                onClick={onOpenAdminConsole}
                className="px-4 py-2 text-xs font-medium cursor-pointer min-h-[40px]"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                Open Admin Console
              </button>
            </div>
          )}
        </section>
      )}

      {/* Header & Mode Tabs */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl" style={{ color: 'var(--text-primary)' }}>
            Membership Tiers &amp; Account Access
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Choose a Small, Medium, or Large inventory tier with monthly PayPal billing and a {feeConfig.trialDays}-day free trial.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 border p-1 overflow-x-auto max-w-full"
          style={{
            backgroundColor: 'var(--bg-surface-alt)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-btn)',
          }}
        >
          <button
            type="button"
            onClick={() => setTab('signup')}
            className="px-3.5 py-2 text-xs font-medium cursor-pointer whitespace-nowrap min-h-[38px]"
            style={{
              backgroundColor: tab === 'signup' ? 'var(--bg-surface)' : 'transparent',
              color: tab === 'signup' ? 'var(--text-primary)' : 'var(--text-muted)',
              borderRadius: 'calc(var(--radius-btn) - 2px)',
            }}
          >
            Member Sign Up
          </button>
          <button
            type="button"
            onClick={() => setTab('login')}
            className="px-3.5 py-2 text-xs font-medium cursor-pointer whitespace-nowrap min-h-[38px]"
            style={{
              backgroundColor: tab === 'login' ? 'var(--bg-surface)' : 'transparent',
              color: tab === 'login' ? 'var(--text-primary)' : 'var(--text-muted)',
              borderRadius: 'calc(var(--radius-btn) - 2px)',
            }}
          >
            Member Login
          </button>
          <button
            type="button"
            onClick={() => setTab('admin')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer whitespace-nowrap min-h-[38px]"
            style={{
              backgroundColor: tab === 'admin' ? 'var(--bg-surface)' : 'transparent',
              color: tab === 'admin' ? 'var(--text-primary)' : 'var(--text-muted)',
              borderRadius: 'calc(var(--radius-btn) - 2px)',
            }}
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Admin Access</span>
          </button>
        </div>
      </div>

      {/* TAB 1: MEMBER SIGN UP (SMALL / MEDIUM / LARGE TIERS) */}
      {tab === 'signup' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3 items-stretch">
            {tiers.map((tier) => {
              const selected = selectedTierId === tier.id;
              const priceDisplay = formatConvertedPrice(
                tier.monthlyPriceUsd,
                buyerCurrency,
                exchangeRates
              );
              const capLabel =
                tier.maxListings === null
                  ? 'Unlimited active listings'
                  : `Up to ${tier.maxListings} active listings`;

              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setSelectedTierId(tier.id)}
                  className="flex flex-col justify-between border p-5 text-left transition-all cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: selected ? 'var(--accent)' : 'var(--border-color)',
                    borderWidth: selected ? '2px' : '1px',
                    borderRadius: 'var(--radius-card)',
                  }}
                >
                  <div className="space-y-4 w-full">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-display text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {tier.name}
                          </span>
                          {tier.isPopular && (
                            <span
                              className="text-[11px] font-semibold"
                              style={{ color: 'var(--accent)' }}
                            >
                              · Most Popular
                            </span>
                          )}
                        </div>
                        <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {tier.tagline}
                        </p>
                      </div>
                      <span
                        className="text-xs font-semibold shrink-0"
                        style={{ color: selected ? 'var(--accent)' : 'var(--text-muted)' }}
                      >
                        {selected ? 'Selected' : 'Choose'}
                      </span>
                    </div>

                    <div className="border-b pb-3" style={{ borderColor: 'var(--border-color)' }}>
                      <p className="font-display tabular-nums text-3xl" style={{ color: 'var(--accent)' }}>
                        {priceDisplay}
                        <span className="text-xs font-normal" style={{ color: 'var(--text-muted)' }}>
                          {' '}/ month
                        </span>
                      </p>
                      <p className="text-xs font-medium mt-1 tabular-nums" style={{ color: 'var(--text-primary)' }}>
                        {capLabel} · PayPal Monthly Billing
                      </p>
                    </div>

                    <ul className="space-y-2.5">
                      {tier.features.map((feat) => (
                        <li
                          key={feat.id}
                          className="flex items-start gap-2 text-xs"
                          style={{
                            color: feat.enabled ? 'var(--text-primary)' : 'var(--text-muted)',
                            opacity: feat.enabled ? 1 : 0.55,
                          }}
                        >
                          {feat.enabled ? (
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                          ) : (
                            <XIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                          )}
                          <div>
                            <span className={`font-medium ${feat.enabled ? '' : 'line-through'}`}>
                              {feat.label}
                            </span>
                            {feat.enabled && feat.description && (
                              <p className="text-[11px] leading-relaxed mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                {feat.description}
                              </p>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </button>
              );
            })}
          </div>

          <div
            className="border p-4 space-y-2"
            style={{
              backgroundColor: 'var(--bg-surface-alt)',
              borderColor: trialEligible ? 'var(--border-color)' : '#d97706',
              borderRadius: 'var(--radius-card)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                {trialEligible ? (
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                )}
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Device Trial Protection: {trialStatusReason}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Hardware fingerprint and persistent device token verification ensure each computer or gadget can only use the {feeConfig.trialDays}-day trial once.
                  </p>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={useTrial}
                  disabled={!trialEligible}
                  onChange={(e) => setUseTrial(e.target.checked)}
                  className="h-4 w-4 cursor-pointer"
                  style={{ accentColor: 'var(--accent)' }}
                />
                <span style={{ color: 'var(--text-primary)' }}>
                  Include {feeConfig.trialDays}-Day Free Trial
                </span>
              </label>
            </div>
          </div>

          <form
            onSubmit={handleSignup}
            className="border p-6 space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-card)',
            }}
          >
            <h3 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
              Create Member Account
            </h3>

            {signupError && (
              <div
                className="border px-4 py-3 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--bg-surface-alt)',
                  borderColor: '#dc2626',
                  color: '#dc2626',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                {signupError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Username (min. 3 chars)
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g., ManilaMotors"
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Juan Dela Cruz / Alex Morgan"
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@dealership.com"
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Password (min. 8 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a secure password"
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Country
                </label>
                <select
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  {COUNTRIES_LIST.filter((c) => c !== 'All Countries').map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  City / Region
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Makati, Metro Manila / Austin, TX"
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Account Type
                </label>
                <select
                  value={accountType}
                  onChange={(e) =>
                    setAccountType(e.target.value as 'Private Seller' | 'Dealership')
                  }
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <option value="Dealership">Dealership / Showroom</option>
                  <option value="Private Seller">Private Seller</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Dealership / Showroom Name (Optional)
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g., Manila Prestige Motors"
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
              </div>
            </div>

            {formAntiBotEnabled && (
              <AntiBotCheck
                label="Sign Up Anti-Bot Human Check"
                resetSignal={signupBotResetKey}
                onProofChange={setSignupBotProof}
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Selected:{' '}
                <strong style={{ color: 'var(--text-primary)' }}>
                  {activeSelectedTier?.name || 'Medium Lot'}
                </strong>{' '}
                (
                {formatConvertedPrice(
                  activeSelectedTier?.monthlyPriceUsd ?? 129,
                  buyerCurrency,
                  exchangeRates
                )}
                /mo) ·{' '}
                {useTrial
                  ? `${feeConfig.trialDays}-Day Free Trial`
                  : 'PayPal Recurring Monthly Checkout'}
              </p>

              <button
                type="submit"
                disabled={signupBusy || (formAntiBotEnabled && !signupBotProof)}
                className="px-5 py-2.5 text-sm font-medium cursor-pointer disabled:opacity-60 min-h-[44px]"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                {signupBusy
                  ? 'Creating Account...'
                  : useTrial
                    ? `Start ${feeConfig.trialDays}-Day Free Trial`
                    : 'Create Account & Pay via PayPal'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: MEMBER LOGIN, FORGOT PASSWORD & RESET LINK */}
      {tab === 'login' && (
        <div
          className="mx-auto max-w-[480px] border p-6 space-y-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          {loginMode === 'login' && (
            <form onSubmit={handleMemberLogin} className="space-y-4">
              <div className="space-y-1">
                <h2 className="font-display text-xl" style={{ color: 'var(--text-primary)' }}>
                  Member Login
                </h2>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Sign in with your username or email to upload your dealership logo, sync CSV/provider feeds, and manage vehicles.
                </p>
              </div>

              {resetSuccessMsg && (
                <div
                  className="flex items-start gap-2 border px-4 py-3 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    borderColor: '#15803d',
                    color: '#15803d',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{resetSuccessMsg}</span>
                </div>
              )}

              {loginError && (
                <div
                  className="border px-4 py-3 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    borderColor: '#dc2626',
                    color: '#dc2626',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  {loginError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Username or Email Address
                </label>
                <input
                  type="text"
                  required
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  placeholder="Username or email (e.g., Scot99)"
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMode('forgot');
                      setForgotIdentifier(loginIdentifier);
                      setForgotError('');
                      setForgotSuccessMsg('');
                    }}
                    className="text-xs font-medium hover:underline cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
              </div>

              <button
                type="submit"
                disabled={loginBusy}
                className="w-full py-2.5 px-4 text-sm font-medium cursor-pointer disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                {loginBusy ? 'Signing In...' : 'Log In to Member Portal'}
              </button>
            </form>
          )}

          {loginMode === 'forgot' && (
            <form onSubmit={handleRequestPasswordReset} className="space-y-4">
              <button
                type="button"
                onClick={() => setLoginMode('login')}
                className="inline-flex items-center gap-1.5 text-xs font-medium hover:underline cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Member Login</span>
              </button>

              <div className="space-y-1">
                <h2 className="font-display text-xl flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <Mail className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                  <span>Reset Member Password</span>
                </h2>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Enter the email address or username linked to your member account and we will send a single-use reset link (valid for 30 minutes).
                </p>
              </div>

              {forgotError && (
                <div
                  className="border px-4 py-3 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    borderColor: '#dc2626',
                    color: '#dc2626',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  {forgotError}
                </div>
              )}

              {forgotSuccessMsg && (
                <div
                  className="border px-4 py-3 text-xs space-y-1.5"
                  style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    borderColor: 'var(--accent)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <p className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>Reset Request Processed</span>
                  </p>
                  <p>{forgotSuccessMsg}</p>
                  {forgotDeliveryMode === 'preview-outbox' && (
                    <p style={{ color: 'var(--text-muted)' }}>
                      In preview mode without a live email API key configured in Secrets, the site owner can open the reset link from <strong>Admin Console → Members &amp; Alerts</strong>.
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Member Email or Username
                </label>
                <input
                  type="text"
                  required
                  value={forgotIdentifier}
                  onChange={(e) => setForgotIdentifier(e.target.value)}
                  placeholder="you@dealership.com or Scot99"
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
              </div>

              {formAntiBotEnabled && (
                <AntiBotCheck
                  label="Reset Request Anti-Bot Check"
                  compact
                  resetSignal={forgotBotResetKey}
                  onProofChange={setForgotBotProof}
                />
              )}

              <button
                type="submit"
                disabled={forgotBusy || (formAntiBotEnabled && !forgotBotProof)}
                className="w-full py-2.5 px-4 text-sm font-medium cursor-pointer disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                {forgotBusy ? 'Sending Reset Link...' : 'Send Password Reset Link'}
              </button>
            </form>
          )}

          {loginMode === 'reset' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  setLoginMode('login');
                  onClearResetToken?.();
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium hover:underline cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Member Login</span>
              </button>

              <div className="space-y-1">
                <h2 className="font-display text-xl" style={{ color: 'var(--text-primary)' }}>
                  Choose a New Password
                </h2>
                {resetTokenMeta.valid && (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Resetting password for <strong>@{resetTokenMeta.username}</strong> ({resetTokenMeta.maskedEmail}).
                  </p>
                )}
              </div>

              {resetTokenMeta.checking ? (
                <div
                  className="border px-4 py-3 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-muted)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  Verifying your password reset link...
                </div>
              ) : resetSuccessMsg ? (
                <div className="space-y-3">
                  <div
                    className="flex items-start gap-2 border px-4 py-3 text-xs font-medium"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: '#15803d',
                      color: '#15803d',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{resetSuccessMsg}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLoginMode('login')}
                    className="w-full py-2.5 px-4 text-sm font-medium cursor-pointer"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    Continue to Member Login
                  </button>
                </div>
              ) : !resetTokenMeta.valid ? (
                <div className="space-y-3">
                  <div
                    className="border px-4 py-3 text-xs font-medium"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: '#dc2626',
                      color: '#dc2626',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    {resetTokenMeta.error || 'This password reset link is invalid or has expired.'}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClearResetToken?.();
                      setLoginMode('forgot');
                    }}
                    className="w-full py-2.5 px-4 text-sm font-medium cursor-pointer"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    Request a New Reset Link
                  </button>
                </div>
              ) : (
                <form onSubmit={handleCompletePasswordReset} className="space-y-4">
                  {resetError && (
                    <div
                      className="border px-4 py-3 text-xs font-medium"
                      style={{
                        backgroundColor: 'var(--bg-surface-alt)',
                        borderColor: '#dc2626',
                        color: '#dc2626',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      {resetError}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                      New Password (min. 8 characters)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newResetPassword}
                      onChange={(e) => setNewResetPassword(e.target.value)}
                      placeholder="Enter new password"
                      className="w-full border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmResetPassword}
                      onChange={(e) => setConfirmResetPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={resetBusy}
                    className="w-full py-2.5 px-4 text-sm font-medium cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    {resetBusy ? 'Updating Password...' : 'Save New Password'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ADMIN ACCESS (Username + Password + TOTP 2FA) */}
      {tab === 'admin' && (
        <div
          className="mx-auto max-w-[480px] border p-6 space-y-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          <div className="flex items-start gap-2.5">
            <KeyRound className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--accent)' }} />
            <div className="space-y-1">
              <h2 className="font-display text-xl" style={{ color: 'var(--text-primary)' }}>
                Admin Access
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Restricted to the site owner. Unlocks Change Log, Fee Rates, Admin Theme Studio, Car Blog Manager, and Authenticator 2FA.
              </p>
            </div>
          </div>

          {adminError && (
            <div
              className="border px-4 py-3 text-xs font-medium"
              style={{
                backgroundColor: 'var(--bg-surface-alt)',
                borderColor: '#dc2626',
                color: '#dc2626',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              {adminError}
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="space-y-3">
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Admin Username
              </label>
              <input
                type="text"
                required
                value={adminUsername}
                onChange={(e) => setAdminUsername(e.target.value)}
                placeholder="Enter admin username"
                disabled={adminMfaPrompt}
                className="w-full border px-3 py-2 text-sm disabled:opacity-70"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Admin Password
              </label>
              <input
                type="password"
                required
                value={adminPasscode}
                onChange={(e) => setAdminPasscode(e.target.value)}
                placeholder="Enter admin password"
                disabled={adminMfaPrompt}
                className="w-full border px-3 py-2 text-sm disabled:opacity-70"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              />
            </div>

            {(adminMfaPrompt || adminMfaActive) && (
              <div
                className="border p-3 space-y-2"
                style={{
                  backgroundColor: 'var(--bg-surface-alt)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                <label className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  <Smartphone className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Authenticator App 6-Digit Code {adminMfaPrompt ? '(Required)' : '(If Enabled)'}</span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required={adminMfaPrompt}
                  value={adminTotpCode}
                  onChange={(e) => setAdminTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full border px-3 py-2 font-mono text-base tracking-[0.35em] text-center"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
              </div>
            )}

            <button
              type="submit"
              disabled={adminBusy}
              className="w-full py-2.5 px-4 text-sm font-medium cursor-pointer disabled:opacity-60"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              {adminBusy
                ? 'Verifying...'
                : !adminConfigured
                  ? 'Claim First-Run Admin Password & Enter'
                  : adminMfaPrompt
                    ? 'Verify Authenticator Code & Enter'
                    : 'Sign In as Admin'}
            </button>

            {adminMfaPrompt && (
              <button
                type="button"
                onClick={() => {
                  setAdminMfaPrompt(false);
                  setAdminTotpCode('');
                  setAdminError('');
                }}
                className="w-full text-xs underline cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                Use different credentials
              </button>
            )}
          </form>
        </div>
      )}

      {session?.role === 'member' && (
        <PaymentPortalModal
          isOpen={payPlanModalOpen}
          onClose={() => setPayPlanModalOpen(false)}
          purpose={`tier_${session.member.tier}` as PaymentPurpose}
          title={`${session.member.tierName} — Monthly Subscription`}
          subtitle="PayPal Recurring Monthly Billing"
          estimatedAmountUsd={session.member.priceUsd}
          token={session.token}
          defaultName={session.member.fullName}
          defaultEmail={session.member.email}
          buyerCurrency={buyerCurrency}
          exchangeRates={exchangeRates}
          onPaymentConfirmed={(updatedMember) => {
            if (updatedMember && onUpdateMember) {
              onUpdateMember(updatedMember);
            }
          }}
        />
      )}
    </div>
  );
};
