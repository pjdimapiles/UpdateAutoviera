import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Check, ChevronDown, RefreshCw } from 'lucide-react';
import { BUYER_CURRENCIES, CURRENCY_META } from '../data/initialData';
import { CurrencyCode } from '../types/marketplace';

interface CurrencyConverterButtonProps {
  currency: CurrencyCode;
  exchangeRates: Record<CurrencyCode, number>;
  isLiveRate: boolean;
  isRefreshing?: boolean;
  onChangeCurrency: (next: CurrencyCode) => void;
  onRefreshRates?: () => void;
}

export const CurrencyConverterButton: React.FC<CurrencyConverterButtonProps> = ({
  currency,
  exchangeRates,
  isLiveRate,
  isRefreshing = false,
  onChangeCurrency,
  onRefreshRates,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const activeMeta = CURRENCY_META[currency];

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Change display currency"
        className="inline-flex items-center gap-2 border px-3.5 py-2 text-xs font-medium cursor-pointer whitespace-nowrap transition-colors hover:opacity-90"
        style={{
          backgroundColor: currency === 'USD' ? 'var(--bg-surface)' : 'var(--accent)',
          borderColor: currency === 'USD' ? 'var(--border-color)' : 'var(--accent)',
          color: currency === 'USD' ? 'var(--text-primary)' : 'var(--accent-fg)',
          borderRadius: 'var(--radius-btn)',
        }}
      >
        <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
        <span className="tabular-nums">
          Currency: {currency} ({activeMeta.symbol.trim()})
        </span>
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          className="absolute right-0 z-40 mt-2 w-72 border shadow-xl"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          <div
            className="flex items-center justify-between border-b px-3.5 py-2.5 text-xs"
            style={{ borderColor: 'var(--border-color)' }}
          >
            <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
              Convert Prices from USD ($)
            </span>
            {onRefreshRates && (
              <button
                type="button"
                onClick={onRefreshRates}
                className="inline-flex items-center gap-1 text-xs font-medium cursor-pointer hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>{isLiveRate ? 'Live FX' : 'Refresh'}</span>
              </button>
            )}
          </div>

          <div className="max-h-72 overflow-y-auto p-1.5">
            {BUYER_CURRENCIES.map((code) => {
              const meta = CURRENCY_META[code];
              const rate = exchangeRates[code] ?? 1;
              const selected = code === currency;

              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    onChangeCurrency(code);
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left text-xs cursor-pointer transition-colors"
                  style={{
                    backgroundColor: selected ? 'var(--bg-surface-alt)' : 'transparent',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-medium">
                      <span>{code}</span>
                      <span style={{ color: 'var(--text-muted)' }}>({meta.symbol.trim()})</span>
                      <span className="truncate font-normal" style={{ color: 'var(--text-muted)' }}>
                        · {meta.name}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="tabular-nums font-mono" style={{ color: 'var(--text-muted)' }}>
                      {code === 'USD' ? 'Base' : `${rate.toFixed(code === 'JPY' ? 1 : 2)}`}
                    </span>
                    {selected && <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
