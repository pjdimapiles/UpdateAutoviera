import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Compass,
  ExternalLink,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { VIEWER_LOCATION_PRESETS } from '../data/initialData';
import { CurrencyCode, Dealer, VehicleListing } from '../types/marketplace';
import { CurrencyConverterButton } from './CurrencyConverterButton';
import { VehicleCard } from './VehicleCard';

interface DealersDirectoryProps {
  dealers: Dealer[];
  vehicles: VehicleListing[];
  selectedDealerId: string | null;
  autoLocateSignal?: number;
  buyerCurrency: CurrencyCode;
  exchangeRates: Record<CurrencyCode, number>;
  isLiveRate: boolean;
  onChangeCurrency: (next: CurrencyCode) => void;
  onSelectDealer: (dealerId: string | null) => void;
  onSelectVehicle: (vehicle: VehicleListing) => void;
}

interface ViewerCoords {
  lat: number;
  lng: number;
  label: string;
  source: 'gps' | 'preset';
}

function getDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function formatDistance(distanceKm: number, unit: 'km' | 'mi'): string {
  const value = unit === 'mi' ? distanceKm * 0.621371 : distanceKm;
  if (value < 10) return `${value.toFixed(1)} ${unit}`;
  return `${Math.round(value).toLocaleString()} ${unit}`;
}

