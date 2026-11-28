import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatConvertedPrice } from '../data/initialData';
import {
  CurrencyCode,
  MemberProfile,
  PaymentGatewayConfig,
  PaymentPurpose,
  PaymentTransaction,
} from '../types/marketplace';
import { sanitizeHttpUrl } from '../utils/paymentPortal';
import { triggerBrowserNotification } from '../utils/pushNotifications';

interface PaymentPortalModalProps {
  isOpen: boolean;
  onClose: () => void;
  purpose: PaymentPurpose;
  title: string;
  subtitle?: string;
  estimatedAmountUsd: number;
  vehicleId?: string;
  token?: string;
  defaultName?: string;
  defaultEmail?: string;
  buyerCurrency: CurrencyCode;
  exchangeRates: Record<CurrencyCode, number>;
  onPaymentConfirmed?: (updatedMember?: MemberProfile) => void;
}

export const PaymentPortalModal: React.FC<PaymentPortalModalProps> = ({
  isOpen,
  onClose,
  purpose,
  title,
  subtitle,
  estimatedAmountUsd,
  vehicleId,
  token,
  defaultName = '',
  defaultEmail = '',
  buyerCurrency,
  exchangeRates,
  onPaymentConfirmed,
}) => {
  const [config, setConfig] = useState<PaymentGatewayConfig | null>(null);
  const [payerName, setPayerName] = useState(defaultName);
  const [payerEmail, setPayerEmail] = useState(defaultEmail);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [payment, setPayment] = useState<PaymentTransaction | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [txNote, setTxNote] = useState('');
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmedDone, setConfirmedDone] = useState(false);

  const isRecurringSubscription =
    purpose === 'tier_small' || purpose === 'tier_medium' || purpose === 'tier_large';

  useEffect(() => {
    if (!isOpen) return;
    setPayerName(defaultName);
    setPayerEmail(defaultEmail);
    setPayment(null);
    setErrorMsg('');
    setTxNote('');
    setConfirmedDone(false);

    fetch('/api/payments/config')
      .then((r) => r.json())
      .then((d: { config?: PaymentGatewayConfig }) => {
        if (d.config) setConfig(d.config);
      })
      .catch(() => {
        // ignore config load fallback
      });
  }, [isOpen, defaultName, defaultEmail, purpose, vehicleId]);

  if (!isOpen) return null;

  const createPayPalCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const endpoint = isRecurringSubscription
        ? '/api/payments/create-subscription'
        : '/api/payments/create-checkout';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          purpose,
          payerName: payerName.trim(),
          payerEmail: payerEmail.trim(),
          vehicleId,
        }),
      });
      const data = (await res.json()) as {
        payment?: PaymentTransaction;
        config?: PaymentGatewayConfig;
        error?: string;
      };
      if (!res.ok || !data.payment) {
        setErrorMsg(data.error || 'Could not initialize PayPal checkout.');
        return;
      }
      setPayment(data.payment);
      if (data.config) setConfig(data.config);
    } catch {
      setErrorMsg('Network error starting PayPal session.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyRef = (code: string) => {
    try {
      void navigator.clipboard.writeText(code);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleConfirmPayPal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payment) return;
    setConfirmBusy(true);
    setErrorMsg('');
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/payments/capture-or-verify', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          paymentId: payment.id,
          referenceCode: payment.referenceCode,
          paypalOrderId: payment.paypalOrderId,
          paypalSubscriptionId: payment.paypalSubscriptionId,
          externalTxNote: txNote.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        payment?: PaymentTransaction;
        member?: MemberProfile;
        activated?: boolean;
        error?: string;
      };
      if (!res.ok || !data.payment) {
        setErrorMsg(data.error || 'Unable to verify PayPal payment.');
        return;
      }
      setPayment(data.payment);
      setConfirmedDone(true);

      if (data.activated) {
        void triggerBrowserNotification(
          'PayPal Subscription Activated',
          `${payment.purposeLabel} ($${payment.amountUsd}/mo) is now active.`
        );
      }
      if (onPaymentConfirmed) {
        onPaymentConfirmed(data.member);
      }
    } catch {
      setErrorMsg('Network error verifying PayPal payment.');
    } finally {
      setConfirmBusy(false);
    }
  };

  const displayAmountUsd = payment ? payment.amountUsd : estimatedAmountUsd;
  const safeCheckoutHref = payment ? sanitizeHttpUrl(payment.checkoutUrl) : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/65 p-3 sm:p-6 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`PayPal Billing: ${title}`}
        className="relative my-6 w-full max-w-[580px] overflow-hidden border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-color)',
          borderRadius: 'var(--radius-card)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between gap-4 border-b px-5 py-4"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--accent)' }}>
              <CreditCard className="h-3.5 w-3.5" />
              <span>
                {isRecurringSubscription
                  ? 'PayPal Recurring Monthly Billing'
                  : 'PayPal Secure Checkout'}
              </span>
            </div>
            <h2 className="font-display text-lg sm:text-xl truncate mt-0.5" style={{ color: 'var(--text-primary)' }}>
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                {subtitle}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close PayPal checkout"
            className="flex h-10 w-10 shrink-0 items-center justify-center border cursor-pointer hover:opacity-80"
            style={{
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Amount Summary Bar */}
          <div
            className="flex flex-wrap items-center justify-between gap-3 border p-4"
            style={{
              backgroundColor: 'var(--bg-surface-alt)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            <div>
              <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>
                {isRecurringSubscription ? 'Monthly Recurring Rate (USD)' : 'Total Due (USD)'}
              </span>
              <p className="font-display text-2xl tabular-nums" style={{ color: 'var(--text-primary)' }}>
                ${displayAmountUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                {isRecurringSubscription ? ' / mo' : ''}
              </p>
            </div>
            {buyerCurrency !== 'USD' && (
              <div className="text-right">
                <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>
                  Approx. in {buyerCurrency}
                </span>
                <span className="text-sm font-semibold tabular-nums" style={{ color: 'var(--accent)' }}>
                  {formatConvertedPrice(displayAmountUsd, buyerCurrency, exchangeRates)}
                  {isRecurringSubscription ? ' / mo' : ''}
                </span>
              </div>
            )}
          </div>

          {errorMsg && (
            <div
              className="border border-red-600 px-4 py-3 text-xs font-medium text-red-600"
              style={{ borderRadius: 'var(--radius-btn)' }}
            >
              {errorMsg}
            </div>
          )}

          {!payment ? (
            <form onSubmit={createPayPalCheckout} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                    Account Holder Name
                  </label>
                  <input
                    type="text"
                    required
                    value={payerName}
                    onChange={(e) => setPayerName(e.target.value)}
                    placeholder="Full name"
                    className="w-full border px-3 py-2.5 text-sm"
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
                    PayPal Billing &amp; Receipt Email
                  </label>
                  <input
                    type="email"
                    required
                    value={payerEmail}
                    onChange={(e) => setPayerEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full border px-3 py-2.5 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
              </div>

              <div
                className="border p-3.5 text-xs space-y-1.5"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                <p className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                  <RefreshCw className="h-3.5 w-3.5" style={{ color: '#0070ba' }} />
                  <span>
                    {isRecurringSubscription
                      ? 'Automated PayPal Monthly Subscription'
                      : 'PayPal Instant Checkout'}
                  </span>
                </p>
                <p style={{ color: 'var(--text-muted)' }}>
                  {config?.apiCredentialsConfigured
                    ? 'Connected via server-side PayPal REST API credentials. You can approve your recurring monthly billing directly through PayPal.'
                    : 'Routes via PayPal Checkout. Configure PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET on your server for automatic API capture & subscription webhooks.'}
                </p>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold cursor-pointer disabled:opacity-60 min-h-[44px]"
                style={{
                  backgroundColor: '#0070ba',
                  color: '#ffffff',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                <ShieldCheck className="h-4 w-4" />
                <span>
                  {busy
                    ? 'Preparing PayPal Session...'
                    : isRecurringSubscription
                      ? 'Continue to PayPal Monthly Subscription'
                      : 'Continue to PayPal Checkout'}
                </span>
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <div
                className="border p-4 space-y-3"
                style={{
                  backgroundColor: 'var(--bg-surface-alt)',
                  borderColor: '#0070ba',
                  borderRadius: 'var(--radius-card)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold"
                    style={{
                      backgroundColor: '#003087',
                      color: '#ffffff',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    {isRecurringSubscription ? 'PayPal Monthly Billing' : 'PayPal Checkout'}
                  </span>

                  <div className="flex items-center gap-1.5 text-xs">
                    <span style={{ color: 'var(--text-muted)' }}>Ref:</span>
                    <code
                      className="border px-2 py-0.5 font-mono font-semibold"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'calc(var(--radius-btn) - 2px)',
                      }}
                    >
                      {payment.referenceCode}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopyRef(payment.referenceCode)}
                      aria-label="Copy payment reference"
                      className="border p-1.5 cursor-pointer hover:opacity-80"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'calc(var(--radius-btn) - 2px)',
                      }}
                    >
                      {copiedRef ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1 text-xs" style={{ color: 'var(--text-primary)' }}>
                  <p>
                    <strong>PayPal Recipient:</strong>{' '}
                    {config?.paypalMeHandle || config?.paypalEmail || 'Configured PayPal Merchant'}
                  </p>
                  {payment.paypalSubscriptionId && (
                    <p className="font-mono" style={{ color: 'var(--text-muted)' }}>
                      Subscription ID: {payment.paypalSubscriptionId}
                    </p>
                  )}
                  {payment.paypalOrderId && (
                    <p className="font-mono" style={{ color: 'var(--text-muted)' }}>
                      Order ID: {payment.paypalOrderId}
                    </p>
                  )}
                </div>

                {safeCheckoutHref && (
                  <a
                    href={safeCheckoutHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold transition-opacity hover:opacity-90 min-h-[44px]"
                    style={{
                      backgroundColor: '#0070ba',
                      color: '#ffffff',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <span>
                      {isRecurringSubscription
                        ? `Authorize $${payment.amountUsd.toLocaleString()}/mo on PayPal`
                        : `Pay $${payment.amountUsd.toLocaleString()} via PayPal`}
                    </span>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                )}
              </div>

              {confirmedDone || payment.status === 'Awaiting Confirmation' || payment.status === 'Paid' ? (
                <div
                  className="border p-4 space-y-1 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    borderColor: '#15803d',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <p className="font-semibold flex items-center gap-1.5 text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {payment.status === 'Paid'
                        ? `PayPal Payment Confirmed & Activated · Ref ${payment.referenceCode}`
                        : `PayPal Reference Submitted (${payment.status}) · Ref ${payment.referenceCode}`}
                    </span>
                  </p>
                  <p style={{ color: 'var(--text-muted)' }}>
                    {payment.status === 'Paid'
                      ? 'Your recurring monthly membership is active and a confirmation email has been logged.'
                      : 'Your PayPal transaction reference has been recorded for confirmation.'}
                  </p>
                </div>
              ) : (
                <form
                  onSubmit={handleConfirmPayPal}
                  className="border-t pt-4 space-y-2.5"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  <label className="block text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                    Completed PayPal checkout? Verify &amp; confirm your PayPal Transaction or Subscription ID:
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={txNote}
                      onChange={(e) => setTxNote(e.target.value)}
                      placeholder="e.g., PayPal Tx ID or I-SUBSCRIPTIONID"
                      className="flex-1 min-w-[200px] border px-3 py-2 text-xs"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                    <button
                      type="submit"
                      disabled={confirmBusy}
                      className="border px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60 min-h-[40px]"
                      style={{
                        backgroundColor: 'var(--bg-surface-alt)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      {confirmBusy ? 'Verifying with PayPal...' : 'Verify & Confirm Payment'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
