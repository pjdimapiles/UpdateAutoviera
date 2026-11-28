export type CurrencyCode =
  | 'USD'
  | 'PHP'
  | 'JPY'
  | 'EUR'
  | 'GBP'
  | 'AED'
  | 'AUD'
  | 'CAD'
  | 'SGD';

export type BodyType = string;
export type VehicleCondition = 'New' | 'Used' | 'Certified Pre-Owned';
export type SellerType = 'Dealership' | 'Private Seller';
export type MembershipTierId = 'small' | 'medium' | 'large';

export interface TierFeatureItem {
  id: string;
  label: string;
  description: string;
  enabled: boolean;
}

export interface MembershipTierConfig {
  id: MembershipTierId;
  name: string;
  tagline: string;
  monthlyPriceUsd: number;
  maxListings: number | null;
  isPopular?: boolean;
  paypalPlanId?: string;
  features: TierFeatureItem[];
}

export interface ThemeColors {
  canvas: string;
  surface: string;
  surfaceAlt: string;
  textPrimary: string;
  textMuted: string;
  border: string;
  accent: string;
  accentText: string;
}

export interface ThemeTypography {
  displayFont: string;
  bodyFont: string;
  headingWeight: 500 | 600 | 700;
  baseFontSize: number;
  headingTracking: '-0.03em' | '-0.015em' | '0em' | '0.02em';
}

export interface ThemeLayout {
  cardRadius: number;
  buttonRadius: number;
  gridColumns: 2 | 3;
  carouselIntervalMs: number;
  showHero: boolean;
  logoHeightPx?: number;
}

export interface ThemeConfig {
  presetId: string;
  siteName: string;
  siteLogoUrl?: string;
  faviconUrl?: string;
  heroTitle: string;
  heroSubtitle: string;
  colors: ThemeColors;
  typography: ThemeTypography;
  layout: ThemeLayout;
}

export interface FeeConfig {
  trialDays: number;
  featuredBoostUsd: number;
  adminNotificationEmail: string;
  updatedAt: string;
}

export interface Dealer {
  id: string;
  name: string;
  slug: string;
  country: string;
  city: string;
  lat: number;
  lng: number;
  rating: number;
  reviewCount: number;
  verified: boolean;
  tier: 'Starter' | 'Pro Dealer' | 'Premier';
  phone: string;
  email: string;
  logoUrl?: string;
  description: string;
}

export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  colors: ThemeColors;
  typography: Partial<ThemeTypography>;
}

