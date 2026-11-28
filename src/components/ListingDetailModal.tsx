import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Images,
  MapPin,
  Phone,
  Scale,
  Send,
  ShieldCheck,
  User,
  Video,
  X,
} from 'lucide-react';
import { formatConvertedPrice } from '../data/initialData';
import { CurrencyCode, VehicleListing } from '../types/marketplace';
import { findSimilarVehicles, getEffectivePriceUsd } from '../utils/compareVehicles';
import { AutoCarousel } from './AutoCarousel';
import { CurrencyConverterButton } from './CurrencyConverterButton';
import { Walkaround360Player } from './Walkaround360Player';

interface ListingDetailModalProps {
  vehicle: VehicleListing;
  allVehicles?: VehicleListing[];
  carouselIntervalMs: number;
  buyerCurrency: CurrencyCode;
  exchangeRates: Record<CurrencyCode, number>;
  isLiveRate: boolean;
  isCompared?: boolean;
  onChangeCurrency: (next: CurrencyCode) => void;
  onClose: () => void;
  onOpenDealerStorefront: (dealerId: string) => void;
  onOpenSmartCompare?: (vehicle: VehicleListing) => void;
  onCompareVehicles?: (vehiclesToCompare: VehicleListing[]) => void;
  onSelectVehicle?: (vehicle: VehicleListing) => void;
}

