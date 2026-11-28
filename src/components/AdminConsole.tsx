import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Bot,
  Building2,
  CheckCircle2,
  CreditCard,
  DollarSign,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Layers,
  ListFilter,
  Mail,
  Package,
  Palette,
  PenSquare,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Server,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import { DEFAULT_VEHICLE_TYPES } from '../data/initialData';
import {
  AdminAnalyticsSummary,
  BlogPost,
  BotAuditStats,
  ChangeLogEntry,
  CustomerLead,
  EmailDispatchLog,
  EmailWorkflowRule,
  FeeConfig,
  LeadStatus,
  MemberProfile,
  MembershipTierConfig,
  NotificationLog,
  PasswordResetDispatch,
  PaymentGatewayConfig,
  PaymentStatus,
  PaymentTransaction,
  RoadmapNote,
  SecurityConfig,
  ThemeConfig,
  TierFeatureItem,
  TrialDeviceAudit,
} from '../types/marketplace';
import { optimizeUploadedImage } from '../utils/imageOptimizer';
import { ChangeLogPanel } from './ChangeLogPanel';

export type AdminTab =
  | 'changelog'
  | 'analytics'
  | 'studio'
  | 'tiers'
  | 'payments'
  | 'types'
  | 'blog'
  | 'leads'
  | 'members'
  | 'security'
  | 'deploy';

interface AdminConsoleProps {
  token: string;
  theme: ThemeConfig;
  feeConfig: FeeConfig;
  tiers: MembershipTierConfig[];
  vehicleTypes: string[];
  initialTab?: AdminTab;
  onUpdateTheme: (next: ThemeConfig) => void;
  onUpdateFees: (next: FeeConfig) => void;
  onUpdateTiers: (next: MembershipTierConfig[]) => void;
  onUpdateVehicleTypes: (types: string[]) => void;
  onBlogChanged: () => Promise<void>;
  onOpenThemeStudio: () => void;
  onOpenPreviewResetUrl?: (url: string) => void;
  onUpdateSecurityConfig?: (next: SecurityConfig) => void;
}

const BLOG_COVER_OPTIONS = [
  { label: 'Showroom Coupe', value: '/src/assets/images/hero_showroom_coupe_1795720142971.jpg' },
  { label: 'Porsche 911 Front', value: '/src/assets/images/porsche_gt3_front_1795720143595.jpg' },
  { label: 'Luxury Cockpit Interior', value: '/src/assets/images/porsche_gt3_interior_1795720144287.jpg' },
  { label: 'Luxury Flagship SUV', value: '/src/assets/images/landcruiser_suv_exterior_1795720144081.jpg' },
  { label: 'Classic JDM NSX', value: '/src/assets/images/jdm_nsx_classic_1795720144644.jpg' },
  { label: 'Performance EV Sedan', value: '/src/assets/images/taycan_ev_sedan_1795720145245.jpg' },
];

