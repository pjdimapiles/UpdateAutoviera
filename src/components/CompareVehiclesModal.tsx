import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Eye,
  Plus,
  Scale,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { formatConvertedPrice } from '../data/initialData';
import { CurrencyCode, VehicleListing } from '../types/marketplace';
import {
  computeComparisonAdvantages,
  findSimilarVehicles,
  getEffectivePriceUsd,
  getSavingsPercent,
  toKilometers,
} from '../utils/compareVehicles';

interface CompareVehiclesModalProps {
  selectedVehicles: VehicleListing[];
  allVehicles: VehicleListing[];
  buyerCurrency: CurrencyCode;
  exchangeRates: Record<CurrencyCode, number>;
  onAddVehicle: (vehicle: VehicleListing) => void;
  onRemoveVehicle: (vehicleId: string) => void;
  onClearAll: () => void;
  onSelectVehicleDetail: (vehicle: VehicleListing) => void;
  onClose: () => void;
}

interface AiCompareVerdict {
  headline: string;
  bestOverallId: string;
  whyBest: string;
  keyDifferences: string[];
}

export const CompareVehiclesModal: React.FC<CompareVehiclesModalProps> = ({
  selectedVehicles,
  allVehicles,
  buyerCurrency,
  exchangeRates,
  onAddVehicle,
  onRemoveVehicle,
  onClearAll,
  onSelectVehicleDetail,
  onClose,
}) => {
  const [aiPriority, setAiPriority] = useState('Balanced Value & Low Mileage');
  const [aiVerdict, setAiVerdict] = useState<AiCompareVerdict | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const advantages = useMemo(
    () => computeComparisonAdvantages(selectedVehicles),
    [selectedVehicles]
  );

  const similarSuggestions = useMemo(
    () =>
      findSimilarVehicles(
        selectedVehicles,
        allVehicles,
        selectedVehicles.map((v) => v.id),
        6
      ),
    [selectedVehicles, allVehicles]
  );

  const handleRequestAiVerdict = async () => {
    if (selectedVehicles.length < 2) return;
    setAiLoading(true);
    setAiError('');
    try {
      const res = await fetch('/api/assistant/smart-compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicleIds: selectedVehicles.map((v) => v.id),
          buyerPriority: aiPriority,
        }),
      });
      const data = (await res.json()) as {
        verdict?: AiCompareVerdict;
        error?: string;
      };
      if (!res.ok || !data.verdict) {
        setAiError(data.error || 'Unable to generate AI verdict.');
        return;
      }
      setAiVerdict(data.verdict);
    } catch {
      setAiError('Network error requesting AI comparison verdict.');
    } finally {
      setAiLoading(false);
    }
  };

  const canAddMore = selectedVehicles.length < 3;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/65 p-3 sm:p-6 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Smart Side-by-Side Vehicle Comparison"
        className="relative my-4 w-full max-w-[1220px] overflow-hidden border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-color)',
          borderRadius: 'var(--radius-card)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-4 border-b px-5 py-4 sm:px-7"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div>
            <div className="flex items-center gap-2">
              <Scale className="h-5 w-5" style={{ color: 'var(--accent)' }} />
              <h2
                className="font-display text-xl sm:text-2xl"
                style={{ color: 'var(--text-primary)' }}
              >
                Smart Side-by-Side Comparison ({selectedVehicles.length}/3 Cars)
              </h2>
            </div>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Compare up to 3 vehicles side by side with automatic Best Price, Lowest Mileage, Newest Year, and Savings highlights.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {selectedVehicles.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setAiVerdict(null);
                  onClearAll();
                }}
                className="inline-flex items-center gap-1.5 border px-3 py-2 text-xs font-medium cursor-pointer hover:opacity-80"
                style={{
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-muted)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear All</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close comparison modal"
              className="flex h-10 w-10 items-center justify-center border cursor-pointer hover:opacity-80"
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

        <div className="p-5 sm:p-7 space-y-6">
          {/* Smart AI Advisor Verdict Controls (when comparing 2+ vehicles) */}
          {selectedVehicles.length >= 2 && (
            <div
              className="border p-4 space-y-3"
              style={{
                backgroundColor: 'var(--bg-surface-alt)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  <span className="font-display text-sm" style={{ color: 'var(--text-primary)' }}>
                    Smart Advantage Highlights Active
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Comparison priority"
                    value={aiPriority}
                    onChange={(e) => setAiPriority(e.target.value)}
                    className="border px-3 py-1.5 text-xs"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <option value="Balanced Value & Low Mileage">Balanced Value & Low Mileage</option>
                    <option value="Lowest Price & Best Savings">Lowest Price & Best Savings</option>
                    <option value="Lowest Mileage & Condition">Lowest Mileage & Condition</option>
                    <option value="Performance & Luxury Spec">Performance & Luxury Spec</option>
                  </select>

                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => void handleRequestAiVerdict()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{aiLoading ? 'Analyzing...' : 'Get AI Advisor Verdict'}</span>
                  </button>
                </div>
              </div>

              {aiError && <p className="text-xs text-amber-700 dark:text-amber-300">{aiError}</p>}

              {aiVerdict && (
                <div
                  className="border p-3.5 space-y-2 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <div className="flex items-center gap-2 font-semibold" style={{ color: 'var(--text-primary)' }}>
                    <Award className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>{aiVerdict.headline}</span>
                  </div>
                  <p style={{ color: 'var(--text-muted)' }}>{aiVerdict.whyBest}</p>
                  {Array.isArray(aiVerdict.keyDifferences) && aiVerdict.keyDifferences.length > 0 && (
                    <ul className="list-disc pl-4 space-y-0.5" style={{ color: 'var(--text-primary)' }}>
                      {aiVerdict.keyDifferences.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Side-by-Side Comparison Grid */}
          {selectedVehicles.length === 0 ? (
            <div
              className="border p-8 text-center space-y-2"
              style={{
                backgroundColor: 'var(--bg-surface-alt)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <p className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                Select cars below to start comparing
              </p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Pick up to 3 vehicles from our smart suggestions below or click "Compare" on any listing card.
              </p>
            </div>
          ) : (
            <div
              className="overflow-x-auto border"
              style={{
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <table className="w-full min-w-[680px] border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr
                    className="border-b align-top"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-color)',
                    }}
                  >
                    <th className="w-40 p-4 font-display text-xs uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Vehicle Specs
                    </th>
                    {selectedVehicles.map((car) => {
                      const badges = advantages.perVehicleBadges[car.id] || [];
                      const isAiPick = aiVerdict?.bestOverallId === car.id;
                      return (
                        <th key={car.id} className="p-4 align-top min-w-[200px] border-l" style={{ borderColor: 'var(--border-color)' }}>
                          <div className="space-y-2.5">
                            <div className="relative aspect-[16/10] w-full overflow-hidden border bg-black/5" style={{ borderColor: 'var(--border-color)', borderRadius: 'var(--radius-btn)' }}>
                              <img
                                src={car.images[0]}
                                alt={car.title}
                                className="h-full w-full object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => onRemoveVehicle(car.id)}
                                aria-label={`Remove ${car.title} from comparison`}
                                className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded bg-black/70 text-white cursor-pointer hover:bg-black"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div>
                              <h3 className="font-display text-sm leading-snug" style={{ color: 'var(--text-primary)' }}>
                                {car.title}
                              </h3>
                              <p className="text-[11px] font-normal mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                {car.city}, {car.country}
                              </p>
                            </div>

                            {/* Advantage Badges */}
                            {(badges.length > 0 || isAiPick) && (
                              <div className="flex flex-wrap gap-1">
                                {isAiPick && (
                                  <span className="inline-flex items-center gap-1 rounded bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                                    <Sparkles className="h-2.5 w-2.5" />
                                    AI Top Pick
                                  </span>
                                )}
                                {badges.map((badge) => (
                                  <span
                                    key={badge}
                                    className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white"
                                  >
                                    <Award className="h-2.5 w-2.5" />
                                    {badge}
                                  </span>
                                ))}
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onSelectVehicleDetail(car);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-semibold hover:underline cursor-pointer"
                              style={{ color: 'var(--accent)' }}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>View Photos & Video</span>
                            </button>
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>

                <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                  {/* Effective Price */}
                  <tr>
                    <td className="p-3.5 font-medium" style={{ color: 'var(--text-muted)' }}>
                      Price ({buyerCurrency} / USD)
                    </td>
                    {selectedVehicles.map((car) => {
                      const effUsd = getEffectivePriceUsd(car);
                      const isBestPrice = advantages.bestPriceIds.has(car.id);
                      const savings = getSavingsPercent(car);
                      return (
                        <td
                          key={car.id}
                          className={`p-3.5 border-l tabular-nums ${
                            isBestPrice ? 'bg-emerald-500/10' : ''
                          }`}
                          style={{ borderColor: 'var(--border-color)' }}
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="font-semibold text-sm"
                              style={{ color: isBestPrice ? '#15803d' : 'var(--text-primary)' }}
                            >
                              {effUsd > 0
                                ? formatConvertedPrice(effUsd, buyerCurrency, exchangeRates)
                                : 'Price Upon Request'}
                            </span>
                            {isBestPrice && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                <CheckCircle2 className="h-2.5 w-2.5" />
                                Best Price
                              </span>
                            )}
                          </div>
                          {buyerCurrency !== 'USD' && effUsd > 0 && (
                            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              ${effUsd.toLocaleString()} USD
                            </p>
                          )}
                          {savings > 0 && (
                            <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                              Save {savings}% (Was ${car.price.toLocaleString()})
                            </p>
                          )}
                        </td>
                      );
                    })}
                  </tr>

                  {/* Mileage */}
                  <tr>
                    <td className="p-3.5 font-medium" style={{ color: 'var(--text-muted)' }}>
                      Mileage
                    </td>
                    {selectedVehicles.map((car) => {
                      const isLowest = advantages.lowestMileageIds.has(car.id);
                      const kmVal = toKilometers(car.mileage, car.mileageUnit);
                      return (
                        <td
                          key={car.id}
                          className={`p-3.5 border-l tabular-nums ${
                            isLowest ? 'bg-emerald-500/10' : ''
                          }`}
                          style={{ borderColor: 'var(--border-color)' }}
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="font-semibold"
                              style={{ color: isLowest ? '#15803d' : 'var(--text-primary)' }}
                            >
                              {car.mileage.toLocaleString()} {car.mileageUnit}
                            </span>
                            {isLowest && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                <CheckCircle2 className="h-2.5 w-2.5" />
                                Lowest Mileage
                              </span>
                            )}
                          </div>
                          {car.mileageUnit === 'mi' && (
                            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              ≈ {kmVal.toLocaleString()} km
                            </p>
                          )}
                        </td>
                      );
                    })}
                  </tr>

                  {/* Model Year */}
                  <tr>
                    <td className="p-3.5 font-medium" style={{ color: 'var(--text-muted)' }}>
                      Model Year
                    </td>
                    {selectedVehicles.map((car) => {
                      const isNewest = advantages.newestYearIds.has(car.id);
                      return (
                        <td
                          key={car.id}
                          className={`p-3.5 border-l tabular-nums ${
                            isNewest ? 'bg-emerald-500/10' : ''
                          }`}
                          style={{ borderColor: 'var(--border-color)' }}
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold">{car.year}</span>
                            {isNewest && (
                              <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                Newest Year
                              </span>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>

                  {/* Type & Trim */}
                  <tr>
                    <td className="p-3.5 font-medium" style={{ color: 'var(--text-muted)' }}>
                      Type & Trim
                    </td>
                    {selectedVehicles.map((car) => (
                      <td key={car.id} className="p-3.5 border-l" style={{ borderColor: 'var(--border-color)' }}>
                        <div className="font-medium">{car.bodyType}</div>
                        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          {car.trim || 'Standard Trim'} · {car.exteriorColor}
                        </div>
                      </td>
                    ))}
                  </tr>

                  {/* Powertrain */}
                  <tr>
                    <td className="p-3.5 font-medium" style={{ color: 'var(--text-muted)' }}>
                      Powertrain & Drive
                    </td>
                    {selectedVehicles.map((car) => (
                      <td key={car.id} className="p-3.5 border-l" style={{ borderColor: 'var(--border-color)' }}>
                        <div>{car.fuelType} · {car.drivetrain}</div>
                        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          {car.transmission}
                        </div>
                      </td>
                    ))}
                  </tr>

                  {/* Running Condition */}
                  <tr>
                    <td className="p-3.5 font-medium" style={{ color: 'var(--text-muted)' }}>
                      Condition
                    </td>
                    {selectedVehicles.map((car) => (
                      <td key={car.id} className="p-3.5 border-l" style={{ borderColor: 'var(--border-color)' }}>
                        <div className="font-medium">{car.condition}</div>
                        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          {car.runningCondition || 'Runs & Drives'}
                        </div>
                      </td>
                    ))}
                  </tr>

                  {/* Seller & Location */}
                  <tr>
                    <td className="p-3.5 font-medium" style={{ color: 'var(--text-muted)' }}>
                      Seller
                    </td>
                    {selectedVehicles.map((car) => (
                      <td key={car.id} className="p-3.5 border-l" style={{ borderColor: 'var(--border-color)' }}>
                        <div className="font-medium">{car.sellerName}</div>
                        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          {car.sellerType} · {car.city}, {car.country}
                        </div>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* Smart Similar Vehicles Shelf */}
          {similarSuggestions.length > 0 && (
            <section className="space-y-3 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base" style={{ color: 'var(--text-primary)' }}>
                    Smart Similar Cars Suggested For You
                  </h3>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Matched by vehicle type, USD budget proximity, powertrain, and model lineage.{' '}
                    {canAddMore
                      ? `Add up to ${3 - selectedVehicles.length} more car(s) to compare side by side.`
                      : 'Maximum 3 cars selected — remove one above to swap in another.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {similarSuggestions.map(({ vehicle, reasons }) => {
                  const effUsd = getEffectivePriceUsd(vehicle);
                  return (
                    <div
                      key={vehicle.id}
                      className="flex items-center gap-3 border p-3"
                      style={{
                        backgroundColor: 'var(--bg-surface-alt)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'var(--radius-card)',
                      }}
                    >
                      <img
                        src={vehicle.images[0]}
                        alt={vehicle.title}
                        className="h-16 w-22 shrink-0 rounded object-cover border"
                        style={{ borderColor: 'var(--border-color)' }}
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="font-display text-xs truncate" style={{ color: 'var(--text-primary)' }}>
                          {vehicle.title}
                        </p>
                        <p className="text-xs font-semibold tabular-nums" style={{ color: 'var(--accent)' }}>
                          {effUsd > 0
                            ? formatConvertedPrice(effUsd, buyerCurrency, exchangeRates)
                            : 'Price Upon Request'}{' '}
                          <span className="font-normal text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            · {vehicle.mileage.toLocaleString()} {vehicle.mileageUnit}
                          </span>
                        </p>
                        <p className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                          {reasons.join(' · ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!canAddMore}
                        onClick={() => {
                          setAiVerdict(null);
                          onAddVehicle(vehicle);
                        }}
                        className="shrink-0 inline-flex items-center gap-1 border px-2.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45"
                        style={{
                          backgroundColor: canAddMore ? 'var(--accent)' : 'var(--bg-surface)',
                          color: canAddMore ? 'var(--accent-fg)' : 'var(--text-muted)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