export const ListingDetailModal: React.FC<ListingDetailModalProps> = ({
  vehicle,
  allVehicles = [],
  carouselIntervalMs,
  buyerCurrency,
  exchangeRates,
  isLiveRate,
  isCompared = false,
  onChangeCurrency,
  onClose,
  onOpenDealerStorefront,
  onOpenSmartCompare,
  onCompareVehicles,
  onSelectVehicle,
}) => {
  const [mediaMode, setMediaMode] = useState<'carousel' | 'video360'>('carousel');
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerMessage, setBuyerMessage] = useState(
    `Hello, I am interested in the ${vehicle.title}. Is it still available for inspection?`
  );
  const [inquirySent, setInquirySent] = useState(false);
  const [inquiryBusy, setInquiryBusy] = useState(false);
  const [inquiryError, setInquiryError] = useState('');

  useEffect(() => {
    setBuyerMessage(
      `Hello, I am interested in the ${vehicle.title}. Is it still available for inspection?`
    );
    setInquirySent(false);
    setInquiryError('');
    setMediaMode('carousel');

    fetch(`/api/vehicles/${encodeURIComponent(vehicle.id)}/view`, {
      method: 'POST',
    }).catch(() => {
      // ignore view count errors
    });
  }, [vehicle.id, vehicle.title]);

  const hasDiscount =
    typeof vehicle.discountPrice === 'number' &&
    vehicle.discountPrice > 0 &&
    vehicle.price > 0 &&
    vehicle.discountPrice < vehicle.price;

  const savingsPct = hasDiscount
    ? Math.max(1, Math.round(((vehicle.price - vehicle.discountPrice!) / vehicle.price) * 100))
    : 0;

  const activePrice = hasDiscount ? vehicle.discountPrice! : vehicle.price;

  const autoSuggestions = useMemo(() => {
    return findSimilarVehicles([vehicle], allVehicles, [vehicle.id], 3);
  }, [vehicle, allVehicles]);

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyerName.trim() || !buyerEmail.trim()) return;
    setInquiryBusy(true);
    setInquiryError('');
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: buyerName.trim(),
          customerEmail: buyerEmail.includes('@') ? buyerEmail.trim() : `${buyerEmail.trim().replace(/\s+/g, '')}@inquiry.local`,
          customerPhone: buyerEmail.includes('@') ? '' : buyerEmail.trim(),
          preferredVehicle: vehicle.title,
          vehicleId: vehicle.id,
          budgetUsd: activePrice || undefined,
          country: vehicle.country,
          notes: buyerMessage.trim(),
          source: 'lead-form',
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setInquiryError(data.error || 'Could not send inquiry. Please verify your contact info.');
        return;
      }
      setInquirySent(true);
    } catch {
      setInquirySent(true);
    } finally {
      setInquiryBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/65 p-3 sm:p-6 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={vehicle.title}
        className="relative my-4 w-full max-w-[1160px] overflow-hidden border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-color)',
          borderRadius: 'var(--radius-card)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div
          className="flex items-center justify-between gap-4 border-b px-5 py-4 sm:px-7"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="min-w-0">
            <div
              className="flex flex-wrap items-center gap-2 text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              {vehicle.stockNumber && (
                <>
                  <span className="font-mono">Stock #{vehicle.stockNumber}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>{vehicle.condition}</span>
              <span aria-hidden="true">·</span>
              <span>{vehicle.bodyType}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {vehicle.city}, {vehicle.country}
              </span>
            </div>
            <h2
              className="font-display truncate text-xl sm:text-2xl mt-0.5"
              style={{ color: 'var(--text-primary)' }}
            >
              {vehicle.title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenSmartCompare && (
              <button
                type="button"
                onClick={() => onOpenSmartCompare(vehicle)}
                className="inline-flex items-center gap-1.5 border px-3 py-2 text-xs font-medium cursor-pointer hover:opacity-85 whitespace-nowrap"
                style={{
                  backgroundColor: isCompared ? 'var(--accent)' : 'var(--bg-surface-alt)',
                  borderColor: 'var(--border-color)',
                  color: isCompared ? 'var(--accent-fg)' : 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                <Scale className="h-3.5 w-3.5" />
                <span>Compare Similar Cars</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close vehicle details"
              className="flex h-10 w-10 shrink-0 items-center justify-center border cursor-pointer transition-colors hover:opacity-80"
              style={{
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Main 2-Column Content */}
        <div className="grid grid-cols-1 gap-8 p-5 sm:p-7 lg:grid-cols-12">
          {/* Left Column: Media (Auto-Carousel + 360° Video) & Description */}
          <div className="space-y-8 lg:col-span-7">
            {/* Segmented Media Switcher */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  className="inline-flex items-center gap-1 p-1 border"
                  style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setMediaMode('carousel')}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: mediaMode === 'carousel' ? 'var(--bg-surface)' : 'transparent',
                      color: mediaMode === 'carousel' ? 'var(--text-primary)' : 'var(--text-muted)',
                      borderRadius: 'calc(var(--radius-btn) - 2px)',
                    }}
                  >
                    <Images className="h-4 w-4" />
                    <span>Photos Auto-Carousel ({vehicle.images.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMediaMode('video360')}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: mediaMode === 'video360' ? 'var(--bg-surface)' : 'transparent',
                      color: mediaMode === 'video360' ? 'var(--text-primary)' : 'var(--text-muted)',
                      borderRadius: 'calc(var(--radius-btn) - 2px)',
                    }}
                  >
                    <Video className="h-4 w-4" />
                    <span>360° Walkaround Video</span>
                  </button>
                </div>
              </div>

              {mediaMode === 'carousel' ? (
                <AutoCarousel
                  images={vehicle.images}
                  title={vehicle.title}
                  intervalMs={carouselIntervalMs}
                />
              ) : (
                <Walkaround360Player
                  videoUrl={vehicle.video360Url}
                  label={vehicle.video360Label}
                  fallbackImages={vehicle.images}
                  vehicleTitle={vehicle.title}
                />
              )}
            </div>

            {/* Main Seller Description */}
            <section
              className="border-t pt-6 space-y-3"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <h3 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                Vehicle Description
              </h3>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                {vehicle.description}
              </p>

              {vehicle.highlights.length > 0 && (
                <ul className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-2">
                  {vehicle.highlights.map((item, index) => (
                    <li
                      key={`${item}-${index}`}
                      className="flex items-start gap-2 text-sm"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Check
                        className="mt-0.5 h-4 w-4 shrink-0"
                        style={{ color: 'var(--accent)' }}
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Technical Specifications Table */}
            <section
              className="border-t pt-6 space-y-4"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <h3 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                Specifications
              </h3>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 text-sm">
                {vehicle.stockNumber && (
                  <div>
                    <dt className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Stock Number
                    </dt>
                    <dd className="mt-0.5 font-mono font-medium" style={{ color: 'var(--text-primary)' }}>
                      {vehicle.stockNumber}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Year & Make
                  </dt>
                  <dd className="mt-0.5 font-medium tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {vehicle.year} {vehicle.make}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Model & Trim
                  </dt>
                  <dd className="mt-0.5 font-medium" style={{ color: 'var(--text-primary)' }}>
                    {vehicle.model}{vehicle.trim ? ` · ${vehicle.trim}` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Mileage
                  </dt>
                  <dd className="mt-0.5 font-medium tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {vehicle.mileage.toLocaleString()} {vehicle.mileageUnit}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Transmission
                  </dt>
                  <dd className="mt-0.5 font-medium" style={{ color: 'var(--text-primary)' }}>
                    {vehicle.transmission}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Fuel Type
                  </dt>
                  <dd className="mt-0.5 font-medium" style={{ color: 'var(--text-primary)' }}>
                    {vehicle.fuelType}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Drivetrain
                  </dt>
                  <dd className="mt-0.5 font-medium" style={{ color: 'var(--text-primary)' }}>
                    {vehicle.drivetrain}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Exterior Color
                  </dt>
                  <dd className="mt-0.5 font-medium" style={{ color: 'var(--text-primary)' }}>
                    {vehicle.exteriorColor}
                  </dd>
                </div>
                {vehicle.runningCondition && (
                  <div>
                    <dt className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Running Condition
                    </dt>
                    <dd className="mt-0.5 font-medium" style={{ color: 'var(--text-primary)' }}>
                      {vehicle.runningCondition}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Market Location
                  </dt>
                  <dd className="mt-0.5 font-medium" style={{ color: 'var(--text-primary)' }}>
                    {vehicle.city}, {vehicle.country}
                  </dd>
                </div>
              </dl>
            </section>
          </div>

          {/* Right Column: Contiguous Purchase, Seller & Inquiry Module */}
          <aside className="space-y-6 lg:col-span-5">
            {/* Price & Seller Summary */}
            <div
              className="border p-5 space-y-4"
              style={{
                backgroundColor: 'var(--bg-surface-alt)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {buyerCurrency === 'USD'
                          ? 'Listed Price (USD)'
                          : `Converted Price (${buyerCurrency})`}
                      </span>
                      {hasDiscount && (
                        <span
                          className="px-2 py-0.5 text-[11px] font-semibold tabular-nums"
                          style={{
                            backgroundColor: '#15803d',
                            color: '#ffffff',
                            borderRadius: 'var(--radius-btn)',
                          }}
                        >
                          Save {savingsPct}%
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-baseline gap-2.5 mt-0.5">
                      <p
                        className="font-display tabular-nums text-3xl"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {activePrice > 0
                          ? formatConvertedPrice(activePrice, buyerCurrency, exchangeRates)
                          : 'Price Upon Request'}
                      </p>
                      {hasDiscount && (
                        <span
                          className="text-sm line-through tabular-nums"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {formatConvertedPrice(vehicle.price, buyerCurrency, exchangeRates)}
                        </span>
                      )}
                    </div>

                    {buyerCurrency !== 'USD' && activePrice > 0 && (
                      <p className="mt-0.5 text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        Base USD: {formatConvertedPrice(activePrice, 'USD', exchangeRates)}
                      </p>
                    )}
                  </div>

                  <CurrencyConverterButton
                    currency={buyerCurrency}
                    exchangeRates={exchangeRates}
                    isLiveRate={isLiveRate}
                    onChangeCurrency={onChangeCurrency}
                  />
                </div>
              </div>

              <div
                className="border-t pt-4 space-y-2.5"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    {vehicle.sellerLogo ? (
                      <img
                        src={vehicle.sellerLogo}
                        alt={`${vehicle.sellerName} logo`}
                        className="h-9 w-9 shrink-0 rounded object-cover border"
                        style={{ borderColor: 'var(--border-color)' }}
                      />
                    ) : vehicle.sellerType === 'Dealership' ? (
                      <Building2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                    ) : (
                      <User className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                    )}
                    <div>
                      <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {vehicle.sellerName}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {vehicle.sellerType} · {vehicle.city}, {vehicle.country}
                      </p>
                    </div>
                  </div>
                  {vehicle.sellerType === 'Dealership' && (
                    <span
                      className="inline-flex items-center gap-1 text-xs font-medium"
                      style={{ color: 'var(--accent)' }}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Verified
                    </span>
                  )}
                </div>

                <div
                  className="flex items-center gap-2 text-xs tabular-nums"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>{vehicle.sellerContact}</span>
                </div>

                {vehicle.dealerId && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenDealerStorefront(vehicle.dealerId!);
                    }}
                    className="w-full border py-2 px-3 text-xs font-medium cursor-pointer transition-colors hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    Visit Dealer Showroom & All Inventory
                  </button>
                )}
              </div>
            </div>

            {/* Direct Seller Inquiry Form */}
            <div
              className="border p-5 space-y-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <h4 className="font-display text-base" style={{ color: 'var(--text-primary)' }}>
                Contact Seller
              </h4>

              {inquirySent ? (
                <div
                  className="border p-4 space-y-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Inquiry Sent to {vehicle.sellerName}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Your contact details and inspection request for the {vehicle.title} have been logged.
                  </p>
                  <button
                    type="button"
                    onClick={() => setInquirySent(false)}
                    className="text-xs font-medium underline cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    Send another message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleInquirySubmit} className="space-y-3">
                  <div>
                    <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                      Your Name
                    </label>
                    <input
                      type="text"
                      required
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="Full name"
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
                    <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                      Email or Phone / WhatsApp
                    </label>
                    <input
                      type="text"
                      required
                      value={buyerEmail}
                      onChange={(e) => setBuyerEmail(e.target.value)}
                      placeholder="you@example.com or +63 / +1..."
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
                    <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                      Message
                    </label>
                    <textarea
                      rows={3}
                      value={buyerMessage}
                      onChange={(e) => setBuyerMessage(e.target.value)}
                      className="w-full border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                  </div>
                  {inquiryError && (
                    <p className="text-xs text-red-600">{inquiryError}</p>
                  )}
                  <button
                    type="submit"
                    disabled={inquiryBusy}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium cursor-pointer transition-opacity hover:opacity-95 disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <Send className="h-4 w-4" />
                    <span>{inquiryBusy ? 'Sending Inquiry...' : 'Request Availability & Inspection'}</span>
                  </button>
                </form>
              )}
            </div>
          </aside>
        </div>

        {/* Automatic Same Make & Model / Similar Cars Comparison Strip */}
        {autoSuggestions.length > 0 && (
          <section
            className="border-t px-5 py-6 sm:px-7 space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface-alt)',
              borderColor: 'var(--border-color)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                  Similar {vehicle.make} {vehicle.model} &amp; Matching Vehicles
                </h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Automatically suggested from live classified inventory so you can compare specs and prices side by side in one click.
                </p>
              </div>

              {onCompareVehicles && (
                <button
                  type="button"
                  onClick={() =>
                    onCompareVehicles([
                      vehicle,
                      ...autoSuggestions.slice(0, 2).map((s) => s.vehicle),
                    ])
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <Scale className="h-3.5 w-3.5" />
                  <span>
                    Compare All {Math.min(3, 1 + autoSuggestions.length)} Side-by-Side
                  </span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {autoSuggestions.map((match) => {
                const sug = match.vehicle;
                const sugPrice = getEffectivePriceUsd(sug);
                const priceDiffUsd =
                  activePrice > 0 && sugPrice > 0 ? sugPrice - activePrice : 0;
                const isSameModel =
                  sug.make.toLowerCase() === vehicle.make.toLowerCase() &&
                  sug.model.toLowerCase() === vehicle.model.toLowerCase();

                return (
                  <div
                    key={sug.id}
                    className="flex flex-col justify-between border overflow-hidden"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-card)',
                    }}
                  >
                    <div>
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-black/5">
                        <img
                          src={sug.images[0]}
                          alt={sug.title}
                          className="h-full w-full object-cover"
                        />
                        <span
                          className="absolute left-2.5 top-2.5 px-2 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: isSameModel ? 'var(--accent)' : 'rgba(17,24,39,0.82)',
                            color: isSameModel ? 'var(--accent-fg)' : '#ffffff',
                            borderRadius: 'var(--radius-btn)',
                          }}
                        >
                          {match.reasons[0]}
                        </span>
                      </div>

                      <div className="p-3.5 space-y-1.5">
                        <p
                          className="font-display text-sm font-semibold truncate"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {sug.title}
                        </p>

                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span
                            className="font-display text-base font-semibold tabular-nums"
                            style={{ color: 'var(--accent)' }}
                          >
                            {sugPrice > 0
                              ? formatConvertedPrice(sugPrice, buyerCurrency, exchangeRates)
                              : 'Contact Seller'}
                          </span>
                          {priceDiffUsd !== 0 && (
                            <span
                              className="text-[11px] font-medium tabular-nums"
                              style={{
                                color: priceDiffUsd < 0 ? '#15803d' : 'var(--text-muted)',
                              }}
                            >
                              {priceDiffUsd < 0
                                ? `${formatConvertedPrice(Math.abs(priceDiffUsd), buyerCurrency, exchangeRates)} less`
                                : `+${formatConvertedPrice(priceDiffUsd, buyerCurrency, exchangeRates)}`}
                            </span>
                          )}
                        </div>

                        <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {sug.year} · {sug.mileage.toLocaleString()} {sug.mileageUnit} · {sug.city}, {sug.country}
                        </p>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-2 border-t p-3"
                      style={{ borderColor: 'var(--border-color)' }}
                    >
                      {onCompareVehicles && (
                        <button
                          type="button"
                          onClick={() => onCompareVehicles([vehicle, sug])}
                          className="flex-1 inline-flex items-center justify-center gap-1 border px-2.5 py-1.5 text-xs font-semibold cursor-pointer hover:opacity-85"
                          style={{
                            backgroundColor: 'var(--bg-surface-alt)',
                            borderColor: 'var(--accent)',
                            color: 'var(--accent)',
                            borderRadius: 'var(--radius-btn)',
                          }}
                        >
                          <Scale className="h-3 w-3" />
                          <span>Compare</span>
                        </button>
                      )}
                      {onSelectVehicle && (
                        <button
                          type="button"
                          onClick={() => onSelectVehicle(sug)}
                          className="flex-1 border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:opacity-85"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-color)',
                            color: 'var(--text-primary)',
                            borderRadius: 'var(--radius-btn)',
                          }}
                        >
                          View Car
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
