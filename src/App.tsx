import { useCallback, useEffect, useMemo, useState } from 'react';
import { Globe, LocateFixed, Scale, Search, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { AdminConsole, AdminTab } from './components/AdminConsole';
import { AntiBotCheck } from './components/AntiBotCheck';
import { BlogView } from './components/BlogView';
import { CompareVehiclesModal } from './components/CompareVehiclesModal';
import { CurrencyConverterButton } from './components/CurrencyConverterButton';
import { CustomerAssistantWidget } from './components/CustomerAssistantWidget';
import { DealersDirectory } from './components/DealersDirectory';
import { ListingDetailModal } from './components/ListingDetailModal';
import { MemberPortal } from './components/MemberPortal';
import { MembershipAuthView } from './components/MembershipAuthView';
import { SellVehicleModal } from './components/SellVehicleModal';
import { ThemeCustomizerDrawer } from './components/ThemeCustomizerDrawer';
import { ActiveView, TopBar } from './components/TopBar';
import { VehicleCard } from './components/VehicleCard';
import {
  BUYER_CURRENCIES,
  COUNTRIES_LIST,
  DEFAULT_THEME_CONFIG,
  DEFAULT_VEHICLE_TYPES,
  FALLBACK_USD_RATES,
  HERO_IMAGE,
  INITIAL_DEALERS,
  INITIAL_VEHICLES,
} from './data/initialData';
import { DEFAULT_MEMBERSHIP_TIERS } from './data/tierDefaults';
import {
  AuthSession,
  BlogPost,
  BotChallengeProof,
  CurrencyCode,
  FeeConfig,
  MemberProfile,
  MembershipTierConfig,
  SecurityConfig,
  ThemeConfig,
  VehicleCondition,
  VehicleListing,
} from './types/marketplace';
import { findSimilarVehicles } from './utils/compareVehicles';

const STORAGE_KEYS = {
  theme: 'autogrid_theme_config_v1',
  buyerCurrency: 'autogrid_buyer_currency_v1',
};

const DEFAULT_FEE_CONFIG: FeeConfig = {
  trialDays: 15,
  featuredBoostUsd: 29,
  adminNotificationEmail: 'pj.dimapiles@gmail.com',
  updatedAt: '2026-11-28',
};

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [theme, setTheme] = useState<ThemeConfig>(() =>
    loadStored<ThemeConfig>(STORAGE_KEYS.theme, DEFAULT_THEME_CONFIG)
  );
  const [vehicles, setVehicles] = useState<VehicleListing[]>(INITIAL_VEHICLES);
  const [vehicleTypes, setVehicleTypes] = useState<string[]>(DEFAULT_VEHICLE_TYPES);
  const [feeConfig, setFeeConfig] = useState<FeeConfig>(DEFAULT_FEE_CONFIG);
  const [tiers, setTiers] = useState<MembershipTierConfig[]>(DEFAULT_MEMBERSHIP_TIERS);
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>([]);
  const [buyerCurrency, setBuyerCurrency] = useState<CurrencyCode>(() =>
    loadStored<CurrencyCode>(STORAGE_KEYS.buyerCurrency, 'USD')
  );
  const [exchangeRates, setExchangeRates] =
    useState<Record<CurrencyCode, number>>(FALLBACK_USD_RATES);
  const [isLiveRate, setIsLiveRate] = useState(false);
  const [isRefreshingRates, setIsRefreshingRates] = useState(false);

  // Auth session kept strictly in React memory (never persisted in localStorage)
  const [resetTokenFromUrl, setResetTokenFromUrl] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const token = new URLSearchParams(window.location.search).get('resetToken');
    return token && token.trim() ? token.trim() : null;
  });
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authInitialTab, setAuthInitialTab] = useState<'signup' | 'login' | 'admin'>(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('resetToken')
      ? 'login'
      : 'signup'
  );
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab>('changelog');

  const [activeView, setActiveView] = useState<ActiveView>(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('resetToken')
      ? 'membership'
      : 'browse'
  );

  const handleClearResetToken = useCallback(() => {
    setResetTokenFromUrl(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('resetToken')) {
        url.searchParams.delete('resetToken');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      }
    }
  }, []);
  const [selectedDealerId, setSelectedDealerId] = useState<string | null>(null);
  const [autoLocateSignal, setAutoLocateSignal] = useState(0);
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleListing | null>(null);
  const [compareVehicleIds, setCompareVehicleIds] = useState<string[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [sellModalOpen, setSellModalOpen] = useState(false);

  // Anti-bot human pass & admin-controlled security/backend toggles
  const [securityConfig, setSecurityConfig] = useState<SecurityConfig>({
    seoOnlyCrawlers: true,
    strictSiteGate: false,
    formAntiBotEnabled: true,
    aiConciergeEnabled: true,
    videoProxyEnabled: true,
    csvAutofeedEnabled: true,
    showDemoVehicles: true,
    updatedAt: '',
  });
  const [humanPassToken, setHumanPassToken] = useState<string | null>(null);
  const [siteGateProof, setSiteGateProof] = useState<BotChallengeProof | null>(null);
  const [siteGateBusy, setSiteGateBusy] = useState(false);
  const [siteGateError, setSiteGateError] = useState('');
  const [siteGateResetKey, setSiteGateResetKey] = useState(0);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [countryFilter, setCountryFilter] = useState('All Countries');
  const [typeFilter, setTypeFilter] = useState('All Types');
  const [makeFilter, setMakeFilter] = useState('All Makes');
  const [modelFilter, setModelFilter] = useState('All Models');
  const [conditionFilter, setConditionFilter] = useState<'All' | VehicleCondition>('All');
  const [maxPriceFilter, setMaxPriceFilter] = useState<string>('');
  const [minYearFilter, setMinYearFilter] = useState<string>('');
  const [sortBy, setSortBy] = useState<'newest' | 'price-asc' | 'price-desc' | 'mileage-asc'>(
    'newest'
  );

  const fetchVehicles = useCallback(async () => {
    try {
      const [vehRes, typesRes] = await Promise.all([
        fetch('/api/vehicles'),
        fetch('/api/vehicle-types'),
      ]);
      if (vehRes.ok) {
        const data = (await vehRes.json()) as { vehicles?: VehicleListing[] };
        if (Array.isArray(data.vehicles)) {
          setVehicles(data.vehicles);
        }
      }
      if (typesRes.ok) {
        const typeData = (await typesRes.json()) as { vehicleTypes?: string[] };
        if (Array.isArray(typeData.vehicleTypes) && typeData.vehicleTypes.length > 0) {
          setVehicleTypes(typeData.vehicleTypes);
        }
      }
    } catch {
      // fallback to initial seeded vehicles & types
    }
  }, []);

  const fetchBlogPosts = useCallback(async () => {
    try {
      const res = await fetch('/api/blog');
      if (!res.ok) return;
      const data = (await res.json()) as { posts?: BlogPost[] };
      if (Array.isArray(data.posts)) {
        setBlogPosts(data.posts);
      }
    } catch {
      // ignore blog fetch fallback
    }
  }, []);

  // Load theme, vehicles, fees, security policy, and car blog from server on initial mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [themeRes, feesRes, tiersRes, secRes] = await Promise.all([
          fetch('/api/theme'),
          fetch('/api/fees'),
          fetch('/api/tiers'),
          fetch('/api/security/status'),
        ]);
        if (active && themeRes.ok) {
          const themeData = (await themeRes.json()) as { theme?: ThemeConfig | null };
          if (themeData.theme && themeData.theme.colors && themeData.theme.typography) {
            setTheme(themeData.theme);
          }
        }
        if (active && feesRes.ok) {
          const feeData = (await feesRes.json()) as { fees?: FeeConfig };
          if (feeData.fees) setFeeConfig(feeData.fees);
        }
        if (active && tiersRes.ok) {
          const tierData = (await tiersRes.json()) as { tiers?: MembershipTierConfig[] };
          if (Array.isArray(tierData.tiers) && tierData.tiers.length > 0) {
            setTiers(tierData.tiers);
          }
        }
        if (active && secRes.ok) {
          const secData = (await secRes.json()) as Partial<SecurityConfig>;
          setSecurityConfig((prev) => ({
            ...prev,
            seoOnlyCrawlers: secData.seoOnlyCrawlers ?? prev.seoOnlyCrawlers,
            strictSiteGate: secData.strictSiteGate ?? prev.strictSiteGate,
            formAntiBotEnabled: secData.formAntiBotEnabled ?? prev.formAntiBotEnabled,
            aiConciergeEnabled: secData.aiConciergeEnabled ?? prev.aiConciergeEnabled,
            videoProxyEnabled: secData.videoProxyEnabled ?? prev.videoProxyEnabled,
            csvAutofeedEnabled: secData.csvAutofeedEnabled ?? prev.csvAutofeedEnabled,
            showDemoVehicles: secData.showDemoVehicles ?? prev.showDemoVehicles,
            updatedAt: secData.updatedAt ?? prev.updatedAt,
          }));
        }
      } catch {
        // fallback to defaults
      }
    })();
    void fetchVehicles();
    void fetchBlogPosts();
    return () => {
      active = false;
    };
  }, [fetchVehicles, fetchBlogPosts]);

  const fetchLiveRates = useCallback(async () => {
    setIsRefreshingRates(true);
    try {
      const response = await fetch('https://open.er-api.com/v6/latest/USD');
      if (!response.ok) throw new Error('FX request failed');
      const data = (await response.json()) as { rates?: Record<string, number> };
      if (data.rates) {
        const nextRates = { ...FALLBACK_USD_RATES };
        BUYER_CURRENCIES.forEach((code) => {
          const val = data.rates?.[code];
          if (typeof val === 'number' && val > 0) {
            nextRates[code] = val;
          }
        });
        setExchangeRates(nextRates);
        setIsLiveRate(true);
      }
    } catch {
      setIsLiveRate(false);
    } finally {
      setIsRefreshingRates(false);
    }
  }, []);

  useEffect(() => {
    void fetchLiveRates();
  }, [fetchLiveRates]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.buyerCurrency, JSON.stringify(buyerCurrency));
    } catch {
      // ignore storage warnings
    }
  }, [buyerCurrency]);

  // Apply live Theme Studio CSS variables onto document root
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--bg-canvas', theme.colors.canvas);
    root.style.setProperty('--bg-surface', theme.colors.surface);
    root.style.setProperty('--bg-surface-alt', theme.colors.surfaceAlt);
    root.style.setProperty('--text-primary', theme.colors.textPrimary);
    root.style.setProperty('--text-muted', theme.colors.textMuted);
    root.style.setProperty('--border-color', theme.colors.border);
    root.style.setProperty('--accent', theme.colors.accent);
    root.style.setProperty('--accent-fg', theme.colors.accentText);
    root.style.setProperty('--font-display', theme.typography.displayFont);
    root.style.setProperty('--font-body', theme.typography.bodyFont);
    root.style.setProperty('--heading-weight', String(theme.typography.headingWeight));
    root.style.setProperty('--heading-tracking', theme.typography.headingTracking);
    root.style.setProperty('--base-font-size', `${theme.typography.baseFontSize}px`);
    root.style.setProperty('--radius-card', `${theme.layout.cardRadius}px`);
    root.style.setProperty('--radius-btn', `${theme.layout.buttonRadius}px`);

    const fullTitle = `${theme.siteName} — Worldwide Automotive Marketplace`;
    const desc =
      theme.heroSubtitle ||
      'Worldwide automotive marketplace priced in USD ($) with live currency conversion and dealer storefronts.';
    document.title = fullTitle;

    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };
    setMeta('meta[name="description"]', desc);
    setMeta('meta[property="og:site_name"]', theme.siteName);
    setMeta('meta[property="og:title"]', fullTitle);
    setMeta('meta[property="og:description"]', desc);
    setMeta('meta[name="twitter:title"]', fullTitle);
    setMeta('meta[name="twitter:description"]', desc);

    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical && typeof window !== 'undefined') {
      canonical.setAttribute('href', window.location.origin + '/');
    }

    const ldScript = document.getElementById('autogrid-jsonld');
    if (ldScript) {
      ldScript.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: theme.siteName,
        url: typeof window !== 'undefined' ? window.location.origin : '/',
        description: desc,
      });
    }

    const activeFavicon = (theme.faviconUrl || '').trim();
    const isSafeIcon =
      activeFavicon.startsWith('data:image/') ||
      activeFavicon.startsWith('https://') ||
      activeFavicon.startsWith('http://') ||
      activeFavicon.startsWith('/');
    let iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (activeFavicon && isSafeIcon) {
      if (!iconLink) {
        iconLink = document.createElement('link');
        iconLink.rel = 'icon';
        document.head.appendChild(iconLink);
      }
      iconLink.href = activeFavicon;
    } else if (iconLink) {
      iconLink.removeAttribute('href');
    }

    try {
      localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
    } catch {
      // ignore storage warnings
    }
  }, [theme]);

  const availableCountries = useMemo(() => {
    const set = new Set(COUNTRIES_LIST);
    vehicles.forEach((v) => set.add(v.country));
    return Array.from(set);
  }, [vehicles]);

  const availableTypes = useMemo(() => {
    const merged: string[] = [...vehicleTypes];
    vehicles.forEach((v) => {
      const clean = (v.bodyType || '').trim();
      if (clean && !merged.some((t) => t.toLowerCase() === clean.toLowerCase())) {
        merged.push(clean);
      }
    });
    return merged;
  }, [vehicleTypes, vehicles]);

  const availableMakes = useMemo(() => {
    const set = new Set<string>();
    vehicles.forEach((v) => {
      if (v.make && v.make.trim()) set.add(v.make.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [vehicles]);

  const availableModels = useMemo(() => {
    const set = new Set<string>();
    vehicles.forEach((v) => {
      if (makeFilter !== 'All Makes' && v.make !== makeFilter) return;
      if (v.model && v.model.trim()) set.add(v.model.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [vehicles, makeFilter]);

  const getEffectivePrice = (v: VehicleListing) =>
    typeof v.discountPrice === 'number' && v.discountPrice > 0 && v.discountPrice < v.price
      ? v.discountPrice
      : v.price;

  const filteredVehicles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const maxPriceNum = maxPriceFilter ? Number(maxPriceFilter) : 0;
    const minYearNum = minYearFilter ? Number(minYearFilter) : 0;
    const list = vehicles.filter((v) => {
      if (countryFilter !== 'All Countries' && v.country !== countryFilter) return false;
      if (
        typeFilter !== 'All Types' &&
        v.bodyType.toLowerCase() !== typeFilter.toLowerCase()
      ) {
        return false;
      }
      if (makeFilter !== 'All Makes' && v.make !== makeFilter) return false;
      if (modelFilter !== 'All Models' && v.model !== modelFilter) return false;
      if (conditionFilter !== 'All' && v.condition !== conditionFilter) return false;
      if (maxPriceNum > 0 && getEffectivePrice(v) > maxPriceNum) return false;
      if (minYearNum > 0 && v.year < minYearNum) return false;
      if (q) {
        const hay = `${v.title} ${v.make} ${v.model} ${v.trim || ''} ${v.bodyType} ${v.stockNumber || ''} ${v.city} ${v.country} ${v.sellerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price-asc') return getEffectivePrice(a) - getEffectivePrice(b);
      if (sortBy === 'price-desc') return getEffectivePrice(b) - getEffectivePrice(a);
      if (sortBy === 'mileage-asc') return a.mileage - b.mileage;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [
    vehicles,
    countryFilter,
    typeFilter,
    makeFilter,
    modelFilter,
    conditionFilter,
    maxPriceFilter,
    minYearFilter,
    searchQuery,
    sortBy,
  ]);

  const handleOpenSell = () => {
    if (!session) {
      setAuthInitialTab('signup');
      setActiveView('membership');
      return;
    }
    setSellModalOpen(true);
  };

  const handleAddListing = (newListing: VehicleListing, updatedTypes?: string[]) => {
    setVehicles((prev) => [newListing, ...prev]);
    if (Array.isArray(updatedTypes) && updatedTypes.length > 0) {
      setVehicleTypes(updatedTypes);
    }
    setActiveView('browse');
    setCountryFilter('All Countries');
    setTypeFilter('All Types');
    setMakeFilter('All Makes');
    setModelFilter('All Models');
    setSelectedVehicle(newListing);
  };

  const handleFindNearestDealership = () => {
    setSelectedDealerId(null);
    setActiveView('dealers');
    setAutoLocateSignal((n) => n + 1);
  };

  const handleOpenDealerStorefront = (dealerId: string) => {
    setSelectedDealerId(dealerId);
    setActiveView('dealers');
  };

  const handleAuthenticated = (nextSession: AuthSession) => {
    setSession(nextSession);
    if (nextSession.role === 'admin') {
      setActiveView('admin');
    } else {
      setActiveView('portal');
    }
  };

  const handleUpdateMemberProfile = (updated: MemberProfile) => {
    setSession((prev) =>
      prev && prev.role === 'member' ? { ...prev, member: updated } : prev
    );
  };

  const handleSignOut = () => {
    setSession(null);
    setCustomizerOpen(false);
    if (activeView === 'admin' || activeView === 'portal') {
      setActiveView('browse');
    }
  };

  const compareVehicles = useMemo(
    () =>
      compareVehicleIds
        .map((id) => vehicles.find((v) => v.id === id))
        .filter((v): v is VehicleListing => Boolean(v)),
    [compareVehicleIds, vehicles]
  );

  const handleToggleCompare = useCallback((vehicle: VehicleListing) => {
    setCompareVehicleIds((prev) => {
      if (prev.includes(vehicle.id)) {
        return prev.filter((id) => id !== vehicle.id);
      }
      if (prev.length >= 3) {
        return prev;
      }
      return [...prev, vehicle.id];
    });
  }, []);

  const handleOpenSmartCompare = useCallback(
    (vehicle: VehicleListing) => {
      setCompareVehicleIds((prev) => {
        const baseIds = prev.includes(vehicle.id)
          ? prev
          : prev.length >= 3
            ? [vehicle.id, ...prev.slice(0, 2)]
            : [vehicle.id, ...prev];
        if (baseIds.length < 2) {
          const topMatches = findSimilarVehicles([vehicle], vehicles, baseIds, 3 - baseIds.length);
          return [...baseIds, ...topMatches.map((m) => m.vehicle.id)].slice(0, 3);
        }
        return baseIds;
      });
      setSelectedVehicle(null);
      setCompareModalOpen(true);
    },
    [vehicles]
  );

  const handleCompareVehiclesDirect = useCallback((vehiclesToCompare: VehicleListing[]) => {
    const ids = vehiclesToCompare
      .map((v) => v.id)
      .filter((id, idx, arr) => arr.indexOf(id) === idx)
      .slice(0, 3);
    setCompareVehicleIds(ids);
    setSelectedVehicle(null);
    setCompareModalOpen(true);
  }, []);

  const handleVerifyStrictSiteGate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSiteGateError('');
    if (!siteGateProof) {
      setSiteGateError('Please answer the quick check below to enter the marketplace.');
      return;
    }
    setSiteGateBusy(true);
    try {
      const res = await fetch('/api/security/verify-human', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ botProof: siteGateProof }),
      });
      const data = (await res.json()) as { humanPassToken?: string; error?: string };
      if (!res.ok || !data.humanPassToken) {
        setSiteGateError(data.error || 'Verification failed. Please try again.');
        setSiteGateResetKey((k) => k + 1);
        return;
      }
      setHumanPassToken(data.humanPassToken);
    } catch {
      setSiteGateError('Network error verifying session.');
      setSiteGateResetKey((k) => k + 1);
    } finally {
      setSiteGateBusy(false);
    }
  };

  if (securityConfig.strictSiteGate && !humanPassToken && session?.role !== 'admin') {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-4"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          color: 'var(--text-primary)',
        }}
      >
        <form
          onSubmit={handleVerifyStrictSiteGate}
          className="w-full max-w-[440px] border p-6 sm:p-8 space-y-5 shadow-xl"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5" style={{ color: 'var(--accent)' }} />
              <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                Anti-Bot Protection
              </span>
            </div>
            <h1 className="font-display text-2xl" style={{ color: 'var(--text-primary)' }}>
              {theme.siteName}
            </h1>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Quick human verification helps keep automated scrapers out while allowing Google &amp; verified search engines to index listings.
            </p>
          </div>

          <AntiBotCheck
            label="Verify You Are Human"
            resetSignal={siteGateResetKey}
            onProofChange={setSiteGateProof}
          />

          {siteGateError && <p className="text-xs text-red-600">{siteGateError}</p>}

          <button
            type="submit"
            disabled={siteGateBusy || !siteGateProof}
            className="w-full py-2.5 px-4 text-sm font-semibold cursor-pointer disabled:opacity-60"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            {siteGateBusy ? 'Verifying...' : `Continue to ${theme.siteName}`}
          </button>
        </form>
      </div>
    );
  }

  const gridClass =
    theme.layout.gridColumns === 2
      ? 'grid grid-cols-1 gap-6 md:grid-cols-2'
      : 'grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3';

  return (
    <div
      className="min-h-screen flex flex-col transition-colors duration-200"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
    >
      <TopBar
        siteName={theme.siteName}
        siteLogoUrl={theme.siteLogoUrl}
        logoHeightPx={theme.layout.logoHeightPx}
        activeView={activeView}
        session={session}
        onNavigate={(view) => {
          if (view === 'admin' && session?.role !== 'admin') {
            setAuthInitialTab('admin');
            setActiveView('membership');
            return;
          }
          if (view === 'portal' && session?.role !== 'member') {
            setAuthInitialTab('login');
            setActiveView('membership');
            return;
          }
          setActiveView(view);
          if (view !== 'dealers') setSelectedDealerId(null);
        }}
        onOpenSellModal={handleOpenSell}
      />

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 sm:px-6">
        {activeView === 'browse' && (
          <div className="space-y-10">
            {/* Hero Showcase */}
            {theme.layout.showHero && (
              <section
                className="grid grid-cols-1 items-stretch overflow-hidden border lg:grid-cols-12"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-card)',
                }}
              >
                <div className="flex flex-col justify-between gap-6 p-6 sm:p-8 lg:col-span-6 lg:p-10">
                  <div className="space-y-4">
                    <div
                      className="flex items-center gap-2 text-xs font-medium"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Globe className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                      <span>Global Marketplace</span>
                      <span aria-hidden="true">·</span>
                      <span>Priced in USD ($)</span>
                    </div>

                    <h1
                      className="font-display text-3xl leading-[1.15] sm:text-4xl [text-wrap:balance]"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {theme.heroTitle}
                    </h1>

                    <p
                      className="max-w-xl text-sm sm:text-base leading-relaxed"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {theme.heroSubtitle}
                    </p>
                  </div>

                  {/* Quick Hero Controls */}
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handleOpenSell}
                      className="px-5 py-2.5 text-sm font-medium cursor-pointer transition-opacity hover:opacity-95 whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-fg)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      {session ? 'List Your Vehicle' : `Start ${feeConfig.trialDays}-Day Free Trial`}
                    </button>

                    <button
                      type="button"
                      onClick={handleFindNearestDealership}
                      className="inline-flex items-center gap-2 border px-4 py-2.5 text-sm font-medium cursor-pointer transition-colors hover:opacity-85 whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--bg-surface-alt)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      <LocateFixed className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                      <span>Find Nearest Dealership</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveView('dealers')}
                      className="inline-flex items-center gap-2 border px-4 py-2.5 text-sm font-medium cursor-pointer transition-colors hover:opacity-85 whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--bg-surface-alt)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      <ShieldCheck className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                      <span>Browse Verified Dealers</span>
                    </button>
                  </div>
                </div>

                <div
                  className="relative min-h-[240px] lg:col-span-6"
                  style={{ backgroundColor: 'var(--bg-surface-alt)' }}
                >
                  <img
                    src={HERO_IMAGE}
                    alt="Flagship automotive showroom showcase"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              </section>
            )}

            {/* Search & Multi-Country Filter Bar */}
            <section className="space-y-4">
              <div
                className="grid grid-cols-1 gap-3 border p-4 md:grid-cols-12"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-card)',
                }}
              >
                <div className="relative md:col-span-5">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                    style={{ color: 'var(--text-muted)' }}
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search make, model, stock #, city, or dealer..."
                    className="w-full border py-2.5 pl-9 pr-3 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>

                <div className="md:col-span-3">
                  <select
                    aria-label="Filter by country"
                    value={countryFilter}
                    onChange={(e) => setCountryFilter(e.target.value)}
                    className="w-full border px-3 py-2.5 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    {availableCountries.map((country) => (
                      <option key={country} value={country}>
                        {country}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <select
                    aria-label="Filter by condition"
                    value={conditionFilter}
                    onChange={(e) =>
                      setConditionFilter(e.target.value as 'All' | VehicleCondition)
                    }
                    className="w-full border px-3 py-2.5 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <option value="All">All Conditions</option>
                    <option value="New">New</option>
                    <option value="Certified Pre-Owned">Certified Pre-Owned</option>
                    <option value="Used">Used</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <select
                    aria-label="Sort inventory"
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(
                        e.target.value as 'newest' | 'price-asc' | 'price-desc' | 'mileage-asc'
                      )
                    }
                    className="w-full border px-3 py-2.5 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <option value="newest">Newest Listed</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                    <option value="mileage-asc">Lowest Mileage</option>
                  </select>
                </div>
              </div>

              {/* Type, Make, Model, Budget & Year Dropdowns + Actions */}
              <div
                className="grid grid-cols-1 gap-3 border p-4 sm:grid-cols-12 items-end"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-card)',
                }}
              >
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                    Type
                  </label>
                  <select
                    aria-label="Filter by vehicle type"
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    className="w-full border px-3 py-2 text-sm min-h-[40px]"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <option value="All Types">All Types</option>
                    {availableTypes.map((typeOption) => (
                      <option key={typeOption} value={typeOption}>
                        {typeOption}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                    Make
                  </label>
                  <select
                    aria-label="Filter by vehicle make"
                    value={makeFilter}
                    onChange={(e) => {
                      const nextMake = e.target.value;
                      setMakeFilter(nextMake);
                      if (nextMake === 'All Makes') {
                        setModelFilter('All Models');
                      } else {
                        const validForMake = vehicles.some(
                          (v) => v.make === nextMake && v.model === modelFilter
                        );
                        if (!validForMake) setModelFilter('All Models');
                      }
                    }}
                    className="w-full border px-3 py-2 text-sm min-h-[40px]"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <option value="All Makes">All Makes</option>
                    {availableMakes.map((makeOption) => (
                      <option key={makeOption} value={makeOption}>
                        {makeOption}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                    Model
                  </label>
                  <select
                    aria-label="Filter by vehicle model"
                    value={modelFilter}
                    onChange={(e) => setModelFilter(e.target.value)}
                    className="w-full border px-3 py-2 text-sm min-h-[40px]"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <option value="All Models">All Models</option>
                    {availableModels.map((modelOption) => (
                      <option key={modelOption} value={modelOption}>
                        {modelOption}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                    Max Price (USD)
                  </label>
                  <select
                    aria-label="Filter by max USD price"
                    value={maxPriceFilter}
                    onChange={(e) => setMaxPriceFilter(e.target.value)}
                    className="w-full border px-3 py-2 text-sm min-h-[40px]"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <option value="">Any Budget</option>
                    <option value="25000">Under $25,000</option>
                    <option value="50000">Under $50,000</option>
                    <option value="85000">Under $85,000</option>
                    <option value="150000">Under $150,000</option>
                    <option value="250000">Under $250,000</option>
                  </select>
                </div>

                <div className="sm:col-span-1">
                  <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                    Min Year
                  </label>
                  <select
                    aria-label="Filter by minimum model year"
                    value={minYearFilter}
                    onChange={(e) => setMinYearFilter(e.target.value)}
                    className="w-full border px-2 py-2 text-sm min-h-[40px]"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <option value="">Any</option>
                    <option value="2024">2024+</option>
                    <option value="2022">2022+</option>
                    <option value="2020">2020+</option>
                    <option value="2015">2015+</option>
                    <option value="2000">2000+</option>
                  </select>
                </div>

                <div className="sm:col-span-3 flex flex-wrap items-center gap-2 sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setCompareModalOpen(true)}
                    className="inline-flex items-center justify-center gap-1.5 border px-3 py-2 text-xs font-medium cursor-pointer hover:opacity-85 whitespace-nowrap min-h-[40px]"
                    style={{
                      backgroundColor:
                        compareVehicles.length > 0 ? 'var(--accent)' : 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-color)',
                      color:
                        compareVehicles.length > 0 ? 'var(--accent-fg)' : 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <Scale className="h-3.5 w-3.5" />
                    <span>Compare ({compareVehicles.length}/3)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleFindNearestDealership}
                    className="inline-flex items-center justify-center gap-1.5 border px-3 py-2 text-xs font-medium cursor-pointer hover:opacity-85 whitespace-nowrap min-h-[40px]"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <LocateFixed className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                    <span>Nearest Dealer</span>
                  </button>
                </div>
              </div>

              {/* Quick Body Style Selector */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setTypeFilter('All Types')}
                  className="px-3 py-1.5 text-xs font-medium border whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: typeFilter === 'All Types' ? 'var(--accent)' : 'var(--bg-surface)',
                    color: typeFilter === 'All Types' ? 'var(--accent-fg)' : 'var(--text-primary)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  All Vehicles
                </button>
                {availableTypes.slice(0, 8).map((body) => {
                  const active = typeFilter.toLowerCase() === body.toLowerCase();
                  return (
                    <button
                      key={body}
                      type="button"
                      onClick={() => setTypeFilter(active ? 'All Types' : body)}
                      className="px-3 py-1.5 text-xs font-medium border whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                        color: active ? 'var(--accent-fg)' : 'var(--text-muted)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      {body}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div
                  className="flex flex-wrap items-center gap-3 text-xs tabular-nums"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>
                    Showing <strong style={{ color: 'var(--text-primary)' }}>{filteredVehicles.length}</strong>{' '}
                    {filteredVehicles.length === 1 ? 'vehicle' : 'vehicles'}
                  </span>
                  {(countryFilter !== 'All Countries' ||
                    typeFilter !== 'All Types' ||
                    makeFilter !== 'All Makes' ||
                    modelFilter !== 'All Models' ||
                    conditionFilter !== 'All' ||
                    maxPriceFilter !== '' ||
                    minYearFilter !== '' ||
                    searchQuery) && (
                    <button
                      type="button"
                      onClick={() => {
                        setCountryFilter('All Countries');
                        setTypeFilter('All Types');
                        setMakeFilter('All Makes');
                        setModelFilter('All Models');
                        setConditionFilter('All');
                        setMaxPriceFilter('');
                        setMinYearFilter('');
                        setSearchQuery('');
                      }}
                      className="inline-flex items-center gap-1 font-medium underline cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      Clear Filters
                    </button>
                  )}
                </div>

                <CurrencyConverterButton
                  currency={buyerCurrency}
                  exchangeRates={exchangeRates}
                  isLiveRate={isLiveRate}
                  isRefreshing={isRefreshingRates}
                  onChangeCurrency={setBuyerCurrency}
                  onRefreshRates={() => {
                    void fetchLiveRates();
                  }}
                />
              </div>
            </section>

            {/* Inventory Grid */}
            <section>
              {filteredVehicles.length === 0 ? (
                <div
                  className="border p-12 text-center space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-card)',
                  }}
                >
                  <p className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                    {vehicles.length === 0
                      ? 'No vehicles currently listed'
                      : 'No vehicles match those filters'}
                  </p>
                  <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                    {vehicles.length === 0
                      ? 'Demo inventory is hidden. Publish a member listing, import a CSV feed, or re-enable demo cars in the Admin Console.'
                      : 'Try clearing your country or body style filters, or list a new vehicle in this market.'}
                  </p>
                </div>
              ) : (
                <div className={gridClass}>
                  {filteredVehicles.map((vehicle) => (
                    <VehicleCard
                      key={vehicle.id}
                      vehicle={vehicle}
                      buyerCurrency={buyerCurrency}
                      exchangeRates={exchangeRates}
                      isCompared={compareVehicleIds.includes(vehicle.id)}
                      compareDisabled={compareVehicleIds.length >= 3}
                      onSelectVehicle={(v) => setSelectedVehicle(v)}
                      onSelectDealer={handleOpenDealerStorefront}
                      onToggleCompare={handleToggleCompare}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {activeView === 'dealers' && (
          <DealersDirectory
            dealers={INITIAL_DEALERS}
            vehicles={vehicles}
            selectedDealerId={selectedDealerId}
            autoLocateSignal={autoLocateSignal}
            buyerCurrency={buyerCurrency}
            exchangeRates={exchangeRates}
            isLiveRate={isLiveRate}
            onChangeCurrency={setBuyerCurrency}
            onSelectDealer={(id) => setSelectedDealerId(id)}
            onSelectVehicle={(v) => setSelectedVehicle(v)}
          />
        )}

        {activeView === 'blog' && (
          <BlogView
            posts={blogPosts}
            isAdmin={session?.role === 'admin'}
            onOpenBlogAdmin={() => {
              setAdminInitialTab('blog');
              setActiveView('admin');
            }}
          />
        )}

        {activeView === 'portal' && session?.role === 'member' && (
          <MemberPortal
            token={session.token}
            member={session.member}
            tiers={tiers}
            feeConfig={feeConfig}
            vehicles={vehicles}
            vehicleTypes={availableTypes}
            buyerCurrency={buyerCurrency}
            exchangeRates={exchangeRates}
            adminEmail={feeConfig.adminNotificationEmail}
            onUpdateMember={handleUpdateMemberProfile}
            onVehiclesSynced={fetchVehicles}
            onVehicleTypesUpdated={setVehicleTypes}
            onOpenSellModal={() => setSellModalOpen(true)}
            onSelectVehicle={(v) => setSelectedVehicle(v)}
          />
        )}

        {activeView === 'membership' && (
          <MembershipAuthView
            session={session}
            feeConfig={feeConfig}
            tiers={tiers}
            buyerCurrency={buyerCurrency}
            exchangeRates={exchangeRates}
            initialTab={authInitialTab}
            resetTokenFromUrl={resetTokenFromUrl}
            formAntiBotEnabled={securityConfig.formAntiBotEnabled}
            onClearResetToken={handleClearResetToken}
            onAuthenticated={handleAuthenticated}
            onUpdateMember={handleUpdateMemberProfile}
            onSignOut={handleSignOut}
            onOpenAdminConsole={() => {
              setAdminInitialTab('changelog');
              setActiveView('admin');
            }}
            onOpenMemberPortal={() => setActiveView('portal')}
            onOpenSellModal={() => setSellModalOpen(true)}
          />
        )}

        {activeView === 'admin' && session?.role === 'admin' && (
          <AdminConsole
            token={session.token}
            theme={theme}
            feeConfig={feeConfig}
            tiers={tiers}
            vehicleTypes={vehicleTypes}
            initialTab={adminInitialTab}
            onUpdateTheme={setTheme}
            onUpdateFees={setFeeConfig}
            onUpdateTiers={setTiers}
            onUpdateVehicleTypes={setVehicleTypes}
            onBlogChanged={fetchBlogPosts}
            onOpenThemeStudio={() => setCustomizerOpen(true)}
            onUpdateSecurityConfig={(next) => {
              setSecurityConfig(next);
              void fetchVehicles();
            }}
            onOpenPreviewResetUrl={(resetUrl) => {
              try {
                const parsed = new URL(resetUrl, window.location.origin);
                const tok = parsed.searchParams.get('resetToken');
                if (tok) {
                  setResetTokenFromUrl(tok);
                  setAuthInitialTab('login');
                  setActiveView('membership');
                }
              } catch {
                // ignore malformed preview URL
              }
            }}
          />
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer
        className="border-t mt-12 py-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-color)',
        }}
      >
        <div
          className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-4 text-xs sm:px-6"
          style={{ color: 'var(--text-muted)' }}
        >
          <span>{theme.siteName} · Open Worldwide Automotive Marketplace</span>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => setActiveView('dealers')}
              className="hover:underline cursor-pointer"
            >
              Dealer Storefronts
            </button>
            <button
              type="button"
              onClick={() => setActiveView('blog')}
              className="hover:underline cursor-pointer"
            >
              Car Blog
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthInitialTab('signup');
                setActiveView('membership');
              }}
              className="hover:underline cursor-pointer"
            >
              Membership & {feeConfig.trialDays}-Day Trial
            </button>
            <button
              type="button"
              onClick={() => {
                if (session?.role === 'admin') {
                  setActiveView('admin');
                } else {
                  setAuthInitialTab('admin');
                  setActiveView('membership');
                }
              }}
              className="hover:underline cursor-pointer"
            >
              {session?.role === 'admin' ? 'Admin Console' : 'Admin Access'}
            </button>
          </div>
        </div>
      </footer>

      {/* Listing Detail View Modal */}
      {selectedVehicle && (
        <ListingDetailModal
          vehicle={selectedVehicle}
          allVehicles={vehicles}
          carouselIntervalMs={theme.layout.carouselIntervalMs}
          buyerCurrency={buyerCurrency}
          exchangeRates={exchangeRates}
          isLiveRate={isLiveRate}
          isCompared={compareVehicleIds.includes(selectedVehicle.id)}
          onChangeCurrency={setBuyerCurrency}
          onClose={() => setSelectedVehicle(null)}
          onOpenDealerStorefront={handleOpenDealerStorefront}
          onOpenSmartCompare={handleOpenSmartCompare}
          onCompareVehicles={handleCompareVehiclesDirect}
          onSelectVehicle={(nextVehicle) => setSelectedVehicle(nextVehicle)}
        />
      )}

      {/* Smart 3-Car Side-by-Side Comparison Modal */}
      {compareModalOpen && (
        <CompareVehiclesModal
          selectedVehicles={compareVehicles}
          allVehicles={vehicles}
          buyerCurrency={buyerCurrency}
          exchangeRates={exchangeRates}
          onAddVehicle={handleToggleCompare}
          onRemoveVehicle={(vehicleId) =>
            setCompareVehicleIds((prev) => prev.filter((id) => id !== vehicleId))
          }
          onClearAll={() => setCompareVehicleIds([])}
          onSelectVehicleDetail={(v) => setSelectedVehicle(v)}
          onClose={() => setCompareModalOpen(false)}
        />
      )}

      {/* Floating Bottom Compare Tray (up to 3 cars) */}
      {compareVehicles.length > 0 && !compareModalOpen && (
        <div
          className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-[680px] z-40 flex flex-wrap items-center justify-between gap-3 border px-4 py-3 shadow-xl"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          <div className="flex items-center gap-2.5 overflow-x-auto">
            <span className="text-xs font-semibold whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
              Compare ({compareVehicles.length}/3):
            </span>
            {compareVehicles.map((car) => (
              <div
                key={car.id}
                className="flex items-center gap-1.5 border pl-1 pr-2 py-1 text-xs shrink-0"
                style={{
                  backgroundColor: 'var(--bg-surface-alt)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                <img
                  src={car.images[0]}
                  alt={car.title}
                  className="h-6 w-8 rounded object-cover"
                />
                <span className="max-w-[110px] truncate">{car.make} {car.model}</span>
                <button
                  type="button"
                  aria-label={`Remove ${car.title}`}
                  onClick={() =>
                    setCompareVehicleIds((prev) => prev.filter((id) => id !== car.id))
                  }
                  className="text-red-600 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCompareVehicleIds([])}
              className="text-xs underline cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setCompareModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              <Scale className="h-3.5 w-3.5" />
              <span>Compare Now</span>
            </button>
          </div>
        </div>
      )}

      {/* Floating AI Customer Concierge & Lead Capture Widget */}
      {securityConfig.aiConciergeEnabled && (
        <CustomerAssistantWidget
          siteName={theme.siteName}
          vehicles={vehicles}
          activeVehicle={selectedVehicle}
          compareVehicleIds={compareVehicleIds}
          buyerCurrency={buyerCurrency}
          exchangeRates={exchangeRates}
          liftForCompareBar={compareVehicles.length > 0 && !compareModalOpen}
          humanPassToken={humanPassToken}
          formAntiBotEnabled={securityConfig.formAntiBotEnabled}
          onHumanPassAcquired={setHumanPassToken}
          onSelectVehicle={(v) => setSelectedVehicle(v)}
          onToggleCompare={handleToggleCompare}
        />
      )}

      {/* Seller Vehicle Submission Modal */}
      {sellModalOpen && (
        <SellVehicleModal
          dealers={INITIAL_DEALERS}
          vehicleTypes={availableTypes}
          session={session}
          onClose={() => setSellModalOpen(false)}
          onAddListing={handleAddListing}
        />
      )}

      {/* Admin-Only GUI Theme Customizer Studio */}
      {session?.role === 'admin' && (
        <ThemeCustomizerDrawer
          isOpen={customizerOpen}
          theme={theme}
          onChangeTheme={setTheme}
          onClose={() => setCustomizerOpen(false)}
        />
      )}
    </div>
  );
}
