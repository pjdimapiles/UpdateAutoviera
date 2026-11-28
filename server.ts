import 'dotenv/config';
import { execSync } from 'node:child_process';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import QRCode from 'qrcode';
import { createServer as createViteServer } from 'vite';
import { DEMO_VEHICLES_100 } from './src/data/demoVehicles';
import { DEFAULT_EMAIL_WORKFLOWS, DEFAULT_MEMBERSHIP_TIERS } from './src/data/tierDefaults';
import type {
  AdminAnalyticsSummary,
  EmailDispatchLog,
  EmailWorkflowRule,
  MemberAnalyticsSummary,
  MemberNotificationItem,
  MemberPreferences,
  MembershipTierConfig,
  MembershipTierId,
  PaymentGatewayConfig,
  PaymentPurpose,
  PaymentStatus,
  PaymentTransaction,
} from './src/types/marketplace';
import {
  buildPayPalCheckoutUrl,
  buildPayPalRecurringUrl,
  sanitizeHttpUrl,
} from './src/utils/paymentPortal';
import { buildZipArchive, ZipEntryInput } from './src/utils/zipBuilder';

const PORT = 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.resolve(DATA_DIR, 'marketplace-db.json');

const DEFAULT_ADMIN_USERNAME = (process.env.ADMIN_USERNAME || 'PeteCetera99').trim();
const DEFAULT_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'pj.dimapiles@gmail.com').trim();

// Salted scrypt digests for initial accounts (zero plaintext passwords stored)
const INITIAL_ADMIN_CREDENTIAL = {
  salt: 'afe87f134a21c7a7bd51d95802628167',
  hash: 'a32196fa36927c871bc066ea2bc007acb37daa30bc3e632a44d06a24f3a8f162e209c64e190a7f67577f4637502141d22e196b42daef5a31b53b398b797939af',
  claimedAt: '2026-11-26T00:00:00.000Z',
};

const DEFAULT_MEMBER_PREFERENCES: MemberPreferences = {
  pushSubscriptionAlerts: true,
  emailBillingReceipts: true,
  emailLeadAlerts: true,
  emailMarketingOptIn: false,
  loginAlertsEnabled: true,
};

const INITIAL_SCOT_MEMBER: MemberRecord = {
  id: 'mem-scot99',
  username: 'Scot99',
  email: 'scot99@autogrid.example',
  fullName: 'Scot Henderson',
  phone: '+1 (512) 555-0199',
  bio: 'Austin performance and international JDM/Euro inventory specialist.',
  accountType: 'Dealership',
  companyName: 'Scot99 Performance Motors',
  country: 'United States',
  city: 'Austin, TX',
  logoUrl: '',
  feedUrl: '',
  autoSyncEnabled: false,
  lastFeedSyncAt: null,
  tier: 'medium',
  tierName: 'Medium Lot',
  plan: 'monthly',
  priceUsd: 129,
  maxListings: 50,
  status: 'trialing',
  trialStartedAt: new Date().toISOString(),
  trialEndsAt: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString(),
  nextBillingAt: null,
  paypalSubscriptionId: null,
  preferences: { ...DEFAULT_MEMBER_PREFERENCES },
  deviceFingerprintHash: 'seeded-demo-device-scot99',
  deviceTokenHash: 'seeded-demo-token-scot99',
  ipHash: 'seeded-demo-ip',
  passwordSalt: 'b4a5d05d57a220d3f4c7619a347459db',
  passwordHash:
    'bc410d6ef85457a21d9283d729236805931f631a6e34fd51ae88aca05d6b22dc8c9291d91d200fd506593a5dda349d361faeff27ce7bba1ea5faca1f5439262c',
  createdAt: '2026-11-26T00:00:00.000Z',
};

interface AdminCredential {
  salt: string;
  hash: string;
  claimedAt: string;
}

interface AdminMfaState {
  enabled: boolean;
  secret: string | null;
  pendingSecret: string | null;
}

interface FeeConfig {
  trialDays: number;
  featuredBoostUsd: number;
  adminNotificationEmail: string;
  updatedAt: string;
}

interface MemberRecord {
  id: string;
  username: string;
  email: string;
  fullName: string;
  phone?: string;
  bio?: string;
  accountType: 'Private Seller' | 'Dealership';
  companyName: string;
  country: string;
  city?: string;
  logoUrl?: string;
  feedUrl?: string;
  autoSyncEnabled?: boolean;
  lastFeedSyncAt?: string | null;
  tier: MembershipTierId;
  tierName: string;
  plan: 'monthly';
  priceUsd: number;
  maxListings: number | null;
  status: 'trialing' | 'active' | 'past_due' | 'cancelled';
  trialStartedAt: string | null;
  trialEndsAt: string | null;
  nextBillingAt?: string | null;
  paypalSubscriptionId?: string | null;
  preferences?: MemberPreferences;
  deviceFingerprintHash: string;
  deviceTokenHash: string;
  ipHash: string;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
}

interface TrialDeviceRecord {
  deviceFingerprintHash: string;
  deviceTokenHash: string;
  ipHash: string;
  firstMemberId: string;
  firstMemberEmail: string;
  deviceSummary: string;
  claimedAt: string;
  blockedAttempts: number;
  lastBlockedEmail?: string;
  lastBlockedAt?: string;
}

interface VehicleRecord {
  id: string;
  ownerId?: string;
  stockNumber?: string;
  title: string;
  make: string;
  model: string;
  trim?: string;
  year: number;
  price: number;
  discountPrice?: number;
  currency: 'USD';
  country: string;
  city: string;
  mileage: number;
  mileageUnit: 'km' | 'mi';
  bodyType: string;
  transmission: 'Automatic' | 'Manual' | 'PDK / Dual-Clutch' | 'Single-Speed EV';
  fuelType: 'Petrol' | 'Hybrid' | 'Electric' | 'Diesel';
  drivetrain: string;
  exteriorColor: string;
  runningCondition?: string;
  condition: 'New' | 'Used' | 'Certified Pre-Owned';
  sellerType: 'Dealership' | 'Private Seller';
  dealerId?: string;
  sellerName: string;
  sellerContact: string;
  sellerLogo?: string;
  description: string;
  highlights: string[];
  images: string[];
  video360Url: string;
  video360Label: string;
  featured?: boolean;
  isDemo?: boolean;
  feedErrors?: string[];
  viewCount?: number;
  inquiryCount?: number;
  createdAt: string;
}

interface FeedErrorRow {
  rowNumber: number;
  stockNumber: string;
  year: string;
  make: string;
  model: string;
  trim: string;
  color: string;
  runningCondition: string;
  price: string;
  discountPrice: string;
  missingFields: string[];
  modelUnknown: boolean;
  errorSummary: string;
  listingId: string;
  listedOnline: boolean;
}

interface NotificationLog {
  id: string;
  sellerEmail: string;
  adminEmail: string;
  source: 'csv-upload' | 'auto-fetch';
  totalImported: number;
  errorCount: number;
  errorRows: FeedErrorRow[];
  csvReportContent: string;
  deliveryStatus: string;
  createdAt: string;
}

interface BlogPostRecord {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverImage: string;
  category: string;
  author: string;
  published: boolean;
  readTimeMinutes: number;
  createdAt: string;
  updatedAt: string;
}

interface ChangeLogRecord {
  id: string;
  version: string;
  date: string;
  title: string;
  category: 'Architecture' | 'Design System' | 'Media & 360°' | 'Marketplace' | 'Security';
  summary: string;
  items: string[];
}

interface RoadmapNoteRecord {
  id: string;
  text: string;
  completed: boolean;
  createdAt: string;
}

