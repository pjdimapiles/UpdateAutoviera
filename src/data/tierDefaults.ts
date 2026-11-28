import { EmailWorkflowRule, MembershipTierConfig } from '../types/marketplace';

export const DEFAULT_MEMBERSHIP_TIERS: MembershipTierConfig[] = [
  {
    id: 'small',
    name: 'Small Lot',
    tagline: 'For independent traders & boutique micro-lots',
    monthlyPriceUsd: 49,
    maxListings: 15,
    isPopular: false,
    paypalPlanId: '',
    features: [
      {
        id: 'feat-listing-cap',
        label: 'Up to 15 Active Car Listings',
        description:
          'Publish up to 15 live vehicle listings with multi-angle auto-carousel photos and 360° walkaround video.',
        enabled: true,
      },
      {
        id: 'feat-analytics',
        label: 'Member Usage & View Analytics',
        description:
          'Track real-time listing views, buyer inquiry conversion, and inventory slot utilization.',
        enabled: true,
      },
      {
        id: 'feat-branding',
        label: 'Custom Dealership Logo Branding',
        description:
          'Display your dealership or seller emblem across vehicle cards and listing detail pages.',
        enabled: true,
      },
      {
        id: 'feat-csv-manual',
        label: 'Manual CSV Bulk Upload',
        description:
          'Import inventory spreadsheets with instant validation and downloadable error reports.',
        enabled: true,
      },
      {
        id: 'feat-email-workflows',
        label: 'Automated Inquiry & Billing Emails',
        description:
          'Receive instant buyer lead notifications and automated PayPal monthly billing receipts.',
        enabled: true,
      },
      {
        id: 'feat-push-alerts',
        label: 'Browser Push Status Alerts',
        description:
          'Stay notified on your computer or phone when trials end, renewals clear, or leads arrive.',
        enabled: true,
      },
      {
        id: 'feat-csv-autofeed',
        label: 'Automated Website / DMS Feed Sync',
        description:
          'Connect a hosted CSV inventory URL for one-click automated dealer feed synchronization.',
        enabled: false,
      },
      {
        id: 'feat-priority-placement',
        label: 'Priority Showroom Search Placement',
        description:
          'Boost inventory ranking in marketplace search results and verified dealer storefronts.',
        enabled: false,
      },
    ],
  },
  {
    id: 'medium',
    name: 'Medium Lot',
    tagline: 'For growing dealerships & multi-brand showrooms',
    monthlyPriceUsd: 129,
    maxListings: 50,
    isPopular: true,
    paypalPlanId: '',
    features: [
      {
        id: 'feat-listing-cap',
        label: 'Up to 50 Active Car Listings',
        description:
          'Publish up to 50 live vehicle listings with auto-carousel galleries, discount savings badges, and 360° video.',
        enabled: true,
      },
      {
        id: 'feat-analytics',
        label: 'Member Usage & View Analytics',
        description:
          'Track real-time listing views, buyer inquiry conversion, and top-performing vehicle breakdowns.',
        enabled: true,
      },
      {
        id: 'feat-branding',
        label: 'Custom Dealership Logo Branding',
        description:
          'Feature your verified showroom logo across every search result and dealer directory card.',
        enabled: true,
      },
      {
        id: 'feat-csv-manual',
        label: 'Manual CSV Bulk Upload',
        description:
          'Import inventory spreadsheets with instant validation and automated error spreadsheets.',
        enabled: true,
      },
      {
        id: 'feat-email-workflows',
        label: 'Automated Inquiry & Billing Emails',
        description:
          'Automated buyer lead routing, trial reminders, and monthly PayPal billing confirmations.',
        enabled: true,
      },
      {
        id: 'feat-push-alerts',
        label: 'Browser Push Status Alerts',
        description:
          'Instant browser and mobile push notifications for subscription renewals and new leads.',
        enabled: true,
      },
      {
        id: 'feat-csv-autofeed',
        label: 'Automated Website / DMS Feed Sync',
        description:
          'Connect your DMS or dealership website CSV feed URL for one-click inventory syncing.',
        enabled: true,
      },
      {
        id: 'feat-priority-placement',
        label: 'Priority Showroom Search Placement',
        description:
          'Higher visibility across filtered search queries and regional dealership recommendations.',
        enabled: true,
      },
    ],
  },
  {
    id: 'large',
    name: 'Large Lot',
    tagline: 'For high-volume rooftops & multi-location dealer groups',
    monthlyPriceUsd: 299,
    maxListings: null,
    isPopular: false,
    paypalPlanId: '',
    features: [
      {
        id: 'feat-listing-cap',
        label: 'Unlimited Active Car Listings',
        description:
          'Publish unlimited vehicle inventory across multiple lots with full 360° walkaround video hosting.',
        enabled: true,
      },
      {
        id: 'feat-analytics',
        label: 'Executive Fleet & Lead Analytics',
        description:
          'Full 30-day trend telemetry, top-performing stock tables, and buyer inquiry routing insights.',
        enabled: true,
      },
      {
        id: 'feat-branding',
        label: 'Flagship Dealership Storefront & Logo',
        description:
          'Premier verified dealer directory placement with custom showroom logo and bio.',
        enabled: true,
      },
      {
        id: 'feat-csv-manual',
        label: 'Manual CSV Bulk Upload',
        description:
          'High-volume spreadsheet ingestion with automatic model verification and error tracking.',
        enabled: true,
      },
      {
        id: 'feat-email-workflows',
        label: 'Automated Inquiry & Billing Emails',
        description:
          'Priority automated lead alerts, monthly PayPal billing receipts, and account notifications.',
        enabled: true,
      },
      {
        id: 'feat-push-alerts',
        label: 'Browser Push Status Alerts',
        description:
          'Real-time push alerts on desktop and mobile for subscription events and buyer inquiries.',
        enabled: true,
      },
      {
        id: 'feat-csv-autofeed',
        label: 'Automated Website / DMS Feed Sync',
        description:
          'Direct automated website/DMS CSV feed synchronization with dual admin + seller reporting.',
        enabled: true,
      },
      {
        id: 'feat-priority-placement',
        label: 'Top-Tier Featured Rotation',
        description:
          'Maximum search prominence and flagship showroom visibility across global buyer markets.',
        enabled: true,
      },
    ],
  },
];

