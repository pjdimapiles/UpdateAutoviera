import { VehicleListing } from '../types/marketplace';

export function getEffectivePriceUsd(vehicle: VehicleListing): number {
  if (
    typeof vehicle.discountPrice === 'number' &&
    vehicle.discountPrice > 0 &&
    vehicle.price > 0 &&
    vehicle.discountPrice < vehicle.price
  ) {
    return vehicle.discountPrice;
  }
  return vehicle.price;
}

export function getSavingsPercent(vehicle: VehicleListing): number {
  if (
    typeof vehicle.discountPrice === 'number' &&
    vehicle.discountPrice > 0 &&
    vehicle.price > 0 &&
    vehicle.discountPrice < vehicle.price
  ) {
    return Math.max(1, Math.round(((vehicle.price - vehicle.discountPrice) / vehicle.price) * 100));
  }
  return 0;
}

export function toKilometers(mileage: number, unit: 'km' | 'mi'): number {
  return unit === 'mi' ? Math.round(mileage * 1.60934) : mileage;
}

export interface ComparisonAdvantages {
  bestPriceIds: Set<string>;
  lowestMileageIds: Set<string>;
  newestYearIds: Set<string>;
  biggestSavingsIds: Set<string>;
  perVehicleBadges: Record<string, string[]>;
  lowestPriceUsd: number | null;
  lowestMileageKm: number | null;
  newestYear: number | null;
  topSavingsPct: number;
}

export function computeComparisonAdvantages(
  vehicles: VehicleListing[]
): ComparisonAdvantages {
  const bestPriceIds = new Set<string>();
  const lowestMileageIds = new Set<string>();
  const newestYearIds = new Set<string>();
  const biggestSavingsIds = new Set<string>();
  const perVehicleBadges: Record<string, string[]> = {};

  for (const v of vehicles) {
    perVehicleBadges[v.id] = [];
  }

  if (vehicles.length === 0) {
    return {
      bestPriceIds,
      lowestMileageIds,
      newestYearIds,
      biggestSavingsIds,
      perVehicleBadges,
      lowestPriceUsd: null,
      lowestMileageKm: null,
      newestYear: null,
      topSavingsPct: 0,
    };
  }

  // Only highlight competitive winners when comparing 2+ vehicles
  if (vehicles.length >= 2) {
    const priced = vehicles
      .map((v) => ({ id: v.id, price: getEffectivePriceUsd(v) }))
      .filter((item) => item.price > 0);
    const lowestPriceUsd =
      priced.length > 0 ? Math.min(...priced.map((p) => p.price)) : null;

    if (lowestPriceUsd !== null) {
      for (const item of priced) {
        if (item.price === lowestPriceUsd) {
          bestPriceIds.add(item.id);
          perVehicleBadges[item.id].push('Best Price');
        }
      }
    }

    const mileages = vehicles.map((v) => ({
      id: v.id,
      km: toKilometers(v.mileage, v.mileageUnit),
    }));
    const lowestMileageKm = Math.min(...mileages.map((m) => m.km));
    for (const item of mileages) {
      if (item.km === lowestMileageKm) {
        lowestMileageIds.add(item.id);
        perVehicleBadges[item.id].push('Lowest Mileage');
      }
    }

    const newestYear = Math.max(...vehicles.map((v) => v.year));
    const oldestYear = Math.min(...vehicles.map((v) => v.year));
    if (newestYear > oldestYear) {
      for (const v of vehicles) {
        if (v.year === newestYear) {
          newestYearIds.add(v.id);
          perVehicleBadges[v.id].push('Newest Year');
        }
      }
    }

    const savings = vehicles.map((v) => ({ id: v.id, pct: getSavingsPercent(v) }));
    const topSavingsPct = Math.max(...savings.map((s) => s.pct));
    if (topSavingsPct > 0) {
      for (const item of savings) {
        if (item.pct === topSavingsPct) {
          biggestSavingsIds.add(item.id);
          perVehicleBadges[item.id].push(`Top Savings (${topSavingsPct}% Off)`);
        }
      }
    }

    return {
      bestPriceIds,
      lowestMileageIds,
      newestYearIds,
      biggestSavingsIds,
      perVehicleBadges,
      lowestPriceUsd,
      lowestMileageKm,
      newestYear: newestYear > oldestYear ? newestYear : null,
      topSavingsPct,
    };
  }

  return {
    bestPriceIds,
    lowestMileageIds,
    newestYearIds,
    biggestSavingsIds,
    perVehicleBadges,
    lowestPriceUsd: null,
    lowestMileageKm: null,
    newestYear: null,
    topSavingsPct: 0,
  };
}