export const AdminConsole: React.FC<AdminConsoleProps> = ({
  token,
  theme,
  feeConfig,
  tiers,
  vehicleTypes,
  initialTab = 'changelog',
  onUpdateTheme,
  onUpdateFees,
  onUpdateTiers,
  onUpdateVehicleTypes,
  onBlogChanged,
  onOpenThemeStudio,
  onOpenPreviewResetUrl,
  onUpdateSecurityConfig,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [entries, setEntries] = useState<ChangeLogEntry[]>([]);
  const [notes, setNotes] = useState<RoadmapNote[]>([]);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [trialDevices, setTrialDevices] = useState<TrialDeviceAudit[]>([]);
  const [notifications, setNotifications] = useState<NotificationLog[]>([]);
  const [resetDispatches, setResetDispatches] = useState<PasswordResetDispatch[]>([]);
  const [leads, setLeads] = useState<CustomerLead[]>([]);
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [themeSavedMsg, setThemeSavedMsg] = useState('');

  // Company Name, Logo, Favicon & Logo Height state
  const [companyNameDraft, setCompanyNameDraft] = useState(theme.siteName);
  const [companyTaglineDraft, setCompanyTaglineDraft] = useState(theme.heroSubtitle);
  const [siteLogoDraft, setSiteLogoDraft] = useState(theme.siteLogoUrl || '');
  const [faviconDraft, setFaviconDraft] = useState(theme.faviconUrl || '');
  const [logoHeightDraft, setLogoHeightDraft] = useState(theme.layout.logoHeightPx || 40);
  const [brandMediaBusy, setBrandMediaBusy] = useState<'logo' | 'favicon' | null>(null);
  const [companySaving, setCompanySaving] = useState(false);
  const [companySavedMsg, setCompanySavedMsg] = useState('');

  // SEO Crawler & Anti-Bot Protection state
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
  const [demoVehiclesCount, setDemoVehiclesCount] = useState(100);
  const [realVehiclesCount, setRealVehiclesCount] = useState(0);
  const [botStats, setBotStats] = useState<BotAuditStats>({
    blockedScraperRequests: 0,
    blockedRateLimitRequests: 0,
    failedBotChallenges: 0,
    verifiedHumanSubmissions: 0,
    lastBlockedAgent: null,
    lastBlockedAt: null,
  });
  const [securitySaving, setSecuritySaving] = useState(false);
  const [securitySavedMsg, setSecuritySavedMsg] = useState('');
  const [exportBusy, setExportBusy] = useState<'static' | 'full' | null>(null);
  const [exportMsg, setExportMsg] = useState('');
  const [exportError, setExportError] = useState('');

  // Fee Rates + Dynamic Tiers & Feature Matrix state
  const [feeDraft, setFeeDraft] = useState<FeeConfig>(feeConfig);
  const [feeSavedMsg, setFeeSavedMsg] = useState('');
  const [feeSaving, setFeeSaving] = useState(false);

  const [tiersDraft, setTiersDraft] = useState<MembershipTierConfig[]>(tiers);
  const [tiersSaving, setTiersSaving] = useState(false);
  const [tiersMsg, setTiersMsg] = useState('');
  const [newFeatureLabelByTier, setNewFeatureLabelByTier] = useState<Record<string, string>>({});
  const [newFeatureDescByTier, setNewFeatureDescByTier] = useState<Record<string, string>>({});

  // PayPal-Only Payment Gateway state
  const [paymentConfigDraft, setPaymentConfigDraft] = useState<PaymentGatewayConfig>({
    paypalEnabled: true,
    paypalMode: 'live',
    paypalEmail: feeConfig.adminNotificationEmail || 'pj.dimapiles@gmail.com',
    paypalMeHandle: '',
    paypalProductId: '',
    apiCredentialsConfigured: false,
    updatedAt: '',
  });
  const [payments, setPayments] = useState<PaymentTransaction[]>([]);
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [paypalSyncBusy, setPaypalSyncBusy] = useState(false);
  const [paymentSavedMsg, setPaymentSavedMsg] = useState('');
  const [paymentErrorMsg, setPaymentErrorMsg] = useState('');

  // Platform Analytics & Automated Email Workflows state
  const [analytics, setAnalytics] = useState<AdminAnalyticsSummary | null>(null);
  const [workflowsDraft, setWorkflowsDraft] = useState<EmailWorkflowRule[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailDispatchLog[]>([]);
  const [workflowSaving, setWorkflowSaving] = useState(false);
  const [workflowMsg, setWorkflowMsg] = useState('');
  const [workflowTestEmail, setWorkflowTestEmail] = useState(feeConfig.adminNotificationEmail || '');

  // Vehicle Types dropdown editor state
  const [typesDraft, setTypesDraft] = useState<string[]>(vehicleTypes);
  const [newTypeInput, setNewTypeInput] = useState('');
  const [typesSaving, setTypesSaving] = useState(false);
  const [typesMsg, setTypesMsg] = useState('');

  // Car Blog form state
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [postTitle, setPostTitle] = useState('');
  const [postCategory, setPostCategory] = useState('Buyer Guides');
  const [postCoverImage, setPostCoverImage] = useState(BLOG_COVER_OPTIONS[0].value);
  const [postExcerpt, setPostExcerpt] = useState('');
  const [postContent, setPostContent] = useState('');
  const [postPublished, setPostPublished] = useState(true);
  const [blogSaving, setBlogSaving] = useState(false);
  const [blogMsg, setBlogMsg] = useState('');

  // 2FA Authenticator state
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [mfaSetupData, setMfaSetupData] = useState<{
    qrDataUrl: string;
    manualSecret: string;
  } | null>(null);
  const [mfaCodeInput, setMfaCodeInput] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaMsg, setMfaMsg] = useState('');
  const [mfaError, setMfaError] = useState('');

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setFeeDraft(feeConfig);
  }, [feeConfig]);

  useEffect(() => {
    setTiersDraft(tiers);
  }, [tiers]);

  useEffect(() => {
    setTypesDraft(vehicleTypes);
  }, [vehicleTypes]);

  useEffect(() => {
    setCompanyNameDraft(theme.siteName);
    setCompanyTaglineDraft(theme.heroSubtitle);
    setSiteLogoDraft(theme.siteLogoUrl || '');
    setFaviconDraft(theme.faviconUrl || '');
    setLogoHeightDraft(theme.layout.logoHeightPx || 40);
  }, [
    theme.siteName,
    theme.heroSubtitle,
    theme.siteLogoUrl,
    theme.faviconUrl,
    theme.layout.logoHeightPx,
  ]);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [chgRes, ovRes, blogRes, mfaRes, analyticsRes, wfRes] = await Promise.all([
        fetch('/api/admin/changelog', { headers }),
        fetch('/api/admin/overview', { headers }),
        fetch('/api/admin/blog', { headers }),
        fetch('/api/admin/mfa/status', { headers }),
        fetch('/api/admin/analytics', { headers }),
        fetch('/api/admin/workflows', { headers }),
      ]);

      if (!chgRes.ok || !ovRes.ok) {
        setErrorMsg('Admin session expired or unauthorized.');
        return;
      }

      const chgData = (await chgRes.json()) as {
        entries: ChangeLogEntry[];
        notes: RoadmapNote[];
      };
      const ovData = (await ovRes.json()) as {
        members: MemberProfile[];
        trialDevices: TrialDeviceAudit[];
        notifications: NotificationLog[];
        passwordResetDispatches?: PasswordResetDispatch[];
        leads?: CustomerLead[];
        securityConfig?: SecurityConfig;
        botAuditStats?: BotAuditStats;
        paymentConfig?: PaymentGatewayConfig;
        payments?: PaymentTransaction[];
        tiers?: MembershipTierConfig[];
        demoVehiclesCount?: number;
        realVehiclesCount?: number;
      };
      const blogData = blogRes.ok ? ((await blogRes.json()) as { posts: BlogPost[] }) : { posts: [] };
      const mfaData = mfaRes.ok ? ((await mfaRes.json()) as { enabled: boolean }) : { enabled: false };

      setEntries(chgData.entries || []);
      setNotes(chgData.notes || []);
      setMembers(ovData.members || []);
      setTrialDevices(ovData.trialDevices || []);
      setNotifications(ovData.notifications || []);
      setResetDispatches(ovData.passwordResetDispatches || []);
      setLeads(ovData.leads || []);
      if (ovData.paymentConfig) setPaymentConfigDraft(ovData.paymentConfig);
      if (Array.isArray(ovData.payments)) setPayments(ovData.payments);
      if (Array.isArray(ovData.tiers) && ovData.tiers.length > 0) {
        setTiersDraft(ovData.tiers);
      }
      if (ovData.securityConfig) {
        setSecurityConfig({
          ...ovData.securityConfig,
          showDemoVehicles: ovData.securityConfig.showDemoVehicles !== false,
        });
      }
      if (typeof ovData.demoVehiclesCount === 'number') {
        setDemoVehiclesCount(ovData.demoVehiclesCount);
      }
      if (typeof ovData.realVehiclesCount === 'number') {
        setRealVehiclesCount(ovData.realVehiclesCount);
      }
      if (ovData.botAuditStats) setBotStats(ovData.botAuditStats);
      setBlogPosts(blogData.posts || []);
      setMfaEnabled(Boolean(mfaData.enabled));

      if (analyticsRes.ok) {
        const aData = (await analyticsRes.json()) as { analytics?: AdminAnalyticsSummary };
        if (aData.analytics) setAnalytics(aData.analytics);
      }
      if (wfRes.ok) {
        const wData = (await wfRes.json()) as {
          workflows?: EmailWorkflowRule[];
          logs?: EmailDispatchLog[];
        };
        if (Array.isArray(wData.workflows)) setWorkflowsDraft(wData.workflows);
        if (Array.isArray(wData.logs)) setEmailLogs(wData.logs);
      }
    } catch {
      setErrorMsg('Failed to load admin console data.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const handleAddNote = async (text: string) => {
    const res = await fetch('/api/admin/notes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ text }),
    });
    if (res.ok) {
      const data = (await res.json()) as { note: RoadmapNote };
      setNotes((prev) => [data.note, ...prev]);
    }
  };

  const handleToggleNote = async (id: string) => {
    const res = await fetch(`/api/admin/notes/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = (await res.json()) as { note: RoadmapNote };
      setNotes((prev) => prev.map((n) => (n.id === id ? data.note : n)));
    }
  };

  const handleDeleteNote = async (id: string) => {
    const res = await fetch(`/api/admin/notes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setNotes((prev) => prev.filter((n) => n.id !== id));
    }
  };

  const handlePublishGlobalTheme = async () => {
    setThemeSavedMsg('');
    const res = await fetch('/api/admin/theme', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ theme }),
    });
    if (res.ok) {
      setThemeSavedMsg('Theme saved globally for all site visitors.');
      window.setTimeout(() => setThemeSavedMsg(''), 3500);
    }
  };

  const sanitizeBrandAssetUrl = (val: string): string => {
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

  const handleBrandImageUpload = async (
    target: 'logo' | 'favicon',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBrandMediaBusy(target);
    setCompanySavedMsg('');
    setErrorMsg('');
    try {
      // Handle .ico files cleanly via FileReader if canvas doesn't decode .ico
      if (file.name.toLowerCase().endsWith('.ico') || file.type === 'image/x-icon' || file.type === 'image/vnd.microsoft.icon') {
        if (file.size > 512 * 1024) {
          setErrorMsg('Favicon .ico file must be under 512 KB.');
          return;
        }
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Failed to read file')));
          reader.onerror = () => reject(new Error('Failed to read file'));
          reader.readAsDataURL(file);
        });
        if (target === 'logo') setSiteLogoDraft(dataUrl);
        else setFaviconDraft(dataUrl);
      } else {
        const result = await optimizeUploadedImage(file, {
          maxWidth: target === 'logo' ? 480 : 128,
          maxHeight: target === 'logo' ? 480 : 128,
          targetMaxBytes: target === 'logo' ? 220 * 1024 : 96 * 1024,
        });
        if (target === 'logo') setSiteLogoDraft(result.dataUrl);
        else setFaviconDraft(result.dataUrl);
      }
      setCompanySavedMsg(
        `${target === 'logo' ? 'Logo' : 'Favicon'} ready — click "Save Branding & Company Info" below to publish it.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not process image file.');
    } finally {
      setBrandMediaBusy(null);
    }
  };

  const handleSaveCompanyName = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = companyNameDraft.trim();
    if (!cleanName) return;
    setCompanySaving(true);
    setCompanySavedMsg('');
    setErrorMsg('');
    const nextLogoUrl = sanitizeBrandAssetUrl(siteLogoDraft);
    const nextFaviconUrl = sanitizeBrandAssetUrl(faviconDraft);
    if ((siteLogoDraft.trim() && !nextLogoUrl) || (faviconDraft.trim() && !nextFaviconUrl)) {
      setCompanySaving(false);
      setErrorMsg('Logo and Favicon URLs must start with https://, http://, /, or be an uploaded image.');
      return;
    }
    const nextTheme: ThemeConfig = {
      ...theme,
      siteName: cleanName,
      heroSubtitle: companyTaglineDraft.trim() || theme.heroSubtitle,
      siteLogoUrl: nextLogoUrl,
      faviconUrl: nextFaviconUrl,
      layout: {
        ...theme.layout,
        logoHeightPx: Math.max(28, Math.min(56, Number(logoHeightDraft) || 40)),
      },
    };
    try {
      const res = await fetch('/api/admin/theme', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ theme: nextTheme }),
      });
      const data = (await res.json()) as { theme?: ThemeConfig; error?: string };
      if (res.ok) {
        const savedTheme = data.theme || nextTheme;
        onUpdateTheme(savedTheme);
        setSiteLogoDraft(savedTheme.siteLogoUrl || '');
        setFaviconDraft(savedTheme.faviconUrl || '');
        setCompanySavedMsg(
          `Saved "${cleanName}" branding (company name, top-left logo, and browser favicon) globally.`
        );
      } else {
        setErrorMsg(data.error || 'Could not save branding settings.');
      }
    } finally {
      setCompanySaving(false);
    }
  };

  const handleSaveSecuritySettings = async (nextConfig: SecurityConfig) => {
    setSecuritySaving(true);
    setSecuritySavedMsg('');
    try {
      const res = await fetch('/api/admin/security-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(nextConfig),
      });
      const data = (await res.json()) as { securityConfig?: SecurityConfig };
      if (res.ok && data.securityConfig) {
        setSecurityConfig(data.securityConfig);
        onUpdateSecurityConfig?.(data.securityConfig);
        setSecuritySavedMsg('SEO crawler, anti-bot & backend module settings saved.');
      }
    } finally {
      setSecuritySaving(false);
    }
  };

  const handleSaveFees = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeeSaving(true);
    setFeeSavedMsg('');
    try {
      const res = await fetch('/api/admin/fees', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(feeDraft),
      });
      const data = await res.json();
      if (res.ok && data.fees) {
        onUpdateFees(data.fees);
        setFeeSavedMsg('Trial days, featured boost rate & admin alert email saved.');
      }
    } finally {
      setFeeSaving(false);
    }
  };

  const handleSaveTiers = async () => {
    setTiersSaving(true);
    setTiersMsg('');
    try {
      const res = await fetch('/api/admin/tiers', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ tiers: tiersDraft }),
      });
      const data = (await res.json()) as { tiers?: MembershipTierConfig[]; error?: string };
      if (!res.ok || !Array.isArray(data.tiers)) {
        setTiersMsg(data.error || 'Could not save membership tiers.');
        return;
      }
      setTiersDraft(data.tiers);
      onUpdateTiers(data.tiers);
      setTiersMsg('Small / Medium / Large tier pricing, descriptions & feature toggles saved live.');
    } catch {
      setTiersMsg('Network error saving membership tiers.');
    } finally {
      setTiersSaving(false);
    }
  };

  const handleSavePaymentConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentSaving(true);
    setPaymentSavedMsg('');
    setPaymentErrorMsg('');
    try {
      const res = await fetch('/api/admin/payment-config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(paymentConfigDraft),
      });
      const data = (await res.json()) as {
        paymentConfig?: PaymentGatewayConfig;
        error?: string;
      };
      if (!res.ok || !data.paymentConfig) {
        setPaymentErrorMsg(data.error || 'Could not save PayPal settings.');
        return;
      }
      setPaymentConfigDraft(data.paymentConfig);
      setPaymentSavedMsg('PayPal recurring billing configuration saved globally.');
    } catch {
      setPaymentErrorMsg('Network error saving PayPal settings.');
    } finally {
      setPaymentSaving(false);
    }
  };

  const handleSyncPayPalPlans = async () => {
    setPaypalSyncBusy(true);
    setPaymentSavedMsg('');
    setPaymentErrorMsg('');
    try {
      const res = await fetch('/api/admin/paypal/sync-plans', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as {
        tiers?: MembershipTierConfig[];
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setPaymentErrorMsg(data.error || 'Could not sync PayPal Billing Plans.');
        return;
      }
      if (Array.isArray(data.tiers)) {
        setTiersDraft(data.tiers);
        onUpdateTiers(data.tiers);
      }
      setPaymentSavedMsg(data.message || 'PayPal Billing Plans synced for all membership tiers.');
    } catch {
      setPaymentErrorMsg('Network error syncing PayPal Billing Plans.');
    } finally {
      setPaypalSyncBusy(false);
    }
  };

  const handleSaveWorkflows = async () => {
    setWorkflowSaving(true);
    setWorkflowMsg('');
    try {
      const res = await fetch('/api/admin/workflows', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ workflows: workflowsDraft }),
      });
      const data = (await res.json()) as { workflows?: EmailWorkflowRule[]; error?: string };
      if (!res.ok || !data.workflows) {
        setWorkflowMsg(data.error || 'Could not save workflows.');
        return;
      }
      setWorkflowsDraft(data.workflows);
      setWorkflowMsg('Automated email workflows saved.');
    } finally {
      setWorkflowSaving(false);
    }
  };

  const handleSendTestWorkflow = async (workflowId: string) => {
    setWorkflowSaving(true);
    setWorkflowMsg('');
    try {
      const res = await fetch('/api/admin/workflows/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          workflowId,
          toEmail: workflowTestEmail || feeDraft.adminNotificationEmail,
        }),
      });
      const data = (await res.json()) as { log?: EmailDispatchLog; error?: string };
      if (!res.ok) {
        setWorkflowMsg(data.error || 'Failed to send test workflow email.');
        return;
      }
      if (data.log) setEmailLogs((prev) => [data.log!, ...prev]);
      setWorkflowMsg(`Test email processed: ${data.log?.status || 'Logged'}`);
    } finally {
      setWorkflowSaving(false);
    }
  };

  const handleUpdatePaymentStatus = async (id: string, status: PaymentStatus) => {
    const res = await fetch(`/api/admin/payments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const data = (await res.json()) as { payment?: PaymentTransaction };
      if (data.payment) {
        setPayments((prev) => prev.map((p) => (p.id === id ? data.payment! : p)));
      }
    }
  };

  const handleDeletePayment = async (id: string) => {
    const res = await fetch(`/api/admin/payments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setPayments((prev) => prev.filter((p) => p.id !== id));
    }
  };

  const handleAddVehicleType = () => {
    const clean = newTypeInput.trim();
    if (!clean) return;
    if (typesDraft.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setTypesMsg(`"${clean}" is already in the Vehicle Types dropdown.`);
      return;
    }
    setTypesDraft((prev) => [...prev, clean]);
    setNewTypeInput('');
    setTypesMsg('');
  };

  const handleSaveVehicleTypes = async () => {
    setTypesSaving(true);
    setTypesMsg('');
    try {
      const res = await fetch('/api/admin/vehicle-types', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ vehicleTypes: typesDraft }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.vehicleTypes)) {
        setTypesDraft(data.vehicleTypes);
        onUpdateVehicleTypes(data.vehicleTypes);
        setTypesMsg('Vehicle Types dropdown saved globally across Browse Cars & Seller forms.');
      } else {
        setTypesMsg(data.error || 'Could not update Vehicle Types list.');
      }
    } finally {
      setTypesSaving(false);
    }
  };

  const resetBlogEditor = () => {
    setEditingPostId(null);
    setPostTitle('');
    setPostCategory('Buyer Guides');
    setPostCoverImage(BLOG_COVER_OPTIONS[0].value);
    setPostExcerpt('');
    setPostContent('');
    setPostPublished(true);
  };

  const handleSaveBlogPost = async (e: React.FormEvent) => {
    e.preventDefault();
    setBlogSaving(true);
    setBlogMsg('');
    try {
      const url = editingPostId
        ? `/api/admin/blog/${encodeURIComponent(editingPostId)}`
        : '/api/admin/blog';
      const res = await fetch(url, {
        method: editingPostId ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: postTitle,
          category: postCategory,
          coverImage: postCoverImage,
          excerpt: postExcerpt,
          content: postContent,
          published: postPublished,
        }),
      });
      if (res.ok) {
        resetBlogEditor();
        await loadAdminData();
        await onBlogChanged();
        setBlogMsg(editingPostId ? 'Blog article updated.' : 'New blog article published.');
      }
    } finally {
      setBlogSaving(false);
    }
  };

  const handleDeleteBlogPost = async (id: string) => {
    const res = await fetch(`/api/admin/blog/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setBlogPosts((prev) => prev.filter((p) => p.id !== id));
      await onBlogChanged();
    }
  };

  const handleStartMfaSetup = async () => {
    setMfaBusy(true);
    setMfaError('');
    setMfaMsg('');
    try {
      const res = await fetch('/api/admin/mfa/setup', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setMfaSetupData({
          qrDataUrl: data.qrDataUrl,
          manualSecret: data.manualSecret,
        });
      }
    } finally {
      setMfaBusy(false);
    }
  };

  const handleVerifyEnableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaBusy(true);
    setMfaError('');
    try {
      const res = await fetch('/api/admin/mfa/verify-enable', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ totpCode: mfaCodeInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMfaError(data.error || 'Invalid 6-digit code.');
        return;
      }
      setMfaEnabled(true);
      setMfaSetupData(null);
      setMfaCodeInput('');
      setMfaMsg('Authenticator 2FA is now enabled for Admin sign-ins.');
    } finally {
      setMfaBusy(false);
    }
  };

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaBusy(true);
    setMfaError('');
    try {
      const res = await fetch('/api/admin/mfa/disable', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ totpCode: mfaCodeInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMfaError(data.error || 'Could not disable 2FA.');
        return;
      }
      setMfaEnabled(false);
      setMfaCodeInput('');
      setMfaMsg('Authenticator 2FA has been disabled.');
    } finally {
      setMfaBusy(false);
    }
  };

  const downloadCsv = (csvContent: string, filename: string) => {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUpdateLeadStatus = async (leadId: string, status: LeadStatus) => {
    const res = await fetch(`/api/admin/leads/${encodeURIComponent(leadId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const data = (await res.json()) as { lead: CustomerLead };
      setLeads((prev) => prev.map((l) => (l.id === leadId ? data.lead : l)));
    }
  };

  const handleDeleteLead = async (leadId: string) => {
    const res = await fetch(`/api/admin/leads/${encodeURIComponent(leadId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setLeads((prev) => prev.filter((l) => l.id !== leadId));
    }
  };

  const handleExportLeadsCsv = () => {
    const header =
      'Date,Customer Name,Email,Phone,Preferred Vehicle,Budget USD,Country,Status,Source,Notes';
    const esc = (v: string | number | undefined) =>
      `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = leads.map((l) =>
      [
        l.createdAt.slice(0, 16).replace('T', ' '),
        l.customerName,
        l.customerEmail,
        l.customerPhone,
        l.preferredVehicle,
        l.budgetUsd || '',
        l.country,
        l.status,
        l.source,
        l.notes,
      ]
        .map(esc)
        .join(',')
    );
    downloadCsv([header, ...rows].join('\n'), 'autogrid-customer-leads.csv');
  };

  const handleDownloadPackageZip = async (version: 'static' | 'full') => {
    setExportBusy(version);
    setExportMsg('');
    setExportError('');
    const endpoint =
      version === 'static'
        ? '/api/admin/export/static-zip'
        : '/api/admin/export/full-zip';
    const filename =
      version === 'static'
        ? 'autogrid-v1-static-hosting.zip'
        : 'autogrid-v2-full-nodejs.zip';
    try {
      const res = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setExportError(data.error || `Failed to download ${filename}.`);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setExportMsg(`Downloaded ${filename} successfully.`);
    } catch {
      setExportError(`Network error downloading ${filename}.`);
    } finally {
      setExportBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1160px] space-y-6 py-4">
      <div
        className="flex flex-wrap items-end justify-between gap-4 border-b pb-5"
        style={{ borderColor: 'var(--border-color)' }}
      >
        <div className="space-y-2">
          <span className="text-xs font-medium block" style={{ color: 'var(--accent)' }}>
            Private Owner Workspace · PeteCetera99
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl sm:text-3xl" style={{ color: 'var(--text-primary)' }}>
              Admin Console
            </h1>
            <button
              type="button"
              disabled={securitySaving}
              onClick={() =>
                void handleSaveSecuritySettings({
                  ...securityConfig,
                  showDemoVehicles: !securityConfig.showDemoVehicles,
                })
              }
              className="inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-60 transition-opacity hover:opacity-85"
              style={{
                backgroundColor: securityConfig.showDemoVehicles
                  ? 'var(--bg-surface-alt)'
                  : 'var(--accent)',
                borderColor: 'var(--border-color)',
                color: securityConfig.showDemoVehicles
                  ? 'var(--text-primary)'
                  : 'var(--accent-fg)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              {securityConfig.showDemoVehicles ? (
                <>
                  <EyeOff className="h-3.5 w-3.5 text-red-600" />
                  <span>Disable All Demo Cars ({demoVehiclesCount})</span>
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  <span>Re-Enable Demo Cars ({demoVehiclesCount})</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div
          className="flex items-center gap-1 overflow-x-auto border p-1"
          style={{
            backgroundColor: 'var(--bg-surface-alt)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-btn)',
          }}
        >
          {[
            { id: 'analytics', label: 'Analytics & Emails', icon: BarChart3 },
            { id: 'tiers', label: 'Tiers & Features', icon: Layers },
            { id: 'payments', label: `PayPal (${payments.length})`, icon: CreditCard },
            { id: 'studio', label: 'Branding & Logo', icon: Palette },
            { id: 'types', label: `Types (${typesDraft.length})`, icon: ListFilter },
            { id: 'blog', label: `Blog (${blogPosts.length})`, icon: BookOpen },
            { id: 'leads', label: `Leads (${leads.length})`, icon: UserCheck },
            { id: 'members', label: `Members (${members.length})`, icon: Users },
            { id: 'security', label: 'Security', icon: ShieldCheck },
            { id: 'deploy', label: 'Deploy ZIPs', icon: Package },
            { id: 'changelog', label: 'Change Log', icon: FileText },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id as AdminTab)}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 px-3 py-2 text-xs font-medium cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                  borderRadius: 'calc(var(--radius-btn) - 2px)',
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {errorMsg && (
        <div
          className="border px-4 py-3 text-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: '#dc2626',
            color: '#dc2626',
            borderRadius: 'var(--radius-btn)',
          }}
        >
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div
          className="border p-10 text-center text-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)',
            color: 'var(--text-muted)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          Loading protected admin workspace...
        </div>
      ) : (
        <>
          {activeTab === 'changelog' && (
            <ChangeLogPanel
              entries={entries}
              notes={notes}
              onAddNote={handleAddNote}
              onToggleNote={handleToggleNote}
              onDeleteNote={handleDeleteNote}
            />
          )}

          {/* TAB: ANALYTICS & AUTOMATED EMAIL WORKFLOWS */}
          {activeTab === 'analytics' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  {
                    label: 'Estimated MRR',
                    value: `$${(analytics?.mrrUsd ?? 0).toLocaleString()}`,
                    sub: 'Monthly recurring USD',
                  },
                  {
                    label: 'Active Members',
                    value: String(analytics?.activeMembers ?? members.filter((m) => m.status === 'active').length),
                    sub: `${analytics?.trialingMembers ?? members.filter((m) => m.status === 'trialing').length} in trial`,
                  },
                  {
                    label: 'Total Vehicles',
                    value: String(analytics?.totalVehicles ?? demoVehiclesCount + realVehiclesCount),
                    sub: `${realVehiclesCount} member cars`,
                  },
                  {
                    label: 'Total Views',
                    value: (analytics?.totalViews ?? 0).toLocaleString(),
                    sub: 'Listing opens',
                  },
                  {
                    label: 'Buyer Inquiries',
                    value: (analytics?.totalLeads ?? leads.length).toLocaleString(),
                    sub: 'Captured leads',
                  },
                  {
                    label: 'PayPal Revenue',
                    value: `$${(analytics?.totalRevenueUsd ?? 0).toLocaleString()}`,
                    sub: 'Verified Paid',
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="border p-4 space-y-1"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-card)',
                    }}
                  >
                    <span className="text-[11px] block" style={{ color: 'var(--text-muted)' }}>
                      {stat.label}
                    </span>
                    <span className="font-display text-xl tabular-nums block" style={{ color: 'var(--text-primary)' }}>
                      {stat.value}
                    </span>
                    <span className="text-[11px] block" style={{ color: 'var(--text-muted)' }}>
                      {stat.sub}
                    </span>
                  </div>
                ))}
              </div>

              {/* Tier Breakdown Bar */}
              <section
                className="border p-6 space-y-4"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-card)',
                }}
              >
                <h2 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                  Member Distribution by Tier
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {tiersDraft.map((t) => {
                    const count =
                      analytics?.tierBreakdown?.find((b) => b.tierId === t.id)?.count ??
                      members.filter((m) => (m.tier || 'medium') === t.id).length;
                    return (
                      <div
                        key={t.id}
                        className="border p-4 flex items-center justify-between"
                        style={{
                          backgroundColor: 'var(--bg-surface-alt)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        <div>
                          <div className="text-sm font-semibold">{t.name}</div>
                          <div className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                            ${t.monthlyPriceUsd}/mo · {t.maxListings === null ? 'Unlimited' : `${t.maxListings} cars`}
                          </div>
                        </div>
                        <div className="font-display text-2xl tabular-nums" style={{ color: 'var(--accent)' }}>
                          {count}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Automated Email Workflows */}
              <section
                className="border p-6 space-y-5"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-card)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="font-display text-xl flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      <Mail className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                      <span>Automated Email Workflows</span>
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Configure automated lifecycle emails sent via Resend (Node.js) or PHP <code>mail()</code> (GoDaddy Economy). Variables: <code>{'{{name}}'}</code>, <code>{'{{tier}}'}</code>, <code>{'{{price}}'}</code>, <code>{'{{siteName}}'}</code>.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="email"
                      value={workflowTestEmail}
                      onChange={(e) => setWorkflowTestEmail(e.target.value)}
                      placeholder="Test recipient email..."
                      className="border px-3 py-1.5 text-xs"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                    <button
                      type="button"
                      disabled={workflowSaving}
                      onClick={() => void handleSaveWorkflows()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-fg)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>Save Workflows</span>
                    </button>
                  </div>
                </div>

                {workflowMsg && (
                  <p className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                    {workflowMsg}
                  </p>
                )}

                <div className="space-y-3">
                  {workflowsDraft.map((wf, idx) => (
                    <div
                      key={wf.id}
                      className="border p-4 space-y-3"
                      style={{
                        backgroundColor: 'var(--bg-surface-alt)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={wf.enabled}
                            onChange={(e) => {
                              const next = [...workflowsDraft];
                              next[idx] = { ...wf, enabled: e.target.checked };
                              setWorkflowsDraft(next);
                            }}
                            className="h-4 w-4"
                            style={{ accentColor: 'var(--accent)' }}
                          />
                          <div>
                            <span className="text-sm font-semibold">{wf.name}</span>
                            <span className="ml-2 text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
                              {wf.triggerDescription} · Sent {wf.sentCount}×
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={workflowSaving}
                          onClick={() => void handleSendTestWorkflow(wf.id)}
                          className="inline-flex items-center gap-1 border px-2.5 py-1 text-xs font-medium cursor-pointer"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-color)',
                            borderRadius: 'var(--radius-btn)',
                          }}
                        >
                          <Send className="h-3 w-3" />
                          <span>Test Send</span>
                        </button>
                      </div>

                      <input
                        type="text"
                        value={wf.subject}
                        onChange={(e) => {
                          const next = [...workflowsDraft];
                          next[idx] = { ...wf, subject: e.target.value };
                          setWorkflowsDraft(next);
                        }}
                        className="w-full border px-3 py-1.5 text-xs font-medium"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      />
                      <textarea
                        rows={2}
                        value={wf.bodyTemplate}
                        onChange={(e) => {
                          const next = [...workflowsDraft];
                          next[idx] = { ...wf, bodyTemplate: e.target.value };
                          setWorkflowsDraft(next);
                        }}
                        className="w-full border px-3 py-1.5 text-xs"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      />
                    </div>
                  ))}
                </div>

                {emailLogs.length > 0 && (
                  <div className="space-y-2 pt-3 border-t" style={{ borderColor: 'var(--border-color)' }}>
                    <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Recent Email Dispatch Log ({emailLogs.length})
                    </h3>
                    <div className="space-y-1.5 max-h-60 overflow-y-auto">
                      {emailLogs.slice(0, 15).map((log) => (
                        <div
                          key={log.id}
                          className="flex flex-wrap items-center justify-between gap-2 border px-3 py-2 text-xs"
                          style={{
                            backgroundColor: 'var(--bg-canvas)',
                            borderColor: 'var(--border-color)',
                            borderRadius: 'var(--radius-btn)',
                          }}
                        >
                          <span>
                            <strong>{log.toEmail}</strong> · {log.subject}
                          </span>
                          <span style={{ color: 'var(--text-muted)' }}>
                            {log.provider} · {log.status} · {log.createdAt.slice(0, 16).replace('T', ' ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'studio' && (
            <div className="space-y-6">
              <form
                onSubmit={handleSaveCompanyName}
                className="border p-6 space-y-4 max-w-[820px]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-card)',
                }}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="font-display text-xl flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      <Building2 className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                      <span>Company &amp; Marketplace Name</span>
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Rename your company at any time. Updates the site header wordmark, footer, browser tab, SEO metadata, XML sitemap, and AI Concierge name for all visitors.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                      Company / Marketplace Name
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={companyNameDraft}
                      onChange={(e) => setCompanyNameDraft(e.target.value)}
                      placeholder="e.g., AutoGrid Global"
                      className="w-full border px-3 py-2 text-sm font-medium"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                      Site Tagline / Hero Subtitle
                    </label>
                    <input
                      type="text"
                      maxLength={220}
                      value={companyTaglineDraft}
                      onChange={(e) => setCompanyTaglineDraft(e.target.value)}
                      placeholder="Worldwide automotive marketplace priced in USD"
                      className="w-full border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                  </div>
                </div>

                {/* Top-Left Site Logo & Browser Tab Favicon */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-2">
                  {/* Top-Left Logo Box */}
                  <div
                    className="border p-4 space-y-3"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                        Top-Left Header Logo
                      </span>
                      {siteLogoDraft && (
                        <button
                          type="button"
                          onClick={() => setSiteLogoDraft('')}
                          className="text-[11px] text-red-600 underline cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      {siteLogoDraft ? (
                        <img
                          src={siteLogoDraft}
                          alt="Top-left logo preview"
                          className="h-12 w-12 rounded object-contain border bg-white p-1 shrink-0"
                          style={{ borderColor: 'var(--border-color)' }}
                        />
                      ) : (
                        <div
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded border text-[10px]"
                          style={{ borderColor: 'var(--border-color)', color: 'var(--text-muted)' }}
                        >
                          No Logo
                        </div>
                      )}
                      <label
                        className="inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>{brandMediaBusy === 'logo' ? 'Optimizing...' : 'Upload Logo'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={brandMediaBusy !== null}
                          onChange={(e) => void handleBrandImageUpload('logo', e)}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <input
                      type="url"
                      value={siteLogoDraft.startsWith('data:') ? '' : siteLogoDraft}
                      onChange={(e) => setSiteLogoDraft(e.target.value)}
                      placeholder="Or paste logo image URL (https://...)"
                      className="w-full border px-2.5 py-1.5 text-xs"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                    <div>
                      <div className="flex items-center justify-between text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                        <span>Top-Left Logo Height</span>
                        <span className="font-mono tabular-nums">{logoHeightDraft}px</span>
                      </div>
                      <input
                        type="range"
                        min={28}
                        max={56}
                        step={2}
                        value={logoHeightDraft}
                        onChange={(e) => setLogoHeightDraft(Number(e.target.value))}
                        className="w-full cursor-pointer"
                        style={{ accentColor: 'var(--accent)' }}
                      />
                    </div>
                  </div>

                  {/* Browser Favicon Box */}
                  <div
                    className="border p-4 space-y-3"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                        Browser Tab Favicon
                      </span>
                      {faviconDraft && (
                        <button
                          type="button"
                          onClick={() => setFaviconDraft('')}
                          className="text-[11px] text-red-600 underline cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      {faviconDraft ? (
                        <img
                          src={faviconDraft}
                          alt="Favicon preview"
                          className="h-10 w-10 rounded object-contain border bg-white p-1 shrink-0"
                          style={{ borderColor: 'var(--border-color)' }}
                        />
                      ) : (
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded border text-[10px]"
                          style={{ borderColor: 'var(--border-color)', color: 'var(--text-muted)' }}
                        >
                          Default
                        </div>
                      )}
                      <label
                        className="inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>{brandMediaBusy === 'favicon' ? 'Optimizing...' : 'Upload Favicon'}</span>
                        <input
                          type="file"
                          accept="image/*,.ico"
                          disabled={brandMediaBusy !== null}
                          onChange={(e) => void handleBrandImageUpload('favicon', e)}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <input
                      type="url"
                      value={faviconDraft.startsWith('data:') ? '' : faviconDraft}
                      onChange={(e) => setFaviconDraft(e.target.value)}
                      placeholder="Or paste favicon URL (https://.../favicon.png)"
                      className="w-full border px-2.5 py-1.5 text-xs"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={companySaving || !companyNameDraft.trim()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <Save className="h-4 w-4" />
                    <span>{companySaving ? 'Saving Branding...' : 'Save Name, Logo & Favicon'}</span>
                  </button>
                  {companySavedMsg && (
                    <span className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                      {companySavedMsg}
                    </span>
                  )}
                </div>
              </form>

              <section
                className="border p-6 space-y-4 max-w-[820px]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-card)',
                }}
              >
                <h2 className="font-display text-xl" style={{ color: 'var(--text-primary)' }}>
                  Admin-Only Site Theme &amp; Page Customization
                </h2>
                <p className="text-sm max-w-2xl" style={{ color: 'var(--text-muted)' }}>
                  Customize color palettes, fonts, hero headlines, and card geometry exclusively from your Admin Console, then save globally so every visitor sees your design.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onOpenThemeStudio}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium cursor-pointer"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <Palette className="h-4 w-4" />
                    <span>Open Live Theme Studio GUI</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePublishGlobalTheme}
                    className="inline-flex items-center gap-2 border px-4 py-2.5 text-sm font-medium cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <Save className="h-4 w-4" />
                    <span>Save Theme for All Visitors</span>
                  </button>
                </div>

                {themeSavedMsg && (
                  <p className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                    {themeSavedMsg}
                  </p>
                )}
              </section>
            </div>
          )}

          {/* TAB: MEMBERSHIP TIERS, DYNAMIC DESCRIPTIONS & FEATURE TOGGLES */}
          {activeTab === 'tiers' && (
            <div className="space-y-8">
              <form
                onSubmit={handleSaveFees}
                className="border p-6 space-y-5 max-w-[920px]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-card)',
                }}
              >
                <div className="space-y-1">
                  <h2 className="font-display text-xl flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                    <DollarSign className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                    <span>Global Trial, Listing Boost &amp; Alert Email</span>
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Listings-only marketplace (no buyer financing or escrow fees). Adjust trial length, featured boost price, and admin email below.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                      Free Trial Length (Days)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={feeDraft.trialDays}
                      onChange={(e) =>
                        setFeeDraft({ ...feeDraft, trialDays: Number(e.target.value) })
                      }
                      className="w-full border px-3 py-2 text-sm tabular-nums"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                      Featured Listing Boost (USD $)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={feeDraft.featuredBoostUsd}
                      onChange={(e) =>
                        setFeeDraft({ ...feeDraft, featuredBoostUsd: Number(e.target.value) })
                      }
                      className="w-full border px-3 py-2 text-sm tabular-nums"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                      Admin Alert &amp; Lead Email
                    </label>
                    <input
                      type="email"
                      required
                      value={feeDraft.adminNotificationEmail}
                      onChange={(e) =>
                        setFeeDraft({ ...feeDraft, adminNotificationEmail: e.target.value })
                      }
                      className="w-full border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                  </div>
                </div>

                {feeSavedMsg && (
                  <p className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                    {feeSavedMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={feeSaving}
                  className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{feeSaving ? 'Saving...' : 'Save Global Settings'}</span>
                </button>
              </form>

              {/* Dynamic Small / Medium / Large Tier Editor + Feature Toggles */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      <Layers className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                      <span>Membership Tiers: Pricing, Descriptions &amp; Per-Tier Feature Toggles</span>
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Edit monthly USD prices, edit feature labels and descriptions, or toggle individual features ON/OFF per tier. Changes sync live to Signup and Member Dashboards.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={tiersSaving}
                    onClick={() => void handleSaveTiers()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <Save className="h-4 w-4" />
                    <span>{tiersSaving ? 'Saving Tiers...' : 'Publish Tier Changes'}</span>
                  </button>
                </div>

                {tiersMsg && (
                  <div
                    className="border px-4 py-2.5 text-xs font-medium"
                    style={{
                      borderColor: 'var(--accent)',
                      color: 'var(--accent)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    {tiersMsg}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                  {tiersDraft.map((tier, tIdx) => (
                    <div
                      key={tier.id}
                      className="border p-5 space-y-4 flex flex-col justify-between"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: tier.isPopular ? 'var(--accent)' : 'var(--border-color)',
                        borderRadius: 'var(--radius-card)',
                      }}
                    >
                      <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-mono uppercase" style={{ color: 'var(--text-muted)' }}>
                            Tier ID: {tier.id}
                          </span>
                          <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(tier.isPopular)}
                              onChange={(e) => {
                                const next = [...tiersDraft];
                                next[tIdx] = { ...tier, isPopular: e.target.checked };
                                setTiersDraft(next);
                              }}
                              className="h-3.5 w-3.5"
                              style={{ accentColor: 'var(--accent)' }}
                            />
                            <span>Most Popular</span>
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                              Tier Name
                            </label>
                            <input
                              type="text"
                              value={tier.name}
                              onChange={(e) => {
                                const next = [...tiersDraft];
                                next[tIdx] = { ...tier, name: e.target.value };
                                setTiersDraft(next);
                              }}
                              className="w-full border px-2.5 py-1.5 text-sm font-semibold"
                              style={{
                                backgroundColor: 'var(--bg-canvas)',
                                borderColor: 'var(--border-color)',
                                borderRadius: 'var(--radius-btn)',
                              }}
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                              Monthly Fee (USD $)
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={tier.monthlyPriceUsd}
                              onChange={(e) => {
                                const next = [...tiersDraft];
                                next[tIdx] = {
                                  ...tier,
                                  monthlyPriceUsd: Math.max(1, Number(e.target.value) || 1),
                                };
                                setTiersDraft(next);
                              }}
                              className="w-full border px-2.5 py-1.5 text-sm font-semibold tabular-nums"
                              style={{
                                backgroundColor: 'var(--bg-canvas)',
                                borderColor: 'var(--border-color)',
                                borderRadius: 'var(--radius-btn)',
                              }}
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                            Tagline
                          </label>
                          <input
                            type="text"
                            value={tier.tagline}
                            onChange={(e) => {
                              const next = [...tiersDraft];
                              next[tIdx] = { ...tier, tagline: e.target.value };
                              setTiersDraft(next);
                            }}
                            className="w-full border px-2.5 py-1.5 text-xs"
                            style={{
                              backgroundColor: 'var(--bg-canvas)',
                              borderColor: 'var(--border-color)',
                              borderRadius: 'var(--radius-btn)',
                            }}
                          />
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex-1">
                            <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                              Max Active Listings
                            </label>
                            <input
                              type="number"
                              min={1}
                              disabled={tier.maxListings === null}
                              value={tier.maxListings ?? ''}
                              placeholder="Unlimited"
                              onChange={(e) => {
                                const next = [...tiersDraft];
                                next[tIdx] = {
                                  ...tier,
                                  maxListings: Math.max(1, Number(e.target.value) || 1),
                                };
                                setTiersDraft(next);
                              }}
                              className="w-full border px-2.5 py-1.5 text-xs tabular-nums disabled:opacity-50"
                              style={{
                                backgroundColor: 'var(--bg-canvas)',
                                borderColor: 'var(--border-color)',
                                borderRadius: 'var(--radius-btn)',
                              }}
                            />
                          </div>
                          <label className="inline-flex items-center gap-1.5 text-xs pt-4 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={tier.maxListings === null}
                              onChange={(e) => {
                                const next = [...tiersDraft];
                                next[tIdx] = {
                                  ...tier,
                                  maxListings: e.target.checked ? null : 50,
                                };
                                setTiersDraft(next);
                              }}
                              className="h-3.5 w-3.5"
                              style={{ accentColor: 'var(--accent)' }}
                            />
                            <span>Unlimited</span>
                          </label>
                        </div>

                        {/* Feature Toggles & Editable Descriptions */}
                        <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--border-color)' }}>
                          <span className="block text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                            Tier Features (Toggle On/Off &amp; Edit)
                          </span>

                          {tier.features.map((feat: TierFeatureItem, fIdx: number) => (
                            <div
                              key={feat.id}
                              className="border p-2.5 space-y-1.5"
                              style={{
                                backgroundColor: 'var(--bg-surface-alt)',
                                borderColor: feat.enabled ? 'var(--border-color)' : '#d1d5db',
                                opacity: feat.enabled ? 1 : 0.65,
                                borderRadius: 'var(--radius-btn)',
                              }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={feat.enabled}
                                    onChange={(e) => {
                                      const next = [...tiersDraft];
                                      const nextFeats = [...tier.features];
                                      nextFeats[fIdx] = { ...feat, enabled: e.target.checked };
                                      next[tIdx] = { ...tier, features: nextFeats };
                                      setTiersDraft(next);
                                    }}
                                    className="h-4 w-4 shrink-0"
                                    style={{ accentColor: 'var(--accent)' }}
                                  />
                                  <span>{feat.enabled ? 'Enabled' : 'Disabled'}</span>
                                </label>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = [...tiersDraft];
                                    next[tIdx] = {
                                      ...tier,
                                      features: tier.features.filter((_, i) => i !== fIdx),
                                    };
                                    setTiersDraft(next);
                                  }}
                                  className="text-red-600 cursor-pointer"
                                  title="Remove feature"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              <input
                                type="text"
                                value={feat.label}
                                onChange={(e) => {
                                  const next = [...tiersDraft];
                                  const nextFeats = [...tier.features];
                                  nextFeats[fIdx] = { ...feat, label: e.target.value };
                                  next[tIdx] = { ...tier, features: nextFeats };
                                  setTiersDraft(next);
                                }}
                                placeholder="Feature title..."
                                className="w-full border px-2 py-1 text-xs font-medium"
                                style={{
                                  backgroundColor: 'var(--bg-canvas)',
                                  borderColor: 'var(--border-color)',
                                  borderRadius: 'calc(var(--radius-btn) - 2px)',
                                }}
                              />
                              <input
                                type="text"
                                value={feat.description}
                                onChange={(e) => {
                                  const next = [...tiersDraft];
                                  const nextFeats = [...tier.features];
                                  nextFeats[fIdx] = { ...feat, description: e.target.value };
                                  next[tIdx] = { ...tier, features: nextFeats };
                                  setTiersDraft(next);
                                }}
                                placeholder="Feature description..."
                                className="w-full border px-2 py-1 text-[11px]"
                                style={{
                                  backgroundColor: 'var(--bg-canvas)',
                                  borderColor: 'var(--border-color)',
                                  borderRadius: 'calc(var(--radius-btn) - 2px)',
                                }}
                              />
                            </div>
                          ))}

                          {/* Add New Feature to Tier */}
                          <div className="border border-dashed p-2.5 space-y-1.5" style={{ borderColor: 'var(--border-color)', borderRadius: 'var(--radius-btn)' }}>
                            <input
                              type="text"
                              value={newFeatureLabelByTier[tier.id] || ''}
                              onChange={(e) =>
                                setNewFeatureLabelByTier((prev) => ({
                                  ...prev,
                                  [tier.id]: e.target.value,
                                }))
                              }
                              placeholder="New feature title..."
                              className="w-full border px-2 py-1 text-xs"
                              style={{
                                backgroundColor: 'var(--bg-canvas)',
                                borderColor: 'var(--border-color)',
                                borderRadius: 'calc(var(--radius-btn) - 2px)',
                              }}
                            />
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={newFeatureDescByTier[tier.id] || ''}
                                onChange={(e) =>
                                  setNewFeatureDescByTier((prev) => ({
                                    ...prev,
                                    [tier.id]: e.target.value,
                                  }))
                                }
                                placeholder="Short description..."
                                className="flex-1 border px-2 py-1 text-[11px]"
                                style={{
                                  backgroundColor: 'var(--bg-canvas)',
                                  borderColor: 'var(--border-color)',
                                  borderRadius: 'calc(var(--radius-btn) - 2px)',
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const lbl = (newFeatureLabelByTier[tier.id] || '').trim();
                                  if (!lbl) return;
                                  const desc = (newFeatureDescByTier[tier.id] || '').trim();
                                  const next = [...tiersDraft];
                                  next[tIdx] = {
                                    ...tier,
                                    features: [
                                      ...tier.features,
                                      {
                                        id: `custom_${Date.now()}`,
                                        label: lbl,
                                        description: desc || lbl,
                                        enabled: true,
                                      },
                                    ],
                                  };
                                  setTiersDraft(next);
                                  setNewFeatureLabelByTier((prev) => ({ ...prev, [tier.id]: '' }));
                                  setNewFeatureDescByTier((prev) => ({ ...prev, [tier.id]: '' }));
                                }}
                                className="border px-2.5 py-1 text-xs font-medium cursor-pointer"
                                style={{
                                  backgroundColor: 'var(--bg-surface-alt)',
                                  borderColor: 'var(--border-color)',
                                  borderRadius: 'calc(var(--radius-btn) - 2px)',
                                }}
                              >
                                Add
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* TAB: PAYPAL-ONLY RECURRING BILLING GATEWAY */}
          {activeTab === 'payments' && (
            <div className="space-y-6">
              <form
                onSubmit={handleSavePaymentConfig}
                className="border p-6 space-y-6 max-w-[920px]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-card)',
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="font-display text-xl flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      <CreditCard className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                      <span>PayPal Gateway &amp; Recurring Monthly Subscriptions</span>
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Exclusive PayPal billing integration for Small, Medium &amp; Large recurring monthly memberships and featured listing boosts.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={paypalSyncBusy}
                    onClick={() => void handleSyncPayPalPlans()}
                    className="inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--accent)',
                      color: 'var(--accent)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${paypalSyncBusy ? 'animate-spin' : ''}`} />
                    <span>{paypalSyncBusy ? 'Syncing Plans...' : 'Sync PayPal Monthly Plans'}</span>
                  </button>
                </div>

                {paymentErrorMsg && (
                  <div className="border border-red-600 px-4 py-2.5 text-xs font-medium text-red-600" style={{ borderRadius: 'var(--radius-btn)' }}>
                    {paymentErrorMsg}
                  </div>
                )}
                {paymentSavedMsg && (
                  <div className="border px-4 py-2.5 text-xs font-medium" style={{ borderColor: 'var(--accent)', color: 'var(--accent)', borderRadius: 'var(--radius-btn)' }}>
                    {paymentSavedMsg}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                      PayPal Environment Mode
                    </label>
                    <select
                      value={paymentConfigDraft.paypalMode}
                      onChange={(e) =>
                        setPaymentConfigDraft({
                          ...paymentConfigDraft,
                          paypalMode: e.target.value as 'sandbox' | 'live',
                        })
                      }
                      className="w-full border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      <option value="sandbox">PayPal Sandbox (Testing)</option>
                      <option value="live">PayPal Live (Production)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                      PayPal Business Email
                    </label>
                    <input
                      type="email"
                      value={paymentConfigDraft.paypalEmail}
                      onChange={(e) =>
                        setPaymentConfigDraft({ ...paymentConfigDraft, paypalEmail: e.target.value })
                      }
                      placeholder="your-paypal-business@email.com"
                      className="w-full border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                      PayPal.me Handle (Hosted Checkout Fallback)
                    </label>
                    <input
                      type="text"
                      value={paymentConfigDraft.paypalMeHandle}
                      onChange={(e) =>
                        setPaymentConfigDraft({ ...paymentConfigDraft, paypalMeHandle: e.target.value })
                      }
                      placeholder="yourpaypalme"
                      className="w-full border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                  </div>

                  <div className="flex flex-col justify-center border px-3.5 py-2 text-xs space-y-1" style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-color)', borderRadius: 'var(--radius-btn)' }}>
                    <div className="flex items-center justify-between">
                      <span>REST API Credentials (Server Env / PHP Config):</span>
                      <strong style={{ color: paymentConfigDraft.apiCredentialsConfigured ? '#15803d' : '#d97706' }}>
                        {paymentConfigDraft.apiCredentialsConfigured ? 'Connected' : 'Pending Secret'}
                      </strong>
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Set <code>PAYPAL_CLIENT_ID</code> &amp; <code>PAYPAL_CLIENT_SECRET</code> in server Secrets (or <code>api/config.php</code> on GoDaddy).
                    </div>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={paymentConfigDraft.paypalEnabled}
                    onChange={(e) =>
                      setPaymentConfigDraft({ ...paymentConfigDraft, paypalEnabled: e.target.checked })
                    }
                    className="h-4 w-4"
                    style={{ accentColor: 'var(--accent)' }}
                  />
                  <span>Enable PayPal Checkout &amp; Recurring Subscriptions</span>
                </label>

                <div>
                  <button
                    type="submit"
                    disabled={paymentSaving}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <Save className="h-4 w-4" />
                    <span>{paymentSaving ? 'Saving PayPal Settings...' : 'Save PayPal Settings'}</span>
                  </button>
                </div>
              </form>

              {/* PayPal Transactions Ledger */}
              <section
                className="border p-6 space-y-4"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-card)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                      PayPal Billing &amp; Boost Transactions ({payments.length})
                    </h3>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Marking a PayPal transaction as &ldquo;Paid&rdquo; activates the member&apos;s monthly tier subscription or Featured Boost immediately.
                    </p>
                  </div>
                </div>

                {payments.length === 0 ? (
                  <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                    No PayPal transactions recorded yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {payments.map((tx) => (
                      <div
                        key={tx.id}
                        className="flex flex-wrap items-center justify-between gap-4 border p-4 text-xs"
                        style={{
                          backgroundColor: 'var(--bg-surface-alt)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <code className="font-mono font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {tx.referenceCode}
                            </code>
                            <span
                              className="px-2 py-0.5 text-[10px] font-semibold uppercase bg-[#003087] text-white"
                              style={{ borderRadius: 'calc(var(--radius-btn) - 2px)' }}
                            >
                              {tx.billingCycle === 'monthly' ? 'PayPal Monthly' : 'PayPal'}
                            </span>
                            <span className="font-semibold tabular-nums" style={{ color: 'var(--accent)' }}>
                              ${tx.amountUsd.toLocaleString()} USD
                            </span>
                            <span style={{ color: 'var(--text-muted)' }}>
                              · {tx.createdAt.slice(0, 16).replace('T', ' ')}
                            </span>
                          </div>
                          <p className="font-medium" style={{ color: 'var(--text-primary)' }}>
                            {tx.purposeLabel}
                          </p>
                          <p style={{ color: 'var(--text-muted)' }}>
                            Payer: {tx.payerName} ({tx.payerEmail})
                            {tx.paypalSubscriptionId ? ` · Sub ID: ${tx.paypalSubscriptionId}` : ''}
                            {tx.externalTxNote ? ` · Note: ${tx.externalTxNote}` : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={tx.status}
                            onChange={(e) =>
                              void handleUpdatePaymentStatus(tx.id, e.target.value as PaymentStatus)
                            }
                            className="border px-2.5 py-1.5 text-xs font-medium"
                            style={{
                              backgroundColor: 'var(--bg-canvas)',
                              borderColor: 'var(--border-color)',
                              color: 'var(--text-primary)',
                              borderRadius: 'var(--radius-btn)',
                            }}
                          >
                            {(['Pending', 'Awaiting Confirmation', 'Paid', 'Failed', 'Refunded'] as PaymentStatus[]).map(
                              (st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              )
                            )}
                          </select>
                          <button
                            type="button"
                            onClick={() => void handleDeletePayment(tx.id)}
                            aria-label={`Delete payment ${tx.referenceCode}`}
                            className="border p-1.5 text-red-600 cursor-pointer"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-color)',
                              borderRadius: 'var(--radius-btn)',
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB: ADMIN VEHICLE TYPES DROPDOWN MANAGER */}
          {activeTab === 'types' && (
            <section
              className="border p-6 space-y-5 max-w-[820px]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <div className="space-y-1">
                <h2 className="font-display text-xl" style={{ color: 'var(--text-primary)' }}>
                  Vehicle Type Dropdown Catalog
                </h2>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  New types discovered in dealer CSV feeds (such as Pick-up, Truck SUV, or Camper) are automatically appended here. Edit, add, or remove options below, then save globally.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newTypeInput}
                  onChange={(e) => setNewTypeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddVehicleType();
                    }
                  }}
                  placeholder="Add new vehicle type (e.g., Box Truck, Roadster, Motorhome)"
                  className="flex-1 min-w-[220px] border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
                <button
                  type="button"
                  onClick={handleAddVehicleType}
                  className="inline-flex items-center gap-1.5 border px-4 py-2 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Type</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {typesDraft.map((typeVal, idx) => (
                  <div
                    key={`vtype-${idx}`}
                    className="flex items-center gap-2 border p-2"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <input
                      type="text"
                      value={typeVal}
                      onChange={(e) => {
                        const next = [...typesDraft];
                        next[idx] = e.target.value;
                        setTypesDraft(next);
                      }}
                      className="flex-1 border px-2.5 py-1.5 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'calc(var(--radius-btn) - 2px)',
                      }}
                    />
                    <button
                      type="button"
                      aria-label={`Remove ${typeVal}`}
                      onClick={() => setTypesDraft((prev) => prev.filter((_, i) => i !== idx))}
                      className="border p-2 text-red-600 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'calc(var(--radius-btn) - 2px)',
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {typesMsg && (
                <p className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                  {typesMsg}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t" style={{ borderColor: 'var(--border-color)' }}>
                <button
                  type="button"
                  onClick={() => {
                    setTypesDraft([...DEFAULT_VEHICLE_TYPES]);
                    setTypesMsg('Restored default types in draft. Click Save to publish.');
                  }}
                  className="inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset to Defaults</span>
                </button>

                <button
                  type="button"
                  disabled={typesSaving}
                  onClick={() => void handleSaveVehicleTypes()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium cursor-pointer disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <Save className="h-4 w-4" />
                  <span>{typesSaving ? 'Saving Types...' : 'Save Vehicle Types List'}</span>
                </button>
              </div>
            </section>
          )}

          {/* TAB: CAR BLOG EDITOR */}
          {activeTab === 'blog' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <form
                onSubmit={handleSaveBlogPost}
                className="border p-6 space-y-4 lg:col-span-6"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-card)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg flex items-center gap-2">
                    <PenSquare className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                    <span>{editingPostId ? 'Edit Car Article' : 'Write New Car Article'}</span>
                  </h2>
                  {editingPostId && (
                    <button
                      type="button"
                      onClick={resetBlogEditor}
                      className="text-xs underline cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      New Article
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                    Article Title
                  </label>
                  <input
                    type="text"
                    required
                    value={postTitle}
                    onChange={(e) => setPostTitle(e.target.value)}
                    placeholder="e.g., 5 Things to Check Before Importing a JDM Classic"
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                      Category
                    </label>
                    <input
                      type="text"
                      value={postCategory}
                      onChange={(e) => setPostCategory(e.target.value)}
                      className="w-full border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                      Cover Photo Preset
                    </label>
                    <select
                      value={postCoverImage}
                      onChange={(e) => setPostCoverImage(e.target.value)}
                      className="w-full border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      {BLOG_COVER_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                    Short Summary (Excerpt)
                  </label>
                  <input
                    type="text"
                    value={postExcerpt}
                    onChange={(e) => setPostExcerpt(e.target.value)}
                    placeholder="Optional 1-sentence summary shown on the Car Blog grid"
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                    Article Content (Separate paragraphs with a blank line)
                  </label>
                  <textarea
                    rows={7}
                    required
                    value={postContent}
                    onChange={(e) => setPostContent(e.target.value)}
                    placeholder="Write your automotive review, market commentary, or buyer guide..."
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>

                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={postPublished}
                    onChange={(e) => setPostPublished(e.target.checked)}
                    className="h-4 w-4"
                    style={{ accentColor: 'var(--accent)' }}
                  />
                  <span>Publish immediately on public Car Blog</span>
                </label>

                {blogMsg && (
                  <p className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                    {blogMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={blogSaving}
                  className="w-full py-2.5 px-4 text-sm font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  {blogSaving
                    ? 'Saving Article...'
                    : editingPostId
                      ? 'Update Article'
                      : 'Publish Article'}
                </button>
              </form>

              <div className="space-y-3 lg:col-span-6">
                <h2 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                  Existing Car Blog Posts ({blogPosts.length})
                </h2>
                {blogPosts.map((post) => (
                  <div
                    key={post.id}
                    className="border p-4 space-y-2"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-card)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                          <span className="font-semibold" style={{ color: 'var(--accent)' }}>
                            {post.category}
                          </span>
                          <span>·</span>
                          <span>{post.published ? 'Published' : 'Draft'}</span>
                          <span>·</span>
                          <span>{post.createdAt}</span>
                        </div>
                        <h3 className="font-display text-base" style={{ color: 'var(--text-primary)' }}>
                          {post.title}
                        </h3>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPostId(post.id);
                            setPostTitle(post.title);
                            setPostCategory(post.category);
                            setPostCoverImage(post.coverImage);
                            setPostExcerpt(post.excerpt);
                            setPostContent(post.content);
                            setPostPublished(post.published);
                          }}
                          className="border px-2.5 py-1 text-xs font-medium cursor-pointer"
                          style={{
                            borderColor: 'var(--border-color)',
                            borderRadius: 'var(--radius-btn)',
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteBlogPost(post.id)}
                          className="border p-1.5 text-red-600 cursor-pointer"
                          style={{
                            borderColor: 'var(--border-color)',
                            borderRadius: 'var(--radius-btn)',
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                      {post.excerpt}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB: MEMBERS, DEVICE TRIAL GUARD & FEED ERROR ALERTS */}
          {activeTab === 'members' && (
            <div className="space-y-8">
              <section className="space-y-3">
                <h2 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                  Registered Members & Billing Plans
                </h2>

                <div
                  className="overflow-x-auto border"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-card)',
                  }}
                >
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead
                      className="border-b"
                      style={{
                        backgroundColor: 'var(--bg-surface-alt)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      <tr>
                        <th className="px-4 py-3 font-medium">Member</th>
                        <th className="px-4 py-3 font-medium">Type & Country</th>
                        <th className="px-4 py-3 font-medium">Plan</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Joined</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                      {members.map((m) => (
                        <tr key={m.id}>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              {m.logoUrl && (
                                <img
                                  src={m.logoUrl}
                                  alt=""
                                  className="h-7 w-7 rounded object-cover border"
                                  style={{ borderColor: 'var(--border-color)' }}
                                />
                              )}
                              <div>
                                <div className="font-medium" style={{ color: 'var(--text-primary)' }}>
                                  {m.fullName} (@{m.username})
                                </div>
                                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                                  {m.email}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                            {m.accountType} · {m.country}
                          </td>
                          <td className="px-4 py-3 tabular-nums font-medium">
                            {m.tierName || m.tier} (${m.priceUsd}/mo)
                          </td>
                          <td className="px-4 py-3 tabular-nums text-xs">
                            {m.status === 'trialing'
                              ? `Free Trial (${m.trialDaysRemaining}d left)`
                              : m.status === 'cancelled'
                                ? 'Cancelled'
                                : 'Paid Active'}
                          </td>
                          <td className="px-4 py-3 tabular-nums text-xs" style={{ color: 'var(--text-muted)' }}>
                            {m.createdAt.slice(0, 10)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Feed Error Spreadsheets & Dual Notifications */}
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  <h2 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                    Autofeed Error Spreadsheets ({notifications.length})
                  </h2>
                </div>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Whenever a dealer CSV or external feed has missing fields or unknown models, vehicles stay online and an Error Spreadsheet is logged for both the seller and {feeDraft.adminNotificationEmail}.
                </p>

                {notifications.length === 0 ? (
                  <div
                    className="border p-6 text-xs"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-muted)',
                      borderRadius: 'var(--radius-card)',
                    }}
                  >
                    No feed error reports generated yet. Sign in as a member (e.g., Scot99) and click "Test Sample Dealer CSV" to see one here.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className="flex flex-wrap items-center justify-between gap-3 border p-4 text-xs"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-card)',
                        }}
                      >
                        <div className="space-y-1">
                          <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {n.deliveryStatus}
                          </p>
                          <p style={{ color: 'var(--text-muted)' }}>
                            Source: {n.source} · {n.errorCount} flagged row(s) of {n.totalImported} imported · {n.createdAt.slice(0, 16).replace('T', ' ')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => downloadCsv(n.csvReportContent, `admin-feed-errors-${n.id}.csv`)}
                          className="inline-flex items-center gap-1.5 border px-3 py-1.5 font-medium cursor-pointer"
                          style={{
                            backgroundColor: 'var(--bg-surface-alt)',
                            borderColor: 'var(--border-color)',
                            borderRadius: 'var(--radius-btn)',
                          }}
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download Spreadsheet (.csv)</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Member Password Reset Email Outbox */}
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  <h2 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                    Member Password Reset Outbox ({resetDispatches.length})
                  </h2>
                </div>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Tracks 30-minute expiring password reset links requested on Member Login. Configure <code className="font-mono">RESEND_API_KEY</code> in Secrets for live email delivery, or open preview links directly below.
                </p>

                {resetDispatches.length === 0 ? (
                  <div
                    className="border p-5 text-xs"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-muted)',
                      borderRadius: 'var(--radius-card)',
                    }}
                  >
                    No password reset links requested yet.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {resetDispatches.map((d) => (
                      <div
                        key={d.id}
                        className="flex flex-wrap items-center justify-between gap-3 border p-4 text-xs"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-card)',
                        }}
                      >
                        <div className="space-y-1">
                          <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                            @{d.memberUsername} ({d.memberEmail}) ·{' '}
                            <span style={{ color: d.usedAt ? '#15803d' : 'var(--accent)' }}>
                              {d.usedAt ? 'Password Reset Used' : 'Active (30-min TTL)'}
                            </span>
                          </p>
                          <p style={{ color: 'var(--text-muted)' }}>
                            {d.deliveryStatus} · {d.createdAt.slice(0, 16).replace('T', ' ')}
                          </p>
                        </div>

                        {d.previewResetUrl && !d.usedAt && onOpenPreviewResetUrl && (
                          <button
                            type="button"
                            onClick={() => onOpenPreviewResetUrl(d.previewResetUrl!)}
                            className="border px-3 py-1.5 font-medium cursor-pointer"
                            style={{
                              backgroundColor: 'var(--bg-surface-alt)',
                              borderColor: 'var(--border-color)',
                              color: 'var(--accent)',
                              borderRadius: 'var(--radius-btn)',
                            }}
                          >
                            Open Preview Reset Link
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Device Anti-Abuse Audit Table */}
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  <h2 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                    Device Fingerprint Trial Guard Log
                  </h2>
                </div>

                <div
                  className="overflow-x-auto border"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-card)',
                  }}
                >
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead
                      className="border-b"
                      style={{
                        backgroundColor: 'var(--bg-surface-alt)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      <tr>
                        <th className="px-4 py-3 font-medium">Device Fingerprint</th>
                        <th className="px-4 py-3 font-medium">Hardware Summary</th>
                        <th className="px-4 py-3 font-medium">First Claim Email</th>
                        <th className="px-4 py-3 font-medium">Blocked Repeats</th>
                        <th className="px-4 py-3 font-medium">Last Blocked Email</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                      {trialDevices.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                            No trial devices recorded yet.
                          </td>
                        </tr>
                      ) : (
                        trialDevices.map((d) => (
                          <tr key={d.deviceFingerprintShort}>
                            <td className="px-4 py-3 font-mono text-xs tabular-nums">{d.deviceFingerprintShort}</td>
                            <td className="px-4 py-3 text-xs" style={{ color: 'var(--text-muted)' }}>{d.deviceSummary}</td>
                            <td className="px-4 py-3 text-xs font-medium">{d.firstMemberEmail}</td>
                            <td className="px-4 py-3 tabular-nums font-semibold">{d.blockedAttempts}</td>
                            <td className="px-4 py-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                              {d.lastBlockedEmail || '—'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* TAB: CUSTOMER LEADS CAPTURED BY AI CONCIERGE & INQUIRY FORMS */}
          {activeTab === 'leads' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl" style={{ color: 'var(--text-primary)' }}>
                    Customer Leads Inbox ({leads.length})
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Leads gathered automatically by the AI Customer Concierge or Quick Lead Form, routed to {feeDraft.adminNotificationEmail}.
                  </p>
                </div>

                {leads.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportLeadsCsv}
                    className="inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-medium cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export Leads (.csv)</span>
                  </button>
                )}
              </div>

              {leads.length === 0 ? (
                <div
                  className="border p-8 text-center text-xs"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-muted)',
                    borderRadius: 'var(--radius-card)',
                  }}
                >
                  No customer leads captured yet. Buyers can chat with the AI Concierge or submit the Quick Lead form on any page.
                </div>
              ) : (
                <div className="space-y-3">
                  {leads.map((lead) => (
                    <div
                      key={lead.id}
                      className="border p-4 space-y-2.5 text-xs"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'var(--radius-card)',
                      }}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm" style={{ color: 'var(--text-primary)' }}>
                              {lead.customerName}
                            </span>
                            <span
                              className="border px-2 py-0.5 text-[10px] font-semibold"
                              style={{
                                backgroundColor: 'var(--bg-surface-alt)',
                                borderColor: 'var(--border-color)',
                                color: 'var(--accent)',
                                borderRadius: 'var(--radius-btn)',
                              }}
                            >
                              {lead.source === 'ai-chatbot' ? 'AI Concierge' : 'Lead Form'}
                            </span>
                            <span style={{ color: 'var(--text-muted)' }}>
                              {lead.createdAt.slice(0, 16).replace('T', ' ')}
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-3" style={{ color: 'var(--text-muted)' }}>
                            {lead.customerEmail && <span>Email: {lead.customerEmail}</span>}
                            {lead.customerPhone && <span>Phone: {lead.customerPhone}</span>}
                            <span>Country: {lead.country}</span>
                            {lead.budgetUsd && (
                              <span className="tabular-nums font-semibold" style={{ color: 'var(--text-primary)' }}>
                                Budget: ${lead.budgetUsd.toLocaleString()} USD
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <select
                            aria-label={`Lead status for ${lead.customerName}`}
                            value={lead.status}
                            onChange={(e) =>
                              void handleUpdateLeadStatus(lead.id, e.target.value as LeadStatus)
                            }
                            className="border px-2.5 py-1.5 text-xs font-medium"
                            style={{
                              backgroundColor: 'var(--bg-canvas)',
                              borderColor: 'var(--border-color)',
                              color: 'var(--text-primary)',
                              borderRadius: 'var(--radius-btn)',
                            }}
                          >
                            <option value="New">New</option>
                            <option value="Contacted">Contacted</option>
                            <option value="Qualified">Qualified</option>
                            <option value="Closed">Closed</option>
                          </select>

                          <button
                            type="button"
                            aria-label={`Delete lead ${lead.customerName}`}
                            onClick={() => void handleDeleteLead(lead.id)}
                            className="border p-1.5 text-red-600 cursor-pointer"
                            style={{
                              borderColor: 'var(--border-color)',
                              borderRadius: 'var(--radius-btn)',
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div
                        className="border p-3 space-y-1"
                        style={{
                          backgroundColor: 'var(--bg-surface-alt)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          Interest: {lead.preferredVehicle}
                        </p>
                        {lead.notes && <p style={{ color: 'var(--text-muted)' }}>{lead.notes}</p>}
                      </div>

                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Delivery: {lead.deliveryStatus}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* TAB: AUTHENTICATOR 2FA (TOTP) & SEO/ANTI-BOT FIREWALL */}
          {activeTab === 'security' && (
            <div className="space-y-6">
              <section
                className="border p-6 space-y-5 max-w-[780px]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-card)',
                }}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="font-display text-xl flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      <Globe className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                      <span>SEO Crawler Policy &amp; Anti-Bot Shield</span>
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Restrict indexing exclusively to Googlebot &amp; verified search engines while actively blocking scrapers, AI harvesters, and automated form bots.
                    </p>
                  </div>

                  <span
                    className="inline-flex items-center gap-1.5 border px-3 py-1 text-xs font-semibold shrink-0"
                    style={{
                      borderColor: securityConfig.seoOnlyCrawlers ? '#15803d' : 'var(--border-color)',
                      color: securityConfig.seoOnlyCrawlers ? '#15803d' : 'var(--text-muted)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>{securityConfig.seoOnlyCrawlers ? 'SEO-Only Active' : 'Open Crawling'}</span>
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="border p-3" style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-color)', borderRadius: 'var(--radius-btn)' }}>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Blocked Scraper Bots</p>
                    <p className="font-display text-lg tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                      {botStats.blockedScraperRequests}
                    </p>
                  </div>
                  <div className="border p-3" style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-color)', borderRadius: 'var(--radius-btn)' }}>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Rate-Limited IPs</p>
                    <p className="font-display text-lg tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                      {botStats.blockedRateLimitRequests}
                    </p>
                  </div>
                  <div className="border p-3" style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-color)', borderRadius: 'var(--radius-btn)' }}>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Failed Bot Checks</p>
                    <p className="font-display text-lg tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                      {botStats.failedBotChallenges}
                    </p>
                  </div>
                  <div className="border p-3" style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-color)', borderRadius: 'var(--radius-btn)' }}>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Verified Humans</p>
                    <p className="font-display text-lg tabular-nums mt-0.5" style={{ color: '#15803d' }}>
                      {botStats.verifiedHumanSubmissions}
                    </p>
                  </div>
                </div>

                {botStats.lastBlockedAgent && (
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Last blocked bot agent: <code className="font-mono">{botStats.lastBlockedAgent}</code>{' '}
                    {botStats.lastBlockedAt ? `(${botStats.lastBlockedAt.slice(0, 16).replace('T', ' ')})` : ''}
                  </p>
                )}

                <div className="space-y-3 border-t pt-4" style={{ borderColor: 'var(--border-color)' }}>
                  <label className="flex items-start gap-3 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={securityConfig.seoOnlyCrawlers}
                      disabled={securitySaving}
                      onChange={(e) =>
                        void handleSaveSecuritySettings({
                          ...securityConfig,
                          seoOnlyCrawlers: e.target.checked,
                        })
                      }
                      className="mt-0.5 h-4 w-4 cursor-pointer"
                      style={{ accentColor: 'var(--accent)' }}
                    />
                    <div>
                      <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        Allow Only Googlebot &amp; Recognized Search Engine Crawlers
                      </p>
                      <p style={{ color: 'var(--text-muted)' }}>
                        Configures <code>/robots.txt</code> to permit Googlebot, Bingbot, DuckDuckBot, Applebot, and social preview bots while blocking GPTBot, CCBot, Bytespider, ClaudeBot, catch-all <code>User-agent: *</code>, and automated scraper user-agents with HTTP 403.
                      </p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={securityConfig.formAntiBotEnabled}
                      disabled={securitySaving}
                      onChange={(e) =>
                        void handleSaveSecuritySettings({
                          ...securityConfig,
                          formAntiBotEnabled: e.target.checked,
                        })
                      }
                      className="mt-0.5 h-4 w-4 cursor-pointer"
                      style={{ accentColor: 'var(--accent)' }}
                    />
                    <div>
                      <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        Require Anti-Bot Human Check on Forms &amp; AI Chat
                      </p>
                      <p style={{ color: 'var(--text-muted)' }}>
                        Adds a human verification check on Sign Up, Password Reset, Lead Forms, and AI Concierge chat. Turn off if you want frictionless submissions without challenges.
                      </p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={securityConfig.strictSiteGate}
                      disabled={securitySaving}
                      onChange={(e) =>
                        void handleSaveSecuritySettings({
                          ...securityConfig,
                          strictSiteGate: e.target.checked,
                        })
                      }
                      className="mt-0.5 h-4 w-4 cursor-pointer"
                      style={{ accentColor: 'var(--accent)' }}
                    />
                    <div>
                      <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        Enable Strict Site-Wide Anti-Bot Gate (Front-Door Human Check)
                      </p>
                      <p style={{ color: 'var(--text-muted)' }}>
                        Requires anonymous visitors to pass a quick human check before browsing the storefront.
                      </p>
                    </div>
                  </label>

                  <div className="border-t pt-4 space-y-3" style={{ borderColor: 'var(--border-color)' }}>
                    <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Backend Server Feature Toggles
                    </h3>

                    <label className="flex items-start gap-3 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={securityConfig.aiConciergeEnabled}
                        disabled={securitySaving}
                        onChange={(e) =>
                          void handleSaveSecuritySettings({
                            ...securityConfig,
                            aiConciergeEnabled: e.target.checked,
                          })
                        }
                        className="mt-0.5 h-4 w-4 cursor-pointer"
                        style={{ accentColor: 'var(--accent)' }}
                      />
                      <div>
                        <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          AI Customer Concierge &amp; Smart Compare AI Verdict
                        </p>
                        <p style={{ color: 'var(--text-muted)' }}>
                          Enables the floating AI Concierge chat widget, automatic lead capture via chat, and AI comparison verdicts.
                        </p>
                      </div>
                    </label>

                    <label className="flex items-start gap-3 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={securityConfig.videoProxyEnabled}
                        disabled={securitySaving}
                        onChange={(e) =>
                          void handleSaveSecuritySettings({
                            ...securityConfig,
                            videoProxyEnabled: e.target.checked,
                          })
                        }
                        className="mt-0.5 h-4 w-4 cursor-pointer"
                        style={{ accentColor: 'var(--accent)' }}
                      />
                      <div>
                        <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          In-Site Video Streaming Proxy
                        </p>
                        <p style={{ color: 'var(--text-muted)' }}>
                          Streams seller-hosted MP4/WebM/HLS video feeds through your Express server proxy. When off, compatible direct URLs play directly in the browser.
                        </p>
                      </div>
                    </label>

                    <label className="flex items-start gap-3 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={securityConfig.csvAutofeedEnabled}
                        disabled={securitySaving}
                        onChange={(e) =>
                          void handleSaveSecuritySettings({
                            ...securityConfig,
                            csvAutofeedEnabled: e.target.checked,
                          })
                        }
                        className="mt-0.5 h-4 w-4 cursor-pointer"
                        style={{ accentColor: 'var(--accent)' }}
                      />
                      <div>
                        <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          Seller CSV Upload &amp; Automatic Feed Fetch
                        </p>
                        <p style={{ color: 'var(--text-muted)' }}>
                          Allows dealership members to import CSV spreadsheets and pull automated inventory feeds from external dealer URLs.
                        </p>
                      </div>
                    </label>
                  </div>

                  <div className="border-t pt-4 space-y-3" style={{ borderColor: 'var(--border-color)' }}>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                          Demo Inventory Visibility (One-Click Control)
                        </h3>
                        <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                          Currently showing{' '}
                          <strong style={{ color: 'var(--text-primary)' }}>
                            {securityConfig.showDemoVehicles ? demoVehiclesCount : 0} demo vehicles
                          </strong>{' '}
                          and{' '}
                          <strong style={{ color: 'var(--text-primary)' }}>
                            {realVehiclesCount} seller/member listings
                          </strong>
                          . Disable all demo vehicles in one click when launching live inventory.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={securitySaving}
                        onClick={() =>
                          void handleSaveSecuritySettings({
                            ...securityConfig,
                            showDemoVehicles: !securityConfig.showDemoVehicles,
                          })
                        }
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
                        style={{
                          backgroundColor: securityConfig.showDemoVehicles ? '#dc2626' : 'var(--accent)',
                          color: '#ffffff',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        {securityConfig.showDemoVehicles ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5" />
                            <span>Disable All {demoVehiclesCount} Demo Cars</span>
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            <span>Re-Enable All {demoVehiclesCount} Demo Cars</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {securitySavedMsg && (
                  <p className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                    {securitySavedMsg}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                  <a
                    href="/robots.txt"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 border px-3 py-1.5 font-medium hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Inspect /robots.txt</span>
                  </a>
                  <a
                    href="/sitemap.xml"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 border px-3 py-1.5 font-medium hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <Bot className="h-3.5 w-3.5" />
                    <span>Inspect /sitemap.xml</span>
                  </a>
                </div>
              </section>

              <section
                className="border p-6 space-y-5 max-w-[780px]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-card)',
                }}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="font-display text-xl flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      <Smartphone className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                      <span>Authenticator App 2FA (TOTP)</span>
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Protect Admin Console logins (`PeteCetera99`) with Google Authenticator, Authy, 1Password, or Microsoft Authenticator.
                    </p>
                  </div>

                  <span
                    className="inline-flex items-center gap-1.5 border px-3 py-1 text-xs font-semibold shrink-0"
                    style={{
                      borderColor: mfaEnabled ? '#15803d' : 'var(--border-color)',
                      color: mfaEnabled ? '#15803d' : 'var(--text-muted)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{mfaEnabled ? '2FA Enabled' : '2FA Disabled'}</span>
                  </span>
                </div>

                {mfaError && (
                  <div className="border border-red-600 px-4 py-2.5 text-xs font-medium text-red-600">
                    {mfaError}
                  </div>
                )}
                {mfaMsg && (
                  <div className="border px-4 py-2.5 text-xs font-medium" style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}>
                    {mfaMsg}
                  </div>
                )}

                {!mfaEnabled ? (
                  <div className="space-y-4">
                    {!mfaSetupData ? (
                      <button
                        type="button"
                        disabled={mfaBusy}
                        onClick={() => void handleStartMfaSetup()}
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium cursor-pointer"
                        style={{
                          backgroundColor: 'var(--accent)',
                          color: 'var(--accent-fg)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        <QrCode className="h-4 w-4" />
                        <span>{mfaBusy ? 'Generating Secret...' : 'Set Up Authenticator 2FA'}</span>
                      </button>
                    ) : (
                      <form onSubmit={handleVerifyEnableMfa} className="space-y-4 border p-4" style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-color)', borderRadius: 'var(--radius-btn)' }}>
                        <div className="flex flex-col sm:flex-row items-center gap-5">
                          <img
                            src={mfaSetupData.qrDataUrl}
                            alt="Scan QR code in your Authenticator app"
                            className="h-44 w-44 rounded bg-white p-2 border"
                            style={{ borderColor: 'var(--border-color)' }}
                          />
                          <div className="space-y-2 text-xs">
                            <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                              1. Scan this QR code with Google Authenticator or Authy
                            </p>
                            <p style={{ color: 'var(--text-muted)' }}>
                              Or enter this manual setup key into your authenticator app:
                            </p>
                            <code className="block border px-2.5 py-1.5 font-mono text-xs select-all" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}>
                              {mfaSetupData.manualSecret}
                            </code>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="block text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                            2. Enter the 6-digit code shown in your app to activate 2FA
                          </label>
                          <div className="flex flex-wrap gap-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="\d{6}"
                              maxLength={6}
                              required
                              value={mfaCodeInput}
                              onChange={(e) => setMfaCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                              placeholder="000000"
                              className="w-40 border px-3 py-2 font-mono text-base tracking-[0.25em] text-center"
                              style={{
                                backgroundColor: 'var(--bg-canvas)',
                                borderColor: 'var(--border-color)',
                                borderRadius: 'var(--radius-btn)',
                              }}
                            />
                            <button
                              type="submit"
                              disabled={mfaBusy}
                              className="px-4 py-2 text-xs font-medium cursor-pointer"
                              style={{
                                backgroundColor: 'var(--accent)',
                                color: 'var(--accent-fg)',
                                borderRadius: 'var(--radius-btn)',
                              }}
                            >
                              {mfaBusy ? 'Activating...' : 'Verify & Enable 2FA'}
                            </button>
                          </div>
                        </div>
                      </form>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleDisableMfa} className="space-y-3 border-t pt-4" style={{ borderColor: 'var(--border-color)' }}>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Authenticator 2FA is active. Every Admin login requires your 6-digit code. To disable 2FA, confirm with your current code:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="\d{6}"
                        maxLength={6}
                        required
                        value={mfaCodeInput}
                        onChange={(e) => setMfaCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Current 6-digit code"
                        className="w-48 border px-3 py-2 font-mono text-sm text-center"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      />
                      <button
                        type="submit"
                        disabled={mfaBusy}
                        className="border border-red-600 px-4 py-2 text-xs font-medium text-red-600 cursor-pointer"
                        style={{ borderRadius: 'var(--radius-btn)' }}
                      >
                        {mfaBusy ? 'Disabling...' : 'Disable 2FA'}
                      </button>
                    </div>
                  </form>
                )}
              </section>
            </div>
          )}

          {activeTab === 'deploy' && (
            <div className="space-y-6">
              <div className="space-y-1">
                <h2 className="font-display text-xl flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <Package className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                  <span>Download Deployable Site Packages (2 Separate ZIP Versions)</span>
                </h2>
                <p className="text-xs max-w-2xl" style={{ color: 'var(--text-muted)' }}>
                  Choose the package that matches your web hosting plan. Download Version 1 for standard shared/static web hosting (no VPS or Node.js needed), or Version 2 for a full-stack VPS / Node.js cloud host.
                </p>
              </div>

              {exportError && (
                <div className="border border-red-600 px-4 py-3 text-xs font-medium text-red-600" style={{ borderRadius: 'var(--radius-btn)' }}>
                  {exportError}
                </div>
              )}
              {exportMsg && (
                <div
                  className="border px-4 py-3 text-xs font-medium flex items-center gap-2"
                  style={{ borderColor: 'var(--accent)', color: 'var(--accent)', borderRadius: 'var(--radius-btn)' }}
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{exportMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                {/* Version 1 Card */}
                <section
                  className="border p-6 flex flex-col justify-between gap-5"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-card)',
                  }}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 border px-2.5 py-1 text-[11px] font-semibold"
                        style={{
                          backgroundColor: 'var(--bg-surface-alt)',
                          borderColor: 'var(--border-color)',
                          color: 'var(--accent)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        <Globe className="h-3.5 w-3.5" />
                        <span>Version 1 · GoDaddy Economy PHP Hosting</span>
                      </span>
                    </div>

                    <h3 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                      GoDaddy Economy Shared Hosting Edition (PHP 8 + SPA)
                    </h3>

                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      Pre-built React storefront + zero-dependency vanilla PHP 8 API (<code>api/index.php</code>) ready for GoDaddy Economy cPanel <code>public_html</code>—no Node.js, SSH, or Composer required.
                    </p>

                    <ul className="space-y-1.5 text-xs" style={{ color: 'var(--text-primary)' }}>
                      <li>• Full PHP REST API (<code>api/index.php</code>) with locked JSON storage in <code>api/data/</code></li>
                      <li>• PayPal REST v2 Subscriptions &amp; Orders checkout via PHP <code>curl</code></li>
                      <li>• Small / Medium / Large membership tiers with dynamic feature toggles</li>
                      <li>• User Dashboard with usage analytics, profile/security settings &amp; <code>sw.js</code> push alerts</li>
                      <li>• Automated email workflows via PHP <code>mail()</code> + full Apache <code>.htaccess</code> rules</li>
                      <li>• Includes <code>api/config.example.php</code> &amp; <code>DEPLOY-GODADDY-PHP.txt</code></li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={exportBusy !== null}
                    onClick={() => void handleDownloadPackageZip('static')}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <Download className="h-4 w-4" />
                    <span>
                      {exportBusy === 'static'
                        ? 'Building & Packaging Version 1...'
                        : 'Download Version 1 (.zip)'}
                    </span>
                  </button>
                </section>

                {/* Version 2 Card */}
                <section
                  className="border p-6 flex flex-col justify-between gap-5"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-card)',
                  }}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 border px-2.5 py-1 text-[11px] font-semibold"
                        style={{
                          backgroundColor: 'var(--bg-surface-alt)',
                          borderColor: 'var(--border-color)',
                          color: 'var(--text-primary)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        <Server className="h-3.5 w-3.5" />
                        <span>Version 2 · Full-Stack Node.js + Express</span>
                      </span>
                    </div>

                    <h3 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                      Full Version (VPS / Node.js 22 Server)
                    </h3>

                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      Complete Express backend (<code>server.ts</code>) + React/Vite source for GoDaddy VPS Hosting, Render, Railway, Fly.io, DigitalOcean App Platform, or Google Cloud Run.
                    </p>

                    <ul className="space-y-1.5 text-xs" style={{ color: 'var(--text-primary)' }}>
                      <li>• Shared server-side JSON database in <code>data/</code> across all visitors and devices</li>
                      <li>• PayPal REST Subscriptions &amp; Orders v2 recurring monthly billing</li>
                      <li>• Real Google Authenticator TOTP 2FA, IP rate limiting &amp; HMAC Anti-Bot firewall</li>
                      <li>• Gemini AI Concierge chatbot, Smart Compare AI Verdict &amp; Video Streaming Proxy</li>
                      <li>• Automated email workflows, CSV auto-fetch &amp; Error Spreadsheets (<code>DEPLOY-FULL-NODEJS.txt</code> included)</li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={exportBusy !== null}
                    onClick={() => void handleDownloadPackageZip('full')}
                    className="w-full inline-flex items-center justify-center gap-2 border px-4 py-3 text-sm font-semibold cursor-pointer disabled:opacity-60 hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <Download className="h-4 w-4" />
                    <span>
                      {exportBusy === 'full'
                        ? 'Packaging Version 2...'
                        : 'Download Version 2 (.zip)'}
                    </span>
                  </button>
                </section>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
