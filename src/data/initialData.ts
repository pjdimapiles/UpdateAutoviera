import {
  CurrencyCode,
  Dealer,
  ThemeConfig,
  ThemePreset,
  VehicleListing,
} from '../types/marketplace';
import { DEMO_VEHICLES_100 } from './demoVehicles';

export const CURRENCY_META: Record<
  CurrencyCode,
  { symbol: string; locale: string; name: string }
> = {
  USD: { symbol: '$', locale: 'en-US', name: 'US Dollar' },
  PHP: { symbol: '₱', locale: 'en-PH', name: 'Philippine Peso' },
  EUR: { symbol: '€', locale: 'de-DE', name: 'Euro' },
  GBP: { symbol: '£', locale: 'en-GB', name: 'British Pound' },
  JPY: { symbol: '¥', locale: 'ja-JP', name: 'Japanese Yen' },
  AED: { symbol: 'AED ', locale: 'en-AE', name: 'UAE Dirham' },
  AUD: { symbol: 'A$', locale: 'en-AU', name: 'Australian Dollar' },
  CAD: { symbol: 'C$', locale: 'en-CA', name: 'Canadian Dollar' },
  SGD: { symbol: 'S$', locale: 'en-SG', name: 'Singapore Dollar' },
};

export const BUYER_CURRENCIES: CurrencyCode[] = [
  'USD',
  'PHP',
  'EUR',
  'GBP',
  'JPY',
  'AED',
  'AUD',
  'CAD',
  'SGD',
];

export const FALLBACK_USD_RATES: Record<CurrencyCode, number> = {
  USD: 1,
  PHP: 58.65,
  EUR: 0.95,
  GBP: 0.79,
  JPY: 153.8,
  AED: 3.6725,
  AUD: 1.54,
  CAD: 1.4,
  SGD: 1.34,
};

export function convertFromUsd(
  amountUsd: number,
  targetCurrency: CurrencyCode,
  rates: Record<CurrencyCode, number> = FALLBACK_USD_RATES
): number {
  if (targetCurrency === 'USD') return amountUsd;
  const rate = rates[targetCurrency] ?? FALLBACK_USD_RATES[targetCurrency] ?? 1;
  return Math.round(amountUsd * rate);
}

export function formatConvertedPrice(
  amountUsd: number,
  targetCurrency: CurrencyCode,
  rates: Record<CurrencyCode, number> = FALLBACK_USD_RATES
): string {
  const converted = convertFromUsd(amountUsd, targetCurrency, rates);
  const meta = CURRENCY_META[targetCurrency] || CURRENCY_META.USD;
  return `${meta.symbol}${converted.toLocaleString(meta.locale)}`;
}

export const COUNTRIES_LIST = [
  'All Countries',
  'United States',
  'Philippines',
  'Japan',
  'Germany',
  'United Kingdom',
  'United Arab Emirates',
  'Australia',
  'Canada',
  'Singapore',
];