export const DEFAULT_EMAIL_WORKFLOWS: EmailWorkflowRule[] = [
  {
    id: 'wf-welcome',
    key: 'welcome_trial',
    name: 'Welcome & Trial Started',
    triggerDescription: 'Fires immediately when a new member signs up for Small, Medium, or Large Lot.',
    subject: 'Welcome to {{siteName}} — Your {{tierName}} Membership is Live',
    bodyTemplate:
      'Hi {{fullName}}, your {{tierName}} account (@{{username}}) is ready. Start publishing vehicles or syncing your CSV feed from your Member Dashboard.',
    enabled: true,
    sentCount: 0,
    lastTriggeredAt: null,
  },
  {
    id: 'wf-trial-ending',
    key: 'trial_ending',
    name: 'Free Trial Ending Reminder',
    triggerDescription: 'Reminds trialing members 3 days before their free trial converts to monthly PayPal billing.',
    subject: 'Reminder: Your {{siteName}} {{tierName}} Trial Ends Soon',
    bodyTemplate:
      'Hi {{fullName}}, your free trial on {{tierName}} (${{priceUsd}}/mo) ends in {{daysRemaining}} day(s). Confirm your PayPal recurring billing to keep listings active.',
    enabled: true,
    sentCount: 0,
    lastTriggeredAt: null,
  },
  {
    id: 'wf-receipt',
    key: 'monthly_receipt',
    name: 'PayPal Monthly Billing Receipt',
    triggerDescription: 'Sends a confirmation receipt whenever a PayPal monthly subscription or boost payment is verified.',
    subject: 'Payment Receipt — {{purposeLabel}} (${{amountUsd}} USD)',
    bodyTemplate:
      'Thank you {{payerName}}! Your PayPal payment of ${{amountUsd}} USD (Ref: {{referenceCode}}) has been confirmed. Your {{tierName}} subscription is active.',
    enabled: true,
    sentCount: 0,
    lastTriggeredAt: null,
  },
  {
    id: 'wf-tier-change',
    key: 'tier_upgraded',
    name: 'Tier Upgrade / Plan Change',
    triggerDescription: 'Confirms when a member upgrades or switches between Small, Medium, and Large tiers.',
    subject: 'Membership Updated to {{tierName}} on {{siteName}}',
    bodyTemplate:
      'Hi {{fullName}}, your account has switched to {{tierName}} (${{priceUsd}}/mo). Your updated listing cap is now active.',
    enabled: true,
    sentCount: 0,
    lastTriggeredAt: null,
  },
  {
    id: 'wf-new-lead',
    key: 'new_lead',
    name: 'Instant Buyer Inquiry Alert',
    triggerDescription: 'Routes new vehicle inquiries to the listing owner and admin notification email.',
    subject: 'New Buyer Inquiry for {{preferredVehicle}}',
    bodyTemplate:
      '{{customerName}} ({{customerEmail}}) inquired about {{preferredVehicle}}. Log in to your dashboard to reply promptly.',
    enabled: true,
    sentCount: 0,
    lastTriggeredAt: null,
  },
  {
    id: 'wf-reset',
    key: 'password_reset',
    name: 'Password Reset Security Link',
    triggerDescription: 'Sends single-use 30-minute password recovery links when members request a reset.',
    subject: 'Reset Your {{siteName}} Password',
    bodyTemplate:
      'Click the secure single-use reset link to set a new password for your account. This link expires in 30 minutes.',
    enabled: true,
    sentCount: 0,
    lastTriggeredAt: null,
  },
];