interface PasswordResetTokenRecord {
  id: string;
  memberId: string;
  tokenHash: string;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

interface PasswordResetDispatchRecord {
  id: string;
  memberEmail: string;
  memberUsername: string;
  deliveryChannel: 'resend-email' | 'admin-preview-outbox';
  deliveryStatus: string;
  expiresAt: string;
  usedAt: string | null;
  previewResetUrl?: string;
  createdAt: string;
}

interface LeadRecord {
  id: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  preferredVehicle: string;
  vehicleId?: string;
  ownerId?: string;
  budgetUsd?: number;
  country: string;
  notes: string;
  source: 'ai-chatbot' | 'lead-form';
  status: 'New' | 'Contacted' | 'Qualified' | 'Closed';
  adminEmail: string;
  deliveryChannel: 'resend-email' | 'admin-inbox-log';
  deliveryStatus: string;
  createdAt: string;
}

interface SecurityConfig {
  seoOnlyCrawlers: boolean;
  strictSiteGate: boolean;
  formAntiBotEnabled: boolean;
  aiConciergeEnabled: boolean;
  videoProxyEnabled: boolean;
  csvAutofeedEnabled: boolean;
  showDemoVehicles: boolean;
  updatedAt: string;
}

interface BotAuditStats {
  blockedScraperRequests: number;
  blockedRateLimitRequests: number;
  failedBotChallenges: number;
  verifiedHumanSubmissions: number;
  lastBlockedAgent: string | null;
  lastBlockedAt: string | null;
}

interface PushSubscriptionRecord {
  id: string;
  memberId: string;
  endpoint: string;
  deviceLabel: string;
  createdAt: string;
}

interface MarketplaceDb {
  adminCredential: AdminCredential | null;
  adminMfa: AdminMfaState;
  feeConfig: FeeConfig;
  tiers: MembershipTierConfig[];
  paymentConfig: PaymentGatewayConfig;
  payments: PaymentTransaction[];
  securityConfig: SecurityConfig;
  botAuditStats: BotAuditStats;
  vehicleTypes: string[];
  themeConfig: Record<string, unknown> | null;
  members: MemberRecord[];
  trialDevices: TrialDeviceRecord[];
  passwordResetTokens: PasswordResetTokenRecord[];
  passwordResetDispatches: PasswordResetDispatchRecord[];
  leads: LeadRecord[];
  vehicles: VehicleRecord[];
  notificationLogs: NotificationLog[];
  memberNotifications: MemberNotificationItem[];
  pushSubscriptions: PushSubscriptionRecord[];
  emailWorkflows: EmailWorkflowRule[];
  emailDispatchLogs: EmailDispatchLog[];
  blogPosts: BlogPostRecord[];
  changelog: ChangeLogRecord[];
  roadmapNotes: RoadmapNoteRecord[];
}

function isPayPalApiConfigured(): boolean {
  return Boolean(
    (process.env.PAYPAL_CLIENT_ID || '').trim() &&
      (process.env.PAYPAL_CLIENT_SECRET || '').trim()
  );
}

const DEFAULT_PAYMENT_CONFIG: PaymentGatewayConfig = {
  paypalEnabled: true,
  paypalEmail: DEFAULT_ADMIN_EMAIL,
  paypalMeHandle: '',
  paypalMode: (process.env.PAYPAL_ENV || '').toLowerCase() === 'sandbox' ? 'sandbox' : 'live',
  paypalProductId: '',
  apiCredentialsConfigured: isPayPalApiConfigured(),
  updatedAt: '2026-11-28',
};

const DEFAULT_SECURITY_CONFIG: SecurityConfig = {
  seoOnlyCrawlers: true,
  strictSiteGate: false,
  formAntiBotEnabled: true,
  aiConciergeEnabled: true,
  videoProxyEnabled: true,
  csvAutofeedEnabled: true,
  showDemoVehicles: true,
  updatedAt: '2026-11-27',
};

const DEFAULT_BOT_AUDIT_STATS: BotAuditStats = {
  blockedScraperRequests: 0,
  blockedRateLimitRequests: 0,
  failedBotChallenges: 0,
  verifiedHumanSubmissions: 0,
  lastBlockedAgent: null,
  lastBlockedAt: null,
};

interface SessionPayload {
  sub: string;
  role: 'admin' | 'member';
  username: string;
  email: string;
  exp: number;
}

const DEFAULT_FEE_CONFIG: FeeConfig = {
  trialDays: 15,
  featuredBoostUsd: 29,
  adminNotificationEmail: DEFAULT_ADMIN_EMAIL,
  updatedAt: '2026-11-28',
};

const DEFAULT_VEHICLE_TYPES: string[] = [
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

const DEFAULT_BLOG_POSTS: BlogPostRecord[] = [
  {
    id: 'blog-1',
    title: 'How 360° Walkaround Videos Build Buyer Trust Across Borders',
    slug: '360-walkaround-videos-buyer-trust',
    excerpt:
      'When buyers shop internationally—from Manila to Los Angeles or Tokyo—transparent 360° video walkarounds and structured inspection specs replace guesswork.',
    content:
      'Cross-border vehicle shopping used to rely on static, heavily cropped photos. Buyers looking at high-value coupes, SUVs, or collector JDM imports want to see paint reflections, panel alignment, cold starts, and cabin wear in motion.\n\nRequiring sellers to attach both an auto-advancing multi-angle photo gallery and a 360° walkaround video gives remote buyers showroom-grade confidence before booking a pre-purchase inspection or wire transfer.\n\nFor dealerships, pairing 360° media with clear discount savings badges and transparent USD pricing converted in real time removes friction from international inquiries.',
    coverImage: '/src/assets/images/hero_showroom_coupe_1795720142971.jpg',
    category: 'Buyer Guides',
    author: 'PeteCetera99',
    published: true,
    readTimeMinutes: 4,
    createdAt: '2026-11-26',
    updatedAt: '2026-11-26',
  },
  {
    id: 'blog-2',
    title: 'JDM Collector Inspection: What to Check on a 1990s Honda NSX',
    slug: 'jdm-collector-inspection-honda-nsx',
    excerpt:
      'From USS auction grade sheets to timing belt intervals and aluminum monocoque integrity, here is what separates investment-grade NA1 examples from tired drivers.',
    content:
      'The first-generation Honda NSX remains one of the sharpest analog supercars ever engineered. Because clean examples trade hands across Japan, North America, Europe, and Southeast Asia, provenance matters more than ever.\n\nAlways verify shaken mileage logs alongside auction grade sheets, confirm C30A timing belt and water pump replacement dates, and inspect the factory Bose door amplifiers and climate control board.\n\nOn AutoGrid Global, dealers can publish verified stock numbers, trim details, and running condition directly via automated CSV feeds.',
    coverImage: '/src/assets/images/jdm_nsx_classic_1795720144644.jpg',
    category: 'Collector Spotlight',
    author: 'PeteCetera99',
    published: true,
    readTimeMinutes: 5,
    createdAt: '2026-11-25',
    updatedAt: '2026-11-25',
  },
  {
    id: 'blog-3',
    title: 'Evaluating High-Voltage Battery Health on Pre-Owned Performance EVs',
    slug: 'evaluating-battery-health-performance-evs',
    excerpt:
      'State of Health (SoH) certificates, 800-volt fast-charging logs, and ceramic brake wear indicators are the new checklist items for electric fastbacks.',
    content:
      'Modern performance EVs like the Audi RS e-tron GT and Porsche Taycan deliver effortless grand-touring pace, but smart buyers look beyond odometer mileage.\n\nAsk sellers for a documented State of Health (SoH) battery test, check DC fast-charging ratio vs home AC charging, and confirm remaining factory high-voltage warranty coverage in your destination market.',
    coverImage: '/src/assets/images/taycan_ev_sedan_1795720145245.jpg',
    category: 'EV Ownership',
    author: 'PeteCetera99',
    published: true,
    readTimeMinutes: 3,
    createdAt: '2026-11-24',
    updatedAt: '2026-11-24',
  },
];

const MAX_IMAGES_PER_LISTING = 15;
const DEFAULT_VEHICLES: VehicleRecord[] = DEMO_VEHICLES_100 as VehicleRecord[];

const DEFAULT_CHANGELOG: ChangeLogRecord[] = [
  {
    id: 'chg-11',
    version: 'v1.4.4',
    date: '2026-11-27',
    title: 'Admin Company Branding, SEO-Only Crawler Policy, Anti-Bot Shield & 3-Car Compare',
    category: 'Security',
    summary:
      'Added direct Company / Marketplace Name editing in the Admin Console, enforced SEO-only crawler rules (/robots.txt & /sitemap.xml allowing Google & major search bots while blocking AI/scraper harvesters), added server-signed Anti-Bot human verification + rate limiting, and updated side-by-side comparison to a 3-car maximum.',
    items: [
      'Added direct Company / Marketplace Name & Tagline editor inside Admin Console -> Page Customization with dynamic title, OpenGraph, Twitter, and Schema.org JSON-LD sync',
      'Served dynamic /robots.txt & /sitemap.xml allowing Googlebot and recognized SEO crawlers while blocking GPTBot, CCBot, Bytespider, ClaudeBot, scrapers, and catch-all bots',
      'Added server-side Scraper User-Agent Firewall, sliding-window IP rate limiter, and HMAC-signed Anti-Bot human verification on Signup, Password Reset, Lead Forms, AI Concierge, and optional Strict Site Gate',
      'Updated Smart Side-by-Side Comparison limit to a crisp 3 vehicles maximum',
    ],
  },
  {
    id: 'chg-10',
    version: 'v1.4.3',
    date: '2026-11-26',
    title: 'AI Customer Concierge Lead Capture & Smart 4-Car Comparison',
    category: 'Marketplace',
    summary:
      'Added a server-side Gemini AI customer assistant that answers inventory questions, gathers customer leads, and dispatches them to the Admin email (pj.dimapiles@gmail.com) and Admin Leads Console, plus a smart up-to-4-car side-by-side comparison with similar vehicle recommendations and advantage highlights.',
    items: [
      'Added server-side @google/genai (gemini-4-hydrogen) Customer Concierge (POST /api/assistant/chat) with automatic & quick-form lead capture (POST /api/leads)',
      'Routed captured buyer leads to Admin notification email (Resend when configured + Admin Console -> Customer Leads CRM inbox)',
      'Added Smart 4-Car Side-by-Side Comparison highlighting Lowest Mileage (mi/km normalized), Best Price, Biggest Discount Savings %, and Newest Model Year',
      'Added smart similar vehicle suggestions based on Type, Price Range, Powertrain, and Make, plus optional AI Comparison Verdict (POST /api/assistant/smart-compare)',
    ],
  },
  {
    id: 'chg-9',
    version: 'v1.4.2',
    date: '2026-11-26',
    title: 'Seller Video URLs, YouTube Quick-Attach & In-Site Local Video Streaming',
    category: 'Media & 360°',
    summary:
      'Updated vehicle walkaround videos to use seller-provided URLs with a dedicated Add YouTube Link button and a universal buyer video player that streams YouTube, Vimeo, Drive, Loom, HLS (.m3u8), and external MP4/WebM links directly inside AutoGrid.',
    items: [
      'Added Add YouTube Link quick-attach flow and live video URL provider detection in Sell a Vehicle and Member Portal Local Editor',
      'Added inline YouTube privacy-enhanced player plus embed adapters for Vimeo, Dailymotion, Loom, Streamable, Google Drive, and Wistia',
      'Added HLS (.m3u8) playback via hls.js and an SSRF-protected local site streaming proxy (GET /api/media/stream-video) with HTTP Range seeking support for direct external video files',
      'Blocked unsafe schemes (javascript:, data:, ephemeral blob:) on seller video URL submissions and CSV feeds',
    ],
  },
  {
    id: 'chg-8',
    version: 'v1.4.1',
    date: '2026-11-26',
    title: 'Member Forgot Password & Email Reset Link Workflow',
    category: 'Security',
    summary:
      'Added Forgot Password support on Member Login that issues single-use 30-minute expiring reset links to the member email, with live Resend email delivery or Admin Preview Outbox audit.',
    items: [
      'Added POST /api/auth/forgot-password, GET /api/auth/reset-password/verify, and POST /api/auth/reset-password with HMAC-hashed single-use tokens',
      'Added Forgot Password & Reset Password forms inside Member Login supporting ?resetToken=... URL links',
      'Added Member Password Reset Outbox in Admin Console -> Members & Alerts for testing/auditing dispatches when live email keys are unconfigured',
    ],
  },
  {
    id: 'chg-7',
    version: 'v1.4.0',
    date: '2026-11-26',
    title: 'Type / Make / Model Dropdowns, CSV Type Sync & Nearest Dealership Locator',
    category: 'Marketplace',
    summary:
      'Replaced static body pills with dynamic Type, Make, and cascading Model dropdowns synchronized with CSV feeds and Admin Type Management, plus a viewer-location Nearest Dealership Locator.',
    items: [
      'Added Type dropdown (Pick-up, Truck SUV, Camper, SUV, Coupe, Sedan, Sports, Electric, Van, Convertible, Wagon) plus auto-discovery from CSV feeds',
      'Added Admin Vehicle Types editor (PUT /api/admin/vehicle-types) allowing PeteCetera99 to add, rename, or remove Types',
      'Added Make and cascading Model dropdown filters across global inventory',
      'Built Nearest Dealership Locator using browser Geolocation, reference city hubs, Haversine distance ranking, and Google Maps directions links',
    ],
  },
  {
    id: 'chg-6',
    version: 'v1.3.0',
    date: '2026-11-26',
    title: 'Admin MFA (TOTP), Fee Controls, Member Portals, CSV Autofeed & Car Blog',
    category: 'Marketplace',
    summary:
      'Added Authenticator TOTP 2FA, Admin Fee Rate management, Admin-only customization, Member Logo & Inventory Portal, smart CSV autofeed/URL fetch with Discount % badges and Error Spreadsheet dual notifications, plus the Car Blog.',
    items: [
      'Admin login updated for PeteCetera99 with optional Google Authenticator / Authy TOTP 2FA QR enrollment',
      'Added dummy member account Scot99 plus Member Profile Logo upload and local inventory editor',
      'Built CSV Upload & External Feed Auto-Fetch parsing Stock #, Year, Make, Model, Trim, Color, Running Condition, Price, and Discount Price with automatic Savings % badge',
      'Generated Error Spreadsheet CSV & queued notifications to Seller + Admin (pj.dimapiles@gmail.com) for missing fields or unknown models while keeping vehicles listed online',
      'Added Admin-managed Car Blog area for publishing automotive articles',
    ],
  },
  {
    id: 'chg-5',
    version: 'v1.2.0',
    date: '2026-11-26',
    title: 'Admin-Only Access, Member Subscriptions & Anti-Abuse Trial Guard',
    category: 'Security',
    summary:
      'Moved Change Log and Theme Studio behind server-authenticated Admin access, added Monthly/Annual member signup with a 15-day trial, and enforced device-level trial deduplication.',
    items: [
      'Admin-only Change Log, Theme Studio persistence, and Member/Device Audit Console',
      'Member Sign Up & Login supporting Monthly and Annual plans with a 15-day free trial',
      'Server-enforced Device Hardware Fingerprint + persistent token check limiting free trials to once per device',
    ],
  },
  {
    id: 'chg-4',
    version: 'v1.1.0',
    date: '2026-11-26',
    title: 'USD Baseline & Real-Time Buyer Currency Converter',
    category: 'Marketplace',
    summary:
      'Standardized all site pricing and seller inputs strictly in US Dollars ($ USD) while giving buyers a real-time currency switcher button.',
    items: [
      'All vehicle listings and seller forms use USD ($) only',
      'Live Currency Converter button converting prices in real time across 9 currencies',
    ],
  },
];

const DEFAULT_ROADMAP_NOTES: RoadmapNoteRecord[] = [
  {
    id: 'note-1',
    text: 'Keep marketplace open globally, priced in USD ($) with real-time buyer currency conversion',
    completed: true,
    createdAt: '2026-11-26',
  },
  {
    id: 'note-2',
    text: 'Require seller photos (auto-carousel) + 360° walkaround video on listing detail views',
    completed: true,
    createdAt: '2026-11-26',
  },
  {
    id: 'note-3',
    text: 'Restrict Change Log, Fee Rates & Theme Customization strictly to Admin (PeteCetera99)',
    completed: true,
    createdAt: '2026-11-26',
  },
  {
    id: 'note-4',
    text: 'Provide CSV Autofeed / URL Fetch with Discount % badges and Error Spreadsheet email alerts to Seller + pj.dimapiles@gmail.com',
    completed: true,
    createdAt: '2026-11-26',
  },
  {
    id: 'note-5',
    text: 'Next phase: Connect live SMTP credentials and payment gateway (Stripe / PayMongo GCash & Maya) in Secrets',
    completed: false,
    createdAt: '2026-11-26',
  },
];

// Known automotive makes and models catalog for CSV autofeed validation
const KNOWN_MODELS_BY_MAKE: Record<string, string[]> = {
  porsche: ['911', 'cayenne', 'macan', 'taycan', 'panamera', '718', 'boxster', 'cayman'],
  'land rover': ['range rover', 'defender', 'discovery', 'evoque', 'velar'],
  honda: ['nsx', 'civic', 'accord', 'cr-v', 'hr-v', 'city', 'br-v', 's2000', 'integra'],
  toyota: ['land cruiser', 'fortuner', 'hilux', 'camry', 'corolla', 'rav4', 'supra', 'gr86', 'alphard', 'vios'],
  audi: ['rs e-tron gt', 'e-tron gt', 'r8', 'a4', 'a6', 'q5', 'q7', 'q8', 'rs6', 'tt'],
  'mercedes-amg': ['gt', 'gt s', 'gt r', 'g63', 'c63', 'e63', 'a45', 'sl63'],
  'mercedes-benz': ['c-class', 'e-class', 's-class', 'g-class', 'glc', 'gle', 'gls'],
  bmw: ['m2', 'm3', 'm4', 'm5', 'x3', 'x5', 'x7', '3 series', '5 series', 'z4', 'i4', 'ix'],
  ford: ['mustang', 'ranger', 'bronco', 'everest', 'f-150', 'raptor', 'territory', 'explorer'],
  nissan: ['gt-r', 'z', '370z', 'patrol', 'terra', 'navara', 'altima', 'silvia', 'skyline'],
  lexus: ['lc 500', 'ls', 'lx', 'rx', 'nx', 'is', 'rc f', 'gx'],
  ferrari: ['296', 'f8', 'roma', 'sf90', '488', '458', 'purosangue', '812'],
  lamborghini: ['huracan', 'revuelto', 'urus', 'aventador', 'gallardo'],
  tesla: ['model s', 'model 3', 'model x', 'model y', 'cybertruck'],
  subaru: ['wrx', 'sti', 'brz', 'forester', 'outback', 'crosstrek'],
  mazda: ['mx-5', 'miata', 'rx-7', 'cx-5', 'cx-9', 'cx-60', 'mazda3'],
  chevrolet: ['corvette', 'camaro', 'tahoe', 'suburban', 'silverado'],
};

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readDb(): MarketplaceDb {
  ensureDataDir();
  if (!fs.existsSync(DB_PATH)) {
    const initial: MarketplaceDb = {
      adminCredential: INITIAL_ADMIN_CREDENTIAL,
      adminMfa: { enabled: false, secret: null, pendingSecret: null },
      feeConfig: { ...DEFAULT_FEE_CONFIG },
      tiers: DEFAULT_MEMBERSHIP_TIERS.map((t) => ({
        ...t,
        features: t.features.map((f) => ({ ...f })),
      })),
      paymentConfig: {
        ...DEFAULT_PAYMENT_CONFIG,
        apiCredentialsConfigured: isPayPalApiConfigured(),
      },
      payments: [],
      securityConfig: { ...DEFAULT_SECURITY_CONFIG },
      botAuditStats: { ...DEFAULT_BOT_AUDIT_STATS },
      vehicleTypes: [...DEFAULT_VEHICLE_TYPES],
      themeConfig: null,
      members: [INITIAL_SCOT_MEMBER],
      trialDevices: [],
      passwordResetTokens: [],
      passwordResetDispatches: [],
      leads: [],
      vehicles: DEFAULT_VEHICLES,
      notificationLogs: [],
      memberNotifications: [
        {
          id: 'mn-scot-welcome',
          memberId: INITIAL_SCOT_MEMBER.id,
          type: 'trial',
          title: 'Medium Lot Free Trial Active',
          body: 'Your 15-day Medium Lot membership trial (up to 50 active vehicles) is live. Activate monthly PayPal billing anytime from your Dashboard.',
          read: false,
          createdAt: new Date().toISOString(),
        },
      ],
      pushSubscriptions: [],
      emailWorkflows: DEFAULT_EMAIL_WORKFLOWS.map((w) => ({ ...w })),
      emailDispatchLogs: [],
      blogPosts: DEFAULT_BLOG_POSTS,
      changelog: DEFAULT_CHANGELOG,
      roadmapNotes: DEFAULT_ROADMAP_NOTES,
    };
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }

  const raw = fs.readFileSync(DB_PATH, 'utf8');
  const parsed = JSON.parse(raw) as Partial<MarketplaceDb>;
  const tiers: MembershipTierConfig[] =
    Array.isArray(parsed.tiers) && parsed.tiers.length === 3
      ? parsed.tiers
      : DEFAULT_MEMBERSHIP_TIERS.map((t) => ({
          ...t,
          features: t.features.map((f) => ({ ...f })),
        }));
  const tierById = new Map(tiers.map((t) => [t.id, t]));

  const members: MemberRecord[] = (Array.isArray(parsed.members) ? parsed.members : []).map((m) => {
    const tierId: MembershipTierId =
      m.tier === 'small' || m.tier === 'medium' || m.tier === 'large' ? m.tier : 'medium';
    const matchedTier = tierById.get(tierId) || tiers[1] || tiers[0];
    return {
      ...m,
      username: m.username || m.email.split('@')[0],
      phone: m.phone || '',
      bio: m.bio || '',
      tier: tierId,
      tierName: m.tierName || matchedTier.name,
      plan: 'monthly',
      priceUsd: typeof m.priceUsd === 'number' && m.priceUsd > 0 ? m.priceUsd : matchedTier.monthlyPriceUsd,
      maxListings: m.maxListings !== undefined ? m.maxListings : matchedTier.maxListings,
      preferences: { ...DEFAULT_MEMBER_PREFERENCES, ...(m.preferences || {}) },
    };
  });
  if (!members.some((m) => m.id === 'mem-scot99' || m.username.toLowerCase() === 'scot99')) {
    members.unshift(INITIAL_SCOT_MEMBER);
  }

  const existingChangelog = Array.isArray(parsed.changelog) ? parsed.changelog : [];
  const mergedChangelog = [...existingChangelog];
  for (const defEntry of DEFAULT_CHANGELOG) {
    if (!mergedChangelog.some((c) => c.id === defEntry.id)) {
      mergedChangelog.unshift(defEntry);
    }
  }

  const demoById = new Map(DEFAULT_VEHICLES.map((d) => [d.id, d]));
  const rawVehicles = Array.isArray(parsed.vehicles) && parsed.vehicles.length > 0
    ? parsed.vehicles
    : DEFAULT_VEHICLES;
  const mergedVehicles: VehicleRecord[] = rawVehicles.map((v) => {
    const demoTemplate = demoById.get(v.id);
    if (!demoTemplate) return v;
    return {
      ...v,
      isDemo: true,
      images:
        Array.isArray(v.images) && v.images.length >= MAX_IMAGES_PER_LISTING
          ? v.images
          : demoTemplate.images,
    };
  });
  const existingVehicleIds = new Set(mergedVehicles.map((v) => v.id));
  for (const demoCar of DEFAULT_VEHICLES) {
    if (!existingVehicleIds.has(demoCar.id)) {
      mergedVehicles.push(demoCar);
    }
  }

  const parsedFee = (parsed.feeConfig || {}) as Partial<FeeConfig>;
  const feeConfig: FeeConfig = {
    trialDays: typeof parsedFee.trialDays === 'number' ? parsedFee.trialDays : DEFAULT_FEE_CONFIG.trialDays,
    featuredBoostUsd:
      typeof parsedFee.featuredBoostUsd === 'number'
        ? parsedFee.featuredBoostUsd
        : DEFAULT_FEE_CONFIG.featuredBoostUsd,
    adminNotificationEmail: parsedFee.adminNotificationEmail || DEFAULT_FEE_CONFIG.adminNotificationEmail,
    updatedAt: parsedFee.updatedAt || DEFAULT_FEE_CONFIG.updatedAt,
  };

  const parsedPay = (parsed.paymentConfig || {}) as Partial<PaymentGatewayConfig>;
  const envPayMode = (process.env.PAYPAL_ENV || '').trim().toLowerCase();
  const paymentConfig: PaymentGatewayConfig = {
    paypalEnabled: typeof parsedPay.paypalEnabled === 'boolean' ? parsedPay.paypalEnabled : true,
    paypalEmail: parsedPay.paypalEmail ?? DEFAULT_PAYMENT_CONFIG.paypalEmail,
    paypalMeHandle: parsedPay.paypalMeHandle ?? '',
    paypalMode:
      envPayMode === 'live'
        ? 'live'
        : envPayMode === 'sandbox'
          ? 'sandbox'
          : parsedPay.paypalMode === 'sandbox'
            ? 'sandbox'
            : DEFAULT_PAYMENT_CONFIG.paypalMode,
    paypalProductId: parsedPay.paypalProductId || '',
    apiCredentialsConfigured: isPayPalApiConfigured(),
    updatedAt: parsedPay.updatedAt || DEFAULT_PAYMENT_CONFIG.updatedAt,
  };

  return {
    adminCredential: parsed.adminCredential ?? INITIAL_ADMIN_CREDENTIAL,
    adminMfa: parsed.adminMfa ?? { enabled: false, secret: null, pendingSecret: null },
    feeConfig,
    tiers,
    paymentConfig,
    payments: Array.isArray(parsed.payments) ? parsed.payments : [],
    securityConfig: { ...DEFAULT_SECURITY_CONFIG, ...(parsed.securityConfig || {}) },
    botAuditStats: { ...DEFAULT_BOT_AUDIT_STATS, ...(parsed.botAuditStats || {}) },
    vehicleTypes:
      Array.isArray(parsed.vehicleTypes) && parsed.vehicleTypes.length > 0
        ? parsed.vehicleTypes
        : [...DEFAULT_VEHICLE_TYPES],
    themeConfig: parsed.themeConfig ?? null,
    members,
    trialDevices: Array.isArray(parsed.trialDevices) ? parsed.trialDevices : [],
    passwordResetTokens: Array.isArray(parsed.passwordResetTokens)
      ? parsed.passwordResetTokens
      : [],
    passwordResetDispatches: Array.isArray(parsed.passwordResetDispatches)
      ? parsed.passwordResetDispatches
      : [],
    leads: Array.isArray(parsed.leads) ? parsed.leads : [],
    vehicles: mergedVehicles,
    notificationLogs: Array.isArray(parsed.notificationLogs) ? parsed.notificationLogs : [],
    memberNotifications: Array.isArray(parsed.memberNotifications)
      ? parsed.memberNotifications
      : [],
    pushSubscriptions: Array.isArray(parsed.pushSubscriptions) ? parsed.pushSubscriptions : [],
    emailWorkflows:
      Array.isArray(parsed.emailWorkflows) && parsed.emailWorkflows.length > 0
        ? parsed.emailWorkflows
        : DEFAULT_EMAIL_WORKFLOWS.map((w) => ({ ...w })),
    emailDispatchLogs: Array.isArray(parsed.emailDispatchLogs) ? parsed.emailDispatchLogs : [],
    blogPosts: Array.isArray(parsed.blogPosts) && parsed.blogPosts.length > 0 ? parsed.blogPosts : DEFAULT_BLOG_POSTS,
    changelog: mergedChangelog.length > 0 ? mergedChangelog : DEFAULT_CHANGELOG,
    roadmapNotes: Array.isArray(parsed.roadmapNotes) ? parsed.roadmapNotes : DEFAULT_ROADMAP_NOTES,
  };
}

function writeDb(db: MarketplaceDb): void {
  ensureDataDir();
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

function getPayPalBaseUrl(mode: 'sandbox' | 'live'): string {
  return mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
}

async function getPayPalAccessToken(mode: 'sandbox' | 'live'): Promise<string | null> {
  const clientId = (process.env.PAYPAL_CLIENT_ID || '').trim();
  const secret = (process.env.PAYPAL_CLIENT_SECRET || '').trim();
  if (!clientId || !secret) return null;
  try {
    const authRes = await fetch(`${getPayPalBaseUrl(mode)}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(8000),
    });
    if (!authRes.ok) return null;
    const authJson = (await authRes.json()) as { access_token?: string };
    return authJson.access_token || null;
  } catch {
    return null;
  }
}

async function ensurePayPalProductAndPlan(
  db: MarketplaceDb,
  tier: MembershipTierConfig
): Promise<string | null> {
  const mode = db.paymentConfig.paypalMode || 'sandbox';
  const token = await getPayPalAccessToken(mode);
  if (!token) return null;
  const base = getPayPalBaseUrl(mode);

  let productId = db.paymentConfig.paypalProductId || '';
  if (!productId) {
    try {
      const siteName =
        (db.themeConfig && typeof db.themeConfig.siteName === 'string'
          ? db.themeConfig.siteName
          : '') || 'AutoGrid Global';
      const prodRes = await fetch(`${base}/v1/catalogs/products`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: `${siteName} Dealer Membership`,
          description: 'Recurring monthly automotive dealership listing subscription',
          type: 'SERVICE',
          category: 'SOFTWARE',
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (prodRes.ok) {
        const prodJson = (await prodRes.json()) as { id?: string };
        if (prodJson.id) {
          productId = prodJson.id;
          db.paymentConfig.paypalProductId = productId;
        }
      }
    } catch {
      return null;
    }
  }
  if (!productId) return null;

  try {
    const planRes = await fetch(`${base}/v1/billing/plans`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        product_id: productId,
        name: `${tier.name} Monthly Membership`,
        description: tier.tagline.slice(0, 120),
        status: 'ACTIVE',
        billing_cycles: [
          {
            frequency: { interval_unit: 'MONTH', interval_count: 1 },
            tenure_type: 'REGULAR',
            sequence: 1,
            total_cycles: 0,
            pricing_scheme: {
              fixed_price: {
                value: Math.max(1, tier.monthlyPriceUsd).toFixed(2),
                currency_code: 'USD',
              },
            },
          },
        ],
        payment_preferences: {
          auto_bill_outstanding: true,
          payment_failure_threshold: 2,
        },
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!planRes.ok) return null;
    const planJson = (await planRes.json()) as { id?: string };
    if (planJson.id) {
      tier.paypalPlanId = planJson.id;
      return planJson.id;
    }
  } catch {
    return null;
  }
  return null;
}

function pushMemberNotification(
  db: MarketplaceDb,
  memberId: string,
  type: MemberNotificationItem['type'],
  title: string,
  body: string
): MemberNotificationItem {
  const item: MemberNotificationItem = {
    id: `mn-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    memberId,
    type,
    title: title.slice(0, 120),
    body: body.slice(0, 400),
    read: false,
    createdAt: new Date().toISOString(),
  };
  db.memberNotifications.unshift(item);
  db.memberNotifications = db.memberNotifications.slice(0, 300);
  return item;
}

function applyTemplateVars(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_m, key: string) =>
    vars[key] !== undefined ? String(vars[key]) : ''
  );
}

async function triggerAutomatedWorkflow(
  db: MarketplaceDb,
  key: EmailWorkflowRule['key'],
  toEmail: string,
  vars: Record<string, string | number>
): Promise<EmailDispatchLog | null> {
  const rule = db.emailWorkflows.find((w) => w.key === key);
  if (!rule || !rule.enabled || !toEmail) return null;

  const siteName =
    (db.themeConfig && typeof db.themeConfig.siteName === 'string'
      ? db.themeConfig.siteName
      : '') || 'AutoGrid Global';
  const mergedVars = { siteName, ...vars };
  const subject = applyTemplateVars(rule.subject, mergedVars);
  const bodyText = applyTemplateVars(rule.bodyTemplate, mergedVars);

  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const fromEmail =
    (process.env.EMAIL_FROM || '').trim() || `${siteName} <onboarding@resend.dev>`;

  let provider: EmailDispatchLog['provider'] = 'preview-log';
  let status: EmailDispatchLog['status'] = 'logged';

  if (resendKey) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [toEmail],
          subject,
          html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:20px;"><h2>${escapeHtml(
            subject
          )}</h2><p>${escapeHtml(bodyText)}</p></div>`,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (resp.ok) {
        provider = 'resend';
        status = 'sent';
      }
    } catch {
      // fall through to preview-log
    }
  }

  const nowIso = new Date().toISOString();
  rule.sentCount += 1;
  rule.lastTriggeredAt = nowIso;

  const log: EmailDispatchLog = {
    id: `eml-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    workflowKey: key,
    toEmail,
    subject: subject.slice(0, 180),
    bodyPreview: bodyText.slice(0, 260),
    provider,
    status,
    createdAt: nowIso,
  };
  db.emailDispatchLogs.unshift(log);
  db.emailDispatchLogs = db.emailDispatchLogs.slice(0, 150);
  return log;
}

function memberTierHasFeature(
  db: MarketplaceDb,
  member: MemberRecord | undefined,
  featureId: string
): boolean {
  if (!member) return true;
  const tier = db.tiers.find((t) => t.id === member.tier) || db.tiers[0];
  if (!tier) return true;
  const feat = tier.features.find((f) => f.id === featureId);
  return feat ? feat.enabled : true;
}

function computeMemberAnalytics(db: MarketplaceDb, member: MemberRecord): MemberAnalyticsSummary {
  const mine = db.vehicles.filter((v) => v.ownerId === member.id);
  const totalViews = mine.reduce((sum, v) => sum + (v.viewCount || 0), 0);
  const memberLeads = db.leads.filter(
    (l) => l.ownerId === member.id || (l.vehicleId && mine.some((m) => m.id === l.vehicleId))
  );
  const totalInquiries = Math.max(
    memberLeads.length,
    mine.reduce((sum, v) => sum + (v.inquiryCount || 0), 0)
  );
  const featuredCount = mine.filter((v) => v.featured).length;
  const activeListings = mine.length;
  const avgViewsPerListing = activeListings > 0 ? Math.round(totalViews / activeListings) : 0;

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dailySeries = Array.from({ length: 7 }, (_, idx) => {
    const dt = new Date(Date.now() - (6 - idx) * 86_400_000);
    const label = dayNames[dt.getDay()];
    const dayStr = dt.toISOString().slice(0, 10);
    const dayInq = memberLeads.filter((l) => l.createdAt.startsWith(dayStr)).length;
    const baseViews = Math.max(0, Math.round((totalViews / 7) * (0.65 + (idx % 3) * 0.25)));
    return {
      label,
      views: idx === 6 ? Math.max(baseViews, totalViews > 0 ? 1 : 0) : baseViews,
      inquiries: dayInq,
    };
  });

  const topListings = [...mine]
    .sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0))
    .slice(0, 5)
    .map((v) => ({
      id: v.id,
      title: v.title,
      stockNumber: v.stockNumber,
      price: v.discountPrice && v.discountPrice < v.price ? v.discountPrice : v.price,
      views: v.viewCount || 0,
      inquiries: v.inquiryCount || 0,
      featured: Boolean(v.featured),
    }));

  return {
    activeListings,
    maxListings: member.maxListings,
    totalViews,
    totalInquiries,
    featuredCount,
    avgViewsPerListing,
    dailySeries,
    topListings,
  };
}

function computeAdminAnalytics(db: MarketplaceDb): AdminAnalyticsSummary {
  const activeMembersList = db.members.filter((m) => m.status === 'active');
  const trialingMembersList = db.members.filter((m) => m.status === 'trialing');
  const mrrUsd = activeMembersList.reduce((sum, m) => sum + (m.priceUsd || 0), 0);
  const totalViews = db.vehicles.reduce((sum, v) => sum + (v.viewCount || 0), 0);
  const totalRevenueUsd = db.payments
    .filter((p) => p.status === 'Paid')
    .reduce((sum, p) => sum + (p.amountUsd || 0), 0);
  const tierIds: MembershipTierId[] = ['small', 'medium', 'large'];
  const tierBreakdown = tierIds.map((tierId) => ({
    tierId,
    count: db.members.filter((m) => (m.tier || 'medium') === tierId).length,
  }));
  return {
    mrrUsd,
    activeMembers: activeMembersList.length,
    trialingMembers: trialingMembersList.length,
    totalVehicles: db.vehicles.length,
    totalViews,
    totalLeads: db.leads.length,
    totalRevenueUsd,
    tierBreakdown,
  };
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function constantTimeCompareString(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function hmacHash(value: string): string {
  return crypto.createHmac('sha256', SESSION_SECRET).update(value).digest('hex');
}

// RFC 6238 TOTP (Google Authenticator / Authy)
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function generateBase32Secret(byteLength = 20): string {
  const bytes = crypto.randomBytes(byteLength);
  let bits = 0;
  let value = 0;
  let output = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function computeTotpAtCounter(secretBase32: string, counter: number): string {
  const key = decodeBase32(secretBase32);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

function verifyTotp(secretBase32: string, submittedCode: string): boolean {
  const cleanCode = submittedCode.replace(/\s+/g, '').trim();
  if (!/^\d{6}$/.test(cleanCode)) return false;
  const currentCounter = Math.floor(Date.now() / 1000 / 30);
  for (let delta = -1; delta <= 1; delta++) {
    const expected = computeTotpAtCounter(secretBase32, currentCounter + delta);
    if (constantTimeCompareString(cleanCode, expected)) {
      return true;
    }
  }
  return false;
}

function signSessionToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

// SEO Crawler Allowlist & Scraper Firewall + Anti-Bot Challenge Signing
const ALLOWED_SEO_USER_AGENTS = [
  'googlebot',
  'googlebot-image',
  'googlebot-video',
  'googleother',
  'apis-google',
  'mediapartners-google',
  'adsbot-google',
  'bingbot',
  'msnbot',
  'slurp',
  'duckduckbot',
  'baiduspider',
  'yandexbot',
  'applebot',
  'twitterbot',
  'facebookexternalhit',
  'linkedinbot',
];

const BLOCKED_SCRAPER_USER_AGENTS = [
  'gptbot',
  'ccbot',
  'bytespider',
  'claudebot',
  'anthropic-ai',
  'amazonbot',
  'omgili',
  'diffbot',
  'petalbot',
  'semrushbot',
  'ahrefsbot',
  'mj12bot',
  'dotbot',
  'python-requests',
  'scrapy',
  'aiohttp',
  'httpx',
  'wget/',
  'masscan',
  'nikto',
  'sqlmap',
  'zgrab',
  'phantomjs',
  'headlesschrome',
];

function isAllowedSeoCrawler(ua: string): boolean {
  const lower = ua.toLowerCase();
  return ALLOWED_SEO_USER_AGENTS.some((token) => lower.includes(token));
}

function isBlockedScraperAgent(ua: string): boolean {
  const lower = ua.toLowerCase();
  if (!lower || isAllowedSeoCrawler(lower)) return false;
  return BLOCKED_SCRAPER_USER_AGENTS.some((token) => lower.includes(token));
}

const ipRateBuckets = new Map<string, number[]>();

function checkIpRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const prev = ipRateBuckets.get(key) || [];
  const active = prev.filter((ts) => now - ts < windowMs);
  if (active.length >= maxRequests) {
    ipRateBuckets.set(key, active);
    return false;
  }
  active.push(now);
  ipRateBuckets.set(key, active);
  if (ipRateBuckets.size > 5000) {
    for (const [k, list] of ipRateBuckets.entries()) {
      if (list.length === 0 || now - list[list.length - 1] >= windowMs) {
        ipRateBuckets.delete(k);
      }
    }
  }
  return true;
}

const usedBotChallengeIds = new Map<string, number>();

interface BotProofInput {
  challengeId?: string;
  answer?: string;
  expiresAt?: number;
  signature?: string;
  startedAt?: number;
  honeypot?: string;
}

function issueBotChallengePayload(): {
  challengeId: string;
  prompt: string;
  expiresAt: number;
  signature: string;
} {
  const a = 2 + Math.floor(Math.random() * 8);
  const b = 1 + Math.floor(Math.random() * 9);
  const challengeId = crypto.randomUUID();
  const expiresAt = Date.now() + 10 * 60 * 1000;
  const answer = String(a + b);
  const signature = hmacHash(`botchk:${challengeId}:${answer}:${expiresAt}`);
  return {
    challengeId,
    prompt: `Human Check: What is ${a} + ${b}?`,
    expiresAt,
    signature,
  };
}

function verifyBotProofPayload(proof: BotProofInput | undefined): {
  ok: boolean;
  reason?: string;
} {
  if (!proof || typeof proof !== 'object') {
    return { ok: false, reason: 'Please complete the Anti-Bot human verification check.' };
  }
  if (typeof proof.honeypot === 'string' && proof.honeypot.trim().length > 0) {
    return { ok: false, reason: 'Automated bot submission rejected.' };
  }
  const challengeId = String(proof.challengeId || '').trim();
  const answer = String(proof.answer || '').trim();
  const signature = String(proof.signature || '').trim();
  const expiresAt = Number(proof.expiresAt || 0);
  const startedAt = Number(proof.startedAt || 0);

  if (!challengeId || !/^\d{1,3}$/.test(answer) || !signature || !Number.isFinite(expiresAt)) {
    return { ok: false, reason: 'Please enter the verification answer to prove you are human.' };
  }
  if (Date.now() > expiresAt) {
    return { ok: false, reason: 'Verification check expired. Click "New check" and try again.' };
  }
  if (startedAt > 0 && Date.now() - startedAt < 600) {
    return { ok: false, reason: 'Submission happened too quickly. Please try again.' };
  }

  const now = Date.now();
  for (const [id, exp] of usedBotChallengeIds.entries()) {
    if (now > exp) usedBotChallengeIds.delete(id);
  }
  if (usedBotChallengeIds.has(challengeId)) {
    return { ok: false, reason: 'Security check already used. Please refresh for a new check.' };
  }

  const expectedSig = hmacHash(`botchk:${challengeId}:${answer}:${expiresAt}`);
  if (!constantTimeCompareString(signature, expectedSig)) {
    return { ok: false, reason: 'Incorrect Anti-Bot verification answer. Please try again.' };
  }

  usedBotChallengeIds.set(challengeId, expiresAt);
  return { ok: true };
}

function issueHumanPassToken(ip: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      ipHash: hmacHash(`hpass:${ip}`),
      exp: Date.now() + 30 * 60 * 1000,
    }),
    'utf8'
  ).toString('base64url');
  const sig = hmacHash(`hpasssig:${payload}`);
  return `${payload}.${sig}`;
}