export interface SimilarVehicleMatch {
  vehicle: VehicleListing;
  score: number;
  reasons: string[];
}

export function findSimilarVehicles(
  seedVehicles: VehicleListing[],
  allVehicles: VehicleListing[],
  excludeIds: string[] = [],
  limit = 6
): SimilarVehicleMatch[] {
  const excluded = new Set(excludeIds);
  const candidates = allVehicles.filter((v) => !excluded.has(v.id));
  if (candidates.length === 0) return [];

  if (seedVehicles.length === 0) {
    return candidates.slice(0, limit).map((vehicle) => ({
      vehicle,
      score: 50,
      reasons: [`Popular ${vehicle.bodyType}`],
    }));
  }

  const avgPrice =
    seedVehicles.reduce((sum, v) => sum + Math.max(getEffectivePriceUsd(v), 15000), 0) /
    seedVehicles.length;
  const seedTypes = new Set(seedVehicles.map((v) => v.bodyType.toLowerCase()));
  const seedMakes = new Set(seedVehicles.map((v) => v.make.toLowerCase()));
  const seedMakeModels = new Set(
    seedVehicles.map((v) => `${v.make.toLowerCase()}::${v.model.toLowerCase()}`)
  );
  const seedFuels = new Set(seedVehicles.map((v) => v.fuelType.toLowerCase()));
  const avgYear =
    seedVehicles.reduce((sum, v) => sum + v.year, 0) / seedVehicles.length;

  const scored: SimilarVehicleMatch[] = candidates.map((candidate) => {
    let score = 0;
    const reasons: string[] = [];

    const candMakeModel = `${candidate.make.toLowerCase()}::${candidate.model.toLowerCase()}`;
    if (seedMakeModels.has(candMakeModel)) {
      score += 65;
      reasons.push(`Same ${candidate.make} ${candidate.model}`);
    } else if (seedMakes.has(candidate.make.toLowerCase())) {
      score += 26;
      reasons.push(`Same ${candidate.make} Make`);
    }

    if (seedTypes.has(candidate.bodyType.toLowerCase())) {
      score += 26;
      reasons.push(`Same ${candidate.bodyType} Type`);
    }

    const candPrice = getEffectivePriceUsd(candidate);
    if (candPrice > 0 && avgPrice > 0) {
      const priceDiffRatio = Math.abs(candPrice - avgPrice) / avgPrice;
      if (priceDiffRatio <= 0.15) {
        score += 22;
        reasons.push('Very Close Price');
      } else if (priceDiffRatio <= 0.35) {
        score += 14;
        reasons.push('Similar Budget Range');
      } else if (priceDiffRatio <= 0.55) {
        score += 6;
      }
    }

    if (seedFuels.has(candidate.fuelType.toLowerCase())) {
      score += 10;
      reasons.push(`${candidate.fuelType} Powertrain`);
    }

    const yearDelta = Math.abs(candidate.year - avgYear);
    if (yearDelta <= 2) {
      score += 8;
    } else if (yearDelta <= 4) {
      score += 4;
    }

    if (getSavingsPercent(candidate) > 0) {
      score += 4;
      reasons.push(`Save ${getSavingsPercent(candidate)}%`);
    }

    if (reasons.length === 0) {
      reasons.push(`${candidate.year} ${candidate.bodyType}`);
    }

    return {
      vehicle: candidate,
      score,
      reasons: reasons.slice(0, 3),
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}
