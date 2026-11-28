import { PaymentGatewayConfig } from '../types/marketplace';

export function sanitizeHttpUrl(raw: string | undefined | null): string {
  const val = (raw || '').trim();
  if (!val) return '';
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function extractPayPalMeHandle(raw: string | undefined | null): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  const noPrefix = clean
    .replace(/^https?:\/\/(www\.)?paypal\.me\//i, '')
    .replace(/^@+/, '')
    .split(/[/?#]/)[0];
  return noPrefix.replace(/[^a-zA-Z0-9._-]/g, '');
}

export function buildPayPalCheckoutUrl(
  config: PaymentGatewayConfig,
  amountUsd: number,
  purposeLabel: string,
  referenceCode: string
): string {
  const safeAmount = Math.max(1, Number(amountUsd) || 1).toFixed(2);
  const handle = extractPayPalMeHandle(config.paypalMeHandle);
  if (handle) {
    return `https://www.paypal.com/paypalme/${encodeURIComponent(handle)}/${safeAmount}USD`;
  }
  const email = (config.paypalEmail || '').trim();
  const base =
    config.paypalMode === 'live'
      ? 'https://www.paypal.com/cgi-bin/webscr'
      : 'https://www.sandbox.paypal.com/cgi-bin/webscr';
  if (email) {
    return `${base}?cmd=_xclick&business=${encodeURIComponent(
      email
    )}&amount=${safeAmount}&currency_code=USD&item_name=${encodeURIComponent(
      `${purposeLabel} (${referenceCode})`
    )}&custom=${encodeURIComponent(referenceCode)}`;
  }
  return 'https://www.paypal.com/myaccount/transfer/homepage/pay';
}

export function buildPayPalRecurringUrl(
  config: PaymentGatewayConfig,
  amountUsd: number,
  tierName: string,
  referenceCode: string
): string {
  const safeAmount = Math.max(1, Number(amountUsd) || 1).toFixed(2);
  const email = (config.paypalEmail || '').trim();
  const base =
    config.paypalMode === 'live'
      ? 'https://www.paypal.com/cgi-bin/webscr'
      : 'https://www.sandbox.paypal.com/cgi-bin/webscr';
  if (email) {
    return `${base}?cmd=_xclick-subscriptions&business=${encodeURIComponent(
      email
    )}&item_name=${encodeURIComponent(
      `${tierName} Monthly Membership (${referenceCode})`
    )}&currency_code=USD&a3=${safeAmount}&p3=1&t3=M&src=1&sra=1&custom=${encodeURIComponent(
      referenceCode
    )}`;
  }
  return buildPayPalCheckoutUrl(config, amountUsd, `${tierName} Monthly`, referenceCode);
}