function verifyHumanPassToken(token: string | undefined, ip: string): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!constantTimeCompareString(sig, hmacHash(`hpasssig:${payload}`))) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      ipHash?: string;
      exp?: number;
    };
    if (!parsed.exp || Date.now() > parsed.exp) return false;
    return parsed.ipHash === hmacHash(`hpass:${ip}`);
  } catch {
    return false;
  }
}

function extractBearer(req: Request): SessionPayload | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return verifySessionToken(auth.slice(7).trim());
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const session = extractBearer(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  (req as Request & { session?: SessionPayload }).session = session;
  next();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const session = extractBearer(req);
  if (!session) {
    res.status(401).json({ error: 'Admin sign-in required.' });
    return;
  }
  if (session.role !== 'admin') {
    res.status(403).json({ error: 'Admin privileges required.' });
    return;
  }
  (req as Request & { session?: SessionPayload }).session = session;
  next();
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  if (local.length <= 2) return `${local[0] || '*'}*@${domain}`;
  return `${local[0]}${'*'.repeat(Math.min(5, local.length - 2))}${local[local.length - 1]}@${domain}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolvePublicAppOrigin(req: Request): string {
  const envUrl = (process.env.APP_URL || '').trim();
  if (envUrl && envUrl !== 'MY_APP_URL') {
    try {
      const parsed = new URL(envUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // fall back to request headers
    }
  }
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto =
    typeof protoHeader === 'string' && protoHeader.split(',')[0].trim() === 'https'
      ? 'https'
      : req.protocol === 'https'
        ? 'https'
        : 'http';
  const rawHost = (req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
    .toString()
    .split(',')[0]
    .trim();
  const safeHost = /^[a-zA-Z0-9.:-]+$/.test(rawHost) ? rawHost : 'localhost:3000';
  return `${proto}://${safeHost}`;
}

async function dispatchPasswordResetEmail(opts: {
  toEmail: string;
  username: string;
  resetUrl: string;
  siteName: string;
}): Promise<{
  channel: 'resend-email' | 'admin-preview-outbox';
  statusText: string;
}> {
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const fromEmail =
    (process.env.EMAIL_FROM || '').trim() || 'AutoGrid Global <onboarding@resend.dev>';

  if (resendKey) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [opts.toEmail],
          subject: `${opts.siteName} — Password Reset Request`,
          html: `
            <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:20px;">
              <h2>Reset your ${escapeHtml(opts.siteName)} password</h2>
              <p>Hello @${escapeHtml(opts.username)},</p>
              <p>We received a request to reset your member password. Click the button below within 30 minutes to choose a new password:</p>
              <p style="margin:24px 0;">
                <a href="${escapeHtml(opts.resetUrl)}" style="background:#0f4c81;color:#ffffff;padding:12px 20px;text-decoration:none;border-radius:6px;display:inline-block;">Reset Password</a>
              </p>
              <p style="font-size:12px;color:#555;">If you did not request this, you can safely ignore this email.</p>
            </div>
          `,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (resp.ok) {
        return {
          channel: 'resend-email',
          statusText: `Reset email delivered to ${opts.toEmail} via Resend.`,
        };
      }
      return {
        channel: 'admin-preview-outbox',
        statusText: `Email provider returned HTTP ${resp.status}; reset link queued in Admin Preview Outbox for ${opts.toEmail}.`,
      };
    } catch {
      return {
        channel: 'admin-preview-outbox',
        statusText: `Email provider unreachable; reset link queued in Admin Preview Outbox for ${opts.toEmail}.`,
      };
    }
  }

  return {
    channel: 'admin-preview-outbox',
    statusText: `Preview mode (no RESEND_API_KEY configured): reset link logged to Admin Outbox for ${opts.toEmail}.`,
  };
}

function getServerGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function dispatchLeadEmailToAdmin(opts: {
  adminEmail: string;
  siteName: string;
  lead: Omit<LeadRecord, 'deliveryChannel' | 'deliveryStatus'>;
}): Promise<{
  channel: 'resend-email' | 'admin-inbox-log';
  statusText: string;
}> {
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const fromEmail =
    (process.env.EMAIL_FROM || '').trim() || 'AutoGrid Global <onboarding@resend.dev>';

  if (resendKey) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [opts.adminEmail],
          reply_to: opts.lead.customerEmail || undefined,
          subject: `[${opts.siteName}] New Buyer Lead: ${opts.lead.customerName} — ${opts.lead.preferredVehicle || 'General Inquiry'}`,
          html: `
            <div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:20px;border:1px solid #e5e7eb;border-radius:8px;">
              <h2 style="margin-top:0;">New Customer Lead Captured</h2>
              <p><strong>Source:</strong> ${escapeHtml(opts.lead.source === 'ai-chatbot' ? 'AI Customer Concierge' : 'Direct Lead Form')}</p>
              <p><strong>Name:</strong> ${escapeHtml(opts.lead.customerName)}</p>
              <p><strong>Email:</strong> ${escapeHtml(opts.lead.customerEmail || 'Not provided')}</p>
              <p><strong>Phone:</strong> ${escapeHtml(opts.lead.customerPhone || 'Not provided')}</p>
              <p><strong>Vehicle of Interest:</strong> ${escapeHtml(opts.lead.preferredVehicle || 'General consultation')}</p>
              <p><strong>Budget (USD):</strong> ${opts.lead.budgetUsd ? `$${opts.lead.budgetUsd.toLocaleString()}` : 'Not specified'}</p>
              <p><strong>Country:</strong> ${escapeHtml(opts.lead.country || 'Not specified')}</p>
              <p><strong>Customer Notes:</strong><br/>${escapeHtml(opts.lead.notes || 'None')}</p>
            </div>
          `,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (resp.ok) {
        return {
          channel: 'resend-email',
          statusText: `Lead emailed to ${opts.adminEmail} via Resend.`,
        };
      }
      return {
        channel: 'admin-inbox-log',
        statusText: `Email provider returned HTTP ${resp.status}; lead saved to Admin Leads Inbox (${opts.adminEmail}).`,
      };
    } catch {
      return {
        channel: 'admin-inbox-log',
        statusText: `Email provider unreachable; lead saved to Admin Leads Inbox (${opts.adminEmail}).`,
      };
    }
  }

  return {
    channel: 'admin-inbox-log',
    statusText: `Logged in Admin Leads Inbox for ${opts.adminEmail} (add RESEND_API_KEY in Secrets to forward live emails).`,
  };
}