export const FONT_OPTIONS: { label: string; value: string; category: string }[] = [
  { label: 'Plus Jakarta Sans', value: '"Plus Jakarta Sans", system-ui, sans-serif', category: 'Neo-Grotesque' },
  { label: 'Outfit', value: '"Outfit", system-ui, sans-serif', category: 'Geometric Sans' },
  { label: 'DM Sans', value: '"DM Sans", system-ui, sans-serif', category: 'Clean Sans' },
  { label: 'Manrope', value: '"Manrope", system-ui, sans-serif', category: 'Modern Sans' },
  { label: 'Archivo', value: '"Archivo", system-ui, sans-serif', category: 'Technical Sans' },
  { label: 'Barlow Condensed', value: '"Barlow Condensed", system-ui, sans-serif', category: 'Athletic Display' },
  { label: 'Playfair Display', value: '"Playfair Display", Georgia, serif', category: 'Editorial Serif' },
  { label: 'Cormorant Garamond', value: '"Cormorant Garamond", Georgia, serif', category: 'Luxury Serif' },
  { label: 'Lora', value: '"Lora", Georgia, serif', category: 'Classic Serif' },
  { label: 'JetBrains Mono', value: '"JetBrains Mono", monospace', category: 'Monospace' },
];

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'showroom-light',
    name: 'Showroom Light',
    description: 'Clean architectural off-white with cobalt automotive blue accent.',
    colors: {
      canvas: '#f8f9fa',
      surface: '#ffffff',
      surfaceAlt: '#f1f3f5',
      textPrimary: '#111418',
      textMuted: '#5b6470',
      border: '#e2e6eb',
      accent: '#0f4c81',
      accentText: '#ffffff',
    },
    typography: {
      displayFont: '"Plus Jakarta Sans", system-ui, sans-serif',
      bodyFont: '"DM Sans", system-ui, sans-serif',
    },
  },
  {
    id: 'midnight-carbon',
    name: 'Midnight Carbon',
    description: 'High-contrast dark showroom slate with racing amber highlights.',
    colors: {
      canvas: '#0d1014',
      surface: '#151921',
      surfaceAlt: '#1e242e',
      textPrimary: '#f3f5f7',
      textMuted: '#9aa4b2',
      border: '#262d38',
      accent: '#d97706',
      accentText: '#ffffff',
    },
    typography: {
      displayFont: '"Outfit", system-ui, sans-serif',
      bodyFont: '"Manrope", system-ui, sans-serif',
    },
  },
  {
    id: 'concierge-ivory',
    name: 'Concierge Editorial',
    description: 'Warm gallery stone with serif editorial typography and obsidian CTAs.',
    colors: {
      canvas: '#f6f4ef',
      surface: '#ffffff',
      surfaceAlt: '#edeae2',
      textPrimary: '#18181b',
      textMuted: '#625f58',
      border: '#dfd9ce',
      accent: '#18181b',
      accentText: '#ffffff',
    },
    typography: {
      displayFont: '"Playfair Display", Georgia, serif',
      bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    },
  },
  {
    id: 'british-touring',
    name: 'British Touring',
    description: 'Crisp studio chalk paired with deep heritage racing green.',
    colors: {
      canvas: '#f7f8f6',
      surface: '#ffffff',
      surfaceAlt: '#edf0ec',
      textPrimary: '#121814',
      textMuted: '#536057',
      border: '#dce2dc',
      accent: '#14532d',
      accentText: '#ffffff',
    },
    typography: {
      displayFont: '"Cormorant Garamond", Georgia, serif',
      bodyFont: '"DM Sans", system-ui, sans-serif',
    },
  },
  {
    id: 'motorsport-slate',
    name: 'Track Telemetry',
    description: 'Deep charcoal cockpit with crimson performance accents.',
    colors: {
      canvas: '#121316',
      surface: '#1a1c21',
      surfaceAlt: '#24272f',
      textPrimary: '#f4f4f5',
      textMuted: '#a1a1aa',
      border: '#2e313a',
      accent: '#dc2626',
      accentText: '#ffffff',
    },
    typography: {
      displayFont: '"Barlow Condensed", system-ui, sans-serif',
      bodyFont: '"Archivo", system-ui, sans-serif',
    },
  },
];

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  presetId: 'showroom-light',
  siteName: 'AutoGrid Global',
  siteLogoUrl: '',
  faviconUrl: '',
  heroTitle: 'Verified vehicles across every major market.',
  heroSubtitle:
    'Browse inspected dealership inventory and private collector listings worldwide—complete with auto-carousel galleries and seller-supplied 360° walkaround videos.',
  colors: THEME_PRESETS[0].colors,
  typography: {
    displayFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    bodyFont: '"DM Sans", system-ui, sans-serif',
    headingWeight: 600,
    baseFontSize: 15,
    headingTracking: '-0.015em',
  },
  layout: {
    cardRadius: 10,
    buttonRadius: 8,
    gridColumns: 3,
    carouselIntervalMs: 3500,
    showHero: true,
    logoHeightPx: 40,
  },
};

export const HERO_IMAGE = '/src/assets/images/hero_showroom_coupe_1795720142971.jpg';

export const DEFAULT_VEHICLE_TYPES: string[] = [
  'Pick-up',
  'Truck SUV',
  'Camper',
  'SUV',
  'Coupe',
  'Sedan',
  'Sports',
  'Electric',
  'Van',
  'Convertible',
  'Wagon',
];

