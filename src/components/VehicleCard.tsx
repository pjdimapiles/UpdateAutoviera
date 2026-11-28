import React, { useState } from 'react';
import { CarFront, Check, Scale, Video } from 'lucide-react';
import { formatConvertedPrice } from '../data/initialData';
import { CurrencyCode, VehicleListing } from '../types/marketplace';

interface VehicleCardProps {
  vehicle: VehicleListing;
  buyerCurrency: CurrencyCode;
  exchangeRates: Record<CurrencyCode, number>;
  isCompared?: boolean;
  compareDisabled?: boolean;
  onSelectVehicle: (vehicle: VehicleListing) => void;
  onSelectDealer: (dealerId: string) => void;
  onToggleCompare?: (vehicle: VehicleListing) => void;
}

export const VehicleCard: React.FC<VehicleCardProps> = ({
  vehicle,
  buyerCurrency,
  exchangeRates,
  isCompared = false,
  compareDisabled = false,
  onSelectVehicle,
  onSelectDealer,
  onToggleCompare,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const coverImage = vehicle.images[0];

  const hasDiscount =
    typeof vehicle.discountPrice === 'number' &&
    vehicle.discountPrice > 0 &&
    vehicle.price > 0 &&
    vehicle.discountPrice < vehicle.price;

  const savingsPct = hasDiscount
    ? Math.max(1, Math.round(((vehicle.price - vehicle.discountPrice!) / vehicle.price) * 100))
    : 0;

  const displayPrice = hasDiscount ? vehicle.discountPrice! : vehicle.price;

  return (
    <article
      className="group flex flex-col overflow-hidden border transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-color)',
        borderRadius: 'var(--radius-card)',
      }}
    >
      {/* Card Image Lead */}
      <button
        type="button"
        onClick={() => onSelectVehicle(vehicle)}
        className="relative aspect-[4/3] w-full overflow-hidden text-left cursor-pointer"
        style={{ backgroundColor: 'var(--bg-surface-alt)' }}
      >
        {coverImage && !imgFailed ? (
          <img
            src={coverImage}
            alt={vehicle.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4">
            <CarFront className="h-8 w-8 opacity-40" style={{ color: 'var(--text-muted)' }} />
            <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              {vehicle.title}
            </span>
          </div>
        )}

        {hasDiscount && (
          <span
            className="absolute left-3 top-3 px-2.5 py-1 text-xs font-semibold tabular-nums shadow-sm"
            style={{
              backgroundColor: '#15803d',
              color: '#ffffff',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            Save {savingsPct}%
          </span>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/55 to-transparent" />
        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs text-white">
          <span className="tabular-nums font-medium">{vehicle.images.length} photos</span>
          <span className="inline-flex items-center gap-1 font-medium">
            <Video className="h-3.5 w-3.5" />
            360° Video
          </span>
        </div>
      </button>

      {/* Card Content */}
      <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
        <div className="space-y-2">
          <div
            className="flex flex-wrap items-center gap-1.5 text-xs"
            style={{ color: 'var(--text-muted)' }}
          >
            {vehicle.stockNumber && (
              <>
                <span className="font-mono">{vehicle.stockNumber}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>{vehicle.condition}</span>
            <span aria-hidden="true">·</span>
            <span>{vehicle.country}</span>
          </div>

          <button
            type="button"
            onClick={() => onSelectVehicle(vehicle)}
            className="block w-full text-left cursor-pointer"
          >
            <h3
              className="font-display text-lg leading-snug line-clamp-1 group-hover:underline"
              style={{ color: 'var(--text-primary)' }}
            >
              {vehicle.title}
            </h3>
          </button>

          <div className="flex flex-wrap items-baseline gap-2 tabular-nums">
            <p
              className="text-lg font-semibold"
              style={{ color: 'var(--accent)' }}
            >
              {displayPrice > 0
                ? formatConvertedPrice(displayPrice, buyerCurrency, exchangeRates)
                : 'Price Upon Request'}
            </p>
            {hasDiscount && (
              <span
                className="text-xs line-through"
                style={{ color: 'var(--text-muted)' }}
              >
                {formatConvertedPrice(vehicle.price, buyerCurrency, exchangeRates)}
              </span>
            )}
          </div>

          <div
            className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>
              {vehicle.mileage.toLocaleString()} {vehicle.mileageUnit}
            </span>
            <span aria-hidden="true">·</span>
            <span>{vehicle.transmission}</span>
            <span aria-hidden="true">·</span>
            <span>{vehicle.fuelType}</span>
          </div>
        </div>

        {/* Footer / Dealer or Private Seller */}
        <div
          className="mt-4 flex items-center justify-between gap-2 border-t pt-3 text-xs"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {vehicle.sellerLogo && (
              <img
                src={vehicle.sellerLogo}
                alt={`${vehicle.sellerName} logo`}
                className="h-5 w-5 shrink-0 rounded object-cover border"
                style={{ borderColor: 'var(--border-color)' }}
              />
            )}
            {vehicle.dealerId ? (
              <button
                type="button"
                onClick={() => onSelectDealer(vehicle.dealerId!)}
                className="truncate font-medium hover:underline cursor-pointer text-left"
                style={{ color: 'var(--text-primary)' }}
              >
                {vehicle.sellerName}
              </button>
            ) : (
              <span className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                {vehicle.sellerName}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onToggleCompare && (
              <button
                type="button"
                disabled={!isCompared && compareDisabled}
                onClick={() => onToggleCompare(vehicle)}
                title={
                  !isCompared && compareDisabled
                    ? 'Maximum 3 cars in comparison'
                    : isCompared
                      ? 'Remove from comparison'
                      : 'Add to side-by-side comparison'
                }
                className="inline-flex items-center gap-1 border px-2 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-45"
                style={{
                  backgroundColor: isCompared ? 'var(--accent)' : 'var(--bg-surface-alt)',
                  color: isCompared ? 'var(--accent-fg)' : 'var(--text-primary)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                {isCompared ? <Check className="h-3 w-3" /> : <Scale className="h-3 w-3" />}
                <span>{isCompared ? 'Compared' : 'Compare'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectVehicle(vehicle)}
              className="shrink-0 font-medium cursor-pointer hover:underline whitespace-nowrap"
              style={{ color: 'var(--accent)' }}
            >
              View Details
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