export const DealersDirectory: React.FC<DealersDirectoryProps> = ({
  dealers,
  vehicles,
  selectedDealerId,
  autoLocateSignal = 0,
  buyerCurrency,
  exchangeRates,
  isLiveRate,
  onChangeCurrency,
  onSelectDealer,
  onSelectVehicle,
}) => {
  const [viewerCoords, setViewerCoords] = useState<ViewerCoords | null>(null);
  const [distanceUnit, setDistanceUnit] = useState<'km' | 'mi'>('km');
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState('');
  const [selectedPreset, setSelectedPreset] = useState('');

  const handleUseMyLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationNotice(
        'Browser geolocation is unavailable here. Pick your city from the Reference Hub dropdown below to find the nearest dealership.'
      );
      return;
    }

    setLocating(true);
    setLocationNotice('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setViewerCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: `Your Current Location (${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)})`,
          source: 'gps',
        });
        setSelectedPreset('');
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        const reason =
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was declined or blocked in this preview.'
            : 'Unable to lock your GPS coordinates automatically.';
        setLocationNotice(
          `${reason} Select a city in the Reference Hub dropdown below to calculate the nearest dealership.`
        );
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 120_000 }
    );
  }, []);

  useEffect(() => {
    if (autoLocateSignal > 0 && !selectedDealerId) {
      handleUseMyLocation();
    }
  }, [autoLocateSignal, selectedDealerId, handleUseMyLocation]);

  const handleSelectPreset = (label: string) => {
    setSelectedPreset(label);
    setLocationNotice('');
    const preset = VIEWER_LOCATION_PRESETS.find((p) => p.label === label);
    if (!preset) {
      setViewerCoords(null);
      return;
    }
    setViewerCoords({
      lat: preset.lat,
      lng: preset.lng,
      label: preset.label,
      source: 'preset',
    });
  };

  const rankedDealers = useMemo(() => {
    const withDistance = dealers.map((dealer) => ({
      dealer,
      distanceKm: viewerCoords
        ? getDistanceKm(viewerCoords.lat, viewerCoords.lng, dealer.lat, dealer.lng)
        : null,
    }));

    if (viewerCoords) {
      withDistance.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
    }
    return withDistance;
  }, [dealers, viewerCoords]);

  const closestEntry = viewerCoords && rankedDealers.length > 0 ? rankedDealers[0] : null;

  const activeDealer = selectedDealerId
    ? dealers.find((d) => d.id === selectedDealerId) || null
    : null;

  if (activeDealer) {
    const dealerInventory = vehicles.filter((v) => v.dealerId === activeDealer.id);
    const activeDistanceKm = viewerCoords
      ? getDistanceKm(viewerCoords.lat, viewerCoords.lng, activeDealer.lat, activeDealer.lng)
      : null;

    return (
      <div className="space-y-8 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onSelectDealer(null)}
            className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer hover:underline"
            style={{ color: 'var(--accent)' }}
          >
            <ArrowLeft className="h-4 w-4" />
            <span>All Global Dealerships</span>
          </button>

          <CurrencyConverterButton
            currency={buyerCurrency}
            exchangeRates={exchangeRates}
            isLiveRate={isLiveRate}
            onChangeCurrency={onChangeCurrency}
          />
        </div>

        {/* Dealer Storefront Banner */}
        <section
          className="border p-6 sm:p-8 space-y-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div
                className="flex flex-wrap items-center gap-2 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                <span>{activeDealer.tier}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {activeDealer.city}, {activeDealer.country}
                </span>
                {activeDistanceKm !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold tabular-nums" style={{ color: 'var(--accent)' }}>
                      {formatDistance(activeDistanceKm, distanceUnit)} away
                    </span>
                  </>
                )}
                {activeDealer.verified && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span
                      className="inline-flex items-center gap-1 font-medium"
                      style={{ color: 'var(--accent)' }}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Verified Showroom
                    </span>
                  </>
                )}
              </div>

              <h1 className="font-display text-2xl sm:text-3xl" style={{ color: 'var(--text-primary)' }}>
                {activeDealer.name}
              </h1>
            </div>

            <div className="flex flex-col items-start sm:items-end gap-2">
              <div className="inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums">
                <Star className="h-4 w-4 fill-current" style={{ color: 'var(--accent)' }} />
                <span>{activeDealer.rating.toFixed(1)}</span>
                <span className="font-normal text-xs" style={{ color: 'var(--text-muted)' }}>
                  ({activeDealer.reviewCount} reviews)
                </span>
              </div>
              <p className="flex items-center gap-1.5 text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                <Phone className="h-3.5 w-3.5" />
                <span>{activeDealer.phone}</span>
              </p>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${activeDealer.lat},${activeDealer.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium hover:opacity-85"
                style={{
                  backgroundColor: 'var(--bg-surface-alt)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                <Navigation className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                <span>Get Directions in Google Maps</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>

          <p className="max-w-3xl text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {activeDealer.description}
          </p>
        </section>

        {/* Dealer Inventory */}
        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-display text-xl" style={{ color: 'var(--text-primary)' }}>
              Active Showroom Inventory ({dealerInventory.length})
            </h2>
          </div>

          {dealerInventory.length === 0 ? (
            <div
              className="border p-10 text-center text-sm"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-muted)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              No vehicles currently listed for this dealership.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {dealerInventory.map((vehicle) => (
                <VehicleCard
                  key={vehicle.id}
                  vehicle={vehicle}
                  buyerCurrency={buyerCurrency}
                  exchangeRates={exchangeRates}
                  onSelectVehicle={onSelectVehicle}
                  onSelectDealer={(id) => onSelectDealer(id)}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-8 py-4">
      <div className="border-b pb-6 space-y-1" style={{ borderColor: 'var(--border-color)' }}>
        <h1 className="font-display text-2xl sm:text-3xl" style={{ color: 'var(--text-primary)' }}>
          Global Partner Dealerships & Nearest Locator
        </h1>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Find the closest verified showroom to your location or browse automotive dealerships across North America, Asia, and Europe.
        </p>
      </div>

      {/* Nearest Dealership Finder Bar */}
      <section
        className="border p-5 space-y-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-color)',
          borderRadius: 'var(--radius-card)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              <h2 className="font-display text-base sm:text-lg" style={{ color: 'var(--text-primary)' }}>
                Find Nearest Dealership Based on Your Location
              </h2>
            </div>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Detect your current coordinates or choose a global hub to rank showrooms by distance and open turn-by-turn directions.
            </p>
          </div>

          <div
            className="inline-flex items-center border p-0.5 text-xs"
            style={{
              backgroundColor: 'var(--bg-surface-alt)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            {(['km', 'mi'] as const).map((unit) => (
              <button
                key={unit}
                type="button"
                onClick={() => setDistanceUnit(unit)}
                className="px-2.5 py-1 font-medium cursor-pointer uppercase"
                style={{
                  backgroundColor: distanceUnit === unit ? 'var(--bg-surface)' : 'transparent',
                  color: distanceUnit === unit ? 'var(--text-primary)' : 'var(--text-muted)',
                  borderRadius: 'calc(var(--radius-btn) - 2px)',
                }}
              >
                {unit}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={locating}
            onClick={handleUseMyLocation}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium cursor-pointer disabled:opacity-60"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            <LocateFixed className={`h-4 w-4 ${locating ? 'animate-spin' : ''}`} />
            <span>{locating ? 'Detecting Location...' : 'Detect My Location'}</span>
          </button>

          <div className="flex-1 min-w-[220px] max-w-xs">
            <select
              aria-label="Choose your city or reference hub"
              value={selectedPreset}
              onChange={(e) => handleSelectPreset(e.target.value)}
              className="w-full border px-3 py-2.5 text-xs sm:text-sm"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              <option value="">Or choose a city / reference hub...</option>
              {VIEWER_LOCATION_PRESETS.map((preset) => (
                <option key={preset.label} value={preset.label}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>

          {viewerCoords && (
            <button
              type="button"
              onClick={() => {
                setViewerCoords(null);
                setSelectedPreset('');
                setLocationNotice('');
              }}
              className="text-xs underline cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              Clear Location
            </button>
          )}
        </div>

        {locationNotice && (
          <p className="text-xs font-medium text-amber-700">{locationNotice}</p>
        )}

        {closestEntry && viewerCoords && (
          <div
            className="flex flex-wrap items-center justify-between gap-4 border p-4"
            style={{
              backgroundColor: 'var(--bg-surface-alt)',
              borderColor: 'var(--accent)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                <MapPin className="h-3.5 w-3.5" />
                <span>
                  Nearest Dealership to {viewerCoords.label}
                </span>
              </div>
              <h3 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                {closestEntry.dealer.name} —{' '}
                <span className="tabular-nums" style={{ color: 'var(--accent)' }}>
                  {formatDistance(closestEntry.distanceKm!, distanceUnit)} away
                </span>
              </h3>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {closestEntry.dealer.city}, {closestEntry.dealer.country} · {closestEntry.dealer.phone}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`https://www.google.com/maps/dir/?api=1&origin=${viewerCoords.lat},${viewerCoords.lng}&destination=${closestEntry.dealer.lat},${closestEntry.dealer.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                <Navigation className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                <span>Directions</span>
                <ExternalLink className="h-3 w-3" />
              </a>
              <button
                type="button"
                onClick={() => onSelectDealer(closestEntry.dealer.id)}
                className="px-4 py-2 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                Open Nearest Showroom
              </button>
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {rankedDealers.map(({ dealer, distanceKm }, index) => {
          const count = vehicles.filter((v) => v.dealerId === dealer.id).length;
          const isNearest = Boolean(viewerCoords && index === 0);
          return (
            <article
              key={dealer.id}
              className="flex flex-col justify-between border p-6 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: isNearest ? 'var(--accent)' : 'var(--border-color)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <div className="space-y-3">
                <div
                  className="flex flex-wrap items-center gap-2 text-xs"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>{dealer.tier}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {dealer.city}, {dealer.country}
                  </span>
                  {dealer.verified && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-medium" style={{ color: 'var(--accent)' }}>
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Verified
                      </span>
                    </>
                  )}
                  {distanceKm !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className="inline-flex items-center gap-1 font-semibold tabular-nums"
                        style={{ color: isNearest ? 'var(--accent)' : 'var(--text-primary)' }}
                      >
                        <MapPin className="h-3 w-3" />
                        {formatDistance(distanceKm, distanceUnit)} away
                        {isNearest ? ' (Closest)' : ''}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="font-display text-xl" style={{ color: 'var(--text-primary)' }}>
                    {dealer.name}
                  </h2>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums shrink-0">
                    <Star className="h-3.5 w-3.5 fill-current" style={{ color: 'var(--accent)' }} />
                    {dealer.rating.toFixed(1)}
                  </span>
                </div>

                <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {dealer.description}
                </p>
              </div>

              <div
                className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <span className="text-xs font-medium tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {count} {count === 1 ? 'vehicle' : 'vehicles'} in stock
                </span>
                <div className="flex items-center gap-2">
                  <a
                    href={
                      viewerCoords
                        ? `https://www.google.com/maps/dir/?api=1&origin=${viewerCoords.lat},${viewerCoords.lng}&destination=${dealer.lat},${dealer.lng}`
                        : `https://www.google.com/maps/dir/?api=1&destination=${dealer.lat},${dealer.lng}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 border px-3 py-2 text-xs font-medium"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <Navigation className="h-3 w-3" />
                    <span>Map</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => onSelectDealer(dealer.id)}
                    className="px-4 py-2 text-xs font-medium cursor-pointer"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    Open Showroom
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