export const VIEWER_LOCATION_PRESETS: { label: string; lat: number; lng: number }[] = [
  { label: 'Manila, Philippines', lat: 14.5995, lng: 120.9842 },
  { label: 'Cebu City, Philippines', lat: 10.3157, lng: 123.8854 },
  { label: 'Los Angeles, USA', lat: 34.0522, lng: -118.2437 },
  { label: 'Austin, TX, USA', lat: 30.2672, lng: -97.7431 },
  { label: 'Tokyo, Japan', lat: 35.6762, lng: 139.6503 },
  { label: 'Munich, Germany', lat: 48.1351, lng: 11.582 },
  { label: 'London, UK', lat: 51.5072, lng: -0.1276 },
  { label: 'Singapore', lat: 1.3521, lng: 103.8198 },
  { label: 'Dubai, UAE', lat: 25.2048, lng: 55.2708 },
  { label: 'Sydney, Australia', lat: -33.8688, lng: 151.2093 },
];

export const INITIAL_DEALERS: Dealer[] = [
  {
    id: 'dealer-1',
    name: 'Pacific Coast Motors',
    slug: 'pacific-coast-motors',
    country: 'United States',
    city: 'Beverly Hills, CA',
    lat: 34.0736,
    lng: -118.4004,
    rating: 4.9,
    reviewCount: 318,
    verified: true,
    tier: 'Premier',
    phone: '+1 (310) 555-0194',
    email: 'sales@pacificcoastmotors.example',
    description:
      'Boutique European sports and collector dealership offering nationwide enclosed transport and full 360° video walkarounds on every vehicle.',
  },
  {
    id: 'dealer-2',
    name: 'Manila Prestige Touring',
    slug: 'manila-prestige-touring',
    country: 'Philippines',
    city: 'Makati, Metro Manila',
    lat: 14.5547,
    lng: 121.0244,
    rating: 4.8,
    reviewCount: 164,
    verified: true,
    tier: 'Premier',
    phone: '+63 2 8555 0142',
    email: 'concierge@manilaprestige.example',
    description:
      'Premier pre-owned luxury SUV and executive sedan specialist in Bonifacio Global City & Makati with clean OR/CR guarantees and verified transfer documentation.',
  },
  {
    id: 'dealer-3',
    name: 'Tokyo Heritage Garage',
    slug: 'tokyo-heritage-garage',
    country: 'Japan',
    city: 'Setagaya, Tokyo',
    lat: 35.6465,
    lng: 139.6533,
    rating: 4.9,
    reviewCount: 241,
    verified: true,
    tier: 'Pro Dealer',
    phone: '+81 3-5555-0188',
    email: 'export@tokyoheritage.example',
    description:
      'Curated 1990s JDM icons and verified auction-grade vehicles available for domestic Japanese buyers and worldwide Ro-Ro or container export.',
  },
  {
    id: 'dealer-4',
    name: 'Autobahn Electric & Sport',
    slug: 'autobahn-electric-sport',
    country: 'Germany',
    city: 'Munich, Bavaria',
    lat: 48.1351,
    lng: 11.582,
    rating: 4.7,
    reviewCount: 192,
    verified: true,
    tier: 'Pro Dealer',
    phone: '+49 89 5550 1290',
    email: 'info@autobahnsport.example',
    description:
      'Factory-certified performance electric fastbacks and grand tourers with documented service histories and EU-wide VAT documentation.',
  },
  {
    id: 'dealer-5',
    name: 'Scot99 Performance Motors',
    slug: 'scot99-performance-motors',
    country: 'United States',
    city: 'Austin, TX',
    lat: 30.2672,
    lng: -97.7431,
    rating: 4.9,
    reviewCount: 94,
    verified: true,
    tier: 'Pro Dealer',
    phone: '+1 (512) 555-0177',
    email: 'scot99@autogrid.example',
    description:
      'Austin enthusiast showroom specializing in V8 coupes, overland pick-up trucks, campers, and inspected track-ready inventory.',
  },
];

export const INITIAL_VEHICLES: VehicleListing[] = DEMO_VEHICLES_100;
