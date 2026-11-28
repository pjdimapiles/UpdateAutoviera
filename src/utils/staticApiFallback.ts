import {
  DEFAULT_THEME_CONFIG,
  DEFAULT_VEHICLE_TYPES,
  FALLBACK_USD_RATES,
  INITIAL_VEHICLES,
} from '../data/initialData';
import { DEFAULT_EMAIL_WORKFLOWS, DEFAULT_MEMBERSHIP_TIERS } from '../data/tierDefaults';
import {
  AdminAnalyticsSummary,
  BlogPost,
  ChangeLogEntry,
  CustomerLead,
  EmailDispatchLog,
  EmailWorkflowRule,
  FeeConfig,
  FeedErrorRow,
  MemberAnalyticsSummary,
  MemberNotificationItem,
  MemberPreferences,
  MemberProfile,
  MembershipTierConfig,
  MembershipTierId,
  NotificationLog,
  PasswordResetDispatch,
  PaymentGatewayConfig,
  PaymentPurpose,
  PaymentStatus,
  PaymentTransaction,
  RoadmapNote,
  SecurityConfig,
  ThemeConfig,
  VehicleListing,
} from '../types/marketplace';
import { computeComparisonAdvantages, getEffectivePriceUsd } from './compareVehicles';
import { MAX_IMAGES_PER_LISTING } from './imageOptimizer';
import { buildPayPalCheckoutUrl, buildPayPalRecurringUrl } from './paymentPortal';

const STATIC_DB_KEY = 'autogrid_static_edition_db_v2';
const STATIC_ADMIN_EMAIL = 'pj.dimapiles@gmail.com';
const STATIC_ADMIN_USER = 'PeteCetera99';
const STATIC_ADMIN_PASS = 'Love04172025!';

const DEFAULT_PREFERENCES: MemberPreferences = {
  pushSubscriptionAlerts: true,
  emailBillingReceipts: true,
  emailLeadAlerts: true,
  emailMarketingOptIn: false,
  loginAlertsEnabled: true,
};

interface StaticMemberRecord extends MemberProfile {
  password: string;
}

interface StaticDbState {
  theme: ThemeConfig;
  fees: FeeConfig;
  tiers: MembershipTierConfig[];
  paymentConfig: PaymentGatewayConfig;
  payments: PaymentTransaction[];
  securityConfig: SecurityConfig;
  vehicleTypes: string[];
  vehicles: VehicleListing[];
  members: StaticMemberRecord[];
  blogPosts: BlogPost[];
  leads: CustomerLead[];
  notes: RoadmapNote[];
  changelog: ChangeLogEntry[];
  notifications: NotificationLog[];
  memberNotifications: MemberNotificationItem[];
  emailWorkflows: EmailWorkflowRule[];
  emailDispatchLogs: EmailDispatchLog[];
  resetDispatches: (PasswordResetDispatch & { token: string; memberId: string })[];
}

const SAMPLE_DEALER_CSV = [
  'Stock Number,Year,Make,Model,Trim,Color,Running Condition,Price,Discount Price,Type,Images,Video URL',
  'MAN-801,2024,Toyota,Hilux,GR-S 4x4,Emotional Red,Runs & Drives,42500,38900,Pick-up,/src/assets/images/landcruiser_suv_exterior_1795720144081.jpg,https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  'MAN-802,2023,Ford,Ranger,Wildtrak Bi-Turbo,Meteor Gray,Runs & Drives,39800,35420,Pick-up,/src/assets/images/landcruiser_suv_exterior_1795720144081.jpg,',
  'MAN-803,2024,UnknownMake,ConceptX9,,Pearl White,,54000,,Truck SUV,,',
  'MAN-804,2022,Winnebago,Revel,4x4 Sprinter Camper,,Runs & Drives,148000,133200,Camper,/src/assets/images/landcruiser_suv_exterior_1795720144081.jpg,',
].join('\n');

function buildInitialStaticDb(): StaticDbState {
  const now = new Date().toISOString();
  const trialEnd = new Date(Date.now() + 15 * 86_400_000).toISOString();
  return {
    theme: DEFAULT_THEME_CONFIG,
    fees: {
      trialDays: 15,
      featuredBoostUsd: 29,
      adminNotificationEmail: STATIC_ADMIN_EMAIL,
      updatedAt: now.slice(0, 10),
    },
    tiers: DEFAULT_MEMBERSHIP_TIERS.map((t) => ({
      ...t,
      features: t.features.map((f) => ({ ...f })),
    })),
    paymentConfig: {
      paypalEnabled: true,
      paypalEmail: STATIC_ADMIN_EMAIL,
      paypalMeHandle: '',
      paypalMode: 'live',
      paypalProductId: '',
      apiCredentialsConfigured: false,
      updatedAt: now.slice(0, 10),
    },
    payments: [],
    securityConfig: {
      seoOnlyCrawlers: true,
      strictSiteGate: false,
      formAntiBotEnabled: false,
      aiConciergeEnabled: true,
      videoProxyEnabled: false,
      csvAutofeedEnabled: true,
      showDemoVehicles: true,
      updatedAt: now.slice(0, 10),
    },
    vehicleTypes: [...DEFAULT_VEHICLE_TYPES],
    vehicles: INITIAL_VEHICLES.map((v) => ({ ...v })),
    members: [
      {
        id: 'member-scot99',
        username: 'Scot99',
        email: 'scot99@example.com',
        password: 'Passweird9!',
        fullName: 'Scott Sterling',
        phone: '+1 (512) 555-0199',
        bio: 'Austin performance dealer specializing in curated international stock.',
        accountType: 'Dealership',
        companyName: 'Scot99 Global Motors',
        country: 'United States',
        city: 'Austin, TX',
        logoUrl: '',
        autoSyncEnabled: false,
        lastFeedSyncAt: null,
        tier: 'medium',
        tierName: 'Medium Lot',
        plan: 'monthly',
        priceUsd: 129,
        maxListings: 50,
        status: 'trialing',
        trialStartedAt: now,
        trialEndsAt: trialEnd,
        trialDaysRemaining: 15,
        nextBillingAt: trialEnd,
        paypalSubscriptionId: null,
        preferences: { ...DEFAULT_PREFERENCES },
        createdAt: now,
      },
    ],
    blogPosts: [
      {
        id: 'blog-static-1',
        title: 'Buying & Importing Verified Vehicles Across Borders in USD ($)',
        slug: 'buying-importing-verified-vehicles-usd',
        excerpt:
          'How global buyers compare mileage, savings percentages, and 360 walkaround videos across regional dealerships.',
        content:
          'Modern buyers shop worldwide inventory with transparent USD pricing and instant local currency conversion.\n\nInspect multi-angle galleries, compare up to three matching cars side by side, and review seller walkaround video feeds directly inside the listing modal.',
        coverImage: '/src/assets/images/hero_showroom_coupe_1795720142971.jpg',
        category: 'Buyer Guide',
        author: 'Editorial Desk',
        published: true,
        readTimeMinutes: 3,
        createdAt: now.slice(0, 10),
        updatedAt: now.slice(0, 10),
      },
    ],
    leads: [],
    notes: [
      {
        id: 'note-static-1',
        text: 'Running GoDaddy PHP / Static Fallback Edition',
        completed: true,
        createdAt: now,
      },
    ],
    changelog: [
      {
        id: 'chg-static-1',
        version: 'v2.0-godaddy',
        date: now.slice(0, 10),
        title: 'GoDaddy Economy PHP & PayPal Tiers Active',
        category: 'Architecture',
        summary:
          'Listings-only marketplace with Small/Medium/Large membership tiers, per-tier feature toggles, PayPal monthly billing, member analytics dashboard, and push alerts.',
        items: [
          'Compatible with GoDaddy Economy PHP shared hosting & cPanel File Manager',
          'PayPal recurring monthly billing & featured boost support',
        ],
      },
    ],
    notifications: [],
    memberNotifications: [
      {
        id: 'mn-static-welcome',
        memberId: 'member-scot99',
        type: 'trial',
        title: 'Medium Lot Free Trial Active',
        body: 'Your 15-day Medium Lot membership trial (up to 50 vehicles) is active.',
        read: false,
        createdAt: now,
      },
    ],
    emailWorkflows: DEFAULT_EMAIL_WORKFLOWS.map((w) => ({ ...w })),
    emailDispatchLogs: [],
    resetDispatches: [],
  };
}