export interface VehicleListing {
  id: string;
  ownerId?: string;
  stockNumber?: string;
  title: string;
  make: string;
  model: string;
  trim?: string;
  year: number;
  /** Canonical listing price stored strictly in USD ($) */
  price: number;
  /** Optional discounted price stored strictly in USD ($) */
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
  condition: VehicleCondition;
  sellerType: SellerType;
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

export interface FeedErrorRow {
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

export interface NotificationLog {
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

export interface BlogPost {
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

export interface ChangeLogEntry {
  id: string;
  version: string;
  date: string;
  title: string;
  category: 'Architecture' | 'Design System' | 'Media & 360°' | 'Marketplace' | 'Security';
  summary: string;
  items: string[];
}

export interface RoadmapNote {
  id: string;
  text: string;
  completed: boolean;
  createdAt: string;
}

export interface MemberPreferences {
  pushSubscriptionAlerts: boolean;
  emailBillingReceipts: boolean;
  emailLeadAlerts: boolean;
  emailMarketingOptIn: boolean;
  loginAlertsEnabled: boolean;
}

export interface MemberProfile {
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
  trialDaysRemaining: number;
  nextBillingAt?: string | null;
  paypalSubscriptionId?: string | null;
  preferences?: MemberPreferences;
  createdAt: string;
}

export interface MemberNotificationItem {
  id: string;
  memberId: string;
  type: 'subscription' | 'billing' | 'trial' | 'lead' | 'system';
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface MemberAnalyticsSummary {
  activeListings: number;
  maxListings: number | null;
  totalViews: number;
  totalInquiries: number;
  featuredCount: number;
  avgViewsPerListing: number;
  dailySeries: { label: string; views: number; inquiries: number }[];
  topListings: {
    id: string;
    title: string;
    stockNumber?: string;
    price: number;
    views: number;
    inquiries: number;
    featured?: boolean;
  }[];
}

export interface TrialDeviceAudit {
  deviceFingerprintShort: string;
  ipHashShort: string;
  firstMemberEmail: string;
  deviceSummary: string;
  claimedAt: string;
  blockedAttempts: number;
  lastBlockedEmail: string | null;
  lastBlockedAt: string | null;
}

export interface PasswordResetDispatch {
  id: string;
  memberEmail: string;
  memberUsername: string;
  deliveryChannel: 'resend-email' | 'php-mail' | 'admin-preview-outbox';
  deliveryStatus: string;
  expiresAt: string;
  usedAt: string | null;
  previewResetUrl?: string;
  createdAt: string;
}

export type AuthSession =
  | {
      token: string;
      role: 'admin';
      username: string;
      email: string;
    }
  | {
      token: string;
      role: 'member';
      member: MemberProfile;
    };

export type LeadStatus = 'New' | 'Contacted' | 'Qualified' | 'Closed';

export interface CustomerLead {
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
  status: LeadStatus;
  adminEmail: string;
  deliveryChannel: 'resend-email' | 'php-mail' | 'admin-inbox-log';
  deliveryStatus: string;
  createdAt: string;
}

export interface AssistantChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  recommendedVehicleIds?: string[];
  capturedLeadId?: string;
  createdAt: string;
}

export interface SecurityConfig {
  seoOnlyCrawlers: boolean;
  strictSiteGate: boolean;
  formAntiBotEnabled: boolean;
  aiConciergeEnabled: boolean;
  videoProxyEnabled: boolean;
  csvAutofeedEnabled: boolean;
  showDemoVehicles: boolean;
  updatedAt: string;
}

export interface BotAuditStats {
  blockedScraperRequests: number;
  blockedRateLimitRequests: number;
  failedBotChallenges: number;
  verifiedHumanSubmissions: number;
  lastBlockedAgent: string | null;
  lastBlockedAt: string | null;
}

export interface BotChallengeProof {
  challengeId: string;
  answer: string;
  expiresAt: number;
  signature: string;
  startedAt: number;
  honeypot: string;
}

export type PaymentGateway = 'paypal';

export type PaymentPurpose =
  | 'tier_small'
  | 'tier_medium'
  | 'tier_large'
  | 'featured_boost';

export type PaymentStatus =
  | 'Pending'
  | 'Awaiting Confirmation'
  | 'Paid'
  | 'Failed'
  | 'Refunded';

export interface PaymentGatewayConfig {
  paypalEnabled: boolean;
  paypalEmail: string;
  paypalMeHandle: string;
  paypalMode: 'sandbox' | 'live';
  paypalProductId?: string;
  apiCredentialsConfigured?: boolean;
  updatedAt: string;
}

export interface PaymentTransaction {
  id: string;
  referenceCode: string;
  purpose: PaymentPurpose;
  purposeLabel: string;
  tierId?: MembershipTierId;
  billingCycle?: 'monthly' | 'one-time';
  amountUsd: number;
  payerName: string;
  payerEmail: string;
  memberId?: string;
  vehicleId?: string;
  vehicleTitle?: string;
  gatewayUsed: PaymentGateway;
  paypalOrderId?: string;
  paypalSubscriptionId?: string;
  checkoutUrl: string;
  status: PaymentStatus;
  externalTxNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmailWorkflowRule {
  id: string;
  key:
    | 'welcome_trial'
    | 'trial_ending'
    | 'monthly_receipt'
    | 'tier_upgraded'
    | 'new_lead'
    | 'password_reset';
  name: string;
  triggerDescription: string;
  subject: string;
  bodyTemplate: string;
  enabled: boolean;
  sentCount: number;
  lastTriggeredAt: string | null;
}

export interface EmailDispatchLog {
  id: string;
  workflowKey: EmailWorkflowRule['key'];
  toEmail: string;
  subject: string;
  bodyPreview: string;
  provider: 'resend' | 'php-mail' | 'preview-log';
  status: 'sent' | 'logged';
  createdAt: string;
}

export interface AdminAnalyticsSummary {
  mrrUsd: number;
  activeMembers: number;
  trialingMembers: number;
  totalVehicles: number;
  totalViews: number;
  totalLeads: number;
  totalRevenueUsd: number;
  tierBreakdown: { tierId: MembershipTierId; count: number }[];
}