async function createAndDispatchCustomerLead(
  db: MarketplaceDb,
  input: {
    customerName: string;
    customerEmail?: string;
    customerPhone?: string;
    preferredVehicle?: string;
    vehicleId?: string;
    budgetUsd?: number;
    country?: string;
    notes?: string;
    source: 'ai-chatbot' | 'lead-form';
  }
): Promise<LeadRecord> {
  const adminEmail = db.feeConfig.adminNotificationEmail || DEFAULT_ADMIN_EMAIL;
  const siteName =
    (db.themeConfig && typeof db.themeConfig.siteName === 'string'
      ? db.themeConfig.siteName
      : '') || 'AutoGrid Global';

  const matchedVehicle = input.vehicleId
    ? db.vehicles.find((v) => v.id === String(input.vehicleId).trim())
    : undefined;
  if (matchedVehicle) {
    matchedVehicle.inquiryCount = (matchedVehicle.inquiryCount || 0) + 1;
  }

  const baseLead = {
    id: `lead-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
    customerName: input.customerName.trim().slice(0, 120),
    customerEmail: (input.customerEmail || '').trim().toLowerCase().slice(0, 160),
    customerPhone: (input.customerPhone || '').trim().slice(0, 50),
    preferredVehicle: (input.preferredVehicle || 'General Vehicle Inquiry').trim().slice(0, 160),
    vehicleId: input.vehicleId ? String(input.vehicleId).trim().slice(0, 80) : undefined,
    ownerId: matchedVehicle?.ownerId,
    budgetUsd:
      typeof input.budgetUsd === 'number' && Number.isFinite(input.budgetUsd) && input.budgetUsd > 0
        ? Math.round(input.budgetUsd)
        : undefined,
    country: (input.country || 'Unspecified').trim().slice(0, 80),
    notes: (input.notes || '').trim().slice(0, 1200),
    source: input.source,
    status: 'New' as const,
    adminEmail,
    createdAt: new Date().toISOString(),
  };

  const dispatch = await dispatchLeadEmailToAdmin({
    adminEmail,
    siteName,
    lead: baseLead,
  });

  const leadRecord: LeadRecord = {
    ...baseLead,
    deliveryChannel: dispatch.channel,
    deliveryStatus: dispatch.statusText,
  };

  db.leads.unshift(leadRecord);
  db.leads = db.leads.slice(0, 300);

  if (matchedVehicle?.ownerId) {
    const owner = db.members.find((m) => m.id === matchedVehicle.ownerId);
    if (owner) {
      pushMemberNotification(
        db,
        owner.id,
        'lead',
        `New Inquiry: ${matchedVehicle.title}`,
        `${baseLead.customerName} (${baseLead.customerEmail || 'visitor'}) requested details on ${matchedVehicle.title}.`
      );
      if (owner.preferences?.emailLeadAlerts !== false) {
        await triggerAutomatedWorkflow(db, 'new_lead', owner.email, {
          customerName: baseLead.customerName,
          customerEmail: baseLead.customerEmail,
          preferredVehicle: baseLead.preferredVehicle,
        });
      }
    }
  }

  writeDb(db);
  return leadRecord;
}

function sanitizeMember(member: MemberRecord) {
  const now = Date.now();
  const trialEndMs = member.trialEndsAt ? Date.parse(member.trialEndsAt) : 0;
  const trialDaysRemaining =
    member.status === 'trialing' && trialEndMs > now
      ? Math.max(1, Math.ceil((trialEndMs - now) / (1000 * 60 * 60 * 24)))
      : 0;

  return {
    id: member.id,
    username: member.username,
    email: member.email,
    fullName: member.fullName,
    phone: member.phone || '',
    bio: member.bio || '',
    accountType: member.accountType,
    companyName: member.companyName,
    country: member.country,
    city: member.city || '',
    logoUrl: member.logoUrl || '',
    feedUrl: member.feedUrl || '',
    autoSyncEnabled: Boolean(member.autoSyncEnabled),
    lastFeedSyncAt: member.lastFeedSyncAt || null,
    tier: member.tier || 'medium',
    tierName: member.tierName || 'Medium Lot',
    plan: 'monthly' as const,
    priceUsd: member.priceUsd,
    maxListings: member.maxListings ?? null,
    status: member.status,
    trialStartedAt: member.trialStartedAt,
    trialEndsAt: member.trialEndsAt,
    trialDaysRemaining,
    nextBillingAt: member.nextBillingAt || null,
    paypalSubscriptionId: member.paypalSubscriptionId || null,
    preferences: { ...DEFAULT_MEMBER_PREFERENCES, ...(member.preferences || {}) },
    createdAt: member.createdAt,
  };
}

// SSRF Protection for external dealer feed URLs
function isPrivateOrBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    return false;
  }
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
    return true;
  }
  return false;
}

async function validateExternalFeedUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// or https:// feed URLs are allowed.');
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host === 'metadata.google.internal') {
    throw new Error('Local or internal hostnames are not permitted.');
  }
  if (net.isIP(host) && isPrivateOrBlockedIp(host)) {
    throw new Error('Private IP addresses are not permitted.');
  }
  const resolved = await dns.lookup(host, { all: true });
  for (const addr of resolved) {
    if (isPrivateOrBlockedIp(addr.address)) {
      throw new Error('Feed URL resolves to a restricted private network.');
    }
  }
  return parsed;
}

function sanitizeSellerVideoUrl(rawUrl: string): { valid: boolean; value: string; error?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: true, value: '' };
  }
  if (trimmed.startsWith('turntable://')) {
    const slug = trimmed.slice('turntable://'.length);
    if (!/^[a-zA-Z0-9._-]{1,100}$/.test(slug)) {
      return { valid: false, value: '', error: 'Invalid 360° turntable reference.' };
    }
    return { valid: true, value: trimmed };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        valid: false,
        value: '',
        error: 'Video URL must start with https:// or http:// (ephemeral local blob uploads or script links are not permitted).',
      };
    }
    return { valid: true, value: parsed.toString() };
  } catch {
    return {
      valid: false,
      value: '',
      error: 'Please enter a valid https:// or http:// video URL.',
    };
  }
}

async function fetchExternalWithSafeRedirects(
  initialUrl: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  maxRedirects = 4
): Promise<globalThis.Response> {
  let currentUrl = (await validateExternalFeedUrl(initialUrl)).toString();
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const upstream = await fetch(currentUrl, {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal,
    });
    if (upstream.status >= 300 && upstream.status < 400) {
      const location = upstream.headers.get('location');
      await upstream.body?.cancel().catch(() => {});
      if (!location || hop === maxRedirects) {
        throw new Error('Too many or invalid redirects from video provider.');
      }
      const nextResolved = new URL(location, currentUrl).toString();
      currentUrl = (await validateExternalFeedUrl(nextResolved)).toString();
      continue;
    }
    return upstream;
  }
  throw new Error('Exceeded maximum redirects while resolving video stream.');
}

// RFC-4180 CSV parser
function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.length > 0));
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  const normalized = headers.map(normalizeHeader);
  for (const candidate of candidates) {
    const idx = normalized.indexOf(candidate);
    if (idx !== -1) return idx;
  }
  return -1;
}

function isModelKnown(makeRaw: string, modelRaw: string): boolean {
  const make = makeRaw.trim().toLowerCase();
  const model = modelRaw.trim().toLowerCase();
  if (!make || !model || model === 'unknown' || model === 'n/a' || model === 'tbd') {
    return false;
  }
  const models = KNOWN_MODELS_BY_MAKE[make];
  if (!models) return false;
  return models.some((known) => model === known || model.includes(known) || known.includes(model));
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function buildErrorSpreadsheetCsv(errorRows: FeedErrorRow[]): string {
  const header = [
    'Row #',
    'Stock Number',
    'Year',
    'Make',
    'Model',
    'Trim',
    'Color',
    'Running Condition',
    'Price (USD)',
    'Discount Price (USD)',
    'Missing Fields',
    'Unknown Model Flag',
    'Error Summary',
    'Listing ID',
    'Site Status',
  ];
  const lines = [header.map(escapeCsvCell).join(',')];
  for (const r of errorRows) {
    lines.push(
      [
        String(r.rowNumber),
        r.stockNumber,
        r.year,
        r.make,
        r.model,
        r.trim,
        r.color,
        r.runningCondition,
        r.price,
        r.discountPrice,
        r.missingFields.join('; ') || 'None',
        r.modelUnknown ? 'UNKNOWN MODEL' : 'OK',
        r.errorSummary,
        r.listingId,
        r.listedOnline ? 'Listed Online (Needs Seller Review)' : 'Pending',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\n');
}

function processCsvFeed(
  csvText: string,
  sellerInfo: {
    ownerId: string;
    sellerName: string;
    sellerContact: string;
    sellerEmail: string;
    sellerLogo?: string;
    country: string;
    city: string;
    sellerType: 'Dealership' | 'Private Seller';
  },
  adminEmail: string,
  source: 'csv-upload' | 'auto-fetch'
): {
  importedListings: VehicleRecord[];
  errorRows: FeedErrorRow[];
  notification: NotificationLog | null;
  discoveredTypes: string[];
} {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error('CSV must contain a header row and at least one vehicle row.');
  }

  const headers = rows[0];
  const idxStock = findColumnIndex(headers, ['stocknumber', 'stockno', 'stock', 'sku']);
  const idxYear = findColumnIndex(headers, ['year', 'yr', 'modelyear']);
  const idxMake = findColumnIndex(headers, ['make', 'brand', 'manufacturer']);
  const idxModel = findColumnIndex(headers, ['model', 'vehiclemodel']);
  const idxTrim = findColumnIndex(headers, ['trim', 'variant', 'edition', 'series']);
  const idxColor = findColumnIndex(headers, ['color', 'exteriorcolor', 'paint']);
  const idxRunning = findColumnIndex(headers, [
    'runningcondition',
    'running',
    'mechanicalcondition',
    'conditionstatus',
  ]);
  const idxPrice = findColumnIndex(headers, ['price', 'listprice', 'msrp', 'usdprice']);
  const idxDiscount = findColumnIndex(headers, [
    'discountprice',
    'saleprice',
    'promoprice',
    'discountedprice',
    'specialprice',
  ]);
  const idxDesc = findColumnIndex(headers, ['description', 'desc', 'notes']);
  const idxImages = findColumnIndex(headers, ['images', 'imageurls', 'photos', 'image']);
  const idxVideo360 = findColumnIndex(headers, ['video360', 'video360url', 'walkaroundvideo', '360video']);
  const idxMileage = findColumnIndex(headers, ['mileage', 'odometer', 'km', 'miles']);
  const idxBody = findColumnIndex(headers, ['type', 'vehicletype', 'bodytype', 'body', 'category']);

  const importedListings: VehicleRecord[] = [];
  const errorRows: FeedErrorRow[] = [];
  const discoveredTypes: string[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const get = (idx: number) => (idx >= 0 && idx < row.length ? row[idx].trim() : '');

    const stockRaw = get(idxStock);
    const yearRaw = get(idxYear);
    const makeRaw = get(idxMake);
    const modelRaw = get(idxModel);
    const trimRaw = get(idxTrim);
    const colorRaw = get(idxColor);
    const runningRaw = get(idxRunning);
    const priceRaw = get(idxPrice);
    const discountRaw = get(idxDiscount);

    const missingFields: string[] = [];
    if (!stockRaw) missingFields.push('Stock Number');
    const parsedYear = Number(yearRaw);
    if (!yearRaw || Number.isNaN(parsedYear) || parsedYear < 1950 || parsedYear > 2027) {
      missingFields.push('Year');
    }
    if (!makeRaw) missingFields.push('Make');
    if (!modelRaw) missingFields.push('Model');
    if (!trimRaw) missingFields.push('Trim');
    if (!colorRaw) missingFields.push('Color');
    if (!runningRaw) missingFields.push('Running Condition');

    const numericPrice = Number(priceRaw.replace(/[^0-9.]/g, ''));
    if (!priceRaw || Number.isNaN(numericPrice) || numericPrice <= 0) {
      missingFields.push('Price');
    }

    const numericDiscount = discountRaw
      ? Number(discountRaw.replace(/[^0-9.]/g, ''))
      : undefined;
    const validDiscount =
      numericDiscount && !Number.isNaN(numericDiscount) && numericDiscount > 0 && numericDiscount < (numericPrice || Infinity)
        ? Math.round(numericDiscount)
        : undefined;

    const modelUnknown = Boolean(makeRaw || modelRaw) && !isModelKnown(makeRaw, modelRaw);

    const listingId = `veh-feed-${Date.now()}-${i}`;
    const safeYear = !Number.isNaN(parsedYear) && parsedYear >= 1950 ? parsedYear : 2024;
    const safeMake = makeRaw || 'Unspecified Make';
    const safeModel = modelRaw || 'Unknown Model';
    const safeTrim = trimRaw || '';
    const safePrice = !Number.isNaN(numericPrice) && numericPrice > 0 ? Math.round(numericPrice) : 0;

    const rawImages = get(idxImages)
      .split(/[;|]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, MAX_IMAGES_PER_LISTING);
    const images =
      rawImages.length > 0
        ? rawImages
        : ['/src/assets/images/porsche_gt3_front_1795720143595.jpg'];

    const rawVideoCell = get(idxVideo360);
    const sanitizedCsvVideo = rawVideoCell ? sanitizeSellerVideoUrl(rawVideoCell) : null;
    const video360Url =
      sanitizedCsvVideo && sanitizedCsvVideo.valid && sanitizedCsvVideo.value
        ? sanitizedCsvVideo.value
        : `turntable://${listingId}`;
    const rawMileage = Number(get(idxMileage).replace(/[^0-9]/g, ''));
    const rawTypeCell = get(idxBody).trim();
    const lowerType = rawTypeCell.toLowerCase();
    const bodyType = rawTypeCell
      ? lowerType === 'suv'
        ? 'SUV'
        : lowerType === 'truck suv'
          ? 'Truck SUV'
          : lowerType === 'pick-up' || lowerType === 'pickup'
            ? 'Pick-up'
            : rawTypeCell
      : 'Coupe';

    if (rawTypeCell && !discoveredTypes.some((t) => t.toLowerCase() === bodyType.toLowerCase())) {
      discoveredTypes.push(bodyType);
    }

    const rowErrors: string[] = [];
    if (missingFields.length > 0) {
      rowErrors.push(`Missing: ${missingFields.join(', ')}`);
    }
    if (modelUnknown) {
      rowErrors.push(`Unknown Model "${makeRaw || '?'} ${modelRaw || '?'}"`);
    }

    const listing: VehicleRecord = {
      id: listingId,
      ownerId: sellerInfo.ownerId,
      stockNumber: stockRaw || `AUTO-${i}`,
      title: `${safeYear} ${safeMake} ${safeModel}${safeTrim ? ` ${safeTrim}` : ''}`.trim(),
      make: safeMake,
      model: safeModel,
      trim: safeTrim || undefined,
      year: safeYear,
      price: safePrice,
      discountPrice: validDiscount,
      currency: 'USD',
      country: sellerInfo.country || 'United States',
      city: sellerInfo.city || 'Austin, TX',
      mileage: !Number.isNaN(rawMileage) && rawMileage > 0 ? rawMileage : 0,
      mileageUnit: 'mi',
      bodyType,
      transmission: 'Automatic',
      fuelType: bodyType === 'Electric' ? 'Electric' : 'Petrol',
      drivetrain: 'AWD',
      exteriorColor: colorRaw || 'Unspecified',
      runningCondition: runningRaw || 'Pending Seller Verification',
      condition: 'Used',
      sellerType: sellerInfo.sellerType,
      sellerName: sellerInfo.sellerName,
      sellerContact: sellerInfo.sellerContact,
      sellerLogo: sellerInfo.sellerLogo,
      description:
        get(idxDesc) ||
        `${safeYear} ${safeMake} ${safeModel}${safeTrim ? ` ${safeTrim}` : ''} imported via dealer feed (${runningRaw || 'condition pending review'}).`,
      highlights: [
        `Stock #: ${stockRaw || `AUTO-${i}`}`,
        `Running Condition: ${runningRaw || 'Pending Review'}`,
        ...(validDiscount && safePrice > 0
          ? [`Discounted Offer: Save ${Math.round(((safePrice - validDiscount) / safePrice) * 100)}%`]
          : []),
      ],
      images,
      video360Url,
      video360Label: 'Seller 360° Walkaround Video',
      featured: false,
      feedErrors: rowErrors.length > 0 ? rowErrors : undefined,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    importedListings.push(listing);

    if (rowErrors.length > 0) {
      errorRows.push({
        rowNumber: i + 1,
        stockNumber: stockRaw || '(missing)',
        year: yearRaw || '(missing)',
        make: makeRaw || '(missing)',
        model: modelRaw || '(missing)',
        trim: trimRaw || '(missing)',
        color: colorRaw || '(missing)',
        runningCondition: runningRaw || '(missing)',
        price: priceRaw || '(missing)',
        discountPrice: discountRaw || '—',
        missingFields,
        modelUnknown,
        errorSummary: rowErrors.join(' | '),
        listingId,
        listedOnline: true,
      });
    }
  }

  let notification: NotificationLog | null = null;
  if (errorRows.length > 0) {
    const csvReportContent = buildErrorSpreadsheetCsv(errorRows);
    notification = {
      id: `notif-${Date.now()}`,
      sellerEmail: sellerInfo.sellerEmail,
      adminEmail,
      source,
      totalImported: importedListings.length,
      errorCount: errorRows.length,
      errorRows,
      csvReportContent,
      deliveryStatus: `Error spreadsheet generated and dispatched to Seller (${sellerInfo.sellerEmail}) and Admin (${adminEmail}).`,
      createdAt: new Date().toISOString(),
    };
  }

  return { importedListings, errorRows, notification, discoveredTypes };
}

function mergeDiscoveredVehicleTypes(db: MarketplaceDb, types: string[]): void {
  for (const t of types) {
    const clean = t.trim();
    if (clean && !db.vehicleTypes.some((existing) => existing.toLowerCase() === clean.toLowerCase())) {
      db.vehicleTypes.push(clean);
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '20mb' }));

  // Search Engine Robots Policy (/robots.txt) — Googlebot & major SEO bots allowed; scrapers/AI harvesters & * blocked when enabled
  app.get('/robots.txt', (req: Request, res: Response) => {
    const db = readDb();
    const origin = resolvePublicAppOrigin(req);
    res.type('text/plain; charset=utf-8');

    if (!db.securityConfig.seoOnlyCrawlers) {
      res.send(
        ['User-agent: *', 'Allow: /', 'Disallow: /api/', `Sitemap: ${origin}/sitemap.xml`, ''].join('\n')
      );
      return;
    }

    const lines: string[] = [
      '# AutoGrid SEO Crawler Policy — Googlebot & Recognized Search Crawlers Only',
      'User-agent: Googlebot',
      'Allow: /',
      'Disallow: /api/',
      'Disallow: /admin',
      '',
      'User-agent: Googlebot-Image',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: Googlebot-Video',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: GoogleOther',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: Bingbot',
      'Allow: /',
      'Disallow: /api/',
      'Disallow: /admin',
      '',
      'User-agent: DuckDuckBot',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: Slurp',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: Applebot',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: YandexBot',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: Baiduspider',
      'Allow: /',
      'Disallow: /api/',
      '',
      'User-agent: Twitterbot',
      'Allow: /',
      '',
      'User-agent: facebookexternalhit',
      'Allow: /',
      '',
      'User-agent: LinkedInBot',
      'Allow: /',
      '',
      '# Disallow AI Dataset Scrapers & Unverified Bots',
      'User-agent: GPTBot',
      'Disallow: /',
      '',
      'User-agent: CCBot',
      'Disallow: /',
      '',
      'User-agent: Bytespider',
      'Disallow: /',
      '',
      'User-agent: ClaudeBot',
      'Disallow: /',
      '',
      'User-agent: anthropic-ai',
      'Disallow: /',
      '',
      'User-agent: Amazonbot',
      'Disallow: /',
      '',
      'User-agent: *',
      'Disallow: /',
      '',
      `Sitemap: ${origin}/sitemap.xml`,
      '',
    ];
    res.send(lines.join('\n'));
  });

  const getVisibleVehicles = (db: ReturnType<typeof readDb>) =>
    db.securityConfig.showDemoVehicles !== false
      ? db.vehicles
      : db.vehicles.filter((v) => !v.isDemo);

  // Dynamic XML Sitemap for Googlebot & SEO Crawlers
  app.get('/sitemap.xml', (req: Request, res: Response) => {
    const db = readDb();
    const origin = resolvePublicAppOrigin(req);
    const today = new Date().toISOString().slice(0, 10);
    const visibleVehicles = getVisibleVehicles(db);
    const urls: Array<{ loc: string; lastmod: string; changefreq: string; priority: string }> = [
      { loc: `${origin}/`, lastmod: today, changefreq: 'hourly', priority: '1.0' },
      ...db.blogPosts
        .filter((p) => p.published)
        .slice(0, 30)
        .map((p) => ({
          loc: `${origin}/?blog=${encodeURIComponent(p.slug)}`,
          lastmod: p.updatedAt || p.createdAt || today,
          changefreq: 'weekly',
          priority: '0.7',
        })),
      ...visibleVehicles.slice(0, 80).map((v) => ({
        loc: `${origin}/?vehicle=${encodeURIComponent(v.id)}`,
        lastmod: (v.createdAt || today).slice(0, 10),
        changefreq: 'daily',
        priority: '0.8',
      })),
    ];

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map(
        (u) =>
          `  <url><loc>${escapeHtml(u.loc)}</loc><lastmod>${escapeHtml(u.lastmod)}</lastmod><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`
      ),
      '</urlset>',
    ].join('\n');

    res.type('application/xml; charset=utf-8').send(xml);
  });

  // Anti-Bot Scraper Firewall & Sliding-Window IP Rate Limiter
  app.use((req: Request, res: Response, next: NextFunction) => {
    const ua = String(req.headers['user-agent'] || '');
    const db = readDb();

    if (db.securityConfig.seoOnlyCrawlers && isBlockedScraperAgent(ua)) {
      db.botAuditStats.blockedScraperRequests += 1;
      db.botAuditStats.lastBlockedAgent = ua.slice(0, 140) || 'Unknown Bot';
      db.botAuditStats.lastBlockedAt = new Date().toISOString();
      writeDb(db);
      res.status(403).json({
        error: 'Access denied. Automated scraping and non-SEO bots are blocked.',
      });
      return;
    }

    if (req.path.startsWith('/api/')) {
      const ip = getClientIp(req);
      const isSensitivePost =
        req.method === 'POST' &&
        [
          '/api/auth/signup',
          '/api/auth/forgot-password',
          '/api/leads',
          '/api/assistant/chat',
          '/api/security/verify-human',
          '/api/payments/create-checkout',
        ].includes(req.path);

      const allowedGeneral = checkIpRateLimit(`gen:${ip}`, 150, 60_000);
      const allowedSensitive = !isSensitivePost || checkIpRateLimit(`sens:${ip}`, 25, 60_000);

      if (!allowedGeneral || !allowedSensitive) {
        db.botAuditStats.blockedRateLimitRequests += 1;
        db.botAuditStats.lastBlockedAgent = ua.slice(0, 140) || 'Rate-limited IP';
        db.botAuditStats.lastBlockedAt = new Date().toISOString();
        writeDb(db);
        res.status(429).json({
          error: 'Too many requests detected. Please wait a moment and try again.',
        });
        return;
      }
    }

    next();
  });

  // Public Anti-Bot & Feature Policy Status
  app.get('/api/security/status', (_req: Request, res: Response) => {
    const db = readDb();
    res.json({
      seoOnlyCrawlers: db.securityConfig.seoOnlyCrawlers,
      strictSiteGate: db.securityConfig.strictSiteGate,
      formAntiBotEnabled: db.securityConfig.formAntiBotEnabled,
      aiConciergeEnabled: db.securityConfig.aiConciergeEnabled,
      videoProxyEnabled: db.securityConfig.videoProxyEnabled,
      csvAutofeedEnabled: db.securityConfig.csvAutofeedEnabled,
      showDemoVehicles: db.securityConfig.showDemoVehicles !== false,
    });
  });

  // Public Anti-Bot Challenge Issuer
  app.get('/api/security/bot-challenge', (_req: Request, res: Response) => {
    res.json(issueBotChallengePayload());
  });

  // Public Anti-Bot Human Pass Exchange (used by AI chat session & optional Strict Site Gate)
  app.post('/api/security/verify-human', (req: Request, res: Response) => {
    const { botProof } = req.body as { botProof?: BotProofInput };
    const check = verifyBotProofPayload(botProof);
    const db = readDb();
    if (!check.ok) {
      db.botAuditStats.failedBotChallenges += 1;
      writeDb(db);
      res.status(400).json({ error: check.reason });
      return;
    }
    db.botAuditStats.verifiedHumanSubmissions += 1;
    writeDb(db);
    res.json({
      verified: true,
      humanPassToken: issueHumanPassToken(getClientIp(req)),
    });
  });

  // Public theme endpoint
  app.get('/api/theme', (_req: Request, res: Response) => {
    const db = readDb();
    res.json({ theme: db.themeConfig });
  });

  // Public fee config endpoint
  app.get('/api/fees', (_req: Request, res: Response) => {
    const db = readDb();
    res.json({ fees: db.feeConfig });
  });

  // Public membership tiers & dynamic feature toggles endpoint
  app.get('/api/tiers', (_req: Request, res: Response) => {
    const db = readDb();
    res.json({ tiers: db.tiers });
  });

  // Track vehicle view count for member & admin analytics
  app.post('/api/vehicles/:id/view', (req: Request, res: Response) => {
    const { id } = req.params;
    const db = readDb();
    const vehicle = db.vehicles.find((v) => v.id === id);
    if (!vehicle) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }
    vehicle.viewCount = (vehicle.viewCount || 0) + 1;
    writeDb(db);
    res.json({ ok: true, viewCount: vehicle.viewCount });
  });

  // Public PayPal gateway config (sanitized public routing targets only)
  app.get('/api/payments/config', (_req: Request, res: Response) => {
    const db = readDb();
    res.json({
      config: {
        ...db.paymentConfig,
        apiCredentialsConfigured: isPayPalApiConfigured(),
      },
    });
  });

  // Shared PayPal checkout & recurring monthly subscription session creator
  const handleCreatePayPalSession = async (req: Request, res: Response) => {
    const session = extractBearer(req);
    const body = req.body as {
      purpose?: PaymentPurpose;
      payerName?: string;
      payerEmail?: string;
      vehicleId?: string;
    };

    const allowedPurposes: PaymentPurpose[] = [
      'tier_small',
      'tier_medium',
      'tier_large',
      'featured_boost',
    ];
    if (!body.purpose || !allowedPurposes.includes(body.purpose)) {
      res.status(400).json({ error: 'Valid PayPal payment purpose is required.' });
      return;
    }

    const db = readDb();
    let amountUsd = 0;
    let purposeLabel = '';
    let tierId: MembershipTierId | undefined;
    let billingCycle: 'monthly' | 'one-time' = 'monthly';
    let vehicleTitle: string | undefined;
    let vehicleId: string | undefined;
    let memberId: string | undefined = session?.role === 'member' ? session.sub : undefined;

    if (body.purpose === 'featured_boost') {
      if (!session) {
        res.status(401).json({ error: 'Sign in as a member or admin to boost a listing.' });
        return;
      }
      if (!body.vehicleId) {
        res.status(400).json({ error: 'vehicleId is required to boost a listing.' });
        return;
      }
      const vehicle = db.vehicles.find((v) => v.id === body.vehicleId);
      if (!vehicle) {
        res.status(404).json({ error: 'Vehicle listing not found.' });
        return;
      }
      if (session.role === 'member' && vehicle.ownerId !== session.sub) {
        res.status(403).json({ error: 'You can only boost your own vehicle listings.' });
        return;
      }
      amountUsd = Math.max(1, db.feeConfig.featuredBoostUsd);
      billingCycle = 'one-time';
      vehicleId = vehicle.id;
      vehicleTitle = vehicle.title;
      purposeLabel = `Featured Boost · ${vehicle.title}`;
    } else {
      tierId = body.purpose.replace('tier_', '') as MembershipTierId;
      const tier = db.tiers.find((t) => t.id === tierId);
      if (!tier) {
        res.status(404).json({ error: 'Membership tier not found.' });
        return;
      }
      amountUsd = Math.max(1, tier.monthlyPriceUsd);
      billingCycle = 'monthly';
      purposeLabel = `${tier.name} Monthly Membership`;
    }

    const cleanName = (body.payerName || (session?.role === 'member' ? session.username : '') || '')
      .trim()
      .slice(0, 100);
    const cleanEmail = (body.payerEmail || session?.email || '').trim().slice(0, 120);
    if (!cleanName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Valid payer name and email address are required.' });
      return;
    }

    const refSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const referenceCode = `PP-${refSuffix}`;
    let finalCheckoutUrl =
      billingCycle === 'monthly'
        ? buildPayPalRecurringUrl(db.paymentConfig, amountUsd, purposeLabel, referenceCode)
        : buildPayPalCheckoutUrl(db.paymentConfig, amountUsd, purposeLabel, referenceCode);
    let paypalOrderId: string | undefined;
    let paypalSubscriptionId: string | undefined;

    const mode = db.paymentConfig.paypalMode || 'sandbox';
    const ppToken = await getPayPalAccessToken(mode);
    const origin = resolvePublicAppOrigin(req);

    if (ppToken) {
      if (billingCycle === 'monthly' && tierId) {
        const tier = db.tiers.find((t) => t.id === tierId);
        const planId = tier?.paypalPlanId || (tier ? await ensurePayPalProductAndPlan(db, tier) : null);
        if (planId) {
          try {
            const subRes = await fetch(`${getPayPalBaseUrl(mode)}/v1/billing/subscriptions`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${ppToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                plan_id: planId,
                custom_id: referenceCode,
                subscriber: {
                  name: { given_name: cleanName.slice(0, 50) },
                  email_address: cleanEmail,
                },
                application_context: {
                  return_url: `${origin}/?ppReturn=${encodeURIComponent(referenceCode)}`,
                  cancel_url: `${origin}/?ppCancel=${encodeURIComponent(referenceCode)}`,
                  user_action: 'SUBSCRIBE_NOW',
                },
              }),
              signal: AbortSignal.timeout(8000),
            });
            if (subRes.ok) {
              const subJson = (await subRes.json()) as {
                id?: string;
                links?: { rel: string; href: string }[];
              };
              const approve = subJson.links?.find((l) => l.rel === 'approve')?.href;
              if (subJson.id) paypalSubscriptionId = subJson.id;
              if (approve && sanitizeHttpUrl(approve)) finalCheckoutUrl = approve;
            }
          } catch {
            // graceful fallback to hosted PayPal recurring URL
          }
        }
      } else {
        try {
          const orderRes = await fetch(`${getPayPalBaseUrl(mode)}/v2/checkout/orders`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${ppToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              intent: 'CAPTURE',
              purchase_units: [
                {
                  reference_id: referenceCode,
                  description: purposeLabel.slice(0, 127),
                  amount: { currency_code: 'USD', value: amountUsd.toFixed(2) },
                },
              ],
              application_context: {
                return_url: `${origin}/?ppReturn=${encodeURIComponent(referenceCode)}`,
                cancel_url: `${origin}/?ppCancel=${encodeURIComponent(referenceCode)}`,
              },
            }),
            signal: AbortSignal.timeout(8000),
          });
          if (orderRes.ok) {
            const orderJson = (await orderRes.json()) as {
              id?: string;
              links?: { rel: string; href: string }[];
            };
            const approveLink = orderJson.links?.find((l) => l.rel === 'approve')?.href;
            if (orderJson.id) paypalOrderId = orderJson.id;
            if (approveLink && sanitizeHttpUrl(approveLink)) finalCheckoutUrl = approveLink;
          }
        } catch {
          // graceful fallback to hosted PayPal checkout URL
        }
      }
    }

    const nowIso = new Date().toISOString();
    const tx: PaymentTransaction = {
      id: `pay-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      referenceCode,
      purpose: body.purpose,
      purposeLabel,
      tierId,
      billingCycle,
      amountUsd,
      payerName: cleanName,
      payerEmail: cleanEmail,
      memberId,
      vehicleId,
      vehicleTitle,
      gatewayUsed: 'paypal',
      paypalOrderId,
      paypalSubscriptionId,
      checkoutUrl: finalCheckoutUrl,
      status: 'Pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.payments.unshift(tx);
    writeDb(db);

    res.status(201).json({
      payment: tx,
      config: { ...db.paymentConfig, apiCredentialsConfigured: isPayPalApiConfigured() },
    });
  };

  app.post('/api/payments/create-subscription', handleCreatePayPalSession);
  app.post('/api/payments/create-checkout', handleCreatePayPalSession);

  // Verify/Capture PayPal Subscription or Order and activate membership or boost
  app.post('/api/payments/capture-or-verify', async (req: Request, res: Response) => {
    const {
      paymentId,
      referenceCode,
      paypalOrderId,
      paypalSubscriptionId,
      externalTxNote,
    } = req.body as {
      paymentId?: string;
      referenceCode?: string;
      paypalOrderId?: string;
      paypalSubscriptionId?: string;
      externalTxNote?: string;
    };

    const db = readDb();
    const tx = db.payments.find(
      (p) => (paymentId && p.id === paymentId) || (referenceCode && p.referenceCode === referenceCode)
    );
    if (!tx) {
      res.status(404).json({ error: 'PayPal payment record not found.' });
      return;
    }
    if (referenceCode && referenceCode.trim() !== tx.referenceCode) {
      res.status(403).json({ error: 'Invalid payment reference code.' });
      return;
    }

    const mode = db.paymentConfig.paypalMode || 'sandbox';
    const ppToken = await getPayPalAccessToken(mode);
    let verifiedPaid = false;

    if (ppToken && (paypalSubscriptionId || tx.paypalSubscriptionId)) {
      const subId = paypalSubscriptionId || tx.paypalSubscriptionId!;
      try {
        const subRes = await fetch(
          `${getPayPalBaseUrl(mode)}/v1/billing/subscriptions/${encodeURIComponent(subId)}`,
          {
            headers: { Authorization: `Bearer ${ppToken}` },
            signal: AbortSignal.timeout(8000),
          }
        );
        if (subRes.ok) {
          const subJson = (await subRes.json()) as { status?: string };
          if (subJson.status === 'ACTIVE' || subJson.status === 'APPROVED') {
            verifiedPaid = true;
            tx.paypalSubscriptionId = subId;
          }
        }
      } catch {
        // leave awaiting admin/webhook verification
      }
    } else if (ppToken && (paypalOrderId || tx.paypalOrderId)) {
      const orderId = paypalOrderId || tx.paypalOrderId!;
      try {
        const capRes = await fetch(
          `${getPayPalBaseUrl(mode)}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${ppToken}`,
              'Content-Type': 'application/json',
            },
            signal: AbortSignal.timeout(8000),
          }
        );
        if (capRes.ok) {
          const capJson = (await capRes.json()) as { status?: string };
          if (capJson.status === 'COMPLETED') {
            verifiedPaid = true;
            tx.paypalOrderId = orderId;
          }
        }
      } catch {
        // leave awaiting verification
      }
    }

    if (externalTxNote) {
      tx.externalTxNote = externalTxNote.trim().slice(0, 240);
    }
    tx.status = verifiedPaid ? 'Paid' : 'Awaiting Confirmation';
    tx.updatedAt = new Date().toISOString();

    let updatedMember: MemberRecord | undefined;
    if (verifiedPaid) {
      if (tx.memberId && tx.tierId) {
        const mem = db.members.find((m) => m.id === tx.memberId);
        const tier = db.tiers.find((t) => t.id === tx.tierId);
        if (mem && tier) {
          mem.tier = tier.id;
          mem.tierName = tier.name;
          mem.priceUsd = tier.monthlyPriceUsd;
          mem.maxListings = tier.maxListings;
          mem.status = 'active';
          mem.nextBillingAt = new Date(Date.now() + 30 * 86_400_000).toISOString();
          if (tx.paypalSubscriptionId) mem.paypalSubscriptionId = tx.paypalSubscriptionId;
          updatedMember = mem;
          pushMemberNotification(
            db,
            mem.id,
            'billing',
            `${tier.name} Subscription Active`,
            `Your PayPal monthly subscription ($${tier.monthlyPriceUsd}/mo) has been verified and activated.`
          );
          if (mem.preferences?.emailBillingReceipts !== false) {
            await triggerAutomatedWorkflow(db, 'monthly_receipt', mem.email, {
              payerName: tx.payerName,
              amountUsd: tx.amountUsd,
              purposeLabel: tx.purposeLabel,
              referenceCode: tx.referenceCode,
              tierName: tier.name,
            });
          }
        }
      } else if (tx.purpose === 'featured_boost' && tx.vehicleId) {
        const veh = db.vehicles.find((v) => v.id === tx.vehicleId);
        if (veh) veh.featured = true;
      }
    }

    writeDb(db);
    res.json({
      payment: tx,
      activated: verifiedPaid,
      member: updatedMember ? sanitizeMember(updatedMember) : undefined,
    });
  });

  // Buyer/member submits external PayPal transfer receipt note for Admin confirmation
  app.post('/api/payments/:id/confirm-reference', (req: Request, res: Response) => {
    const { id } = req.params;
    const { referenceCode, externalTxNote } = req.body as {
      referenceCode?: string;
      externalTxNote?: string;
    };
    const db = readDb();
    const tx = db.payments.find((p) => p.id === id);
    if (!tx) {
      res.status(404).json({ error: 'Payment record not found.' });
      return;
    }
    if (!referenceCode || referenceCode.trim() !== tx.referenceCode) {
      res.status(403).json({ error: 'Invalid payment reference code.' });
      return;
    }
    tx.externalTxNote = (externalTxNote || 'Member completed PayPal checkout confirmation')
      .trim()
      .slice(0, 240);
    if (tx.status === 'Pending') {
      tx.status = 'Awaiting Confirmation';
    }
    tx.updatedAt = new Date().toISOString();
    writeDb(db);
    res.json({ payment: tx });
  });

  // PayPal Recurring Billing Webhook Receiver (verifies signature via PayPal REST API)
  app.post('/api/payments/paypal-webhook', async (req: Request, res: Response) => {
    const webhookId = (process.env.PAYPAL_WEBHOOK_ID || '').trim();
    if (!webhookId) {
      res.status(503).json({ error: 'PAYPAL_WEBHOOK_ID is not configured on the server.' });
      return;
    }
    const db = readDb();
    const mode = db.paymentConfig.paypalMode || 'live';
    const ppToken = await getPayPalAccessToken(mode);
    if (!ppToken) {
      res.status(503).json({ error: 'PayPal API credentials are required to verify webhook signatures.' });
      return;
    }

    const eventBody = req.body as {
      event_type?: string;
      resource?: { id?: string; billing_agreement_id?: string; custom_id?: string };
    };

    try {
      const verifyRes = await fetch(`${getPayPalBaseUrl(mode)}/v1/notifications/verify-webhook-signature`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ppToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          transmission_id: req.headers['paypal-transmission-id'] || '',
          transmission_time: req.headers['paypal-transmission-time'] || '',
          cert_url: req.headers['paypal-cert-url'] || '',
          auth_algo: req.headers['paypal-auth-algo'] || '',
          transmission_sig: req.headers['paypal-transmission-sig'] || '',
          webhook_id: webhookId,
          webhook_event: eventBody,
        }),
        signal: AbortSignal.timeout(8000),
      });
      const verifyJson = (await verifyRes.json()) as { verification_status?: string };
      if (!verifyRes.ok || verifyJson.verification_status !== 'SUCCESS') {
        res.status(401).json({ error: 'Invalid PayPal webhook signature.' });
        return;
      }
    } catch {
      res.status(502).json({ error: 'Unable to verify webhook with PayPal.' });
      return;
    }

    const eventType = eventBody.event_type || '';
    const subId = eventBody.resource?.billing_agreement_id || eventBody.resource?.id || '';
    const member = subId ? db.members.find((m) => m.paypalSubscriptionId === subId) : undefined;

    if (member) {
      if (eventType === 'BILLING.SUBSCRIPTION.ACTIVATED' || eventType === 'PAYMENT.SALE.COMPLETED') {
        member.status = 'active';
        member.nextBillingAt = new Date(Date.now() + 30 * 86_400_000).toISOString();
        pushMemberNotification(
          db,
          member.id,
          'billing',
          `Monthly Billing Confirmed (${member.tierName})`,
          `Your recurring PayPal billing cycle succeeded and ${member.tierName} remains active.`
        );
      } else if (eventType === 'BILLING.SUBSCRIPTION.PAYMENT.FAILED') {
        member.status = 'past_due';
        pushMemberNotification(
          db,
          member.id,
          'billing',
          'PayPal Renewal Payment Issue',
          'A recurring PayPal billing charge could not be completed. Please review your PayPal billing method.'
        );
      } else if (eventType === 'BILLING.SUBSCRIPTION.CANCELLED') {
        member.status = 'cancelled';
        member.nextBillingAt = null;
        pushMemberNotification(
          db,
          member.id,
          'subscription',
          'PayPal Subscription Cancelled',
          'Your PayPal recurring billing agreement was cancelled.'
        );
      }
      writeDb(db);
    }

    res.json({ received: true });
  });

  // Public vehicle types dropdown catalog
  app.get('/api/vehicle-types', (_req: Request, res: Response) => {
    const db = readDb();
    res.json({ vehicleTypes: db.vehicleTypes });
  });

  // Public vehicles catalog (enriched with member logo if owner updated logo, respecting Admin demo visibility toggle)
  app.get('/api/vehicles', (_req: Request, res: Response) => {
    const db = readDb();
    const memberLogoMap = new Map<string, string>();
    for (const m of db.members) {
      if (m.logoUrl) memberLogoMap.set(m.id, m.logoUrl);
    }
    const visibleVehicles = getVisibleVehicles(db);
    const enriched = visibleVehicles.map((v) => ({
      ...v,
      sellerLogo: v.ownerId && memberLogoMap.get(v.ownerId) ? memberLogoMap.get(v.ownerId) : v.sellerLogo,
    }));
    res.json({
      vehicles: enriched,
      demoVehiclesCount: db.vehicles.filter((v) => v.isDemo).length,
      realVehiclesCount: db.vehicles.filter((v) => !v.isDemo).length,
    });
  });

  // Public published car blog posts
  app.get('/api/blog', (_req: Request, res: Response) => {
    const db = readDb();
    res.json({
      posts: db.blogPosts.filter((p) => p.published),
    });
  });

  // Sample dealer CSV endpoint for instant testing of Auto-Fetch, Types & Error Spreadsheet
  app.get('/api/sample-dealer-feed.csv', (_req: Request, res: Response) => {
    const sample = [
      'Stock Number,Year,Make,Model,Trim,Color,Running Condition,Price,Discount Price,Description,Mileage,Type',
      'SCOT-911S,2024,Porsche,911,Carrera S,Chalk Gray,Runs & Drives · Mint,159000,141500,Clean Carfax 992 Carrera S with Sport Exhaust and ceramic coating.,4100,Coupe',
      'SCOT-LC300,2024,Toyota,Land Cruiser,ZX V6 Twin-Turbo,Pearl White,Runs & Drives · Like New,108000,97200,Full-option ZX trim with low mileage and complete inspection.,6200,Truck SUV',
      'SCOT-F150R,2024,Ford,F-150,Raptor R 4x4,Avalanche Gray,Runs & Drives · Off-Road Ready,112000,104500,Supercharged 4x4 Pick-up truck with Fox Live Valve shocks.,3400,Pick-up',
      'SCOT-CAMP1,2023,Ford,Sprinter Overland,4WD Adventure Camper,Sandstone,Runs & Drives · Solar Equipped,134000,122000,Custom 4x4 expedition Camper with lithium power bank and rooftop tent.,9800,Camper',
      'SCOT-UNK01,2023,ZetaMotors,HyperionX,,Matte Black,,89000,79900,Demo row demonstrating unknown model and missing Trim and Running Condition.,1200,Sports',
      ',2022,Honda,,Touring,,Runs & Drives,,28500,Demo row demonstrating missing Stock Number Model Color and Price.,18500,Sedan',
    ].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="sample-dealer-feed.csv"');
    res.send(sample);
  });

  // Check current session
  app.get('/api/auth/me', requireAuth, (req: Request, res: Response) => {
    const session = (req as Request & { session: SessionPayload }).session;
    if (session.role === 'admin') {
      res.json({
        role: 'admin',
        username: session.username,
        email: session.email,
      });
      return;
    }

    const db = readDb();
    const member = db.members.find((m) => m.id === session.sub);
    if (!member) {
      res.status(401).json({ error: 'Member session is no longer valid.' });
      return;
    }
    res.json({
      role: 'member',
      member: sanitizeMember(member),
    });
  });

  // Device trial eligibility check
  app.post('/api/auth/trial-eligibility', (req: Request, res: Response) => {
    const { deviceFingerprint, deviceToken } = req.body as {
      deviceFingerprint?: string;
      deviceToken?: string;
    };
    if (!deviceFingerprint || typeof deviceFingerprint !== 'string') {
      res.status(400).json({ error: 'Device fingerprint is required.' });
      return;
    }

    const fpHash = hmacHash(`fp:${deviceFingerprint.trim()}`);
    const tokenHash =
      deviceToken && typeof deviceToken === 'string'
        ? hmacHash(`tok:${deviceToken.trim()}`)
        : '';

    const db = readDb();
    const existing = db.trialDevices.find(
      (d) =>
        d.deviceFingerprintHash === fpHash ||
        (tokenHash !== '' && d.deviceTokenHash === tokenHash)
    );

    res.json({
      eligibleForTrial: !existing,
      reason: existing
        ? 'This computer or device has already claimed its one-time 15-day free trial.'
        : `Eligible for a ${db.feeConfig.trialDays}-day free trial.`,
    });
  });

  // Member Sign Up
  app.post('/api/auth/signup', async (req: Request, res: Response) => {
    const {
      username,
      email,
      password,
      fullName,
      accountType,
      companyName,
      country,
      city,
      tierId,
      useTrial,
      deviceFingerprint,
      deviceToken,
      deviceSummary,
      botProof,
    } = req.body as {
      username?: string;
      email?: string;
      password?: string;
      fullName?: string;
      accountType?: 'Private Seller' | 'Dealership';
      companyName?: string;
      country?: string;
      city?: string;
      tierId?: MembershipTierId;
      useTrial?: boolean;
      deviceFingerprint?: string;
      deviceToken?: string;
      deviceSummary?: string;
      botProof?: BotProofInput;
    };

    const db = readDb();
    if (db.securityConfig.formAntiBotEnabled) {
      const botCheck = verifyBotProofPayload(botProof);
      if (!botCheck.ok) {
        db.botAuditStats.failedBotChallenges += 1;
        writeDb(db);
        res.status(400).json({ error: botCheck.reason });
        return;
      }
      db.botAuditStats.verifiedHumanSubmissions += 1;
    }

    const normalizedEmail = (email || '').trim().toLowerCase();
    const cleanUsername = (username || normalizedEmail.split('@')[0] || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (cleanUsername.length < 3) {
      res.status(400).json({ error: 'Username must be at least 3 characters.' });
      return;
    }
    if (!password || password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }
    if (!fullName || !fullName.trim()) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }

    const chosenTierId: MembershipTierId =
      tierId === 'small' || tierId === 'medium' || tierId === 'large' ? tierId : 'medium';
    const chosenTier = db.tiers.find((t) => t.id === chosenTierId) || db.tiers[1] || db.tiers[0];

    if (!deviceFingerprint || typeof deviceFingerprint !== 'string' || deviceFingerprint.length < 12) {
      res.status(400).json({ error: 'Device verification signature is required.' });
      return;
    }
    if (
      db.members.some(
        (m) =>
          m.email === normalizedEmail ||
          m.username.toLowerCase() === cleanUsername.toLowerCase()
      )
    ) {
      res.status(409).json({
        error: 'An account with this email or username already exists. Please log in.',
      });
      return;
    }

    const fpHash = hmacHash(`fp:${deviceFingerprint.trim()}`);
    const tokHash =
      deviceToken && typeof deviceToken === 'string'
        ? hmacHash(`tok:${deviceToken.trim()}`)
        : fpHash;
    const ipHash = hmacHash(`ip:${getClientIp(req)}`);

    const wantsTrial = useTrial !== false;
    const priorDevice = db.trialDevices.find(
      (d) => d.deviceFingerprintHash === fpHash || d.deviceTokenHash === tokHash
    );

    if (wantsTrial && priorDevice) {
      priorDevice.blockedAttempts += 1;
      priorDevice.lastBlockedEmail = normalizedEmail;
      priorDevice.lastBlockedAt = new Date().toISOString();
      writeDb(db);

      res.status(409).json({
        code: 'TRIAL_ALREADY_USED_ON_DEVICE',
        error:
          'This computer or gadget has already used its one-time free trial under another account. Uncheck the trial option to subscribe directly with PayPal, or log in to your existing account.',
      });
      return;
    }

    const now = new Date();
    const trialEnds = new Date(
      now.getTime() + db.feeConfig.trialDays * 24 * 60 * 60 * 1000
    );
    const { salt, hash } = hashPassword(password);
    const memberId = `mem-${crypto.randomUUID().slice(0, 8)}`;

    const newMember: MemberRecord = {
      id: memberId,
      username: cleanUsername.slice(0, 40),
      email: normalizedEmail,
      fullName: fullName.trim().slice(0, 100),
      phone: '',
      bio: '',
      accountType: accountType === 'Dealership' ? 'Dealership' : 'Private Seller',
      companyName: (companyName || '').trim().slice(0, 120),
      country: (country || 'United States').trim().slice(0, 80),
      city: (city || '').trim().slice(0, 80),
      logoUrl: '',
      feedUrl: '',
      autoSyncEnabled: false,
      lastFeedSyncAt: null,
      tier: chosenTier.id,
      tierName: chosenTier.name,
      plan: 'monthly',
      priceUsd: chosenTier.monthlyPriceUsd,
      maxListings: chosenTier.maxListings,
      status: wantsTrial ? 'trialing' : 'active',
      trialStartedAt: wantsTrial ? now.toISOString() : null,
      trialEndsAt: wantsTrial ? trialEnds.toISOString() : null,
      nextBillingAt: wantsTrial ? trialEnds.toISOString() : new Date(now.getTime() + 30 * 86_400_000).toISOString(),
      paypalSubscriptionId: null,
      preferences: { ...DEFAULT_MEMBER_PREFERENCES },
      deviceFingerprintHash: fpHash,
      deviceTokenHash: tokHash,
      ipHash,
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: now.toISOString(),
    };

    db.members.push(newMember);

    if (wantsTrial) {
      db.trialDevices.push({
        deviceFingerprintHash: fpHash,
        deviceTokenHash: tokHash,
        ipHash,
        firstMemberId: memberId,
        firstMemberEmail: normalizedEmail,
        deviceSummary: (deviceSummary || 'Browser Device').slice(0, 140),
        claimedAt: now.toISOString(),
        blockedAttempts: 0,
      });
    }

    pushMemberNotification(
      db,
      memberId,
      wantsTrial ? 'trial' : 'subscription',
      `Welcome to ${chosenTier.name}`,
      wantsTrial
        ? `Your ${db.feeConfig.trialDays}-day free trial is live. You can publish up to ${chosenTier.maxListings ?? 'unlimited'} vehicles.`
        : `Your ${chosenTier.name} account ($${chosenTier.monthlyPriceUsd}/mo) is created. Complete PayPal recurring setup to keep billing automated.`
    );

    await triggerAutomatedWorkflow(db, 'welcome_trial', newMember.email, {
      fullName: newMember.fullName,
      username: newMember.username,
      tierName: chosenTier.name,
      priceUsd: chosenTier.monthlyPriceUsd,
    });

    writeDb(db);

    const token = signSessionToken({
      sub: newMember.id,
      role: 'member',
      username: newMember.username,
      email: newMember.email,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    });

    res.status(201).json({
      token,
      role: 'member',
      member: sanitizeMember(newMember),
    });
  });

  // Member Login (supports Username OR Email)
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { identifier, email, password } = req.body as {
      identifier?: string;
      email?: string;
      password?: string;
    };
    const rawId = (identifier || email || '').trim().toLowerCase();
    if (!rawId || !password) {
      res.status(400).json({ error: 'Username or email and password are required.' });
      return;
    }

    const db = readDb();
    const member = db.members.find(
      (m) => m.email.toLowerCase() === rawId || m.username.toLowerCase() === rawId
    );
    if (!member || !verifyPassword(password, member.passwordSalt, member.passwordHash)) {
      res.status(401).json({ error: 'Invalid username/email or password.' });
      return;
    }

    const token = signSessionToken({
      sub: member.id,
      role: 'member',
      username: member.username,
      email: member.email,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      token,
      role: 'member',
      member: sanitizeMember(member),
    });
  });

  // Member Forgot Password: Request single-use 30-min reset link sent to member email
  app.post('/api/auth/forgot-password', async (req: Request, res: Response) => {
    const { identifier, email, botProof } = req.body as {
      identifier?: string;
      email?: string;
      botProof?: BotProofInput;
    };

    const db = readDb();
    if (db.securityConfig.formAntiBotEnabled) {
      const botCheck = verifyBotProofPayload(botProof);
      if (!botCheck.ok) {
        db.botAuditStats.failedBotChallenges += 1;
        writeDb(db);
        res.status(400).json({ error: botCheck.reason });
        return;
      }
      db.botAuditStats.verifiedHumanSubmissions += 1;
      writeDb(db);
    }

    const lookup = (identifier || email || '').trim().toLowerCase();
    if (!lookup) {
      res.status(400).json({ error: 'Please enter your member email address or username.' });
      return;
    }
    const member = db.members.find(
      (m) => m.email.toLowerCase() === lookup || m.username.toLowerCase() === lookup
    );

    const hasLiveEmailProvider = Boolean((process.env.RESEND_API_KEY || '').trim());

    if (member) {
      const nowMs = Date.now();
      // Remove expired tokens and invalidate previous unused reset tokens for this member
      db.passwordResetTokens = db.passwordResetTokens.filter(
        (t) => t.memberId !== member.id && Date.parse(t.expiresAt) > nowMs
      );

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hmacHash(`reset:${rawToken}`);
      const expiresAt = new Date(nowMs + 30 * 60 * 1000).toISOString();
      const tokenId = `rst-${crypto.randomUUID().slice(0, 8)}`;

      db.passwordResetTokens.push({
        id: tokenId,
        memberId: member.id,
        tokenHash,
        expiresAt,
        usedAt: null,
        createdAt: new Date(nowMs).toISOString(),
      });

      const origin = resolvePublicAppOrigin(req);
      const resetUrl = `${origin}/?resetToken=${encodeURIComponent(rawToken)}`;
      const siteName =
        (db.themeConfig && typeof db.themeConfig.siteName === 'string'
          ? db.themeConfig.siteName
          : '') || 'AutoGrid Global';

      const dispatch = await dispatchPasswordResetEmail({
        toEmail: member.email,
        username: member.username,
        resetUrl,
        siteName,
      });

      db.passwordResetDispatches.unshift({
        id: tokenId,
        memberEmail: member.email,
        memberUsername: member.username,
        deliveryChannel: dispatch.channel,
        deliveryStatus: dispatch.statusText,
        expiresAt,
        usedAt: null,
        previewResetUrl: dispatch.channel === 'admin-preview-outbox' ? resetUrl : undefined,
        createdAt: new Date(nowMs).toISOString(),
      });
      db.passwordResetDispatches = db.passwordResetDispatches.slice(0, 30);

      writeDb(db);
    }

    // Constant generic response prevents account enumeration and never leaks reset tokens publicly
    res.json({
      ok: true,
      deliveryMode: hasLiveEmailProvider ? 'email' : 'preview-outbox',
      message: hasLiveEmailProvider
        ? 'If an account matches that email or username, a password reset link (valid for 30 minutes) has been emailed.'
        : 'If an account matches that email or username, a 30-minute password reset link has been generated and logged to your outbound email queue.',
    });
  });

  // Verify Password Reset Token validity
  app.get('/api/auth/reset-password/verify', (req: Request, res: Response) => {
    const rawToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    if (!rawToken || rawToken.length < 16) {
      res.status(400).json({ valid: false, error: 'Invalid or missing password reset token.' });
      return;
    }

    const tokenHash = hmacHash(`reset:${rawToken}`);
    const db = readDb();
    const record = db.passwordResetTokens.find((t) => t.tokenHash === tokenHash);
    if (!record || record.usedAt || Date.parse(record.expiresAt) <= Date.now()) {
      res.status(400).json({
        valid: false,
        error: 'This password reset link is invalid or has expired. Please request a new link.',
      });
      return;
    }

    const member = db.members.find((m) => m.id === record.memberId);
    if (!member) {
      res.status(400).json({ valid: false, error: 'Associated member account was not found.' });
      return;
    }

    res.json({
      valid: true,
      username: member.username,
      maskedEmail: maskEmail(member.email),
    });
  });

  // Complete Password Reset with valid single-use token
  app.post('/api/auth/reset-password', (req: Request, res: Response) => {
    const { token, newPassword } = req.body as {
      token?: string;
      newPassword?: string;
    };

    const rawToken = (token || '').trim();
    if (!rawToken || rawToken.length < 16) {
      res.status(400).json({ error: 'Valid password reset token is required.' });
      return;
    }
    if (!newPassword || newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters long.' });
      return;
    }

    const tokenHash = hmacHash(`reset:${rawToken}`);
    const db = readDb();
    const record = db.passwordResetTokens.find((t) => t.tokenHash === tokenHash);
    if (!record || record.usedAt || Date.parse(record.expiresAt) <= Date.now()) {
      res.status(400).json({
        error: 'This password reset link is invalid or has expired. Please request a new link.',
      });
      return;
    }

    const member = db.members.find((m) => m.id === record.memberId);
    if (!member) {
      res.status(404).json({ error: 'Member account not found.' });
      return;
    }

    const { salt, hash } = hashPassword(newPassword);
    member.passwordSalt = salt;
    member.passwordHash = hash;

    const nowIso = new Date().toISOString();
    record.usedAt = nowIso;
    const dispatchLog = db.passwordResetDispatches.find((d) => d.id === record.id);
    if (dispatchLog) {
      dispatchLog.usedAt = nowIso;
      dispatchLog.previewResetUrl = undefined;
    }

    writeDb(db);
    res.json({
      ok: true,
      username: member.username,
      message: `Password updated for @${member.username}. You can now log in with your new password.`,
    });
  });

  // MEMBER: Dashboard usage analytics & subscription summary
  app.get('/api/member/dashboard', requireAuth, (req: Request, res: Response) => {
    const session = (req as Request & { session: SessionPayload }).session;
    if (session.role !== 'member') {
      res.status(403).json({ error: 'Member account required.' });
      return;
    }
    const db = readDb();
    const member = db.members.find((m) => m.id === session.sub);
    if (!member) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    const analytics = computeMemberAnalytics(db, member);
    res.json({
      member: sanitizeMember(member),
      analytics,
      unreadNotifications: db.memberNotifications.filter(
        (n) => n.memberId === member.id && !n.read
      ).length,
    });
  });

  // MEMBER: Update profile, account info, logo & feed URL
  app.put('/api/member/profile', requireAuth, (req: Request, res: Response) => {
    const session = (req as Request & { session: SessionPayload }).session;
    if (session.role !== 'member') {
      res.status(403).json({ error: 'Member account required.' });
      return;
    }

    const {
      fullName,
      email,
      phone,
      bio,
      accountType,
      companyName,
      country,
      city,
      logoUrl,
      feedUrl,
      autoSyncEnabled,
    } = req.body as {
      fullName?: string;
      email?: string;
      phone?: string;
      bio?: string;
      accountType?: 'Private Seller' | 'Dealership';
      companyName?: string;
      country?: string;
      city?: string;
      logoUrl?: string;
      feedUrl?: string;
      autoSyncEnabled?: boolean;
    };

    const db = readDb();
    const member = db.members.find((m) => m.id === session.sub);
    if (!member) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }

    if (typeof email === 'string' && email.trim()) {
      const nextEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (db.members.some((m) => m.id !== member.id && m.email.toLowerCase() === nextEmail)) {
        res.status(409).json({ error: 'Another member account already uses that email address.' });
        return;
      }
      member.email = nextEmail;
    }

    if (typeof fullName === 'string' && fullName.trim()) {
      member.fullName = fullName.trim().slice(0, 100);
    }
    if (typeof phone === 'string') member.phone = phone.trim().slice(0, 40);
    if (typeof bio === 'string') member.bio = bio.trim().slice(0, 500);
    if (accountType === 'Dealership' || accountType === 'Private Seller') {
      member.accountType = accountType;
    }
    if (typeof companyName === 'string') member.companyName = companyName.trim().slice(0, 120);
    if (typeof country === 'string' && country.trim()) member.country = country.trim().slice(0, 80);
    if (typeof city === 'string') member.city = city.trim().slice(0, 80);
    if (typeof logoUrl === 'string') {
      const cleanLogo = logoUrl.trim();
      if (
        cleanLogo === '' ||
        cleanLogo.startsWith('data:image/') ||
        cleanLogo.startsWith('https://') ||
        cleanLogo.startsWith('http://')
      ) {
        member.logoUrl = cleanLogo.slice(0, 1_500_000);
      }
    }
    if (typeof feedUrl === 'string') member.feedUrl = feedUrl.trim().slice(0, 500);
    if (typeof autoSyncEnabled === 'boolean') member.autoSyncEnabled = autoSyncEnabled;

    // Propagate updated logo and seller name onto this member's listings
    db.vehicles.forEach((v) => {
      if (v.ownerId === member.id) {
        v.sellerLogo = member.logoUrl;
        v.sellerName = member.companyName || member.fullName || member.username;
      }
    });

    writeDb(db);
    res.json({ member: sanitizeMember(member) });
  });

  // MEMBER: Change password from Account Profile & Security
  app.put('/api/member/security/password', requireAuth, (req: Request, res: Response) => {
    const session = (req as Request & { session: SessionPayload }).session;
    if (session.role !== 'member') {
      res.status(403).json({ error: 'Member account required.' });
      return;
    }
    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
    };
    if (!currentPassword || !newPassword || newPassword.length < 8) {
      res.status(400).json({ error: 'Current password and an 8+ character new password are required.' });
      return;
    }
    const db = readDb();
    const member = db.members.find((m) => m.id === session.sub);
    if (!member) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    if (!verifyPassword(currentPassword, member.passwordSalt, member.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    const { salt, hash } = hashPassword(newPassword);
    member.passwordSalt = salt;
    member.passwordHash = hash;
    pushMemberNotification(
      db,
      member.id,
      'system',
      'Account Password Updated',
      'Your member account password was changed from Profile & Security Settings.'
    );
    writeDb(db);
    res.json({ ok: true, message: 'Password updated successfully.' });
  });

  // MEMBER: Update email, billing & push notification security preferences
  app.put('/api/member/preferences', requireAuth, (req: Request, res: Response) => {
    const session = (req as Request & { session: SessionPayload }).session;
    if (session.role !== 'member') {
      res.status(403).json({ error: 'Member account required.' });
      return;
    }
    const body = req.body as { preferences?: Partial<MemberPreferences> };
    const db = readDb();
    const member = db.members.find((m) => m.id === session.sub);
    if (!member) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    member.preferences = {
      ...DEFAULT_MEMBER_PREFERENCES,
      ...(member.preferences || {}),
      ...(body.preferences || {}),
    };
    writeDb(db);
    res.json({ member: sanitizeMember(member) });
  });

  // MEMBER: Switch subscription tier (Small / Medium / Large)
  app.post('/api/member/subscription/change-tier', requireAuth, async (req: Request, res: Response) => {
    const session = (req as Request & { session: SessionPayload }).session;
    if (session.role !== 'member') {
      res.status(403).json({ error: 'Member account required.' });
      return;
    }
    const { tierId } = req.body as { tierId?: MembershipTierId };
    const db = readDb();
    const tier = db.tiers.find((t) => t.id === tierId);
    if (!tier) {
      res.status(404).json({ error: 'Selected membership tier not found.' });
      return;
    }
    const member = db.members.find((m) => m.id === session.sub);
    if (!member) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }

    member.tier = tier.id;
    member.tierName = tier.name;
    member.priceUsd = tier.monthlyPriceUsd;
    member.maxListings = tier.maxListings;

    pushMemberNotification(
      db,
      member.id,
      'subscription',
      `Plan Switched to ${tier.name}`,
      `Your membership tier is now ${tier.name} ($${tier.monthlyPriceUsd}/mo, ${tier.maxListings ?? 'Unlimited'} listings).`
    );

    await triggerAutomatedWorkflow(db, 'tier_upgraded', member.email, {
      fullName: member.fullName,
      tierName: tier.name,
      priceUsd: tier.monthlyPriceUsd,
    });

    writeDb(db);
    res.json({ member: sanitizeMember(member), tier });
  });

  // MEMBER: Cancel recurring monthly billing auto-renewal
  app.post('/api/member/subscription/cancel', requireAuth, async (req: Request, res: Response) => {
    const session = (req as Request & { session: SessionPayload }).session;
    if (session.role !== 'member') {
      res.status(403).json({ error: 'Member account required.' });
      return;
    }
    const db = readDb();
    const member = db.members.find((m) => m.id === session.sub);
    if (!member) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }

    if (member.paypalSubscriptionId && isPayPalApiConfigured()) {
      const mode = db.paymentConfig.paypalMode || 'sandbox';
      const ppToken = await getPayPalAccessToken(mode);
      if (ppToken) {
        await fetch(
          `${getPayPalBaseUrl(mode)}/v1/billing/subscriptions/${encodeURIComponent(
            member.paypalSubscriptionId
          )}/cancel`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${ppToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ reason: 'Member requested cancellation via Dashboard' }),
          }
        ).catch(() => {});
      }
    }

    member.status = 'cancelled';
    member.nextBillingAt = null;
    pushMemberNotification(
      db,
      member.id,
      'subscription',
      'Auto-Renewal Cancelled',
      'Your recurring PayPal billing cycle has been cancelled. You may reactivate anytime.'
    );
    writeDb(db);
    res.json({ member: sanitizeMember(member) });
  });

  // MEMBER: Subscription push & alert feed
  app.get('/api/member/notifications/feed', requireAuth, (req: Request, res: Response) => {
    const session = (req as Request & { session: SessionPayload }).session;
    const db = readDb();
    const items =
      session.role === 'admin'
        ? db.memberNotifications
        : db.memberNotifications.filter((n) => n.memberId === session.sub);
    res.json({ items });
  });

  app.patch('/api/member/notifications/:id/read', requireAuth, (req: Request, res: Response) => {
    const session = (req as Request & { session: SessionPayload }).session;
    const { id } = req.params;
    const db = readDb();
    const item = db.memberNotifications.find(
      (n) => n.id === id && (session.role === 'admin' || n.memberId === session.sub)
    );
    if (!item) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    item.read = true;
    writeDb(db);
    res.json({ ok: true, item });
  });

  // MEMBER: Browser Web Push subscription registration & test push dispatch
  app.post('/api/push/subscribe', requireAuth, (req: Request, res: Response) => {
    const session = (req as Request & { session: SessionPayload }).session;
    const { endpoint, deviceLabel } = req.body as {
      endpoint?: string;
      deviceLabel?: string;
    };
    const db = readDb();
    const cleanEndpoint = String(endpoint || `browser-push://${session.sub}`).slice(0, 300);
    if (!db.pushSubscriptions.some((s) => s.memberId === session.sub && s.endpoint === cleanEndpoint)) {
      db.pushSubscriptions.unshift({
        id: `push-${Date.now()}`,
        memberId: session.sub,
        endpoint: cleanEndpoint,
        deviceLabel: String(deviceLabel || 'Web Browser').slice(0, 120),
        createdAt: new Date().toISOString(),
      });
      db.pushSubscriptions = db.pushSubscriptions.slice(0, 200);
    }
    writeDb(db);
    res.json({ ok: true });
  });

  app.post('/api/push/test', requireAuth, (req: Request, res: Response) => {
    const session = (req as Request & { session: SessionPayload }).session;
    const { title, body } = req.body as { title?: string; body?: string };
    const db = readDb();
    const item = pushMemberNotification(
      db,
      session.sub,
      'subscription',
      title || 'Subscription Status Alert',
      body || 'Push notifications are active for your membership and PayPal billing status.'
    );
    writeDb(db);
    res.json({ ok: true, item });
  });

  // AUTHENTICATED: Publish new vehicle listing manually (enforces tier listing cap)
  app.post('/api/listings', requireAuth, (req: Request, res: Response) => {
    const session = (req as Request & { session: SessionPayload }).session;
    const body = req.body as Partial<VehicleRecord>;
    if (!body.make || !body.model || !body.description) {
      res.status(400).json({ error: 'Make, model, and description are required.' });
      return;
    }
    if (Array.isArray(body.images) && body.images.length > MAX_IMAGES_PER_LISTING) {
      res.status(400).json({ error: `Maximum ${MAX_IMAGES_PER_LISTING} images allowed per listing.` });
      return;
    }

    let safeVideoUrl = `turntable://${Date.now()}`;
    if (typeof body.video360Url === 'string' && body.video360Url.trim()) {
      const checkedVideo = sanitizeSellerVideoUrl(body.video360Url);
      if (!checkedVideo.valid) {
        res.status(400).json({ error: checkedVideo.error || 'Invalid video URL.' });
        return;
      }
      safeVideoUrl = checkedVideo.value;
    }

    const db = readDb();
    const member =
      session.role === 'member' ? db.members.find((m) => m.id === session.sub) : undefined;

    if (member && member.maxListings !== null) {
      const currentCount = db.vehicles.filter((v) => v.ownerId === member.id).length;
      if (currentCount >= member.maxListings) {
        res.status(403).json({
          error: `Your ${member.tierName} plan supports up to ${member.maxListings} active listings (${currentCount}/${member.maxListings} used). Upgrade your tier in the Member Dashboard to add more vehicles.`,
        });
        return;
      }
    }

    const newListing: VehicleRecord = {
      id: body.id || `veh-${Date.now()}`,
      ownerId: member?.id || session.sub,
      stockNumber: body.stockNumber || `STK-${Date.now().toString().slice(-5)}`,
      title:
        body.title ||
        `${body.year || 2024} ${body.make} ${body.model}${body.trim ? ` ${body.trim}` : ''}`,
      make: String(body.make).trim(),
      model: String(body.model).trim(),
      trim: body.trim ? String(body.trim).trim() : undefined,
      year: Number(body.year) || 2024,
      price: Math.max(0, Number(body.price) || 0),
      discountPrice:
        body.discountPrice && Number(body.discountPrice) > 0
          ? Number(body.discountPrice)
          : undefined,
      currency: 'USD',
      country: body.country || member?.country || 'United States',
      city: body.city || member?.city || 'Austin, TX',
      mileage: Math.max(0, Number(body.mileage) || 0),
      mileageUnit: body.mileageUnit === 'mi' ? 'mi' : 'km',
      bodyType: body.bodyType || 'SUV',
      transmission: body.transmission || 'Automatic',
      fuelType: body.fuelType || 'Petrol',
      drivetrain: body.drivetrain || 'AWD',
      exteriorColor: body.exteriorColor || 'Unspecified',
      runningCondition: body.runningCondition || 'Runs & Drives',
      condition: body.condition || 'Used',
      sellerType: member?.accountType || body.sellerType || 'Private Seller',
      dealerId: body.dealerId,
      sellerName: member?.companyName || member?.fullName || body.sellerName || session.username,
      sellerContact: body.sellerContact || member?.email || session.email,
      sellerLogo: member?.logoUrl || body.sellerLogo,
      description: String(body.description).trim(),
      highlights: Array.isArray(body.highlights) ? body.highlights : [],
      images:
        Array.isArray(body.images) && body.images.length > 0
          ? body.images
          : ['/src/assets/images/porsche_gt3_front_1795720143595.jpg'],
      video360Url: safeVideoUrl,
      video360Label: body.video360Label || 'Seller-Provided Walkaround Video',
      featured: false,
      viewCount: 0,
      inquiryCount: 0,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    db.vehicles.unshift(newListing);
    mergeDiscoveredVehicleTypes(db, [newListing.bodyType]);
    writeDb(db);
    res.status(201).json({ listing: newListing, vehicleTypes: db.vehicleTypes });
  });

  // AUTHENTICATED: Edit local listing description, images, trim, price, discountPrice, 360 video
  app.put('/api/listings/:id', requireAuth, (req: Request, res: Response) => {
    const session = (req as Request & { session: SessionPayload }).session;
    const { id } = req.params;
    const db = readDb();
    const listing = db.vehicles.find((v) => v.id === id);
    if (!listing) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }

    if (session.role !== 'admin' && listing.ownerId !== session.sub) {
      res.status(403).json({ error: 'You can only edit your own vehicle listings.' });
      return;
    }

    const patch = req.body as Partial<VehicleRecord>;
    if (Array.isArray(patch.images) && patch.images.length > MAX_IMAGES_PER_LISTING) {
      res.status(400).json({ error: `Maximum ${MAX_IMAGES_PER_LISTING} images allowed per listing.` });
      return;
    }
    if (typeof patch.video360Url === 'string' && patch.video360Url.trim()) {
      const checkedVideo = sanitizeSellerVideoUrl(patch.video360Url);
      if (!checkedVideo.valid) {
        res.status(400).json({ error: checkedVideo.error || 'Invalid video URL.' });
        return;
      }
      listing.video360Url = checkedVideo.value;
    }
    if (typeof patch.stockNumber === 'string') listing.stockNumber = patch.stockNumber.trim();
    if (typeof patch.make === 'string' && patch.make.trim()) listing.make = patch.make.trim();
    if (typeof patch.model === 'string' && patch.model.trim()) listing.model = patch.model.trim();
    if (typeof patch.trim === 'string') listing.trim = patch.trim.trim() || undefined;
    if (typeof patch.year === 'number' && patch.year >= 1950) listing.year = patch.year;
    if (typeof patch.mileage === 'number' && patch.mileage >= 0) listing.mileage = Math.round(patch.mileage);
    if (patch.mileageUnit === 'km' || patch.mileageUnit === 'mi') listing.mileageUnit = patch.mileageUnit;
    if (patch.bodyType) listing.bodyType = patch.bodyType;
    if (patch.transmission) listing.transmission = patch.transmission;
    if (patch.fuelType) listing.fuelType = patch.fuelType;
    if (typeof patch.drivetrain === 'string') listing.drivetrain = patch.drivetrain.trim();
    if (patch.condition) listing.condition = patch.condition;
    if (typeof patch.country === 'string' && patch.country.trim()) listing.country = patch.country.trim();
    if (typeof patch.city === 'string' && patch.city.trim()) listing.city = patch.city.trim();
    if (typeof patch.exteriorColor === 'string') listing.exteriorColor = patch.exteriorColor.trim();
    if (typeof patch.runningCondition === 'string') {
      listing.runningCondition = patch.runningCondition.trim();
    }
    if (typeof patch.price === 'number' && patch.price >= 0) listing.price = Math.round(patch.price);
    if (patch.discountPrice === null || patch.discountPrice === 0) {
      listing.discountPrice = undefined;
    } else if (typeof patch.discountPrice === 'number' && patch.discountPrice > 0) {
      listing.discountPrice = Math.round(patch.discountPrice);
    }
    if (typeof patch.description === 'string') listing.description = patch.description.trim();
    if (Array.isArray(patch.images) && patch.images.length > 0) listing.images = patch.images;
    if (typeof patch.video360Label === 'string' && patch.video360Label.trim()) {
      listing.video360Label = patch.video360Label.trim();
    }
    if (Array.isArray(patch.highlights)) listing.highlights = patch.highlights;

    listing.title = `${listing.year} ${listing.make} ${listing.model}${listing.trim ? ` ${listing.trim}` : ''}`.trim();

    // Clear feed errors if seller resolved missing fields & model check
    const hasMissing =
      !listing.stockNumber ||
      !listing.trim ||
      !listing.exteriorColor ||
      listing.exteriorColor === 'Unspecified' ||
      !listing.runningCondition ||
      listing.price <= 0;
    if (!hasMissing && isModelKnown(listing.make, listing.model)) {
      listing.feedErrors = undefined;
    }

    mergeDiscoveredVehicleTypes(db, [listing.bodyType]);
    writeDb(db);
    res.json({ listing, vehicleTypes: db.vehicleTypes });
  });

  app.delete('/api/listings/:id', requireAuth, (req: Request, res: Response) => {
    const session = (req as Request & { session: SessionPayload }).session;
    const { id } = req.params;
    const db = readDb();
    const listing = db.vehicles.find((v) => v.id === id);
    if (!listing) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }
    if (session.role !== 'admin' && listing.ownerId !== session.sub) {
      res.status(403).json({ error: 'You can only delete your own vehicle listings.' });
      return;
    }
    db.vehicles = db.vehicles.filter((v) => v.id !== id);
    writeDb(db);
    res.json({ deleted: true });
  });

  // MEMBER / ADMIN: Manual CSV Upload Autofeed
  app.post('/api/member/feed/import-csv', requireAuth, (req: Request, res: Response) => {
    const db = readDb();
    if (!db.securityConfig.csvAutofeedEnabled) {
      res.status(403).json({ error: 'CSV Autofeed is currently disabled by the site administrator.' });
      return;
    }
    const session = (req as Request & { session: SessionPayload }).session;
    const { csvText } = req.body as { csvText?: string };
    if (!csvText || typeof csvText !== 'string' || csvText.trim().length < 10) {
      res.status(400).json({ error: 'Valid CSV content is required.' });
      return;
    }

    const member =
      session.role === 'member' ? db.members.find((m) => m.id === session.sub) : undefined;

    if (member && !memberTierHasFeature(db, member, 'feat-csv-manual')) {
      res.status(403).json({
        error: `CSV Bulk Upload is currently turned off for your ${member.tierName} tier.`,
      });
      return;
    }

    try {
      const result = processCsvFeed(
        csvText,
        {
          ownerId: member?.id || session.sub,
          sellerName: member?.companyName || member?.fullName || session.username,
          sellerContact: member?.email || session.email,
          sellerEmail: member?.email || session.email,
          sellerLogo: member?.logoUrl,
          country: member?.country || 'United States',
          city: member?.city || 'Austin, TX',
          sellerType: member?.accountType || 'Dealership',
        },
        db.feeConfig.adminNotificationEmail || DEFAULT_ADMIN_EMAIL,
        'csv-upload'
      );

      if (member && member.maxListings !== null) {
        const currentCount = db.vehicles.filter((v) => v.ownerId === member.id).length;
        const available = Math.max(0, member.maxListings - currentCount);
        if (result.importedListings.length > available) {
          res.status(403).json({
            error: `Your ${member.tierName} plan has ${available} listing slot(s) remaining (${currentCount}/${member.maxListings} used), but this CSV contains ${result.importedListings.length} vehicles.`,
          });
          return;
        }
      }

      db.vehicles = [...result.importedListings, ...db.vehicles];
      mergeDiscoveredVehicleTypes(db, result.discoveredTypes);
      if (member) {
        member.lastFeedSyncAt = new Date().toISOString();
      }
      if (result.notification) {
        db.notificationLogs.unshift(result.notification);
      }
      writeDb(db);

      res.status(201).json({
        importedCount: result.importedListings.length,
        importedListings: result.importedListings,
        discoveredTypes: result.discoveredTypes,
        vehicleTypes: db.vehicleTypes,
        errorCount: result.errorRows.length,
        errorRows: result.errorRows,
        notification: result.notification,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to parse CSV feed.',
      });
    }
  });

  // MEMBER / ADMIN: Automatic External Website / Provider Feed Fetch (SSRF Protected)
  app.post('/api/member/feed/fetch-url', requireAuth, async (req: Request, res: Response) => {
    const db = readDb();
    if (!db.securityConfig.csvAutofeedEnabled) {
      res.status(403).json({ error: 'Automatic CSV Feed Fetch is currently disabled by the site administrator.' });
      return;
    }
    const session = (req as Request & { session: SessionPayload }).session;
    const { feedUrl } = req.body as { feedUrl?: string };
    if (!feedUrl || typeof feedUrl !== 'string') {
      res.status(400).json({ error: 'Feed URL is required.' });
      return;
    }

    const member =
      session.role === 'member' ? db.members.find((m) => m.id === session.sub) : undefined;

    if (member && !memberTierHasFeature(db, member, 'feat-csv-autofeed')) {
      res.status(403).json({
        error: `Automated Website / DMS Feed Sync is not enabled on your ${member.tierName} plan. Upgrade in your Member Dashboard or ask Admin to toggle it on.`,
      });
      return;
    }

    try {
      let csvText = '';
      if (feedUrl.trim() === '/api/sample-dealer-feed.csv') {
        csvText = [
          'Stock Number,Year,Make,Model,Trim,Color,Running Condition,Price,Discount Price,Description,Mileage,Type',
          'SCOT-911S,2024,Porsche,911,Carrera S,Chalk Gray,Runs & Drives · Mint,159000,141500,Clean Carfax 992 Carrera S with Sport Exhaust and ceramic coating.,4100,Coupe',
          'SCOT-LC300,2024,Toyota,Land Cruiser,ZX V6 Twin-Turbo,Pearl White,Runs & Drives · Like New,108000,97200,Full-option ZX trim with low mileage and complete inspection.,6200,Truck SUV',
          'SCOT-F150R,2024,Ford,F-150,Raptor R 4x4,Avalanche Gray,Runs & Drives · Off-Road Ready,112000,104500,Supercharged 4x4 Pick-up truck with Fox Live Valve shocks.,3400,Pick-up',
          'SCOT-CAMP1,2023,Ford,Sprinter Overland,4WD Adventure Camper,Sandstone,Runs & Drives · Solar Equipped,134000,122000,Custom 4x4 expedition Camper with lithium power bank and rooftop tent.,9800,Camper',
          'SCOT-UNK01,2023,ZetaMotors,HyperionX,,Matte Black,,89000,79900,Demo row demonstrating unknown model and missing Trim and Running Condition.,1200,Sports',
          ',2022,Honda,,Touring,,Runs & Drives,,28500,Demo row demonstrating missing Stock Number Model Color and Price.,18500,Sedan',
        ].join('\n');
      } else {
        const validatedUrl = await validateExternalFeedUrl(feedUrl.trim());
        const response = await fetch(validatedUrl.toString(), {
          signal: AbortSignal.timeout(8000),
          headers: { Accept: 'text/csv,text/plain,*/*' },
        });
        if (!response.ok) {
          throw new Error(`Provider returned HTTP ${response.status}`);
        }
        csvText = await response.text();
      }

      const result = processCsvFeed(
        csvText,
        {
          ownerId: member?.id || session.sub,
          sellerName: member?.companyName || member?.fullName || session.username,
          sellerContact: member?.email || session.email,
          sellerEmail: member?.email || session.email,
          sellerLogo: member?.logoUrl,
          country: member?.country || 'United States',
          city: member?.city || 'Austin, TX',
          sellerType: member?.accountType || 'Dealership',
        },
        db.feeConfig.adminNotificationEmail || DEFAULT_ADMIN_EMAIL,
        'auto-fetch'
      );

      if (member && member.maxListings !== null) {
        const currentCount = db.vehicles.filter((v) => v.ownerId === member.id).length;
        const available = Math.max(0, member.maxListings - currentCount);
        if (result.importedListings.length > available) {
          res.status(403).json({
            error: `Your ${member.tierName} plan has ${available} listing slot(s) remaining (${currentCount}/${member.maxListings} used), but this feed contains ${result.importedListings.length} vehicles.`,
          });
          return;
        }
      }

      db.vehicles = [...result.importedListings, ...db.vehicles];
      mergeDiscoveredVehicleTypes(db, result.discoveredTypes);
      if (member) {
        member.feedUrl = feedUrl.trim();
        member.lastFeedSyncAt = new Date().toISOString();
      }
      if (result.notification) {
        db.notificationLogs.unshift(result.notification);
      }
      writeDb(db);

      res.status(201).json({
        importedCount: result.importedListings.length,
        importedListings: result.importedListings,
        discoveredTypes: result.discoveredTypes,
        vehicleTypes: db.vehicleTypes,
        errorCount: result.errorRows.length,
        errorRows: result.errorRows,
        notification: result.notification,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to fetch remote dealer feed.',
      });
    }
  });

  // SSRF-Protected Local Site Streaming Proxy for Seller-Hosted Video Files & Streams
  app.get('/api/media/stream-video', async (req: Request, res: Response) => {
    const db = readDb();
    if (!db.securityConfig.videoProxyEnabled) {
      res.status(503).json({ error: 'In-site video streaming proxy is currently paused by Admin.' });
      return;
    }
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || rawUrl.length > 2048) {
      res.status(400).json({ error: 'A valid video url query parameter is required.' });
      return;
    }

    const abortController = new AbortController();
    const timeoutId = setTimeout(() => abortController.abort(), 25000);
    req.on('close', () => {
      abortController.abort();
    });

    try {
      const upstreamHeaders: Record<string, string> = {
        Accept: 'video/*,application/vnd.apple.mpegurl,application/x-mpegurl,*/*;q=0.8',
        'User-Agent': 'AutoGridMediaStream/1.0',
      };
      const rangeHeader = req.headers.range;
      if (typeof rangeHeader === 'string' && /^bytes=\d*-\d*$/i.test(rangeHeader.trim())) {
        upstreamHeaders.Range = rangeHeader.trim();
      }

      const upstreamRes = await fetchExternalWithSafeRedirects(
        rawUrl,
        upstreamHeaders,
        abortController.signal
      );
      clearTimeout(timeoutId);

      if (!upstreamRes.ok && upstreamRes.status !== 206) {
        await upstreamRes.body?.cancel().catch(() => {});
        res.status(502).json({
          error: `Upstream video provider returned HTTP ${upstreamRes.status}.`,
        });
        return;
      }

      const contentTypeRaw = (upstreamRes.headers.get('content-type') || '').toLowerCase();
      const mediaType = contentTypeRaw.split(';')[0].trim();
      const parsedPath = new URL(rawUrl).pathname.toLowerCase();
      const hasMediaExt = /\.(mp4|webm|mov|m4v|ogv|ogg|m3u8|ts)$/i.test(parsedPath);
      const isAllowedMediaType =
        mediaType.startsWith('video/') ||
        mediaType.startsWith('audio/') ||
        mediaType === 'application/vnd.apple.mpegurl' ||
        mediaType === 'application/x-mpegurl' ||
        (mediaType === 'application/octet-stream' && hasMediaExt) ||
        (mediaType === '' && hasMediaExt);

      if (!isAllowedMediaType) {
        await upstreamRes.body?.cancel().catch(() => {});
        res.status(415).json({
          error: `Provider returned "${mediaType || 'unknown'}" instead of a direct playable video stream.`,
        });
        return;
      }

      res.status(upstreamRes.status === 206 ? 206 : 200);
      res.setHeader('Content-Type', mediaType || 'video/mp4');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=300');

      const acceptRanges = upstreamRes.headers.get('accept-ranges');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
      const contentRange = upstreamRes.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      const contentLength = upstreamRes.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);

      if (!upstreamRes.body) {
        res.end();
        return;
      }

      const reader = upstreamRes.body.getReader();
      req.on('close', () => {
        reader.cancel().catch(() => {});
      });

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          const canContinue = res.write(Buffer.from(value));
          if (!canContinue) {
            await new Promise<void>((resolve) => res.once('drain', resolve));
          }
        }
      }
      res.end();
    } catch (err) {
      clearTimeout(timeoutId);
      if (!res.headersSent) {
        res.status(400).json({
          error:
            err instanceof Error
              ? err.message
              : 'Unable to stream remote video URL through local proxy.',
        });
      } else {
        res.end();
      }
    }
  });

  // PUBLIC: Direct Lead Submission (from AI Chatbot Lead Card or Buyer Inquiry)
  app.post('/api/leads', async (req: Request, res: Response) => {
    const body = req.body as {
      customerName?: string;
      customerEmail?: string;
      customerPhone?: string;
      preferredVehicle?: string;
      vehicleId?: string;
      budgetUsd?: number;
      country?: string;
      notes?: string;
      source?: 'ai-chatbot' | 'lead-form';
      botProof?: BotProofInput;
    };

    const db = readDb();
    if (db.securityConfig.formAntiBotEnabled) {
      const botCheck = verifyBotProofPayload(body.botProof);
      if (!botCheck.ok) {
        db.botAuditStats.failedBotChallenges += 1;
        writeDb(db);
        res.status(400).json({ error: botCheck.reason });
        return;
      }
      db.botAuditStats.verifiedHumanSubmissions += 1;
    }

    const name = (body.customerName || '').trim();
    const email = (body.customerEmail || '').trim().toLowerCase();
    const phone = (body.customerPhone || '').trim();

    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Please provide your name.' });
      return;
    }
    if (!email && !phone) {
      res.status(400).json({ error: 'Please provide either an email address or phone number.' });
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const lead = await createAndDispatchCustomerLead(db, {
      customerName: name,
      customerEmail: email,
      customerPhone: phone,
      preferredVehicle: body.preferredVehicle,
      vehicleId: body.vehicleId,
      budgetUsd: typeof body.budgetUsd === 'number' ? body.budgetUsd : Number(body.budgetUsd) || undefined,
      country: body.country,
      notes: body.notes,
      source: body.source === 'ai-chatbot' ? 'ai-chatbot' : 'lead-form',
    });

    res.status(201).json({ lead });
  });

  // PUBLIC: AI Customer Concierge Chat + Automatic Lead Extraction (Server-Side @google/genai)
  app.post('/api/assistant/chat', async (req: Request, res: Response) => {
    const body = req.body as {
      messages?: Array<{ role?: string; text?: string }>;
      activeVehicleId?: string;
      compareVehicleIds?: string[];
      humanPassToken?: string;
      botProof?: BotProofInput;
    };

    const dbCheck = readDb();
    if (!dbCheck.securityConfig.aiConciergeEnabled) {
      res.status(503).json({
        error: 'AI Customer Concierge is currently turned off in Admin Settings. You can still send a Quick Lead inquiry directly.',
      });
      return;
    }

    const ip = getClientIp(req);
    const hasPass = verifyHumanPassToken(body.humanPassToken, ip);
    if (dbCheck.securityConfig.formAntiBotEnabled && !hasPass) {
      const botCheck = verifyBotProofPayload(body.botProof);
      if (!botCheck.ok) {
        dbCheck.botAuditStats.failedBotChallenges += 1;
        writeDb(dbCheck);
        res.status(400).json({ error: botCheck.reason, code: 'HUMAN_VERIFICATION_REQUIRED' });
        return;
      }
      dbCheck.botAuditStats.verifiedHumanSubmissions += 1;
      writeDb(dbCheck);
    }

    const ai = getServerGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'AI Assistant requires a Gemini API key in Settings > Secrets (GEMINI_API_KEY). You can still send your inquiry directly using the Quick Lead form below.',
      });
      return;
    }

    const rawMessages = Array.isArray(body.messages) ? body.messages.slice(-14) : [];
    const cleanedHistory = rawMessages
      .filter((m) => m && typeof m.text === 'string' && m.text.trim().length > 0)
      .map((m) => ({
        role: m.role === 'assistant' ? 'Assistant' : 'Customer',
        text: m.text!.trim().slice(0, 1200),
      }));

    if (cleanedHistory.length === 0) {
      res.status(400).json({ error: 'Please enter a question or message.' });
      return;
    }

    const db = readDb();
    const visibleVehicles = getVisibleVehicles(db);
    const catalogSnapshot = visibleVehicles.slice(0, 60).map((v) => ({
      id: v.id,
      stockNumber: v.stockNumber || '',
      title: v.title,
      make: v.make,
      model: v.model,
      trim: v.trim || '',
      year: v.year,
      type: v.bodyType,
      priceUsd: v.price,
      discountPriceUsd: v.discountPrice || null,
      mileage: `${v.mileage} ${v.mileageUnit}`,
      fuelType: v.fuelType,
      transmission: v.transmission,
      drivetrain: v.drivetrain,
      condition: v.condition,
      runningCondition: v.runningCondition || 'Runs & Drives',
      country: v.country,
      city: v.city,
      sellerName: v.sellerName,
    }));

    const activeVehicle = body.activeVehicleId
      ? visibleVehicles.find((v) => v.id === body.activeVehicleId)
      : undefined;
    const compareTitles = Array.isArray(body.compareVehicleIds)
      ? visibleVehicles
          .filter((v) => body.compareVehicleIds!.includes(v.id))
          .map((v) => `${v.id}: ${v.title}`)
      : [];

    const siteName =
      (db.themeConfig && typeof db.themeConfig.siteName === 'string'
        ? db.themeConfig.siteName
        : '') || 'AutoGrid Global';

    const systemInstruction = [
      `You are the friendly, knowledgeable Automotive Concierge for ${siteName}, a global car marketplace priced in USD ($) with real-time currency conversion for international buyers.`,
      'Your goals: (1) Help buyers find the right car from the live inventory catalog below, answer questions about specs/prices/discounts/locations/shipping, and suggest up to 3 matching vehicle IDs. (2) Naturally gather the customer lead details when they show buying interest — politely ask for their name, email or phone number, preferred vehicle/type, and USD budget or location so the specialist team can follow up.',
      'Only recommend vehicle IDs that actually exist in the LIVE CATALOG provided below. Never invent fake cars or fake prices.',
      'If the customer has ALREADY given their name AND either a valid email or phone number in the conversation, set extractedLead.readyToCapture = true and populate their details accurately.',
      'Keep replies concise (2-4 clear sentences), warm, and practical.',
    ].join('\n');

    const promptText = [
      `LIVE CATALOG (${catalogSnapshot.length} vehicles):`,
      JSON.stringify(catalogSnapshot),
      activeVehicle ? `CUSTOMER CURRENTLY VIEWING: ${activeVehicle.id} (${activeVehicle.title})` : '',
      compareTitles.length > 0 ? `CUSTOMER COMPARE LIST: ${compareTitles.join(', ')}` : '',
      'CONVERSATION HISTORY:',
      ...cleanedHistory.map((m) => `${m.role}: ${m.text}`),
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptText,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Helpful concierge response to show directly to the customer.',
              },
              recommendedVehicleIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Up to 3 matching vehicle IDs from the LIVE CATALOG.',
              },
              extractedLead: {
                type: Type.OBJECT,
                properties: {
                  readyToCapture: {
                    type: Type.BOOLEAN,
                    description:
                      'True only if customer shared both their name and at least an email or phone number.',
                  },
                  customerName: { type: Type.STRING },
                  customerEmail: { type: Type.STRING },
                  customerPhone: { type: Type.STRING },
                  preferredVehicle: { type: Type.STRING },
                  budgetUsd: { type: Type.NUMBER },
                  country: { type: Type.STRING },
                  inquirySummary: { type: Type.STRING },
                },
                required: ['readyToCapture'],
              },
            },
            required: ['reply', 'recommendedVehicleIds', 'extractedLead'],
          },
        },
      });

      const rawText = (response.text || '{}').trim();
      const parsed = JSON.parse(rawText) as {
        reply?: string;
        recommendedVehicleIds?: string[];
        extractedLead?: {
          readyToCapture?: boolean;
          customerName?: string;
          customerEmail?: string;
          customerPhone?: string;
          preferredVehicle?: string;
          budgetUsd?: number;
          country?: string;
          inquirySummary?: string;
        };
      };

      const validIds = new Set(visibleVehicles.map((v) => v.id));
      const recommendedVehicleIds = Array.isArray(parsed.recommendedVehicleIds)
        ? parsed.recommendedVehicleIds.filter((id) => validIds.has(id)).slice(0, 3)
        : [];

      let capturedLead: LeadRecord | undefined;
      const leadInfo = parsed.extractedLead;
      const cleanName = (leadInfo?.customerName || '').trim();
      const cleanEmail = (leadInfo?.customerEmail || '').trim().toLowerCase();
      const cleanPhone = (leadInfo?.customerPhone || '').trim();
      const hasValidContact =
        (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanPhone.replace(/\D/g, '').length >= 7) &&
        cleanName.length >= 2;

      if (leadInfo?.readyToCapture && hasValidContact) {
        // Deduplicate against recent lead from same email/phone in last 15 minutes
        const cutoff = Date.now() - 15 * 60 * 1000;
        const alreadySaved = db.leads.find(
          (l) =>
            Date.parse(l.createdAt) > cutoff &&
            ((cleanEmail && l.customerEmail === cleanEmail) ||
              (cleanPhone && l.customerPhone === cleanPhone))
        );
        if (!alreadySaved) {
          capturedLead = await createAndDispatchCustomerLead(db, {
            customerName: cleanName,
            customerEmail: cleanEmail,
            customerPhone: cleanPhone,
            preferredVehicle:
              leadInfo.preferredVehicle || activeVehicle?.title || 'AI Concierge Match',
            vehicleId: recommendedVehicleIds[0] || activeVehicle?.id,
            budgetUsd:
              typeof leadInfo.budgetUsd === 'number' && leadInfo.budgetUsd > 0
                ? leadInfo.budgetUsd
                : undefined,
            country: leadInfo.country || 'Unspecified',
            notes:
              leadInfo.inquirySummary ||
              cleanedHistory[cleanedHistory.length - 1]?.text ||
              'Captured via AI Customer Concierge',
            source: 'ai-chatbot',
          });
        }
      }

      res.json({
        reply:
          (parsed.reply || '').trim() ||
          'I would be happy to help you compare vehicles or send your inquiry to our team.',
        recommendedVehicleIds,
        capturedLead: capturedLead || null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI assistant request failed.';
      res.status(502).json({ error: `AI Assistant error: ${msg}` });
    }
  });

  // PUBLIC: Smart AI Vehicle Comparison Verdict (Server-Side @google/genai)
  app.post('/api/assistant/smart-compare', async (req: Request, res: Response) => {
    const dbCheck = readDb();
    if (!dbCheck.securityConfig.aiConciergeEnabled) {
      res.status(503).json({
        error: 'AI Comparison Verdict is currently disabled by the site administrator.',
      });
      return;
    }
    const ai = getServerGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI Comparison Verdict requires GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { vehicleIds, buyerPriority } = req.body as {
      vehicleIds?: string[];
      buyerPriority?: string;
    };
    if (!Array.isArray(vehicleIds) || vehicleIds.length < 2) {
      res.status(400).json({ error: 'Select at least 2 vehicles to generate an AI comparison.' });
      return;
    }

    const db = readDb();
    const selected = getVisibleVehicles(db).filter((v) => vehicleIds.slice(0, 3).includes(v.id));
    if (selected.length < 2) {
      res.status(400).json({ error: 'Selected vehicles could not be found.' });
      return;
    }

    const selectedCompact = selected.map((v) => ({
      id: v.id,
      title: v.title,
      type: v.bodyType,
      year: v.year,
      listPriceUsd: v.price,
      discountPriceUsd: v.discountPrice || null,
      mileage: `${v.mileage} ${v.mileageUnit}`,
      fuelType: v.fuelType,
      transmission: v.transmission,
      drivetrain: v.drivetrain,
      runningCondition: v.runningCondition || 'Runs & Drives',
      country: v.country,
    }));

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: JSON.stringify({
          buyerPriority: (buyerPriority || 'Overall value, low mileage, and condition').slice(0, 200),
          vehiclesToCompare: selectedCompact,
        }),
        config: {
          systemInstruction:
            'You are an objective automotive buying analyst. Compare the 2-3 vehicles strictly based on their specs, USD price, discounts, year, and mileage. Pick one standout winner ID and give crisp, practical comparison takeaways.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING },
              bestOverallId: { type: Type.STRING },
              whyBest: { type: Type.STRING },
              keyDifferences: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['headline', 'bestOverallId', 'whyBest', 'keyDifferences'],
          },
        },
      });

      const verdict = JSON.parse((response.text || '{}').trim());
      res.json({ verdict });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate AI verdict.';
      res.status(502).json({ error: msg });
    }
  });

  // Member notification logs
  app.get('/api/member/notifications', requireAuth, (req: Request, res: Response) => {
    const session = (req as Request & { session: SessionPayload }).session;
    const db = readDb();
    const logs =
      session.role === 'admin'
        ? db.notificationLogs
        : db.notificationLogs.filter((n) => n.sellerEmail === session.email);
    res.json({ notifications: logs });
  });

  // Admin status
  app.get('/api/admin/status', (_req: Request, res: Response) => {
    const db = readDb();
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    res.json({
      configured: envPasscode.length > 0 || Boolean(db.adminCredential),
      source: envPasscode.length > 0 ? 'env' : 'stored',
      mfaEnabled: db.adminMfa.enabled,
      expectedUsername: DEFAULT_ADMIN_USERNAME,
    });
  });

  // Admin Login (Username + Password + Optional TOTP Authenticator 2FA)
  app.post('/api/admin/login', (req: Request, res: Response) => {
    const { username, passcode, totpCode } = req.body as {
      username?: string;
      passcode?: string;
      totpCode?: string;
    };

    const cleanUser = (username || '').trim();
    if (!cleanUser || !passcode || !passcode.trim()) {
      res.status(400).json({ error: 'Admin username and password are required.' });
      return;
    }

    if (cleanUser.toLowerCase() !== DEFAULT_ADMIN_USERNAME.toLowerCase()) {
      res.status(401).json({ error: 'Invalid admin username or password.' });
      return;
    }

    const db = readDb();
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    let valid = false;

    if (envPasscode.length > 0) {
      valid = constantTimeCompareString(passcode.trim(), envPasscode);
    } else if (db.adminCredential) {
      valid = verifyPassword(
        passcode.trim(),
        db.adminCredential.salt,
        db.adminCredential.hash
      );
    }

    if (!valid) {
      res.status(401).json({ error: 'Invalid admin username or password.' });
      return;
    }

    if (db.adminMfa.enabled && db.adminMfa.secret) {
      if (!totpCode || !totpCode.trim()) {
        res.json({ mfaRequired: true });
        return;
      }
      if (!verifyTotp(db.adminMfa.secret, totpCode)) {
        res.status(401).json({ error: 'Invalid 6-digit Authenticator code.' });
        return;
      }
    }

    const token = signSessionToken({
      sub: 'admin-owner',
      role: 'admin',
      username: DEFAULT_ADMIN_USERNAME,
      email: db.feeConfig.adminNotificationEmail || DEFAULT_ADMIN_EMAIL,
      exp: Date.now() + 12 * 60 * 60 * 1000,
    });

    res.json({
      token,
      role: 'admin',
      username: DEFAULT_ADMIN_USERNAME,
      email: db.feeConfig.adminNotificationEmail || DEFAULT_ADMIN_EMAIL,
    });
  });

  // ADMIN-ONLY: Authenticator 2FA (TOTP) Enrollment & Management
  app.get('/api/admin/mfa/status', requireAdmin, (_req: Request, res: Response) => {
    const db = readDb();
    res.json({
      enabled: db.adminMfa.enabled,
      pendingSetup: Boolean(db.adminMfa.pendingSecret),
    });
  });

  app.post('/api/admin/mfa/setup', requireAdmin, async (_req: Request, res: Response) => {
    const db = readDb();
    const secret = generateBase32Secret(20);
    db.adminMfa.pendingSecret = secret;
    writeDb(db);

    const issuer = encodeURIComponent('AutoGrid Global');
    const account = encodeURIComponent(DEFAULT_ADMIN_USERNAME);
    const otpauthUri = `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
    const qrDataUrl = await QRCode.toDataURL(otpauthUri, { width: 220, margin: 1 });

    res.json({
      qrDataUrl,
      manualSecret: secret,
      otpauthUri,
    });
  });

  app.post('/api/admin/mfa/verify-enable', requireAdmin, (req: Request, res: Response) => {
    const { totpCode } = req.body as { totpCode?: string };
    const db = readDb();
    if (!db.adminMfa.pendingSecret) {
      res.status(400).json({ error: 'No pending Authenticator setup found. Generate a QR code first.' });
      return;
    }
    if (!totpCode || !verifyTotp(db.adminMfa.pendingSecret, totpCode)) {
      res.status(401).json({ error: 'Invalid 6-digit code. Check your device time and try again.' });
      return;
    }

    db.adminMfa = {
      enabled: true,
      secret: db.adminMfa.pendingSecret,
      pendingSecret: null,
    };
    writeDb(db);
    res.json({ enabled: true });
  });

  app.post('/api/admin/mfa/disable', requireAdmin, (req: Request, res: Response) => {
    const { totpCode } = req.body as { totpCode?: string };
    const db = readDb();
    if (!db.adminMfa.enabled || !db.adminMfa.secret) {
      res.json({ enabled: false });
      return;
    }
    if (!totpCode || !verifyTotp(db.adminMfa.secret, totpCode)) {
      res.status(401).json({ error: 'Enter your current 6-digit Authenticator code to disable 2FA.' });
      return;
    }
    db.adminMfa = { enabled: false, secret: null, pendingSecret: null };
    writeDb(db);
    res.json({ enabled: false });
  });

  // ADMIN-ONLY: Fee & Trial Rates Management
  app.put('/api/admin/fees', requireAdmin, (req: Request, res: Response) => {
    const body = req.body as Partial<FeeConfig>;
    const db = readDb();
    const next: FeeConfig = {
      trialDays: Math.max(0, Math.min(90, Number(body.trialDays ?? db.feeConfig.trialDays))),
      featuredBoostUsd: Math.max(0, Number(body.featuredBoostUsd ?? db.feeConfig.featuredBoostUsd)),
      adminNotificationEmail:
        typeof body.adminNotificationEmail === 'string' &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.adminNotificationEmail.trim())
          ? body.adminNotificationEmail.trim()
          : db.feeConfig.adminNotificationEmail,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    db.feeConfig = next;
    writeDb(db);
    res.json({ fees: db.feeConfig });
  });

  // ADMIN-ONLY: Edit Small / Medium / Large Tier Fees, Descriptions & Per-Tier Feature Toggles
  app.put('/api/admin/tiers', requireAdmin, (req: Request, res: Response) => {
    const body = req.body as { tiers?: MembershipTierConfig[] };
    if (!Array.isArray(body.tiers) || body.tiers.length === 0) {
      res.status(400).json({ error: 'tiers array is required.' });
      return;
    }
    const db = readDb();
    const sanitizedTiers: MembershipTierConfig[] = body.tiers.map((t) => ({
      id: t.id === 'small' || t.id === 'large' ? t.id : 'medium',
      name: String(t.name || t.id).trim().slice(0, 60),
      tagline: String(t.tagline || '').trim().slice(0, 160),
      monthlyPriceUsd: Math.max(1, Math.round(Number(t.monthlyPriceUsd) || 49)),
      maxListings:
        t.maxListings === null || t.maxListings === undefined || Number(t.maxListings) <= 0
          ? null
          : Math.round(Number(t.maxListings)),
      isPopular: Boolean(t.isPopular),
      paypalPlanId: typeof t.paypalPlanId === 'string' ? t.paypalPlanId.trim() : '',
      features: Array.isArray(t.features)
        ? t.features.map((f) => ({
            id: String(f.id || `feat-${Date.now()}`).trim().slice(0, 60),
            label: String(f.label || 'Feature').trim().slice(0, 100),
            description: String(f.description || '').trim().slice(0, 320),
            enabled: Boolean(f.enabled),
          }))
        : [],
    }));
    db.tiers = sanitizedTiers;

    // Sync updated tier labels & caps to existing members on those tiers
    const tierMap = new Map(sanitizedTiers.map((t) => [t.id, t]));
    db.members.forEach((m) => {
      const matched = tierMap.get(m.tier);
      if (matched) {
        m.tierName = matched.name;
        m.maxListings = matched.maxListings;
      }
    });

    writeDb(db);
    res.json({ tiers: db.tiers });
  });

  // ADMIN-ONLY: Sync PayPal Monthly Subscription Billing Plans
  app.post('/api/admin/paypal/sync-plans', requireAdmin, async (_req: Request, res: Response) => {
    const db = readDb();
    if (!isPayPalApiConfigured()) {
      res.json({
        tiers: db.tiers,
        syncedCount: 0,
        message:
          'PAYPAL_CLIENT_ID & PAYPAL_CLIENT_SECRET are not set in Secrets yet — hosted PayPal recurring checkout links remain active.',
      });
      return;
    }
    let syncedCount = 0;
    for (const tier of db.tiers) {
      const planId = await ensurePayPalProductAndPlan(db, tier);
      if (planId) syncedCount++;
    }
    writeDb(db);
    res.json({
      tiers: db.tiers,
      syncedCount,
      message: `Synced ${syncedCount} PayPal recurring monthly plan(s) in ${db.paymentConfig.paypalMode} mode.`,
    });
  });

  // ADMIN-ONLY: Platform Analytics Dashboard Metrics
  app.get('/api/admin/analytics', requireAdmin, (_req: Request, res: Response) => {
    const db = readDb();
    res.json({ analytics: computeAdminAnalytics(db) });
  });

  // ADMIN-ONLY: Automated Email Workflows & Dispatch Logs
  app.get('/api/admin/workflows', requireAdmin, (_req: Request, res: Response) => {
    const db = readDb();
    res.json({
      workflows: db.emailWorkflows,
      logs: db.emailDispatchLogs,
    });
  });

  app.put('/api/admin/workflows', requireAdmin, (req: Request, res: Response) => {
    const { workflows } = req.body as { workflows?: EmailWorkflowRule[] };
    if (!Array.isArray(workflows)) {
      res.status(400).json({ error: 'workflows array is required.' });
      return;
    }
    const db = readDb();
    db.emailWorkflows = workflows.map((w) => ({
      id: String(w.id),
      key: w.key,
      name: String(w.name || w.key).trim().slice(0, 100),
      triggerDescription: String(w.triggerDescription || '').trim().slice(0, 260),
      subject: String(w.subject || '').trim().slice(0, 200),
      bodyTemplate: String(w.bodyTemplate || '').trim().slice(0, 2000),
      enabled: Boolean(w.enabled),
      sentCount: Number(w.sentCount) || 0,
      lastTriggeredAt: w.lastTriggeredAt || null,
    }));
    writeDb(db);
    res.json({ workflows: db.emailWorkflows });
  });

  app.post('/api/admin/workflows/test', requireAdmin, async (req: Request, res: Response) => {
    const { workflowId, toEmail } = req.body as { workflowId?: string; toEmail?: string };
    const db = readDb();
    const rule = db.emailWorkflows.find((w) => w.id === workflowId);
    if (!rule) {
      res.status(404).json({ error: 'Workflow rule not found.' });
      return;
    }
    const recipient = (toEmail || db.feeConfig.adminNotificationEmail || DEFAULT_ADMIN_EMAIL).trim();
    const prevEnabled = rule.enabled;
    rule.enabled = true;
    const log = await triggerAutomatedWorkflow(db, rule.key, recipient, {
      fullName: 'Sample Member',
      username: 'Scot99',
      tierName: 'Medium Lot',
      priceUsd: 129,
      daysRemaining: 3,
      payerName: 'Sample Dealer',
      amountUsd: 129,
      purposeLabel: 'Medium Lot Monthly Membership',
      referenceCode: 'PP-TEST99',
      customerName: 'Alex Buyer',
      customerEmail: 'buyer@example.com',
      preferredVehicle: '2024 Porsche 911 GT3',
    });
    rule.enabled = prevEnabled;
    writeDb(db);
    res.json({ log });
  });

  // ADMIN-ONLY: PayPal Payment Gateway Configuration & Ledger
  app.get('/api/admin/payments', requireAdmin, (_req: Request, res: Response) => {
    const db = readDb();
    res.json({
      paymentConfig: {
        ...db.paymentConfig,
        apiCredentialsConfigured: isPayPalApiConfigured(),
      },
      payments: db.payments,
    });
  });

  app.put('/api/admin/payment-config', requireAdmin, (req: Request, res: Response) => {
    const body = req.body as Partial<PaymentGatewayConfig>;
    const db = readDb();

    const next: PaymentGatewayConfig = {
      paypalEnabled:
        typeof body.paypalEnabled === 'boolean'
          ? body.paypalEnabled
          : db.paymentConfig.paypalEnabled,
      paypalEmail:
        typeof body.paypalEmail === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.paypalEmail.trim())
          ? body.paypalEmail.trim().slice(0, 120)
          : typeof body.paypalEmail === 'string' && body.paypalEmail.trim() === ''
            ? ''
            : db.paymentConfig.paypalEmail,
      paypalMeHandle:
        typeof body.paypalMeHandle === 'string'
          ? body.paypalMeHandle.trim().slice(0, 80)
          : db.paymentConfig.paypalMeHandle,
      paypalMode: body.paypalMode === 'live' ? 'live' : 'sandbox',
      paypalProductId: db.paymentConfig.paypalProductId || '',
      apiCredentialsConfigured: isPayPalApiConfigured(),
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    db.paymentConfig = next;
    writeDb(db);
    res.json({ paymentConfig: db.paymentConfig });
  });

  app.patch('/api/admin/payments/:id', requireAdmin, async (req: Request, res: Response) => {
    const { id } = req.params;
    const { status, externalTxNote } = req.body as {
      status?: PaymentStatus;
      externalTxNote?: string;
    };
    const allowedStatuses: PaymentStatus[] = [
      'Pending',
      'Awaiting Confirmation',
      'Paid',
      'Failed',
      'Refunded',
    ];
    if (!status || !allowedStatuses.includes(status)) {
      res.status(400).json({ error: 'Invalid payment status.' });
      return;
    }

    const db = readDb();
    const tx = db.payments.find((p) => p.id === id);
    if (!tx) {
      res.status(404).json({ error: 'Payment transaction not found.' });
      return;
    }

    tx.status = status;
    if (typeof externalTxNote === 'string') {
      tx.externalTxNote = externalTxNote.trim().slice(0, 240);
    }
    tx.updatedAt = new Date().toISOString();

    if (status === 'Paid') {
      if ((tx.purpose === 'tier_small' || tx.purpose === 'tier_medium' || tx.purpose === 'tier_large') && tx.memberId) {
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
          mem.nextBillingAt = new Date(Date.now() + 30 * 86_400_000).toISOString();
          pushMemberNotification(
            db,
            mem.id,
            'billing',
            `PayPal Payment Verified · ${tier.name}`,
            `Admin verified your PayPal payment (${tx.referenceCode}) for ${tier.name} ($${tx.amountUsd}/mo).`
          );
          if (mem.preferences?.emailBillingReceipts !== false) {
            await triggerAutomatedWorkflow(db, 'monthly_receipt', mem.email, {
              payerName: tx.payerName,
              amountUsd: tx.amountUsd,
              purposeLabel: tx.purposeLabel,
              referenceCode: tx.referenceCode,
              tierName: tier.name,
            });
          }
        }
      } else if (tx.purpose === 'featured_boost' && tx.vehicleId) {
        const veh = db.vehicles.find((v) => v.id === tx.vehicleId);
        if (veh) veh.featured = true;
      }
    }

    writeDb(db);
    res.json({ payment: tx });
  });

  app.delete('/api/admin/payments/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    const db = readDb();
    const before = db.payments.length;
    db.payments = db.payments.filter((p) => p.id !== id);
    if (db.payments.length === before) {
      res.status(404).json({ error: 'Payment transaction not found.' });
      return;
    }
    writeDb(db);
    res.json({ deleted: true });
  });

  // ADMIN-ONLY: Edit Vehicle Types Dropdown List
  app.put('/api/admin/vehicle-types', requireAdmin, (req: Request, res: Response) => {
    const { vehicleTypes } = req.body as { vehicleTypes?: string[] };
    if (!Array.isArray(vehicleTypes)) {
      res.status(400).json({ error: 'vehicleTypes array is required.' });
      return;
    }
    const cleaned: string[] = [];
    for (const item of vehicleTypes) {
      const val = String(item || '').trim().slice(0, 60);
      if (val && !cleaned.some((c) => c.toLowerCase() === val.toLowerCase())) {
        cleaned.push(val);
      }
    }
    const db = readDb();
    db.vehicleTypes = cleaned.length > 0 ? cleaned : [...DEFAULT_VEHICLE_TYPES];
    writeDb(db);
    res.json({ vehicleTypes: db.vehicleTypes });
  });

  // ADMIN-ONLY: Change Log & Roadmap Notes
  app.get('/api/admin/changelog', requireAdmin, (_req: Request, res: Response) => {
    const db = readDb();
    res.json({
      entries: db.changelog,
      notes: db.roadmapNotes,
    });
  });

  app.post('/api/admin/notes', requireAdmin, (req: Request, res: Response) => {
    const { text } = req.body as { text?: string };
    if (!text || !text.trim()) {
      res.status(400).json({ error: 'Note text is required.' });
      return;
    }
    const db = readDb();
    const note: RoadmapNoteRecord = {
      id: `note-${Date.now()}`,
      text: text.trim().slice(0, 400),
      completed: false,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    db.roadmapNotes.unshift(note);
    writeDb(db);
    res.status(201).json({ note });
  });

  app.patch('/api/admin/notes/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    const db = readDb();
    const note = db.roadmapNotes.find((n) => n.id === id);
    if (!note) {
      res.status(404).json({ error: 'Note not found.' });
      return;
    }
    note.completed = !note.completed;
    writeDb(db);
    res.json({ note });
  });

  app.delete('/api/admin/notes/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    const db = readDb();
    db.roadmapNotes = db.roadmapNotes.filter((n) => n.id !== id);
    writeDb(db);
    res.json({ deleted: true });
  });

  // ADMIN-ONLY: Members, Trial Devices, Customer Leads, Security Policy & Feed Error Notifications Overview
  app.get('/api/admin/overview', requireAdmin, (_req: Request, res: Response) => {
    const db = readDb();
    res.json({
      members: db.members.map(sanitizeMember),
      trialDevices: db.trialDevices.map((d) => ({
        deviceFingerprintShort: `${d.deviceFingerprintHash.slice(0, 12)}...`,
        ipHashShort: `${d.ipHash.slice(0, 10)}...`,
        firstMemberEmail: d.firstMemberEmail,
        deviceSummary: d.deviceSummary,
        claimedAt: d.claimedAt,
        blockedAttempts: d.blockedAttempts,
        lastBlockedEmail: d.lastBlockedEmail || null,
        lastBlockedAt: d.lastBlockedAt || null,
      })),
      notifications: db.notificationLogs,
      passwordResetDispatches: db.passwordResetDispatches,
      leads: db.leads,
      securityConfig: {
        ...db.securityConfig,
        showDemoVehicles: db.securityConfig.showDemoVehicles !== false,
      },
      botAuditStats: db.botAuditStats,
      paymentConfig: {
        ...db.paymentConfig,
        apiCredentialsConfigured: isPayPalApiConfigured(),
      },
      payments: db.payments,
      tiers: db.tiers,
      demoVehiclesCount: db.vehicles.filter((v) => v.isDemo).length,
      realVehiclesCount: db.vehicles.filter((v) => !v.isDemo).length,
    });
  });

  // ADMIN-ONLY: Update SEO Crawler, Anti-Bot Protection, Demo Inventory & Backend Feature Toggles
  app.put('/api/admin/security-settings', requireAdmin, (req: Request, res: Response) => {
    const body = req.body as Partial<SecurityConfig>;
    const db = readDb();
    db.securityConfig = {
      seoOnlyCrawlers:
        typeof body.seoOnlyCrawlers === 'boolean'
          ? body.seoOnlyCrawlers
          : db.securityConfig.seoOnlyCrawlers,
      strictSiteGate:
        typeof body.strictSiteGate === 'boolean'
          ? body.strictSiteGate
          : db.securityConfig.strictSiteGate,
      formAntiBotEnabled:
        typeof body.formAntiBotEnabled === 'boolean'
          ? body.formAntiBotEnabled
          : db.securityConfig.formAntiBotEnabled,
      aiConciergeEnabled:
        typeof body.aiConciergeEnabled === 'boolean'
          ? body.aiConciergeEnabled
          : db.securityConfig.aiConciergeEnabled,
      videoProxyEnabled:
        typeof body.videoProxyEnabled === 'boolean'
          ? body.videoProxyEnabled
          : db.securityConfig.videoProxyEnabled,
      csvAutofeedEnabled:
        typeof body.csvAutofeedEnabled === 'boolean'
          ? body.csvAutofeedEnabled
          : db.securityConfig.csvAutofeedEnabled,
      showDemoVehicles:
        typeof body.showDemoVehicles === 'boolean'
          ? body.showDemoVehicles
          : db.securityConfig.showDemoVehicles !== false,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    writeDb(db);
    res.json({ securityConfig: db.securityConfig });
  });

  // ADMIN-ONLY: Customer Leads CRM Actions
  app.get('/api/admin/leads', requireAdmin, (_req: Request, res: Response) => {
    const db = readDb();
    res.json({ leads: db.leads });
  });

  app.patch('/api/admin/leads/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    const { status } = req.body as { status?: LeadRecord['status'] };
    if (!status || !['New', 'Contacted', 'Qualified', 'Closed'].includes(status)) {
      res.status(400).json({ error: 'Valid lead status is required.' });
      return;
    }
    const db = readDb();
    const lead = db.leads.find((l) => l.id === id);
    if (!lead) {
      res.status(404).json({ error: 'Lead not found.' });
      return;
    }
    lead.status = status;
    writeDb(db);
    res.json({ lead });
  });

  app.delete('/api/admin/leads/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    const db = readDb();
    db.leads = db.leads.filter((l) => l.id !== id);
    writeDb(db);
    res.json({ deleted: true });
  });

  // ADMIN-ONLY: Persist Theme Studio configuration globally
  app.put('/api/admin/theme', requireAdmin, (req: Request, res: Response) => {
    const { theme } = req.body as { theme?: Record<string, unknown> };
    if (!theme || typeof theme !== 'object') {
      res.status(400).json({ error: 'Theme object is required.' });
      return;
    }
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

    const sanitizedTheme: Record<string, unknown> = {
      ...theme,
      siteLogoUrl: cleanAssetUrl(theme.siteLogoUrl),
      faviconUrl: cleanAssetUrl(theme.faviconUrl),
    };
    const db = readDb();
    db.themeConfig = sanitizedTheme;
    writeDb(db);
    res.json({ theme: db.themeConfig });
  });

  // ADMIN-ONLY: Car Blog Management
  app.get('/api/admin/blog', requireAdmin, (_req: Request, res: Response) => {
    const db = readDb();
    res.json({ posts: db.blogPosts });
  });

  app.post('/api/admin/blog', requireAdmin, (req: Request, res: Response) => {
    const body = req.body as Partial<BlogPostRecord>;
    if (!body.title || !body.content) {
      res.status(400).json({ error: 'Blog title and content are required.' });
      return;
    }
    const db = readDb();
    const wordCount = body.content.trim().split(/\s+/).length;
    const post: BlogPostRecord = {
      id: `blog-${Date.now()}`,
      title: body.title.trim().slice(0, 160),
      slug: body.title
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, ''),
      excerpt:
        (body.excerpt || '').trim().slice(0, 260) ||
        `${body.content.trim().slice(0, 150)}...`,
      content: body.content.trim(),
      coverImage:
        (body.coverImage || '').trim() ||
        '/src/assets/images/hero_showroom_coupe_1795720142971.jpg',
      category: (body.category || 'Automotive Editorial').trim(),
      author: DEFAULT_ADMIN_USERNAME,
      published: body.published !== false,
      readTimeMinutes: Math.max(1, Math.round(wordCount / 180)),
      createdAt: new Date().toISOString().slice(0, 10),
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    db.blogPosts.unshift(post);
    writeDb(db);
    res.status(201).json({ post });
  });

  app.put('/api/admin/blog/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    const body = req.body as Partial<BlogPostRecord>;
    const db = readDb();
    const post = db.blogPosts.find((p) => p.id === id);
    if (!post) {
      res.status(404).json({ error: 'Blog post not found.' });
      return;
    }
    if (typeof body.title === 'string' && body.title.trim()) post.title = body.title.trim();
    if (typeof body.excerpt === 'string') post.excerpt = body.excerpt.trim();
    if (typeof body.content === 'string' && body.content.trim()) {
      post.content = body.content.trim();
      post.readTimeMinutes = Math.max(1, Math.round(post.content.split(/\s+/).length / 180));
    }
    if (typeof body.coverImage === 'string' && body.coverImage.trim()) {
      post.coverImage = body.coverImage.trim();
    }
    if (typeof body.category === 'string' && body.category.trim()) {
      post.category = body.category.trim();
    }
    if (typeof body.published === 'boolean') post.published = body.published;
    post.updatedAt = new Date().toISOString().slice(0, 10);
    writeDb(db);
    res.json({ post });
  });

  app.delete('/api/admin/blog/:id', requireAdmin, (req: Request, res: Response) => {
    const { id } = req.params;
    const db = readDb();
    db.blogPosts = db.blogPosts.filter((p) => p.id !== id);
    writeDb(db);
    res.json({ deleted: true });
  });

  // Helper to collect files recursively for ZIP packaging
  const collectZipEntries = (
    rootDir: string,
    subDir = '',
    excludeRootNames: Set<string> = new Set()
  ): ZipEntryInput[] => {
    const out: ZipEntryInput[] = [];
    const currentDir = subDir ? path.join(rootDir, subDir) : rootDir;
    if (!fs.existsSync(currentDir)) return out;
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const item of entries) {
      if (item.name === 'node_modules' || item.name === '.git') continue;
      if (!subDir && excludeRootNames.has(item.name)) continue;
      const rel = subDir ? `${subDir}/${item.name}` : item.name;
      const full = path.join(rootDir, rel);
      if (item.isDirectory()) {
        out.push(...collectZipEntries(rootDir, rel, excludeRootNames));
      } else if (item.isFile()) {
        const stat = fs.statSync(full);
        out.push({
          path: rel,
          data: fs.readFileSync(full),
          mtime: stat.mtime,
        });
      }
    }
    return out;
  };

  // Version 1 Export: GoDaddy Economy PHP Shared Hosting Edition (Apache + PHP 8 + PayPal, No Node.js Needed)
  app.get('/api/admin/export/static-zip', requireAdmin, (req: Request, res: Response) => {
    try {
      const godaddyOutDir = path.resolve(process.cwd(), 'dist-godaddy');
      const godaddyIndex = path.join(godaddyOutDir, 'index.html');
      if (!fs.existsSync(godaddyIndex)) {
        execSync('npm run build:godaddy', { cwd: process.cwd(), stdio: 'pipe' });
      }
      if (!fs.existsSync(godaddyIndex)) {
        res.status(500).json({ error: 'GoDaddy build output could not be generated.' });
        return;
      }

      const db = readDb();
      const origin = resolvePublicAppOrigin(req);
      const today = new Date().toISOString().slice(0, 10);

      const entries = collectZipEntries(godaddyOutDir);
      const phpDir = path.resolve(process.cwd(), 'php-godaddy');
      if (fs.existsSync(phpDir)) {
        entries.push(...collectZipEntries(phpDir));
      }
      entries.push({
        path: 'api/seed-vehicles.json',
        data: JSON.stringify(DEFAULT_VEHICLES),
      });

      const robotsTxt = !db.securityConfig.seoOnlyCrawlers
        ? ['User-agent: *', 'Allow: /', `Sitemap: ${origin}/sitemap.xml`, ''].join('\n')
        : [
            '# SEO Crawler Policy — Googlebot & Recognized Search Crawlers Only',
            'User-agent: Googlebot',
            'Allow: /',
            '',
            'User-agent: Bingbot',
            'Allow: /',
            '',
            'User-agent: DuckDuckBot',
            'Allow: /',
            '',
            'User-agent: Applebot',
            'Allow: /',
            '',
            'User-agent: GPTBot',
            'Disallow: /',
            '',
            'User-agent: CCBot',
            'Disallow: /',
            '',
            'User-agent: Bytespider',
            'Disallow: /',
            '',
            'User-agent: ClaudeBot',
            'Disallow: /',
            '',
            'User-agent: *',
            'Disallow: /',
            '',
            `Sitemap: ${origin}/sitemap.xml`,
            '',
          ].join('\n');

      const sitemapUrls = [
        { loc: `${origin}/`, lastmod: today, changefreq: 'hourly', priority: '1.0' },
        ...getVisibleVehicles(db).slice(0, 80).map((v) => ({
          loc: `${origin}/?vehicle=${encodeURIComponent(v.id)}`,
          lastmod: (v.createdAt || today).slice(0, 10),
          changefreq: 'daily',
          priority: '0.8',
        })),
      ];
      const sitemapXml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...sitemapUrls.map(
          (u) =>
            `  <url><loc>${escapeHtml(u.loc)}</loc><lastmod>${escapeHtml(u.lastmod)}</lastmod><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`
        ),
        '</urlset>',
      ].join('\n');

      entries.push(
        { path: 'robots.txt', data: robotsTxt },
        { path: 'sitemap.xml', data: sitemapXml }
      );

      const zipBuf = buildZipArchive(entries);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="autogrid-v1-godaddy-php.zip"'
      );
      res.setHeader('Content-Length', String(zipBuf.length));
      res.send(zipBuf);
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? `Failed to build GoDaddy PHP ZIP: ${err.message}`
            : 'Failed to build GoDaddy PHP ZIP.',
      });
    }
  });

  // Version 2 Export: Full-Stack Node.js + Express Edition (VPS / Render / Railway / Cloud Run)
  app.get('/api/admin/export/full-zip', requireAdmin, (_req: Request, res: Response) => {
    try {
      const rootDir = process.cwd();
      const db = readDb();
      const excludeRoot = new Set([
        'node_modules',
        'dist',
        'dist-static',
        '.git',
        'data',
        '.env',
      ]);
      const entries = collectZipEntries(rootDir, '', excludeRoot);

      const fullSiteTitle =
        typeof db.themeConfig?.siteName === 'string' && db.themeConfig.siteName.trim()
          ? db.themeConfig.siteName.trim()
          : 'AutoGrid Global';

      const fullGuide = [
        `${fullSiteTitle} — Version 2: Full Node.js + Express Server Edition`,
        '======================================================================',
        'Requires Node.js 20/22+ (Works on VPS Hosting, Render, Railway, Fly.io, DigitalOcean, Cloud Run).',
        '',
        'INCLUDES ALL BACKEND FEATURES:',
        '- Express backend (server.ts) with persistent JSON database in data/',
        '- Admin TOTP 2FA (Google Authenticator), Fee Rates, Company Branding & Toggle Controls',
        '- Member Portal (Scot99), CSV Upload & Automated Feed Fetch + Error Spreadsheet Emails',
        '- In-Site Video Streaming Proxy (/api/media/stream-video)',
        '- Gemini AI Customer Concierge, Smart Compare AI Verdict & Customer Leads CRM',
        '- Server-side Anti-Bot Protection, IP Rate Limiting, Dynamic /robots.txt & /sitemap.xml',
        '',
        'HOW TO RUN ON A VPS OR NODE.JS HOST:',
        '1. Extract this ZIP on your server.',
        '2. Copy .env.example to .env and fill in GEMINI_API_KEY, ADMIN_USERNAME, ADMIN_PASSCODE, ADMIN_EMAIL, APP_URL.',
        '3. Run: npm install',
        '4. Run: npm run build',
        '5. Start production server on port 3000: NODE_ENV=production npm start',
        '   (Optional: use pm2 -> pm2 start "NODE_ENV=production npm start" --name autogrid)',
        '',
      ].join('\n');

      entries.push({ path: 'DEPLOY-FULL-NODEJS.txt', data: fullGuide });

      const zipBuf = buildZipArchive(entries);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="autogrid-v2-full-nodejs.zip"'
      );
      res.setHeader('Content-Length', String(zipBuf.length));
      res.send(zipBuf);
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? `Failed to build full-stack ZIP: ${err.message}`
            : 'Failed to build full-stack ZIP.',
      });
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