function loadStaticDb(): StaticDbState {
  try {
    const raw = window.localStorage.getItem(STATIC_DB_KEY);
    if (!raw) {
      const seed = buildInitialStaticDb();
      window.localStorage.setItem(STATIC_DB_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<StaticDbState>;
    const seed = buildInitialStaticDb();
    const demoById = new Map(INITIAL_VEHICLES.map((v) => [v.id, v]));

    let mergedVehicles: VehicleListing[];
    if (Array.isArray(parsed.vehicles) && parsed.vehicles.length > 0) {
      const taggedExisting = parsed.vehicles.map((v) => {
        const demoTpl = demoById.get(v.id);
        if (!demoTpl) return v;
        return {
          ...v,
          isDemo: true,
          images:
            Array.isArray(v.images) && v.images.length >= MAX_IMAGES_PER_LISTING
              ? v.images
              : demoTpl.images,
        };
      });
      const existingIds = new Set(taggedExisting.map((v) => v.id));
      const missingDemos = INITIAL_VEHICLES.filter((v) => !existingIds.has(v.id)).map((v) => ({
        ...v,
        isDemo: true,
      }));
      mergedVehicles = [...taggedExisting, ...missingDemos];
    } else {
      mergedVehicles = seed.vehicles;
    }

    const tiers: MembershipTierConfig[] =
      Array.isArray(parsed.tiers) && parsed.tiers.length === 3
        ? parsed.tiers
        : seed.tiers;

    return {
      ...seed,
      ...parsed,
      theme: parsed.theme || seed.theme,
      fees: {
        ...seed.fees,
        ...(parsed.fees || {}),
      },
      tiers,
      paymentConfig: {
        ...seed.paymentConfig,
        ...(parsed.paymentConfig || {}),
      },
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      securityConfig: {
        ...seed.securityConfig,
        ...(parsed.securityConfig || {}),
        showDemoVehicles: parsed.securityConfig?.showDemoVehicles !== false,
      },
      vehicleTypes:
        Array.isArray(parsed.vehicleTypes) && parsed.vehicleTypes.length > 0
          ? parsed.vehicleTypes
          : seed.vehicleTypes,
      vehicles: mergedVehicles,
      members:
        Array.isArray(parsed.members) && parsed.members.length > 0
          ? parsed.members
          : seed.members,
      memberNotifications: Array.isArray(parsed.memberNotifications)
        ? parsed.memberNotifications
        : seed.memberNotifications,
      emailWorkflows:
        Array.isArray(parsed.emailWorkflows) && parsed.emailWorkflows.length > 0
          ? parsed.emailWorkflows
          : seed.emailWorkflows,
      emailDispatchLogs: Array.isArray(parsed.emailDispatchLogs)
        ? parsed.emailDispatchLogs
        : [],
    };
  } catch {
    return buildInitialStaticDb();
  }
}

function getVisibleStaticVehicles(db: StaticDbState): VehicleListing[] {
  return db.securityConfig.showDemoVehicles !== false
    ? db.vehicles
    : db.vehicles.filter((v) => !v.isDemo);
}

function saveStaticDb(db: StaticDbState): void {
  try {
    window.localStorage.setItem(STATIC_DB_KEY, JSON.stringify(db));
  } catch {
    // ignore storage quota overflow
  }
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function sanitizeMember(m: StaticMemberRecord): MemberProfile {
  const { password: _pw, ...safe } = m;
  return safe;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseBodyJson(init?: RequestInit): Record<string, unknown> {
  if (!init?.body || typeof init.body !== 'string') return {};
  try {
    return JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function getBearerToken(init?: RequestInit): string {
  const headers = new Headers(init?.headers || {});
  const auth = headers.get('Authorization') || headers.get('authorization') || '';
  return auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
}

function runCsvImportStatic(
  db: StaticDbState,
  member: StaticMemberRecord,
  csvText: string,
  source: 'csv-upload' | 'auto-fetch'
) {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return { error: 'CSV must contain a header row and at least one vehicle row.' };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const findCol = (aliases: string[]) =>
    headers.findIndex((h) => aliases.some((a) => h.includes(a)));

  const colStock = findCol(['stock']);
  const colYear = findCol(['year']);
  const colMake = findCol(['make']);
  const colModel = findCol(['model']);
  const colTrim = findCol(['trim']);
  const colColor = findCol(['color']);
  const colCond = findCol(['running', 'condition']);
  const colPrice = findCol(['price']);
  const colDisc = findCol(['discount']);
  const colType = findCol(['type', 'body']);
  const colImg = findCol(['image']);
  const colVid = findCol(['video']);

  const knownModels = new Set(db.vehicles.map((v) => `${v.make.toLowerCase()}::${v.model.toLowerCase()}`));
  const errorRows: FeedErrorRow[] = [];
  let importedCount = 0;

  for (let i = 1; i < lines.length; i++) {
    const row = parseCsvLine(lines[i]);
    const get = (idx: number) => (idx >= 0 ? (row[idx] || '').trim() : '');
    const stockNumber = get(colStock) || `STK-STATIC-${Date.now().toString().slice(-4)}-${i}`;
    const yearStr = get(colYear);
    const make = get(colMake) || 'Unknown Make';
    const model = get(colModel) || 'Unknown Model';
    const trim = get(colTrim);
    const color = get(colColor);
    const runningCondition = get(colCond) || 'Unverified';
    const priceRaw = Number(get(colPrice).replace(/[^0-9.]/g, '')) || 0;
    const discRaw = Number(get(colDisc).replace(/[^0-9.]/g, '')) || 0;
    const bodyType = get(colType) || 'Sedan';
    const rawCsvImgs = get(colImg)
      .split(/[;|]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, MAX_IMAGES_PER_LISTING);
    const imgList =
      rawCsvImgs.length > 0
        ? rawCsvImgs
        : ['/src/assets/images/hero_showroom_coupe_1795720142971.jpg'];
    const vidUrl = get(colVid) || 'turntable://360-walkaround';

    if (bodyType && !db.vehicleTypes.some((t) => t.toLowerCase() === bodyType.toLowerCase())) {
      db.vehicleTypes.push(bodyType);
    }

    const missingFields: string[] = [];
    if (!get(colYear)) missingFields.push('Year');
    if (!get(colMake)) missingFields.push('Make');
    if (!get(colModel)) missingFields.push('Model');
    if (!trim) missingFields.push('Trim');
    if (!color) missingFields.push('Color');
    if (!get(colCond)) missingFields.push('Running Condition');
    if (priceRaw <= 0) missingFields.push('Price');

    const modelUnknown =
      Boolean(get(colMake)) &&
      Boolean(get(colModel)) &&
      !knownModels.has(`${make.toLowerCase()}::${model.toLowerCase()}`);

    const errorReasons: string[] = [];
    if (missingFields.length > 0) errorReasons.push(`Missing: ${missingFields.join(', ')}`);
    if (modelUnknown) errorReasons.push(`Model unknown: ${make} ${model}`);

    const id = `veh-static-${Date.now()}-${i}`;
    const yearNum = Number(yearStr) || new Date().getFullYear();

    db.vehicles.unshift({
      id,
      ownerId: member.id,
      stockNumber,
      title: `${yearNum} ${make} ${model}${trim ? ` ${trim}` : ''}`.trim(),
      make,
      model,
      trim: trim || undefined,
      exteriorColor: color || 'Standard Finish',
      runningCondition,
      year: yearNum,
      price: priceRaw,
      discountPrice: discRaw > 0 && discRaw < priceRaw ? discRaw : undefined,
      currency: 'USD',
      mileage: 0,
      mileageUnit: 'km',
      bodyType,
      transmission: 'Automatic',
      fuelType: 'Petrol',
      drivetrain: 'AWD',
      condition: 'Used',
      country: member.country || 'United States',
      city: member.city || 'Austin, TX',
      dealerId: member.id,
      sellerName: member.companyName || member.fullName,
      sellerContact: member.email,
      sellerType: member.accountType === 'Dealership' ? 'Dealership' : 'Private Seller',
      sellerLogo: member.logoUrl || undefined,
      description: 'Imported via Static Hosting CSV Upload.',
      highlights: [runningCondition, color || 'Standard Finish'],
      images: imgList,
      video360Url: vidUrl,
      video360Label: 'Seller Walkaround Media',
      feedErrors: errorReasons.length > 0 ? errorReasons : undefined,
      createdAt: new Date().toISOString(),
    });
    importedCount++;

    if (errorReasons.length > 0) {
      errorRows.push({
        rowNumber: i + 1,
        stockNumber,
        year: yearStr,
        make,
        model,
        trim,
        color,
        runningCondition,
        price: priceRaw ? String(priceRaw) : '',
        discountPrice: discRaw ? String(discRaw) : '',
        missingFields,
        modelUnknown,
        errorSummary: errorReasons.join('; '),
        listingId: id,
        listedOnline: true,
      });
    }
  }

  const csvReportHeader = 'Row,Stock Number,Year,Make,Model,Trim,Color,Running Condition,Price,Discount Price,Errors,Listed Online';
  const csvReportRows = errorRows.map(
    (r) =>
      `${r.rowNumber},"${r.stockNumber}","${r.year}","${r.make}","${r.model}","${r.trim}","${r.color}","${r.runningCondition}","${r.price}","${r.discountPrice}","${r.errorSummary}",Yes`
  );
  const notification: NotificationLog = {
    id: `notif-static-${Date.now()}`,
    sellerEmail: member.email,
    adminEmail: db.fees.adminNotificationEmail || STATIC_ADMIN_EMAIL,
    source,
    totalImported: importedCount,
    errorCount: errorRows.length,
    errorRows,
    csvReportContent: [csvReportHeader, ...csvReportRows].join('\n'),
    deliveryStatus: 'Logged locally in Static Edition',
    createdAt: new Date().toISOString(),
  };
  db.notifications.unshift(notification);
  saveStaticDb(db);
  return { importedCount, errorCount: errorRows.length, errorRows, notification };
}

export function installStaticApiFallback(): void {
  if (typeof window === 'undefined') return;
  const origFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (!rawUrl.startsWith('/api/')) {
      return origFetch(input, init);
    }

    const url = new URL(rawUrl, window.location.origin);
    const pathname = url.pathname;
    const method = (init?.method || 'GET').toUpperCase();
    const body = parseBodyJson(init);
    const token = getBearerToken(init);
    const db = loadStaticDb();

    const getAdminAuth = () => token === 'static-admin-token';
    const getMemberAuth = (): StaticMemberRecord | null => {
      if (!token.startsWith('static-member:')) return null;
      const id = token.slice('static-member:'.length);
      return db.members.find((m) => m.id === id) || null;
    };

    if (pathname === '/api/sample-dealer-feed.csv') {
      return new Response(SAMPLE_DEALER_CSV, { status: 200, headers: { 'Content-Type': 'text/csv' } });
    }

    if (pathname === '/api/rates') {
      try {
        const fx = await origFetch('https://open.er-api.com/v6/latest/USD');
        if (fx.ok) {
          const data = (await fx.json()) as { rates?: Record<string, number> };
          if (data.rates) {
            return jsonResponse({
              base: 'USD',
              rates: {
                USD: 1,
                PHP: data.rates.PHP || FALLBACK_USD_RATES.PHP,
                EUR: data.rates.EUR || FALLBACK_USD_RATES.EUR,
                GBP: data.rates.GBP || FALLBACK_USD_RATES.GBP,
                JPY: data.rates.JPY || FALLBACK_USD_RATES.JPY,
                AED: data.rates.AED || FALLBACK_USD_RATES.AED,
                AUD: data.rates.AUD || FALLBACK_USD_RATES.AUD,
                CAD: data.rates.CAD || FALLBACK_USD_RATES.CAD,
                SGD: data.rates.SGD || FALLBACK_USD_RATES.SGD,
              },
              live: true,
            });
          }
        }
      } catch {
        // fallback below
      }
      return jsonResponse({ base: 'USD', rates: FALLBACK_USD_RATES, live: false });
    }

    if (pathname === '/api/theme' && method === 'GET') {
      return jsonResponse({ theme: db.theme });
    }
    if (pathname === '/api/fees' && method === 'GET') {
      return jsonResponse({ fees: db.fees });
    }
    if (pathname === '/api/tiers' && method === 'GET') {
      return jsonResponse({ tiers: db.tiers });
    }
    if (pathname.startsWith('/api/vehicles/') && pathname.endsWith('/view') && method === 'POST') {
      const id = decodeURIComponent(pathname.split('/')[3] || '');
      const veh = db.vehicles.find((v) => v.id === id);
      if (veh) {
        veh.viewCount = (veh.viewCount || 0) + 1;
        saveStaticDb(db);
      }
      return jsonResponse({ ok: true, viewCount: veh?.viewCount || 0 });
    }
    if (pathname === '/api/payments/config' && method === 'GET') {
      return jsonResponse({ config: db.paymentConfig });
    }
    if (
      (pathname === '/api/payments/create-checkout' ||
        pathname === '/api/payments/create-subscription') &&
      method === 'POST'
    ) {
      const purpose = body.purpose as PaymentPurpose | undefined;
      const allowed: PaymentPurpose[] = ['tier_small', 'tier_medium', 'tier_large', 'featured_boost'];
      if (!purpose || !allowed.includes(purpose)) {
        return jsonResponse({ error: 'Valid PayPal payment purpose is required.' }, 400);
      }

      const memAuth = getMemberAuth();
      const adminAuth = getAdminAuth();
      let amountUsd = 0;
      let purposeLabel = '';
      let tierId: MembershipTierId | undefined;
      let billingCycle: 'monthly' | 'one-time' = 'monthly';
      let vehicleTitle: string | undefined;
      let vehicleId: string | undefined;
      const memberId: string | undefined = memAuth?.id;

      if (purpose === 'featured_boost') {
        if (!memAuth && !adminAuth) {
          return jsonResponse({ error: 'Sign in as a member or admin to boost a listing.' }, 401);
        }
        const vid = String(body.vehicleId || '');
        const veh = db.vehicles.find((v) => v.id === vid);
        if (!veh) return jsonResponse({ error: 'Vehicle listing not found.' }, 404);
        if (memAuth && !adminAuth && veh.ownerId && veh.ownerId !== memAuth.id) {
          return jsonResponse({ error: 'You can only boost your own vehicle listings.' }, 403);
        }
        amountUsd = Math.max(1, db.fees.featuredBoostUsd);
        billingCycle = 'one-time';
        vehicleId = veh.id;
        vehicleTitle = veh.title;
        purposeLabel = `Featured Boost · ${veh.title}`;
      } else {
        tierId = purpose.replace('tier_', '') as MembershipTierId;
        const tier = db.tiers.find((t) => t.id === tierId);
        if (!tier) return jsonResponse({ error: 'Membership tier not found.' }, 404);
        amountUsd = Math.max(1, tier.monthlyPriceUsd);
        billingCycle = 'monthly';
        purposeLabel = `${tier.name} Monthly Membership`;
      }

      const payerName = String(body.payerName || memAuth?.fullName || '').trim().slice(0, 100);
      const payerEmail = String(body.payerEmail || memAuth?.email || '').trim().slice(0, 120);
      if (!payerName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payerEmail)) {
        return jsonResponse({ error: 'Valid payer name and email address are required.' }, 400);
      }

      const refRand = Math.random().toString(36).slice(2, 8).toUpperCase();
      const referenceCode = `PP-${refRand}`;
      const checkoutUrl =
        billingCycle === 'monthly'
          ? buildPayPalRecurringUrl(db.paymentConfig, amountUsd, purposeLabel, referenceCode)
          : buildPayPalCheckoutUrl(db.paymentConfig, amountUsd, purposeLabel, referenceCode);

      const nowIso = new Date().toISOString();
      const tx: PaymentTransaction = {
        id: `pay-${Date.now()}`,
        referenceCode,
        purpose,
        purposeLabel,
        tierId,
        billingCycle,
        amountUsd,
        payerName,
        payerEmail,
        memberId,
        vehicleId,
        vehicleTitle,
        gatewayUsed: 'paypal',
        checkoutUrl,
        status: 'Pending',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.payments.unshift(tx);
      saveStaticDb(db);
      return jsonResponse({ payment: tx, config: db.paymentConfig }, 201);
    }
    if (pathname === '/api/payments/capture-or-verify' && method === 'POST') {
      const tx = db.payments.find(
        (p) => p.id === body.paymentId || p.referenceCode === body.referenceCode
      );
      if (!tx) return jsonResponse({ error: 'Payment record not found.' }, 404);
      tx.externalTxNote = String(
        body.externalTxNote || 'Completed PayPal checkout confirmation'
      ).slice(0, 240);
      tx.status = 'Awaiting Confirmation';
      tx.updatedAt = new Date().toISOString();
      saveStaticDb(db);
      return jsonResponse({ payment: tx, activated: false });
    }
    if (pathname.startsWith('/api/payments/') && pathname.endsWith('/confirm-reference') && method === 'POST') {
      const id = decodeURIComponent(pathname.split('/')[3] || '');
      const tx = db.payments.find((p) => p.id === id);
      if (!tx) return jsonResponse({ error: 'Payment record not found.' }, 404);
      if (String(body.referenceCode || '').trim() !== tx.referenceCode) {
        return jsonResponse({ error: 'Invalid payment reference code.' }, 403);
      }
      tx.externalTxNote = String(body.externalTxNote || 'Completed PayPal checkout').trim().slice(0, 240);
      if (tx.status === 'Pending') tx.status = 'Awaiting Confirmation';
      tx.updatedAt = new Date().toISOString();
      saveStaticDb(db);
      return jsonResponse({ payment: tx });
    }
    if (pathname === '/api/security/status' && method === 'GET') {
      return jsonResponse(db.securityConfig);
    }
    if (pathname === '/api/security/bot-challenge' && method === 'GET') {
      const a = 3;
      const b = 4;
      return jsonResponse({
        challengeId: 'static-human-check',
        prompt: `What is ${a} + ${b}?`,
        expiresAt: Date.now() + 600_000,
        signature: 'static-sig',
      });
    }
    if (pathname === '/api/security/verify-human' && method === 'POST') {
      return jsonResponse({ humanPassToken: 'static-human-pass' });
    }

    if (pathname === '/api/vehicle-types' && method === 'GET') {
      return jsonResponse({ vehicleTypes: db.vehicleTypes });
    }
    if (pathname === '/api/vehicles' && method === 'GET') {
      const memberLogoMap = new Map<string, string>();
      for (const m of db.members) {
        if (m.logoUrl) memberLogoMap.set(m.id, m.logoUrl);
      }
      const visible = getVisibleStaticVehicles(db).map((v) => ({
        ...v,
        sellerLogo:
          v.ownerId && memberLogoMap.get(v.ownerId) ? memberLogoMap.get(v.ownerId) : v.sellerLogo,
      }));
      return jsonResponse({
        vehicles: visible,
        demoVehiclesCount: db.vehicles.filter((v) => v.isDemo).length,
        realVehiclesCount: db.vehicles.filter((v) => !v.isDemo).length,
      });
    }
    if ((pathname === '/api/vehicles' || pathname === '/api/listings') && method === 'POST') {
      const member = getMemberAuth();
      if (member && member.maxListings !== null) {
        const count = db.vehicles.filter((v) => v.ownerId === member.id).length;
        if (count >= member.maxListings) {
          return jsonResponse(
            {
              error: `Your ${member.tierName} plan supports up to ${member.maxListings} active listings.`,
            },
            403
          );
        }
      }
      if (Array.isArray(body.images) && body.images.length > MAX_IMAGES_PER_LISTING) {
        return jsonResponse({ error: `Maximum ${MAX_IMAGES_PER_LISTING} images allowed per listing.` }, 400);
      }
      const bodyType = String(body.bodyType || 'SUV').trim();
      if (bodyType && !db.vehicleTypes.some((t) => t.toLowerCase() === bodyType.toLowerCase())) {
        db.vehicleTypes.push(bodyType);
      }
      const newVehicle: VehicleListing = {
        ...(body as unknown as VehicleListing),
        id: `veh-static-${Date.now()}`,
        ownerId: member?.id || (getAdminAuth() ? 'admin' : undefined),
        sellerLogo: member?.logoUrl || (body.sellerLogo as string | undefined),
        isDemo: false,
        viewCount: 0,
        inquiryCount: 0,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      db.vehicles.unshift(newVehicle);
      saveStaticDb(db);
      return jsonResponse(
        { vehicle: newVehicle, listing: newVehicle, vehicleTypes: db.vehicleTypes },
        201
      );
    }
    if (pathname.startsWith('/api/listings/') && method === 'PUT') {
      const member = getMemberAuth();
      const isAdmin = getAdminAuth();
      if (!member && !isAdmin) return jsonResponse({ error: 'Unauthorized' }, 401);
      const id = decodeURIComponent(pathname.split('/').pop() || '');
      const idx = db.vehicles.findIndex(
        (v) => v.id === id && (isAdmin || v.ownerId === member?.id)
      );
      if (idx === -1) return jsonResponse({ error: 'Listing not found.' }, 404);
      const patch = body as Partial<VehicleListing>;
      if (Array.isArray(patch.images) && patch.images.length > MAX_IMAGES_PER_LISTING) {
        return jsonResponse({ error: `Maximum ${MAX_IMAGES_PER_LISTING} images allowed per listing.` }, 400);
      }
      const updated: VehicleListing = {
        ...db.vehicles[idx],
        ...patch,
        id,
        discountPrice:
          patch.discountPrice === 0 || patch.discountPrice === undefined
            ? undefined
            : patch.discountPrice,
      };
      updated.title = `${updated.year} ${updated.make} ${updated.model}${updated.trim ? ` ${updated.trim}` : ''}`.trim();
      if (
        updated.bodyType &&
        !db.vehicleTypes.some((t) => t.toLowerCase() === updated.bodyType.toLowerCase())
      ) {
        db.vehicleTypes.push(updated.bodyType);
      }
      db.vehicles[idx] = updated;
      saveStaticDb(db);
      return jsonResponse({ listing: updated, vehicleTypes: db.vehicleTypes });
    }
    if (pathname.startsWith('/api/listings/') && method === 'DELETE') {
      const member = getMemberAuth();
      const isAdmin = getAdminAuth();
      if (!member && !isAdmin) return jsonResponse({ error: 'Unauthorized' }, 401);
      const id = decodeURIComponent(pathname.split('/').pop() || '');
      const target = db.vehicles.find((v) => v.id === id);
      if (!target) return jsonResponse({ error: 'Listing not found.' }, 404);
      if (!isAdmin && target.ownerId !== member?.id) {
        return jsonResponse({ error: 'You can only delete your own vehicle listings.' }, 403);
      }
      db.vehicles = db.vehicles.filter((v) => v.id !== id);
      saveStaticDb(db);
      return jsonResponse({ deleted: true });
    }

    if (pathname === '/api/blog' && method === 'GET') {
      return jsonResponse({ posts: db.blogPosts.filter((p) => p.published) });
    }

    if (pathname === '/api/auth/trial-eligibility' && method === 'GET') {
      return jsonResponse({ trialEligible: true, reason: 'Static trial eligible in browser.' });
    }
    if (pathname === '/api/auth/login' && method === 'POST') {
      const identifier = String(body.identifier || '').trim().toLowerCase();
      const password = String(body.password || '');
      const member = db.members.find(
        (m) =>
          (m.username.toLowerCase() === identifier || m.email.toLowerCase() === identifier) &&
          m.password === password
      );
      if (!member) return jsonResponse({ error: 'Invalid username/email or password.' }, 401);
      return jsonResponse({ token: `static-member:${member.id}`, member: sanitizeMember(member) });
    }
    if (pathname === '/api/auth/signup' && method === 'POST') {
      const email = String(body.email || '').trim().toLowerCase();
      const username = String(body.username || email.split('@')[0] || 'member').trim();
      if (!email || !body.password) return jsonResponse({ error: 'Email and password are required.' }, 400);
      if (db.members.some((m) => m.email.toLowerCase() === email)) {
        return jsonResponse({ error: 'An account with this email already exists.' }, 409);
      }
      const now = new Date().toISOString();
      const tierId: MembershipTierId =
        body.tierId === 'small' || body.tierId === 'large' ? body.tierId : 'medium';
      const tier = db.tiers.find((t) => t.id === tierId) || db.tiers[1] || db.tiers[0];
      const wantsTrial = body.useTrial !== false;
      const created: StaticMemberRecord = {
        id: `member-${Date.now()}`,
        username,
        email,
        password: String(body.password),
        fullName: String(body.fullName || username),
        phone: '',
        bio: '',
        accountType: body.accountType === 'Private Seller' ? 'Private Seller' : 'Dealership',
        companyName: String(body.companyName || ''),
        country: String(body.country || 'United States'),
        city: String(body.city || ''),
        logoUrl: '',
        autoSyncEnabled: false,
        lastFeedSyncAt: null,
        tier: tier.id,
        tierName: tier.name,
        plan: 'monthly',
        priceUsd: tier.monthlyPriceUsd,
        maxListings: tier.maxListings,
        status: wantsTrial ? 'trialing' : 'active',
        trialStartedAt: wantsTrial ? now : null,
        trialEndsAt: wantsTrial ? new Date(Date.now() + db.fees.trialDays * 86_400_000).toISOString() : null,
        trialDaysRemaining: wantsTrial ? db.fees.trialDays : 0,
        nextBillingAt: new Date(Date.now() + (wantsTrial ? db.fees.trialDays : 30) * 86_400_000).toISOString(),
        paypalSubscriptionId: null,
        preferences: { ...DEFAULT_PREFERENCES },
        createdAt: now,
      };
      db.members.push(created);
      db.memberNotifications.unshift({
        id: `mn-${Date.now()}`,
        memberId: created.id,
        type: wantsTrial ? 'trial' : 'subscription',
        title: `Welcome to ${tier.name}`,
        body: `Your ${tier.name} plan ($${tier.monthlyPriceUsd}/mo) is ready.`,
        read: false,
        createdAt: now,
      });
      saveStaticDb(db);
      return jsonResponse({ token: `static-member:${created.id}`, member: sanitizeMember(created) }, 201);
    }
    if (pathname === '/api/auth/me' && method === 'GET') {
      if (getAdminAuth()) {
        return jsonResponse({ role: 'admin', username: STATIC_ADMIN_USER, email: STATIC_ADMIN_EMAIL });
      }
      const m = getMemberAuth();
      if (m) return jsonResponse({ role: 'member', member: sanitizeMember(m) });
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }
    if (pathname === '/api/auth/forgot-password' && method === 'POST') {
      const identifier = String(body.identifier || '').trim().toLowerCase();
      const member = db.members.find(
        (m) => m.email.toLowerCase() === identifier || m.username.toLowerCase() === identifier
      );
      if (member) {
        const tok = `static-rst-${Date.now()}`;
        const previewResetUrl = `${window.location.origin}/?resetToken=${tok}`;
        db.resetDispatches.unshift({
          id: `rst-${Date.now()}`,
          token: tok,
          memberId: member.id,
          memberEmail: member.email,
          memberUsername: member.username,
          deliveryChannel: 'admin-preview-outbox',
          deliveryStatus: 'Saved in Static Admin Reset Outbox',
          expiresAt: new Date(Date.now() + 1800_000).toISOString(),
          usedAt: null,
          previewResetUrl,
          createdAt: new Date().toISOString(),
        });
        saveStaticDb(db);
      }
      return jsonResponse({
        ok: true,
        deliveryMode: 'preview-outbox',
        message: 'If that member account exists, a reset link has been placed in the Admin Outbox.',
      });
    }
    if (pathname === '/api/auth/reset-password/validate' && method === 'GET') {
      const tok = url.searchParams.get('token') || '';
      const entry = db.resetDispatches.find((r) => r.token === tok && !r.usedAt);
      if (!entry) return jsonResponse({ valid: false, error: 'Invalid or expired reset link.' }, 400);
      return jsonResponse({ valid: true, username: entry.memberUsername, email: entry.memberEmail });
    }
    if (pathname === '/api/auth/reset-password' && method === 'POST') {
      const tok = String(body.token || '');
      const newPassword = String(body.newPassword || '');
      const entry = db.resetDispatches.find((r) => r.token === tok && !r.usedAt);
      if (!entry || newPassword.length < 6) {
        return jsonResponse({ error: 'Invalid reset token or password too short.' }, 400);
      }
      const member = db.members.find((m) => m.id === entry.memberId);
      if (member) member.password = newPassword;
      entry.usedAt = new Date().toISOString();
      saveStaticDb(db);
      return jsonResponse({ ok: true, message: 'Password updated successfully.' });
    }

    // Member endpoints
    if (pathname === '/api/member/dashboard' && method === 'GET') {
      const m = getMemberAuth();
      if (!m) return jsonResponse({ error: 'Unauthorized' }, 401);
      const mine = db.vehicles.filter((v) => v.ownerId === m.id);
      const totalViews = mine.reduce((sum, v) => sum + (v.viewCount || 0), 0);
      const totalInquiries = mine.reduce((sum, v) => sum + (v.inquiryCount || 0), 0);
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const analytics: MemberAnalyticsSummary = {
        activeListings: mine.length,
        maxListings: m.maxListings,
        totalViews,
        totalInquiries,
        featuredCount: mine.filter((v) => v.featured).length,
        avgViewsPerListing: mine.length > 0 ? Math.round(totalViews / mine.length) : 0,
        dailySeries: Array.from({ length: 7 }, (_, i) => ({
          label: dayNames[new Date(Date.now() - (6 - i) * 86_400_000).getDay()],
          views: i === 6 ? totalViews : Math.round(totalViews * 0.15),
          inquiries: i === 6 ? totalInquiries : 0,
        })),
        topListings: mine.slice(0, 5).map((v) => ({
          id: v.id,
          title: v.title,
          stockNumber: v.stockNumber,
          price: getEffectivePriceUsd(v),
          views: v.viewCount || 0,
          inquiries: v.inquiryCount || 0,
          featured: Boolean(v.featured),
        })),
      };
      return jsonResponse({ member: sanitizeMember(m), analytics });
    }
    if (pathname === '/api/member/notifications' && method === 'GET') {
      const m = getMemberAuth();
      if (!m) return jsonResponse({ error: 'Unauthorized' }, 401);
      return jsonResponse({
        notifications: db.notifications.filter((n) => n.sellerEmail === m.email),
      });
    }
    if (pathname === '/api/member/notifications/feed' && method === 'GET') {
      const m = getMemberAuth();
      if (!m) return jsonResponse({ error: 'Unauthorized' }, 401);
      return jsonResponse({
        items: db.memberNotifications.filter((n) => n.memberId === m.id),
      });
    }
    if (pathname.startsWith('/api/member/notifications/') && pathname.endsWith('/read') && method === 'PATCH') {
      const m = getMemberAuth();
      if (!m) return jsonResponse({ error: 'Unauthorized' }, 401);
      const id = decodeURIComponent(pathname.split('/')[4] || '');
      const item = db.memberNotifications.find((n) => n.id === id && n.memberId === m.id);
      if (item) {
        item.read = true;
        saveStaticDb(db);
      }
      return jsonResponse({ ok: true });
    }
    if (pathname === '/api/push/subscribe' && method === 'POST') {
      return jsonResponse({ ok: true });
    }
    if (pathname === '/api/push/test' && method === 'POST') {
      const m = getMemberAuth();
      if (!m) return jsonResponse({ error: 'Unauthorized' }, 401);
      const item: MemberNotificationItem = {
        id: `mn-${Date.now()}`,
        memberId: m.id,
        type: 'subscription',
        title: String(body.title || 'Subscription Status Alert'),
        body: String(body.body || 'Push alerts active for your PayPal subscription.'),
        read: false,
        createdAt: new Date().toISOString(),
      };
      db.memberNotifications.unshift(item);
      saveStaticDb(db);
      return jsonResponse({ ok: true, item });
    }
    if (pathname === '/api/member/subscription/change-tier' && method === 'POST') {
      const m = getMemberAuth();
      if (!m) return jsonResponse({ error: 'Unauthorized' }, 401);
      const tier = db.tiers.find((t) => t.id === body.tierId);
      if (!tier) return jsonResponse({ error: 'Tier not found' }, 404);
      m.tier = tier.id;
      m.tierName = tier.name;
      m.priceUsd = tier.monthlyPriceUsd;
      m.maxListings = tier.maxListings;
      saveStaticDb(db);
      return jsonResponse({ member: sanitizeMember(m), tier });
    }
    if (pathname === '/api/member/subscription/cancel' && method === 'POST') {
      const m = getMemberAuth();
      if (!m) return jsonResponse({ error: 'Unauthorized' }, 401);
      m.status = 'cancelled';
      m.nextBillingAt = null;
      saveStaticDb(db);
      return jsonResponse({ member: sanitizeMember(m) });
    }
    if (pathname === '/api/member/security/password' && method === 'PUT') {
      const m = getMemberAuth();
      if (!m) return jsonResponse({ error: 'Unauthorized' }, 401);
      if (String(body.currentPassword || '') !== m.password) {
        return jsonResponse({ error: 'Current password is incorrect.' }, 401);
      }
      if (String(body.newPassword || '').length < 8) {
        return jsonResponse({ error: 'New password must be at least 8 characters.' }, 400);
      }
      m.password = String(body.newPassword);
      saveStaticDb(db);
      return jsonResponse({ ok: true, message: 'Password updated successfully.' });
    }
    if (pathname === '/api/member/preferences' && method === 'PUT') {
      const m = getMemberAuth();
      if (!m) return jsonResponse({ error: 'Unauthorized' }, 401);
      m.preferences = {
        ...DEFAULT_PREFERENCES,
        ...(m.preferences || {}),
        ...((body.preferences as Partial<MemberPreferences>) || {}),
      };
      saveStaticDb(db);
      return jsonResponse({ member: sanitizeMember(m) });
    }
    if (pathname === '/api/member/profile' && method === 'PUT') {
      const m = getMemberAuth();
      if (!m) return jsonResponse({ error: 'Unauthorized' }, 401);
      if (typeof body.fullName === 'string' && body.fullName.trim()) m.fullName = body.fullName;
      if (typeof body.email === 'string' && body.email.trim()) m.email = body.email.trim().toLowerCase();
      if (typeof body.phone === 'string') m.phone = body.phone;
      if (typeof body.bio === 'string') m.bio = body.bio;
      if (body.accountType === 'Dealership' || body.accountType === 'Private Seller') {
        m.accountType = body.accountType;
      }
      if (typeof body.companyName === 'string') m.companyName = body.companyName;
      if (typeof body.country === 'string') m.country = body.country;
      if (typeof body.city === 'string') m.city = body.city;
      if (typeof body.logoUrl === 'string') m.logoUrl = body.logoUrl;
      if (typeof body.feedUrl === 'string') m.feedUrl = body.feedUrl;
      if (typeof body.autoSyncEnabled === 'boolean') m.autoSyncEnabled = body.autoSyncEnabled;
      saveStaticDb(db);
      return jsonResponse({ member: sanitizeMember(m) });
    }
    if (pathname === '/api/member/feed/import-csv' && method === 'POST') {
      if (!db.securityConfig.csvAutofeedEnabled) {
        return jsonResponse({ error: 'CSV upload is disabled by Admin.' }, 403);
      }
      const m = getMemberAuth();
      if (!m) return jsonResponse({ error: 'Unauthorized' }, 401);
      const result = runCsvImportStatic(db, m, String(body.csvText || ''), 'csv-upload');
      if ('error' in result) return jsonResponse({ error: result.error }, 400);
      return jsonResponse(result);
    }
    if (pathname === '/api/member/feed/fetch-url' && method === 'POST') {
      if (!db.securityConfig.csvAutofeedEnabled) {
        return jsonResponse({ error: 'Feed fetch is disabled by Admin.' }, 403);
      }
      const m = getMemberAuth();
      if (!m) return jsonResponse({ error: 'Unauthorized' }, 401);
      const feedUrl = String(body.feedUrl || '').trim();
      let csvText = '';
      if (feedUrl === '/api/sample-dealer-feed.csv') {
        csvText = SAMPLE_DEALER_CSV;
      } else {
        try {
          const remote = await origFetch(feedUrl);
          if (!remote.ok) throw new Error('HTTP ' + remote.status);
          csvText = await remote.text();
        } catch {
          return jsonResponse(
            {
              error:
                'External URL blocked cross-origin fetch in Static Edition. Upload the CSV file directly or use Version 2 (Full Node.js Edition) for server-side URL fetching.',
            },
            400
          );
        }
      }
      m.feedUrl = feedUrl;
      const result = runCsvImportStatic(db, m, csvText, 'auto-fetch');
      if ('error' in result) return jsonResponse({ error: result.error }, 400);
      return jsonResponse(result);
    }
    if (pathname.startsWith('/api/member/vehicles/') && method === 'PATCH') {
      const m = getMemberAuth();
      if (!m) return jsonResponse({ error: 'Unauthorized' }, 401);
      const id = decodeURIComponent(pathname.split('/').pop() || '');
      const idx = db.vehicles.findIndex((v) => v.id === id && v.ownerId === m.id);
      if (idx === -1) return jsonResponse({ error: 'Vehicle not found.' }, 404);
      const patch = body as Partial<VehicleListing>;
      if (Array.isArray(patch.images) && patch.images.length > MAX_IMAGES_PER_LISTING) {
        return jsonResponse({ error: `Maximum ${MAX_IMAGES_PER_LISTING} images allowed per listing.` }, 400);
      }
      db.vehicles[idx] = { ...db.vehicles[idx], ...patch, id };
      saveStaticDb(db);
      return jsonResponse({ vehicle: db.vehicles[idx] });
    }
    if (pathname.startsWith('/api/member/vehicles/') && method === 'DELETE') {
      const m = getMemberAuth();
      if (!m) return jsonResponse({ error: 'Unauthorized' }, 401);
      const id = decodeURIComponent(pathname.split('/').pop() || '');
      db.vehicles = db.vehicles.filter((v) => !(v.id === id && v.ownerId === m.id));
      saveStaticDb(db);
      return jsonResponse({ ok: true });
    }

    // Leads & Smart Client-side Assistant
    if (pathname === '/api/leads' && method === 'POST') {
      const lead: CustomerLead = {
        id: `lead-static-${Date.now()}`,
        customerName: String(body.customerName || 'Website Visitor'),
        customerEmail: String(body.customerEmail || ''),
        customerPhone: String(body.customerPhone || ''),
        preferredVehicle: String(body.preferredVehicle || 'General Inquiry'),
        vehicleId: typeof body.vehicleId === 'string' ? body.vehicleId : undefined,
        budgetUsd: typeof body.budgetUsd === 'number' ? body.budgetUsd : undefined,
        country: String(body.country || 'United States'),
        notes: String(body.notes || ''),
        source: body.source === 'ai-chatbot' ? 'ai-chatbot' : 'lead-form',
        status: 'New',
        adminEmail: db.fees.adminNotificationEmail || STATIC_ADMIN_EMAIL,
        deliveryChannel: 'admin-inbox-log',
        deliveryStatus: 'Saved to Local Admin Leads CRM (Static Edition)',
        createdAt: new Date().toISOString(),
      };
      db.leads.unshift(lead);
      saveStaticDb(db);
      return jsonResponse({ lead }, 201);
    }

    if (pathname === '/api/assistant/chat' && method === 'POST') {
      if (!db.securityConfig.aiConciergeEnabled) {
        return jsonResponse({ error: 'Assistant is currently turned off by Admin.' }, 503);
      }
      const visible = getVisibleStaticVehicles(db);
      const msgs = (Array.isArray(body.messages) ? body.messages : []) as { role: string; text: string }[];
      const lastText = String(msgs[msgs.length - 1]?.text || '').toLowerCase();
      const sortedByMileage = [...visible].sort((a, b) => a.mileage - b.mileage);
      const sortedByDiscount = [...visible].sort((a, b) => {
        const da = a.discountPrice ? (a.price - a.discountPrice) / a.price : 0;
        const dbPct = b.discountPrice ? (b.price - b.discountPrice) / b.price : 0;
        return dbPct - da;
      });

      const emailMatch = lastText.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
      let capturedLead: CustomerLead | null = null;
      if (emailMatch) {
        capturedLead = {
          id: `lead-chat-${Date.now()}`,
          customerName: 'Chat Visitor',
          customerEmail: emailMatch[0],
          customerPhone: '',
          preferredVehicle: 'Concierge Chat Inquiry',
          country: 'United States',
          notes: msgs[msgs.length - 1]?.text || '',
          source: 'ai-chatbot',
          status: 'New',
          adminEmail: db.fees.adminNotificationEmail || STATIC_ADMIN_EMAIL,
          deliveryChannel: 'admin-inbox-log',
          deliveryStatus: 'Captured in Local Admin Leads CRM',
          createdAt: new Date().toISOString(),
        };
        db.leads.unshift(capturedLead);
        saveStaticDb(db);
      }

      let recommended = visible.slice(0, 3);
      let reply = `Here are top inventory picks from ${db.theme.siteName}. Leave your email or open the Lead Form tab if you would like a specialist to contact you.`;

      if (lastText.includes('mileage')) {
        recommended = sortedByMileage.slice(0, 3);
        reply = `Lowest-mileage options currently listed: ${recommended
          .map((v) => `${v.title} (${v.mileage.toLocaleString()} ${v.mileageUnit}, $${getEffectivePriceUsd(v).toLocaleString()} USD)`)
          .join('; ')}.`;
      } else if (lastText.includes('discount') || lastText.includes('deal')) {
        recommended = sortedByDiscount.slice(0, 3);
        reply = `Best discounted listings right now: ${recommended
          .map((v) => `${v.title} ($${getEffectivePriceUsd(v).toLocaleString()} USD)`)
          .join('; ')}.`;
      } else if (lastText.includes('suv') || lastText.includes('truck') || lastText.includes('pick')) {
        const matches = visible.filter((v) => /suv|truck|pick/i.test(v.bodyType));
        if (matches.length > 0) recommended = matches.slice(0, 3);
        reply = `Here are matching Trucks & SUVs in stock: ${recommended
          .map((v) => `${v.title} ($${getEffectivePriceUsd(v).toLocaleString()} USD)`)
          .join('; ')}.`;
      }
      if (capturedLead) {
        reply = `Thank you! We saved your inquiry for ${capturedLead.customerEmail} into the Admin Leads CRM. ${reply}`;
      }

      return jsonResponse({
        reply,
        recommendedVehicleIds: recommended.map((v) => v.id),
        capturedLead,
      });
    }

    if (pathname === '/api/assistant/smart-compare' && method === 'POST') {
      if (!db.securityConfig.aiConciergeEnabled) {
        return jsonResponse({ error: 'Smart compare assistant is turned off by Admin.' }, 503);
      }
      const ids = Array.isArray(body.vehicleIds) ? (body.vehicleIds as string[]) : [];
      const visible = getVisibleStaticVehicles(db);
      const selected = ids
        .map((id) => visible.find((v) => v.id === id))
        .filter((v): v is VehicleListing => Boolean(v));
      if (selected.length < 2) {
        return jsonResponse({ error: 'Select at least 2 vehicles to compare.' }, 400);
      }
      const adv = computeComparisonAdvantages(selected);
      const bestCar = selected.find((c) => adv.bestPriceIds.has(c.id)) || selected[0];
      return jsonResponse({
        verdict: {
          headline: `${bestCar.title} leads on overall value`,
          bestOverallId: bestCar.id,
          whyBest: `${bestCar.title} offers competitive pricing ($${getEffectivePriceUsd(bestCar).toLocaleString()} USD) alongside ${bestCar.mileage.toLocaleString()} ${bestCar.mileageUnit}.`,
          keyDifferences: selected.map(
            (c) =>
              `${c.title}: $${getEffectivePriceUsd(c).toLocaleString()} USD · ${c.mileage.toLocaleString()} ${c.mileageUnit} · ${c.runningCondition || c.condition}`
          ),
        },
      });
    }

    // Admin endpoints
    if (pathname === '/api/admin/login' && method === 'POST') {
      const username = String(body.username || '').trim();
      const passcode = String(body.passcode || '');
      if (username !== STATIC_ADMIN_USER || passcode !== STATIC_ADMIN_PASS) {
        return jsonResponse({ error: 'Invalid admin credentials.' }, 401);
      }
      return jsonResponse({
        token: 'static-admin-token',
        username: STATIC_ADMIN_USER,
        email: STATIC_ADMIN_EMAIL,
        mfaEnabled: false,
      });
    }
    if (pathname === '/api/admin/status' && method === 'GET') {
      return jsonResponse({ configured: true, mfaEnabled: false });
    }
    if (pathname === '/api/admin/mfa/status' && method === 'GET') {
      return jsonResponse({ enabled: false, mfaEnabled: false });
    }
    if (pathname === '/api/admin/changelog' && method === 'GET') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      return jsonResponse({ entries: db.changelog, notes: db.notes });
    }
    if (pathname === '/api/admin/blog' && method === 'GET') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      return jsonResponse({ posts: db.blogPosts });
    }
    if ((pathname === '/api/admin/overview' || pathname === '/api/admin/dashboard') && method === 'GET') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      const botStats = {
        blockedScraperRequests: 0,
        blockedRateLimitRequests: 0,
        failedBotChallenges: 0,
        verifiedHumanSubmissions: 0,
        lastBlockedAgent: null,
        lastBlockedAt: null,
      };
      return jsonResponse({
        entries: db.changelog,
        notes: db.notes,
        members: db.members.map(sanitizeMember),
        trialDevices: [],
        notifications: db.notifications,
        passwordResetDispatches: db.resetDispatches,
        resetDispatches: db.resetDispatches,
        leads: db.leads,
        blogPosts: db.blogPosts,
        mfaEnabled: false,
        securityConfig: {
          ...db.securityConfig,
          showDemoVehicles: db.securityConfig.showDemoVehicles !== false,
        },
        botAuditStats: botStats,
        botStats,
        paymentConfig: db.paymentConfig,
        payments: db.payments,
        tiers: db.tiers,
        demoVehiclesCount: db.vehicles.filter((v) => v.isDemo).length,
        realVehiclesCount: db.vehicles.filter((v) => !v.isDemo).length,
      });
    }
    if (pathname === '/api/admin/analytics' && method === 'GET') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      const activeMembersList = db.members.filter((m) => m.status === 'active');
      const analytics: AdminAnalyticsSummary = {
        mrrUsd: activeMembersList.reduce((sum, m) => sum + (m.priceUsd || 0), 0),
        activeMembers: activeMembersList.length,
        trialingMembers: db.members.filter((m) => m.status === 'trialing').length,
        totalVehicles: db.vehicles.length,
        totalViews: db.vehicles.reduce((sum, v) => sum + (v.viewCount || 0), 0),
        totalLeads: db.leads.length,
        totalRevenueUsd: db.payments
          .filter((p) => p.status === 'Paid')
          .reduce((sum, p) => sum + p.amountUsd, 0),
        tierBreakdown: (['small', 'medium', 'large'] as MembershipTierId[]).map((tierId) => ({
          tierId,
          count: db.members.filter((m) => (m.tier || 'medium') === tierId).length,
        })),
      };
      return jsonResponse({ analytics });
    }
    if (pathname === '/api/admin/workflows' && method === 'GET') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      return jsonResponse({ workflows: db.emailWorkflows, logs: db.emailDispatchLogs });
    }
    if (pathname === '/api/admin/workflows' && method === 'PUT') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      if (Array.isArray(body.workflows)) {
        db.emailWorkflows = body.workflows as EmailWorkflowRule[];
        saveStaticDb(db);
      }
      return jsonResponse({ workflows: db.emailWorkflows });
    }
    if (pathname === '/api/admin/workflows/test' && method === 'POST') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      const wf = db.emailWorkflows.find((w) => w.id === body.workflowId);
      const log: EmailDispatchLog = {
        id: `eml-${Date.now()}`,
        workflowKey: wf?.key || 'welcome_trial',
        toEmail: String(body.toEmail || db.fees.adminNotificationEmail),
        subject: wf?.subject || 'Test Workflow Email',
        bodyPreview: wf?.bodyTemplate || 'Sample automated email message.',
        provider: 'preview-log',
        status: 'logged',
        createdAt: new Date().toISOString(),
      };
      db.emailDispatchLogs.unshift(log);
      saveStaticDb(db);
      return jsonResponse({ log });
    }
    if (pathname === '/api/admin/tiers' && method === 'PUT') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      if (Array.isArray(body.tiers)) {
        db.tiers = body.tiers as MembershipTierConfig[];
        saveStaticDb(db);
      }
      return jsonResponse({ tiers: db.tiers });
    }
    if (pathname === '/api/admin/paypal/sync-plans' && method === 'POST') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      return jsonResponse({
        tiers: db.tiers,
        message: 'Hosted PayPal recurring monthly URLs are synced for all tiers.',
      });
    }
    if (pathname === '/api/admin/theme' && method === 'PUT') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      if (body.theme && typeof body.theme === 'object') {
        const rawTheme = body.theme as ThemeConfig;
        const cleanAssetUrl = (val: unknown): string => {
          if (typeof val !== 'string') return '';
          const trimmed = val.trim();
          if (!trimmed) return '';
          if (
            trimmed.startsWith('data:image/') ||
            trimmed.startsWith('https://') ||
            trimmed.startsWith('http://') ||
            trimmed.startsWith('/')
          ) {
            return trimmed.slice(0, 1_500_000);
          }
          return '';
        };
        db.theme = {
          ...rawTheme,
          siteLogoUrl: cleanAssetUrl(rawTheme.siteLogoUrl),
          faviconUrl: cleanAssetUrl(rawTheme.faviconUrl),
        };
        saveStaticDb(db);
      }
      return jsonResponse({ theme: db.theme });
    }
    if (pathname === '/api/admin/fees' && method === 'PUT') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      db.fees = {
        ...db.fees,
        ...(body as Partial<FeeConfig>),
        updatedAt: new Date().toISOString().slice(0, 10),
      };
      saveStaticDb(db);
      return jsonResponse({ fees: db.fees });
    }
    if (pathname === '/api/admin/payments' && method === 'GET') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      return jsonResponse({ paymentConfig: db.paymentConfig, payments: db.payments });
    }
    if (pathname === '/api/admin/payment-config' && method === 'PUT') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      db.paymentConfig = {
        ...db.paymentConfig,
        ...(body as Partial<PaymentGatewayConfig>),
        updatedAt: new Date().toISOString().slice(0, 10),
      };
      saveStaticDb(db);
      return jsonResponse({ paymentConfig: db.paymentConfig });
    }
    if (pathname.startsWith('/api/admin/payments/') && method === 'PATCH') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      const id = decodeURIComponent(pathname.split('/').pop() || '');
      const tx = db.payments.find((p) => p.id === id);
      if (!tx) return jsonResponse({ error: 'Payment transaction not found.' }, 404);
      const status = body.status as PaymentStatus;
      if (status) tx.status = status;
      if (typeof body.externalTxNote === 'string') tx.externalTxNote = body.externalTxNote.trim().slice(0, 240);
      tx.updatedAt = new Date().toISOString();
      if (status === 'Paid') {
        if (
          (tx.purpose === 'tier_small' || tx.purpose === 'tier_medium' || tx.purpose === 'tier_large') &&
          tx.memberId
        ) {
          const tierId = (tx.tierId || tx.purpose.replace('tier_', '')) as MembershipTierId;
          const mem = db.members.find((m) => m.id === tx.memberId);
          const tier = db.tiers.find((t) => t.id === tierId);
          if (mem && tier) {
            mem.tier = tier.id;
            mem.tierName = tier.name;
            mem.status = 'active';
            mem.plan = 'monthly';
            mem.priceUsd = tx.amountUsd;
            mem.maxListings = tier.maxListings;
          }
        } else if (tx.purpose === 'featured_boost' && tx.vehicleId) {
          const veh = db.vehicles.find((v) => v.id === tx.vehicleId);
          if (veh) veh.featured = true;
        }
      }
      saveStaticDb(db);
      return jsonResponse({ payment: tx });
    }
    if (pathname.startsWith('/api/admin/payments/') && method === 'DELETE') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      const id = decodeURIComponent(pathname.split('/').pop() || '');
      db.payments = db.payments.filter((p) => p.id !== id);
      saveStaticDb(db);
      return jsonResponse({ deleted: true });
    }
    if (pathname === '/api/admin/vehicle-types' && method === 'PUT') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      if (Array.isArray(body.vehicleTypes)) {
        db.vehicleTypes = body.vehicleTypes.map((t) => String(t).trim()).filter(Boolean);
        saveStaticDb(db);
      }
      return jsonResponse({ vehicleTypes: db.vehicleTypes });
    }
    if (pathname === '/api/admin/security-settings' && method === 'PUT') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      db.securityConfig = {
        ...db.securityConfig,
        ...(body as Partial<SecurityConfig>),
        updatedAt: new Date().toISOString().slice(0, 10),
      };
      saveStaticDb(db);
      return jsonResponse({ securityConfig: db.securityConfig });
    }
    if (pathname === '/api/admin/notes' && method === 'POST') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      const note: RoadmapNote = {
        id: `note-${Date.now()}`,
        text: String(body.text || ''),
        completed: false,
        createdAt: new Date().toISOString(),
      };
      db.notes.unshift(note);
      saveStaticDb(db);
      return jsonResponse({ note }, 201);
    }
    if (pathname.startsWith('/api/admin/notes/') && method === 'PATCH') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      const id = decodeURIComponent(pathname.split('/').pop() || '');
      const note = db.notes.find((n) => n.id === id);
      if (!note) return jsonResponse({ error: 'Not found' }, 404);
      note.completed = !note.completed;
      saveStaticDb(db);
      return jsonResponse({ note });
    }
    if (pathname.startsWith('/api/admin/notes/') && method === 'DELETE') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      const id = decodeURIComponent(pathname.split('/').pop() || '');
      db.notes = db.notes.filter((n) => n.id !== id);
      saveStaticDb(db);
      return jsonResponse({ ok: true });
    }
    if (pathname === '/api/admin/blog' && method === 'POST') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      const today = new Date().toISOString().slice(0, 10);
      const title = String(body.title || 'Untitled Post');
      const content = String(body.content || '');
      const post: BlogPost = {
        id: `blog-${Date.now()}`,
        title,
        slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
        excerpt: String(body.excerpt || ''),
        content,
        coverImage: String(body.coverImage || '/src/assets/images/hero_showroom_coupe_1795720142971.jpg'),
        category: String(body.category || 'Automotive News'),
        author: String(body.author || 'Editorial Desk'),
        published: body.published !== false,
        readTimeMinutes: Math.max(1, Math.round(content.split(/\s+/).filter(Boolean).length / 180)),
        createdAt: today,
        updatedAt: today,
      };
      db.blogPosts.unshift(post);
      saveStaticDb(db);
      return jsonResponse({ post }, 201);
    }
    if (pathname.startsWith('/api/admin/blog/') && (method === 'PATCH' || method === 'PUT')) {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      const id = decodeURIComponent(pathname.split('/').pop() || '');
      const post = db.blogPosts.find((p) => p.id === id);
      if (!post) return jsonResponse({ error: 'Not found' }, 404);
      Object.assign(post, body, { updatedAt: new Date().toISOString().slice(0, 10) });
      saveStaticDb(db);
      return jsonResponse({ post });
    }
    if (pathname.startsWith('/api/admin/blog/') && method === 'DELETE') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      const id = decodeURIComponent(pathname.split('/').pop() || '');
      db.blogPosts = db.blogPosts.filter((p) => p.id !== id);
      saveStaticDb(db);
      return jsonResponse({ ok: true });
    }
    if (pathname.startsWith('/api/admin/leads/') && method === 'PATCH') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      const id = decodeURIComponent(pathname.split('/').pop() || '');
      const lead = db.leads.find((l) => l.id === id);
      if (!lead) return jsonResponse({ error: 'Not found' }, 404);
      if (typeof body.status === 'string') lead.status = body.status as CustomerLead['status'];
      saveStaticDb(db);
      return jsonResponse({ lead });
    }
    if (pathname.startsWith('/api/admin/leads/') && method === 'DELETE') {
      if (!getAdminAuth()) return jsonResponse({ error: 'Unauthorized' }, 401);
      const id = decodeURIComponent(pathname.split('/').pop() || '');
      db.leads = db.leads.filter((l) => l.id !== id);
      saveStaticDb(db);
      return jsonResponse({ deleted: true });
    }
    if (pathname.startsWith('/api/admin/export/')) {
      return jsonResponse(
        {
          error:
            'ZIP package exports are generated by the Full Node.js builder server. Open your live builder preview Admin Console to download both ZIP archives.',
        },
        501
      );
    }

    return jsonResponse({ error: 'Endpoint unavailable in Static Web Hosting Edition.' }, 501);
  };
}
