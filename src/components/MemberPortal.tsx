import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Globe,
  KeyRound,
  Layers,
  Lock,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { COUNTRIES_LIST, formatConvertedPrice } from '../data/initialData';
import {
  CurrencyCode,
  FeeConfig,
  FeedErrorRow,
  MemberAnalyticsSummary,
  MemberNotificationItem,
  MemberPreferences,
  MemberProfile,
  MembershipTierConfig,
  MembershipTierId,
  NotificationLog,
  PaymentPurpose,
  VehicleListing,
} from '../types/marketplace';
import { formatFileSize, MAX_IMAGES_PER_LISTING, optimizeUploadedImage } from '../utils/imageOptimizer';
import {
  getPushPermissionState,
  isPushSupported,
  requestAndRegisterPush,
  triggerBrowserNotification,
} from '../utils/pushNotifications';
import { parseSellerVideoUrl } from '../utils/videoUrl';
import { PaymentPortalModal } from './PaymentPortalModal';
import { SellerVideoUrlField } from './SellerVideoUrlField';

interface MemberPortalProps {
  token: string;
  member: MemberProfile;
  tiers: MembershipTierConfig[];
  feeConfig: FeeConfig;
  vehicles: VehicleListing[];
  vehicleTypes: string[];
  buyerCurrency: CurrencyCode;
  exchangeRates: Record<CurrencyCode, number>;
  adminEmail: string;
  onUpdateMember: (updated: MemberProfile) => void;
  onVehiclesSynced: () => Promise<void>;
  onVehicleTypesUpdated: (types: string[]) => void;
  onOpenSellModal: () => void;
  onSelectVehicle: (vehicle: VehicleListing) => void;
}

type PortalTab = 'dashboard' | 'inventory' | 'feed' | 'profile' | 'notifications';

function tierIdToPurpose(tierId: MembershipTierId): PaymentPurpose {
  if (tierId === 'small') return 'tier_small';
  if (tierId === 'large') return 'tier_large';
  return 'tier_medium';
}

export const MemberPortal: React.FC<MemberPortalProps> = ({
  token,
  member,
  tiers,
  feeConfig,
  vehicles,
  vehicleTypes,
  buyerCurrency,
  exchangeRates,
  adminEmail,
  onUpdateMember,
  onVehiclesSynced,
  onVehicleTypesUpdated,
  onOpenSellModal,
  onSelectVehicle,
}) => {
  const [activeTab, setActiveTab] = useState<PortalTab>('dashboard');
  const [paymentModal, setPaymentModal] = useState<{
    purpose: PaymentPurpose;
    title: string;
    subtitle: string;
    amountUsd: number;
    vehicleId?: string;
  } | null>(null);

  // Dashboard analytics & subscription state
  const [analytics, setAnalytics] = useState<MemberAnalyticsSummary | null>(null);
  const [subNotifications, setSubNotifications] = useState<MemberNotificationItem[]>([]);
  const [dashboardBusy, setDashboardBusy] = useState(false);
  const [subActionMsg, setSubActionMsg] = useState('');
  const [subActionErr, setSubActionErr] = useState('');
  const [switchingTier, setSwitchingTier] = useState(false);

  // Push Notification state
  const [pushPerm, setPushPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getPushPermissionState()
  );
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMsg, setPushMsg] = useState('');

  // Account & Profile Settings state
  const [fullName, setFullName] = useState(member.fullName || '');
  const [email, setEmail] = useState(member.email || '');
  const [phone, setPhone] = useState(member.phone || '');
  const [bio, setBio] = useState(member.bio || '');
  const [accountType, setAccountType] = useState<'Private Seller' | 'Dealership'>(
    member.accountType || 'Dealership'
  );
  const [companyName, setCompanyName] = useState(member.companyName || '');
  const [country, setCountry] = useState(member.country || 'United States');
  const [city, setCity] = useState(member.city || '');
  const [logoUrl, setLogoUrl] = useState(member.logoUrl || '');
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoOptimizeNote, setLogoOptimizeNote] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');

  // Security & Preferences state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdMsg, setPwdMsg] = useState('');
  const [pwdErr, setPwdErr] = useState('');
  const [prefs, setPrefs] = useState<MemberPreferences>(() => ({
    emailBillingReceipts: member.preferences?.emailBillingReceipts ?? true,
    emailLeadAlerts: member.preferences?.emailLeadAlerts ?? true,
    pushSubscriptionAlerts: member.preferences?.pushSubscriptionAlerts ?? true,
    emailMarketingOptIn: member.preferences?.emailMarketingOptIn ?? false,
    loginAlertsEnabled: member.preferences?.loginAlertsEnabled ?? true,
  }));
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [prefsMsg, setPrefsMsg] = useState('');

  // Feed Auto-Fetch & CSV Upload state
  const [feedUrl, setFeedUrl] = useState(member.feedUrl || '');
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(Boolean(member.autoSyncEnabled));
  const [csvText, setCsvText] = useState('');
  const [feedBusy, setFeedBusy] = useState(false);
  const [feedError, setFeedError] = useState('');
  const [lastSyncResult, setLastSyncResult] = useState<{
    importedCount: number;
    errorCount: number;
    errorRows: FeedErrorRow[];
    notification: NotificationLog | null;
  } | null>(null);
  const [notifications, setNotifications] = useState<NotificationLog[]>([]);

  // Local Listing Editor state
  const [editingVehicle, setEditingVehicle] = useState<VehicleListing | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editMsg, setEditMsg] = useState('');
  const [editImageBusy, setEditImageBusy] = useState(false);
  const [editImageOptimizeNote, setEditImageOptimizeNote] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');

  useEffect(() => {
    setFullName(member.fullName || '');
    setEmail(member.email || '');
    setPhone(member.phone || '');
    setBio(member.bio || '');
    setAccountType(member.accountType || 'Dealership');
    setCompanyName(member.companyName || '');
    setCountry(member.country || 'United States');
    setCity(member.city || '');
    setLogoUrl(member.logoUrl || '');
    setFeedUrl(member.feedUrl || '');
    setAutoSyncEnabled(Boolean(member.autoSyncEnabled));
    setPrefs({
      emailBillingReceipts: member.preferences?.emailBillingReceipts ?? true,
      emailLeadAlerts: member.preferences?.emailLeadAlerts ?? true,
      pushSubscriptionAlerts: member.preferences?.pushSubscriptionAlerts ?? true,
      emailMarketingOptIn: member.preferences?.emailMarketingOptIn ?? false,
      loginAlertsEnabled: member.preferences?.loginAlertsEnabled ?? true,
    });
  }, [member]);

  const currentTier = useMemo(() => {
    return (
      tiers.find((t) => t.id === (member.tier || 'medium')) ||
      tiers[1] ||
      tiers[0]
    );
  }, [tiers, member.tier]);

  const myVehicles = useMemo(
    () => vehicles.filter((v) => v.ownerId === member.id),
    [vehicles, member.id]
  );

  const maxListings = currentTier ? currentTier.maxListings : member.maxListings ?? 50;
  const isUnlimited = maxListings === null;
  const isAtListingCap = !isUnlimited && myVehicles.length >= (maxListings || 0);
  const usagePct = isUnlimited
    ? Math.min(100, myVehicles.length * 4)
    : maxListings > 0
      ? Math.min(100, Math.round((myVehicles.length / maxListings) * 100))
      : 100;

  const isFeatureEnabled = useCallback(
    (featureId: string, fallback = true): boolean => {
      if (!currentTier) return fallback;
      const item = currentTier.features.find((f) => f.id === featureId);
      return item ? item.enabled : fallback;
    },
    [currentTier]
  );

  const csvAutofeedAllowed = isFeatureEnabled('csv_autofeed', true);
  const featuredDiscountAllowed = isFeatureEnabled('featured_boost', true);
  const analyticsAllowed = isFeatureEnabled('analytics_basic', true);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/member/notifications', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { notifications: NotificationLog[] };
        setNotifications(data.notifications || []);
      }
    } catch {
      // ignore
    }
  }, [token]);

  const loadDashboard = useCallback(async () => {
    setDashboardBusy(true);
    try {
      const [dashRes, feedRes] = await Promise.all([
        fetch('/api/member/dashboard', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/member/notifications/feed', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (dashRes.ok) {
        const data = (await dashRes.json()) as {
          member?: MemberProfile;
          analytics?: MemberAnalyticsSummary;
        };
        if (data.member) onUpdateMember(data.member);
        if (data.analytics) setAnalytics(data.analytics);
      }
      if (feedRes.ok) {
        const nData = (await feedRes.json()) as { items?: MemberNotificationItem[] };
        if (Array.isArray(nData.items)) {
          setSubNotifications(nData.items);
        }
      }
    } catch {
      // ignore
    } finally {
      setDashboardBusy(false);
    }
  }, [token, onUpdateMember]);

  useEffect(() => {
    void loadDashboard();
    void loadNotifications();
  }, [loadDashboard, loadNotifications]);

  const unreadAlertsCount = useMemo(
    () => subNotifications.filter((n) => !n.read).length,
    [subNotifications]
  );

  const handleEnablePush = async () => {
    setPushBusy(true);
    setPushMsg('');
    try {
      const result = await requestAndRegisterPush(token);
      setPushPerm(getPushPermissionState());
      setPushMsg(result.message);
      if (result.ok) {
        triggerBrowserNotification(
          'Subscription Push Alerts Enabled',
          `You will now receive instant updates for your ${currentTier?.name || 'Member'} PayPal billing & listing milestones.`
        );
        await loadDashboard();
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendTestPush = async () => {
    setPushBusy(true);
    setPushMsg('');
    try {
      const res = await fetch('/api/push/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: `${currentTier?.name || 'Membership'} Status Update`,
          body:
            member.status === 'active'
              ? `PayPal monthly billing is active ($${member.priceUsd}/mo).`
              : `Free trial active (${member.trialDaysRemaining} days left). Activate PayPal monthly billing anytime.`,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; item?: MemberNotificationItem };
      if (res.ok) {
        triggerBrowserNotification(
          data.item?.title || 'Subscription Status Alert',
          data.item?.body || 'Your subscription alert feed has a new status update.'
        );
        setPushMsg('Test subscription push dispatched to your browser and alert feed.');
        await loadDashboard();
      } else {
        setPushMsg(data.error || 'Could not dispatch push notification.');
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleMarkAlertRead = async (id: string) => {
    const res = await fetch(`/api/member/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setSubNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    }
  };

  const handleSwitchTier = async (nextTierId: MembershipTierId) => {
    setSwitchingTier(true);
    setSubActionErr('');
    setSubActionMsg('');
    try {
      const res = await fetch('/api/member/subscription/change-tier', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ tierId: nextTierId }),
      });
      const data = (await res.json()) as {
        member?: MemberProfile;
        tier?: MembershipTierConfig;
        error?: string;
      };
      if (!res.ok || !data.member) {
        setSubActionErr(data.error || 'Could not switch tier.');
        return;
      }
      onUpdateMember(data.member);
      setSubActionMsg(
        `Switched plan to ${data.tier?.name || nextTierId} ($${data.member.priceUsd}/mo). Use Pay / Activate via PayPal to finalize monthly billing.`
      );
      if (getPushPermissionState() === 'granted') {
        triggerBrowserNotification(
          'Plan Tier Updated',
          `Your dealership plan is now ${data.tier?.name || nextTierId} ($${data.member.priceUsd}/mo).`
        );
      }
      await loadDashboard();
    } catch {
      setSubActionErr('Network error switching tier.');
    } finally {
      setSwitchingTier(false);
    }
  };

  const handleCancelSubscription = async () => {
    setSwitchingTier(true);
    setSubActionErr('');
    setSubActionMsg('');
    try {
      const res = await fetch('/api/member/subscription/cancel', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { member?: MemberProfile; error?: string };
      if (!res.ok || !data.member) {
        setSubActionErr(data.error || 'Could not cancel subscription.');
        return;
      }
      onUpdateMember(data.member);
      setSubActionMsg('Recurring auto-renewal cancelled. You can reactivate via PayPal anytime.');
      await loadDashboard();
    } catch {
      setSubActionErr('Network error updating subscription.');
    } finally {
      setSwitchingTier(false);
    }
  };

  const handleLogoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoBusy(true);
    setLogoOptimizeNote('');
    try {
      const optimized = await optimizeUploadedImage(file, {
        maxWidth: 512,
        maxHeight: 512,
        targetMaxBytes: 150 * 1024,
      });
      setLogoUrl(optimized.dataUrl);
      setLogoOptimizeNote(
        `Auto-resized logo: ${formatFileSize(optimized.originalBytes)} → ${formatFileSize(optimized.finalBytes)} (${optimized.width}×${optimized.height})`
      );
    } catch {
      setLogoOptimizeNote('Could not process that image file. Please try PNG, JPG, or WebP.');
    } finally {
      setLogoBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileMsg('');
    try {
      const res = await fetch('/api/member/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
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
        }),
      });
      const data = await res.json();
      if (res.ok && data.member) {
        onUpdateMember(data.member);
        await onVehiclesSynced();
        setProfileMsg('Account info & dealership branding saved across all your listings.');
      } else {
        setProfileMsg(data.error || 'Could not update profile.');
      }
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg('');
    setPwdErr('');
    if (newPassword.length < 8) {
      setPwdErr('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdErr('New password and confirmation do not match.');
      return;
    }
    setPwdSaving(true);
    try {
      const res = await fetch('/api/member/security/password', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) {
        setPwdErr(data.error || 'Could not update password.');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwdMsg(data.message || 'Password updated successfully.');
    } catch {
      setPwdErr('Network error updating password.');
    } finally {
      setPwdSaving(false);
    }
  };

  const handleSavePreferences = async (nextPrefs: MemberPreferences) => {
    setPrefs(nextPrefs);
    setPrefsSaving(true);
    setPrefsMsg('');
    try {
      const res = await fetch('/api/member/preferences', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ preferences: nextPrefs }),
      });
      const data = (await res.json()) as { member?: MemberProfile; error?: string };
      if (res.ok && data.member) {
        onUpdateMember(data.member);
        setPrefsMsg('Security & alert preferences saved.');
      }
    } finally {
      setPrefsSaving(false);
    }
  };

  const handleCsvFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleImportCsv = async () => {
    if (!csvText.trim()) {
      setFeedError('Please upload a .csv file or paste CSV rows first.');
      return;
    }
    setFeedBusy(true);
    setFeedError('');
    try {
      const res = await fetch('/api/member/feed/import-csv', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ csvText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedError(data.error || 'CSV import failed.');
        return;
      }
      setLastSyncResult({
        importedCount: data.importedCount,
        errorCount: data.errorCount,
        errorRows: data.errorRows || [],
        notification: data.notification || null,
      });
      if (Array.isArray(data.vehicleTypes)) {
        onVehicleTypesUpdated(data.vehicleTypes);
      }
      await onVehiclesSynced();
      await loadNotifications();
      await loadDashboard();
    } catch {
      setFeedError('Network error importing CSV feed.');
    } finally {
      setFeedBusy(false);
    }
  };

  const handleFetchFeedUrl = async (targetUrl: string) => {
    if (!targetUrl.trim()) {
      setFeedError('Enter an external provider CSV URL or use the Sample Dealer Feed.');
      return;
    }
    setFeedBusy(true);
    setFeedError('');
    try {
      const res = await fetch('/api/member/feed/fetch-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ feedUrl: targetUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedError(data.error || 'External feed fetch failed.');
        return;
      }
      setLastSyncResult({
        importedCount: data.importedCount,
        errorCount: data.errorCount,
        errorRows: data.errorRows || [],
        notification: data.notification || null,
      });
      if (Array.isArray(data.vehicleTypes)) {
        onVehicleTypesUpdated(data.vehicleTypes);
      }
      await onVehiclesSynced();
      await loadNotifications();
      await loadDashboard();
    } catch {
      setFeedError('Network error fetching external inventory feed.');
    } finally {
      setFeedBusy(false);
    }
  };

  const downloadCsvSpreadsheet = (csvContent: string, filename: string) => {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleEditImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !editingVehicle) return;
    const remainingSlots = MAX_IMAGES_PER_LISTING - editingVehicle.images.length;
    e.target.value = '';
    if (remainingSlots <= 0) {
      setEditImageOptimizeNote(
        `Maximum ${MAX_IMAGES_PER_LISTING} images per listing reached. Remove a photo first to upload another.`
      );
      return;
    }

    const allSelected = Array.from(files);
    const selectedFiles = allSelected.slice(0, remainingSlots);
    const skippedCount = allSelected.length - selectedFiles.length;
    setEditImageBusy(true);
    setEditImageOptimizeNote('');
    try {
      let totalOrig = 0;
      let totalFinal = 0;
      const newUrls: string[] = [];
      for (const file of selectedFiles) {
        const optimized = await optimizeUploadedImage(file, {
          maxWidth: 1440,
          maxHeight: 1080,
          targetMaxBytes: 420 * 1024,
        });
        totalOrig += optimized.originalBytes;
        totalFinal += optimized.finalBytes;
        newUrls.push(optimized.dataUrl);
      }
      setEditingVehicle((prev) =>
        prev ? { ...prev, images: [...prev.images, ...newUrls].slice(0, MAX_IMAGES_PER_LISTING) } : null
      );
      const limitSuffix =
        skippedCount > 0
          ? ` (${skippedCount} extra file(s) skipped due to ${MAX_IMAGES_PER_LISTING}-image limit)`
          : '';
      setEditImageOptimizeNote(
        `Auto-resized ${newUrls.length} photo(s) under 450 KB each: ${formatFileSize(totalOrig)} → ${formatFileSize(totalFinal)}${limitSuffix}`
      );
    } catch {
      setEditImageOptimizeNote('Could not optimize one or more uploaded images.');
    } finally {
      setEditImageBusy(false);
    }
  };

  const handleSaveEditedVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVehicle) return;
    setEditMsg('');

    let nextVideoUrl = editingVehicle.video360Url.trim();
    let nextVideoLabel = editingVehicle.video360Label;
    if (nextVideoUrl) {
      const parsedVideo = parseSellerVideoUrl(nextVideoUrl);
      if (!parsedVideo.isValid) {
        setEditMsg(parsedVideo.errorReason || 'Please enter a valid video URL.');
        return;
      }
      nextVideoUrl = parsedVideo.safeUrl || nextVideoUrl;
      nextVideoLabel =
        parsedVideo.kind === 'turntable'
          ? 'Seller-Provided 360° Orbit Reel'
          : `Seller Walkaround Video (${parsedVideo.providerName})`;
    }

    setEditSaving(true);
    try {
      const res = await fetch(`/api/listings/${encodeURIComponent(editingVehicle.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          stockNumber: editingVehicle.stockNumber,
          year: editingVehicle.year,
          make: editingVehicle.make,
          model: editingVehicle.model,
          trim: editingVehicle.trim || '',
          bodyType: editingVehicle.bodyType,
          exteriorColor: editingVehicle.exteriorColor,
          runningCondition: editingVehicle.runningCondition || '',
          price: editingVehicle.price,
          discountPrice: editingVehicle.discountPrice || 0,
          mileage: editingVehicle.mileage,
          mileageUnit: editingVehicle.mileageUnit,
          description: editingVehicle.description,
          images: editingVehicle.images,
          video360Url: nextVideoUrl,
          video360Label: nextVideoLabel,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.vehicleTypes)) {
          onVehicleTypesUpdated(data.vehicleTypes);
        }
        await onVehiclesSynced();
        setEditingVehicle(null);
        setEditMsg('Vehicle updated locally and synced online.');
      } else {
        const data = await res.json();
        setEditMsg(data.error || 'Could not save listing changes.');
      }
    } finally {
      setEditSaving(false);
    }
  };

  const handleDeleteVehicle = async (id: string) => {
    const res = await fetch(`/api/listings/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await onVehiclesSynced();
      await loadDashboard();
      if (editingVehicle?.id === id) setEditingVehicle(null);
    }
  };

  const activeMonthlyUsd = currentTier?.monthlyPriceUsd ?? member.priceUsd;
  const maxTrendVal = useMemo(() => {
    const arr = analytics?.dailySeries || [];
    return Math.max(1, ...arr.map((d) => Math.max(d.views, d.inquiries)));
  }, [analytics]);

  return (
    <div className="mx-auto max-w-[1160px] space-y-6 py-4">
      {/* Member Header Banner */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 border p-5 sm:p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-color)',
          borderRadius: 'var(--radius-card)',
        }}
      >
        <div className="flex items-center gap-4 min-w-0">
          {member.logoUrl ? (
            <img
              src={member.logoUrl}
              alt={`${member.companyName || member.fullName} logo`}
              className="h-14 w-14 shrink-0 rounded-lg object-cover border"
              style={{ borderColor: 'var(--border-color)' }}
            />
          ) : (
            <div
              className="flex h-14 w-14 shrink-0 items-center justify-center border rounded-lg"
              style={{
                backgroundColor: 'var(--bg-surface-alt)',
                borderColor: 'var(--border-color)',
              }}
            >
              <Building2 className="h-6 w-6" style={{ color: 'var(--accent)' }} />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
              <span>@{member.username}</span>
              <span aria-hidden="true">·</span>
              <span>{currentTier?.name || member.tierName || 'Medium Lot'}</span>
              <span aria-hidden="true">·</span>
              <span
                className="font-semibold"
                style={{
                  color:
                    member.status === 'active'
                      ? '#15803d'
                      : member.status === 'cancelled'
                        ? '#dc2626'
                        : 'var(--accent)',
                }}
              >
                {member.status === 'active'
                  ? 'Active Monthly'
                  : member.status === 'cancelled'
                    ? 'Cancelled'
                    : `Free Trial (${member.trialDaysRemaining}d left)`}
              </span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl truncate" style={{ color: 'var(--text-primary)' }}>
              {member.companyName || member.fullName}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setPaymentModal({
                purpose: tierIdToPurpose(currentTier?.id || member.tier || 'medium'),
                title: `${currentTier?.name || 'Member'} Monthly Subscription`,
                subtitle: 'Secure recurring monthly PayPal billing ($ USD)',
                amountUsd: activeMonthlyUsd,
              })
            }
            className="inline-flex min-h-[40px] items-center gap-1.5 border px-3.5 py-2 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface-alt)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            <CreditCard className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span>
              {member.status === 'active'
                ? `Manage PayPal ($${activeMonthlyUsd}/mo)`
                : `Activate via PayPal ($${activeMonthlyUsd}/mo)`}
            </span>
          </button>

          <button
            type="button"
            disabled={isAtListingCap}
            onClick={onOpenSellModal}
            className="inline-flex min-h-[40px] items-center gap-1.5 px-4 py-2 text-xs font-medium cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
              borderRadius: 'var(--radius-btn)',
            }}
            title={
              isAtListingCap
                ? `Listing cap of ${maxListings} reached. Upgrade tier in Dashboard to add more.`
                : 'List a new vehicle'
            }
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isAtListingCap ? `Cap Reached (${myVehicles.length}/${maxListings})` : 'Add Vehicle'}</span>
          </button>
        </div>
      </div>

      {/* Responsive Scrollable Portal Navigation Tabs */}
      <div
        className="flex items-center gap-1 overflow-x-auto border p-1"
        style={{
          backgroundColor: 'var(--bg-surface-alt)',
          borderColor: 'var(--border-color)',
          borderRadius: 'var(--radius-btn)',
        }}
      >
        {(
          [
            { id: 'dashboard', label: 'Dashboard & Usage', icon: BarChart3 },
            { id: 'inventory', label: `My Listings (${myVehicles.length})`, icon: Edit3 },
            { id: 'feed', label: 'CSV & Auto-Fetch', icon: FileSpreadsheet },
            { id: 'profile', label: 'Account & Security', icon: ShieldCheck },
            {
              id: 'notifications',
              label: unreadAlertsCount > 0 ? `Push Alerts (${unreadAlertsCount})` : 'Push Alerts',
              icon: Bell,
            },
          ] as { id: PortalTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                borderRadius: 'calc(var(--radius-btn) - 2px)',
              }}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: DASHBOARD & USAGE ANALYTICS */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {(subActionMsg || subActionErr) && (
            <div
              className="border px-4 py-3 text-xs font-medium"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: subActionErr ? '#dc2626' : 'var(--accent)',
                color: subActionErr ? '#dc2626' : 'var(--accent)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              {subActionErr || subActionMsg}
            </div>
          )}

          {/* Subscription Status + Listing Cap Overview */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section
              className="border p-6 space-y-5 lg:col-span-7"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                    <Layers className="h-3.5 w-3.5" />
                    <span>Subscription Status · PayPal Recurring Monthly</span>
                  </div>
                  <h2 className="font-display text-2xl" style={{ color: 'var(--text-primary)' }}>
                    {currentTier?.name || member.tierName} Plan ·{' '}
                    <span className="tabular-nums">${activeMonthlyUsd}/mo</span>
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {currentTier?.tagline}
                  </p>
                </div>

                <span
                  className="px-2.5 py-1 text-xs font-semibold border"
                  style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    borderColor:
                      member.status === 'active'
                        ? '#15803d'
                        : member.status === 'cancelled'
                          ? '#dc2626'
                          : 'var(--accent)',
                    color:
                      member.status === 'active'
                        ? '#15803d'
                        : member.status === 'cancelled'
                          ? '#dc2626'
                          : 'var(--accent)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  {member.status === 'active'
                    ? 'Active · Auto-Renewing Monthly'
                    : member.status === 'cancelled'
                      ? 'Auto-Renew Cancelled'
                      : `Free Trial (${member.trialDaysRemaining} days left)`}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 border-y py-4 text-xs" style={{ borderColor: 'var(--border-color)' }}>
                <div>
                  <span className="block" style={{ color: 'var(--text-muted)' }}>
                    Billing Cycle
                  </span>
                  <span className="font-semibold mt-0.5 block">Monthly via PayPal</span>
                </div>
                <div>
                  <span className="block" style={{ color: 'var(--text-muted)' }}>
                    {member.status === 'trialing' ? 'Trial Ends' : 'Next Billing Date'}
                  </span>
                  <span className="font-semibold tabular-nums mt-0.5 block">
                    {member.status === 'trialing' && member.trialEndsAt
                      ? member.trialEndsAt.slice(0, 10)
                      : member.nextBillingAt
                        ? member.nextBillingAt.slice(0, 10)
                        : 'On activation'}
                  </span>
                </div>
                <div>
                  <span className="block" style={{ color: 'var(--text-muted)' }}>
                    PayPal Subscription ID
                  </span>
                  <span className="font-mono font-semibold mt-0.5 block truncate">
                    {member.paypalSubscriptionId || 'Pending activation'}
                  </span>
                </div>
              </div>

              {/* Listing Allowance Meter */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                    Inventory Slot Usage
                  </span>
                  <span className="font-semibold tabular-nums" style={{ color: isAtListingCap ? '#dc2626' : 'var(--text-primary)' }}>
                    {myVehicles.length} / {isUnlimited ? 'Unlimited' : `${maxListings} vehicles`}
                  </span>
                </div>
                <div
                  className="h-2.5 w-full overflow-hidden rounded-full border"
                  style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-color)' }}
                >
                  <div
                    className="h-full transition-all"
                    style={{
                      width: `${isUnlimited ? Math.min(100, Math.max(8, myVehicles.length * 3)) : usagePct}%`,
                      backgroundColor: isAtListingCap ? '#dc2626' : 'var(--accent)',
                    }}
                  />
                </div>
                {isAtListingCap && (
                  <p className="text-[11px] font-medium text-red-600">
                    You reached your {currentTier?.name} listing cap. Upgrade to Medium or Large Lot below to publish more inventory.
                  </p>
                )}
              </div>

              {/* Subscription Actions */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setPaymentModal({
                      purpose: tierIdToPurpose(currentTier?.id || member.tier || 'medium'),
                      title: `Pay ${currentTier?.name || 'Member'} Monthly Subscription`,
                      subtitle: 'Recurring monthly billing powered by PayPal Subscriptions API',
                      amountUsd: activeMonthlyUsd,
                    })
                  }
                  className="inline-flex min-h-[40px] items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  <span>
                    {member.status === 'active' ? 'Renew / Pay Monthly via PayPal' : 'Activate Monthly PayPal Billing'}
                  </span>
                </button>

                {member.status !== 'cancelled' && (
                  <button
                    type="button"
                    disabled={switchingTier}
                    onClick={() => void handleCancelSubscription()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 border px-3.5 py-2 text-xs font-medium cursor-pointer disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-muted)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <span>Cancel Auto-Renew</span>
                  </button>
                )}
              </div>
            </section>

            {/* Quick Tier Switcher + Dynamic Enabled Features */}
            <section
              className="border p-6 space-y-4 lg:col-span-5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                  Membership Tiers
                </h3>
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Switch anytime
                </span>
              </div>

              <div className="space-y-2.5">
                {tiers.map((tier) => {
                  const isCurrent = (member.tier || 'medium') === tier.id;
                  const enabledFeatures = tier.features.filter((f) => f.enabled);
                  return (
                    <div
                      key={tier.id}
                      className="border p-3.5 space-y-2"
                      style={{
                        backgroundColor: isCurrent ? 'var(--bg-surface-alt)' : 'var(--bg-canvas)',
                        borderColor: isCurrent ? 'var(--accent)' : 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {tier.name}
                            </span>
                            {tier.isPopular && (
                              <span className="text-[10px] font-semibold uppercase" style={{ color: 'var(--accent)' }}>
                                Popular
                              </span>
                            )}
                          </div>
                          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {tier.maxListings === null ? 'Unlimited vehicles' : `Up to ${tier.maxListings} vehicles`} ·{' '}
                            {enabledFeatures.length} active features
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-sm font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                            ${tier.monthlyPriceUsd}/mo
                          </div>
                          {isCurrent ? (
                            <span className="text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
                              Current Tier
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={switchingTier}
                              onClick={() => void handleSwitchTier(tier.id)}
                              className="mt-1 inline-flex items-center gap-1 border px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                              style={{
                                backgroundColor: 'var(--bg-surface)',
                                borderColor: 'var(--accent)',
                                color: 'var(--accent)',
                                borderRadius: 'calc(var(--radius-btn) - 2px)',
                              }}
                            >
                              <span>Switch</span>
                              <ArrowUpRight className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Usage Analytics KPI Row + Trend Chart + Top Listings */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              {
                label: 'Active Vehicles',
                value: String(analytics?.activeListings ?? myVehicles.length),
                sub: isUnlimited ? 'Unlimited cap' : `${maxListings} max allowed`,
                icon: Layers,
              },
              {
                label: 'Listing Views (Total)',
                value: (analytics?.totalViews ?? 0).toLocaleString(),
                sub: 'Tracked across storefront',
                icon: Eye,
              },
              {
                label: 'Buyer Inquiries',
                value: (analytics?.totalInquiries ?? 0).toLocaleString(),
                sub: 'Direct leads on your cars',
                icon: MessageSquare,
              },
              {
                label: 'Featured Listings',
                value: String(analytics?.featuredCount ?? myVehicles.filter((v) => v.featured).length),
                sub: featuredDiscountAllowed ? 'Priority boost available' : 'Standard placement',
                icon: Sparkles,
              },
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={kpi.label}
                  className="border p-4 space-y-1.5"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-card)',
                  }}
                >
                  <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
                    <span>{kpi.label}</span>
                    <Icon className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  </div>
                  <div className="font-display text-2xl tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {kpi.value}
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {kpi.sub}
                  </div>
                </div>
              );
            })}
          </div>

          {analyticsAllowed ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* 7-day Views & Inquiries Bar Chart */}
              <section
                className="border p-6 space-y-4 lg:col-span-6"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-card)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                      7-Day Listing Traffic &amp; Buyer Leads
                    </h3>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Live views and buyer inquiry conversions across your active inventory
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={dashboardBusy}
                    onClick={() => void loadDashboard()}
                    className="border px-2.5 py-1.5 text-xs cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${dashboardBusy ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                <div className="grid grid-cols-7 gap-2 items-end h-40 pt-4">
                  {(analytics?.dailySeries || []).map((day, idx) => {
                    const vHeight = Math.max(8, Math.round((day.views / maxTrendVal) * 100));
                    const iHeight = Math.max(4, Math.round((day.inquiries / maxTrendVal) * 100));
                    return (
                      <div key={`${day.label}-${idx}`} className="flex flex-col items-center gap-1.5 h-full justify-end">
                        <div className="flex items-end gap-1 w-full justify-center flex-1">
                          <div
                            title={`${day.views} views`}
                            className="w-3 sm:w-4 rounded-t transition-all"
                            style={{
                              height: `${vHeight}%`,
                              backgroundColor: 'var(--accent)',
                            }}
                          />
                          <div
                            title={`${day.inquiries} inquiries`}
                            className="w-2 sm:w-2.5 rounded-t transition-all"
                            style={{
                              height: `${iHeight}%`,
                              backgroundColor: '#15803d',
                            }}
                          />
                        </div>
                        <span className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {day.label}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center gap-5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: 'var(--accent)' }} />
                    Listing Views
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-emerald-700" />
                    Buyer Inquiries
                  </span>
                </div>
              </section>

              {/* Top Performing Vehicles */}
              <section
                className="border p-6 space-y-4 lg:col-span-6"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-card)',
                }}
              >
                <h3 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                  Top Performing Inventory
                </h3>
                {(analytics?.topListings || []).length === 0 ? (
                  <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                    Publish vehicles to see view counts and buyer inquiry rankings here.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {(analytics?.topListings || []).map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 border p-3 text-xs"
                        style={{
                          backgroundColor: 'var(--bg-surface-alt)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        <div className="min-w-0">
                          <p className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                            {item.title}
                          </p>
                          <p className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                            ${item.price.toLocaleString()} USD
                          </p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0 tabular-nums">
                          <span>
                            <strong>{item.views}</strong> views
                          </span>
                          <span style={{ color: 'var(--accent)' }}>
                            <strong>{item.inquiries}</strong> leads
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          ) : (
            <div
              className="border p-6 flex flex-wrap items-center justify-between gap-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <div className="space-y-1">
                <h3 className="font-display text-base flex items-center gap-2">
                  <Lock className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  <span>Detailed Traffic Charts Locked on Current Tier</span>
                </h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Your current tier has detailed analytics toggled off by the administrator. Switch to a higher tier above to unlock traffic graphs.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: LOCAL LISTING MANAGEMENT */}
      {activeTab === 'inventory' && (
        <div className="space-y-6">
          <div
            className="flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-xs"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: isAtListingCap ? '#dc2626' : 'var(--border-color)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            <span>
              <strong>{currentTier?.name}:</strong> Using{' '}
              <strong className="tabular-nums">
                {myVehicles.length} / {isUnlimited ? 'Unlimited' : maxListings}
              </strong>{' '}
              listing slots.
            </span>
            {isAtListingCap && (
              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className="font-semibold underline cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                Upgrade Tier to Add More Cars
              </button>
            )}
          </div>

          {editMsg && (
            <div
              className="border px-4 py-3 text-xs font-medium"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--accent)',
                color: 'var(--accent)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              {editMsg}
            </div>
          )}

          {editingVehicle && (
            <form
              onSubmit={handleSaveEditedVehicle}
              className="border p-6 space-y-5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--accent)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <div className="flex items-center justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border-color)' }}>
                <h2 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                  Edit Listing Locally: {editingVehicle.title}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingVehicle(null)}
                  className="text-xs underline cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Close Editor
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    Stock Number
                  </label>
                  <input
                    type="text"
                    value={editingVehicle.stockNumber || ''}
                    onChange={(e) =>
                      setEditingVehicle({ ...editingVehicle, stockNumber: e.target.value })
                    }
                    className="w-full border px-3 py-2 text-sm font-mono"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    Year
                  </label>
                  <input
                    type="number"
                    value={editingVehicle.year}
                    onChange={(e) =>
                      setEditingVehicle({ ...editingVehicle, year: Number(e.target.value) })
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
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    Make
                  </label>
                  <input
                    type="text"
                    value={editingVehicle.make}
                    onChange={(e) =>
                      setEditingVehicle({ ...editingVehicle, make: e.target.value })
                    }
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    Model
                  </label>
                  <input
                    type="text"
                    value={editingVehicle.model}
                    onChange={(e) =>
                      setEditingVehicle({ ...editingVehicle, model: e.target.value })
                    }
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    Trim
                  </label>
                  <input
                    type="text"
                    value={editingVehicle.trim || ''}
                    onChange={(e) =>
                      setEditingVehicle({ ...editingVehicle, trim: e.target.value })
                    }
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    Color
                  </label>
                  <input
                    type="text"
                    value={editingVehicle.exteriorColor}
                    onChange={(e) =>
                      setEditingVehicle({ ...editingVehicle, exteriorColor: e.target.value })
                    }
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    Running Condition
                  </label>
                  <input
                    type="text"
                    value={editingVehicle.runningCondition || ''}
                    onChange={(e) =>
                      setEditingVehicle({ ...editingVehicle, runningCondition: e.target.value })
                    }
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    List Price (USD $)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingVehicle.price}
                    onChange={(e) =>
                      setEditingVehicle({ ...editingVehicle, price: Number(e.target.value) })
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
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    Discount Price (USD $)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingVehicle.discountPrice || 0}
                    onChange={(e) =>
                      setEditingVehicle({
                        ...editingVehicle,
                        discountPrice: Number(e.target.value) || undefined,
                      })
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
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    Type
                  </label>
                  <select
                    value={editingVehicle.bodyType}
                    onChange={(e) =>
                      setEditingVehicle({ ...editingVehicle, bodyType: e.target.value })
                    }
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    {Array.from(new Set([...vehicleTypes, editingVehicle.bodyType])).map((typeOpt) => (
                      <option key={typeOpt} value={typeOpt}>
                        {typeOpt}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <SellerVideoUrlField
                    compact
                    value={editingVehicle.video360Url}
                    onChange={(nextUrl) =>
                      setEditingVehicle({ ...editingVehicle, video360Url: nextUrl })
                    }
                    fallbackImages={editingVehicle.images}
                    vehicleTitle={editingVehicle.title}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                  Main Description
                </label>
                <textarea
                  rows={3}
                  value={editingVehicle.description}
                  onChange={(e) =>
                    setEditingVehicle({ ...editingVehicle, description: e.target.value })
                  }
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
              </div>

              {/* Manage Images Locally */}
              <div className="space-y-3 border-t pt-4" style={{ borderColor: 'var(--border-color)' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold block">
                      Auto-Carousel Images ({editingVehicle.images.length}/{MAX_IMAGES_PER_LISTING} max)
                    </span>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Up to {MAX_IMAGES_PER_LISTING} images per listing. Uploaded photos are auto-resized under 450 KB.
                    </span>
                  </div>
                  <label
                    className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium ${
                      editingVehicle.images.length >= MAX_IMAGES_PER_LISTING || editImageBusy
                        ? 'opacity-50 cursor-not-allowed'
                        : 'cursor-pointer'
                    }`}
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {editImageBusy
                        ? 'Resizing Photos...'
                        : editingVehicle.images.length >= MAX_IMAGES_PER_LISTING
                          ? `Limit Reached (${MAX_IMAGES_PER_LISTING}/${MAX_IMAGES_PER_LISTING})`
                          : 'Upload Photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={editImageBusy || editingVehicle.images.length >= MAX_IMAGES_PER_LISTING}
                      onChange={(e) => void handleEditImageUpload(e)}
                      className="hidden"
                    />
                  </label>
                </div>

                {editImageOptimizeNote && (
                  <p className="text-[11px] font-medium" style={{ color: 'var(--accent)' }}>
                    {editImageOptimizeNote}
                  </p>
                )}

                <div className="flex gap-2">
                  <input
                    type="url"
                    value={newImageUrl}
                    disabled={editingVehicle.images.length >= MAX_IMAGES_PER_LISTING}
                    onChange={(e) => setNewImageUrl(e.target.value)}
                    placeholder={
                      editingVehicle.images.length >= MAX_IMAGES_PER_LISTING
                        ? `Maximum ${MAX_IMAGES_PER_LISTING} photos reached`
                        : 'Paste additional photo URL...'
                    }
                    className="flex-1 border px-3 py-1.5 text-xs disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                  <button
                    type="button"
                    disabled={editingVehicle.images.length >= MAX_IMAGES_PER_LISTING}
                    onClick={() => {
                      if (!newImageUrl.trim()) return;
                      if (editingVehicle.images.length >= MAX_IMAGES_PER_LISTING) {
                        setEditImageOptimizeNote(`Maximum ${MAX_IMAGES_PER_LISTING} images per listing reached.`);
                        return;
                      }
                      setEditingVehicle({
                        ...editingVehicle,
                        images: [...editingVehicle.images, newImageUrl.trim()],
                      });
                      setNewImageUrl('');
                    }}
                    className="border px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    Add Photo
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {editingVehicle.images.map((img, i) => (
                    <div key={`${img}-${i}`} className="relative h-16 w-24 overflow-hidden border" style={{ borderColor: 'var(--border-color)', borderRadius: 'var(--radius-btn)' }}>
                      <img src={img} alt="" className="h-full w-full object-cover" />
                      {editingVehicle.images.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditingVehicle({
                              ...editingVehicle,
                              images: editingVehicle.images.filter((_, idx) => idx !== i),
                            })
                          }
                          className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded bg-black/70 text-white cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingVehicle(null)}
                  className="border px-4 py-2 text-xs font-medium cursor-pointer"
                  style={{ borderColor: 'var(--border-color)', borderRadius: 'var(--radius-btn)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{editSaving ? 'Saving...' : 'Save Vehicle Changes'}</span>
                </button>
              </div>
            </form>
          )}

          {myVehicles.length === 0 ? (
            <div
              className="border p-10 text-center text-sm"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-muted)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              You have no vehicles listed yet. Use CSV Upload, Auto-Fetch, or Add Vehicle above.
            </div>
          ) : (
            <div className="space-y-3">
              {myVehicles.map((v) => {
                const hasDisc = Boolean(v.discountPrice && v.discountPrice > 0 && v.discountPrice < v.price);
                const pct = hasDisc ? Math.round(((v.price - v.discountPrice!) / v.price) * 100) : 0;
                return (
                  <div
                    key={v.id}
                    className="flex flex-wrap items-center justify-between gap-4 border p-4"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: v.feedErrors?.length ? '#d97706' : 'var(--border-color)',
                      borderRadius: 'var(--radius-card)',
                    }}
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <img
                        src={v.images[0]}
                        alt={v.title}
                        className="h-16 w-24 shrink-0 rounded object-cover border"
                        style={{ borderColor: 'var(--border-color)' }}
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          <span className="font-mono">{v.stockNumber || v.id}</span>
                          <span>·</span>
                          <span>{v.exteriorColor}</span>
                          <span>·</span>
                          <span>{v.viewCount ?? 0} views</span>
                          <span>·</span>
                          <span>{v.inquiryCount ?? 0} leads</span>
                          {hasDisc && (
                            <span className="px-1.5 py-0.5 text-[11px] font-semibold bg-emerald-700 text-white rounded">
                              Save {pct}%
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectVehicle(v)}
                          className="font-display text-base hover:underline text-left cursor-pointer truncate block"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {v.title}
                        </button>
                        <p className="text-xs font-semibold tabular-nums" style={{ color: 'var(--accent)' }}>
                          {formatConvertedPrice(hasDisc ? v.discountPrice! : v.price, buyerCurrency, exchangeRates)}
                        </p>
                        {v.feedErrors && v.feedErrors.length > 0 && (
                          <p className="text-xs font-medium text-amber-700">
                            Needs Review: {v.feedErrors.join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!v.featured ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPaymentModal({
                              purpose: 'featured_boost',
                              title: `Feature Listing: ${v.title}`,
                              subtitle: 'Promote listing to top featured showroom slots via PayPal',
                              amountUsd: Math.max(1, feeConfig.featuredBoostUsd),
                              vehicleId: v.id,
                            })
                          }
                          className="inline-flex min-h-[38px] items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer"
                          style={{
                            backgroundColor: 'var(--bg-surface-alt)',
                            borderColor: 'var(--accent)',
                            color: 'var(--accent)',
                            borderRadius: 'var(--radius-btn)',
                          }}
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>Boost via PayPal (${Math.max(1, feeConfig.featuredBoostUsd)})</span>
                        </button>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold"
                          style={{
                            backgroundColor: 'var(--accent)',
                            color: 'var(--accent-fg)',
                            borderRadius: 'var(--radius-btn)',
                          }}
                        >
                          Featured
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingVehicle(v)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-surface-alt)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteVehicle(v.id)}
                        className="inline-flex min-h-[38px] items-center gap-1 border px-3 py-1.5 text-xs font-medium text-red-600 cursor-pointer"
                        style={{
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CSV UPLOAD & PROVIDER AUTO-FETCH */}
      {activeTab === 'feed' && (
        <div className="space-y-6">
          {!csvAutofeedAllowed ? (
            <div
              className="border p-6 space-y-3"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <div className="flex items-center gap-2">
                <Lock className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                <h2 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                  CSV &amp; Auto-Fetch Feeds Not Enabled on {currentTier?.name}
                </h2>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                Bulk CSV upload and automated DMS feed sync are currently turned off for the{' '}
                <strong>{currentTier?.name}</strong> tier. Switch to a higher tier in your Dashboard to unlock automated feed imports, or continue adding individual cars with the Add Vehicle button.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className="px-4 py-2 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                View Upgrade Options in Dashboard
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Automatic Provider / Website Feed Fetch */}
                <section
                  className="border p-6 space-y-4"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-card)',
                  }}
                >
                  <div className="space-y-1">
                    <h2 className="font-display text-lg flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      <Globe className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                      Automatic Website / Provider Feed Fetch
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Connect your DMS or dealership website CSV feed URL. Remaining tier capacity:{' '}
                      <strong>{isUnlimited ? 'Unlimited' : `${Math.max(0, (maxListings || 0) - myVehicles.length)} slots`}</strong>.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                      Dealership / Provider CSV Feed URL
                    </label>
                    <input
                      type="text"
                      value={feedUrl}
                      onChange={(e) => setFeedUrl(e.target.value)}
                      placeholder="https://yourdealership.com/inventory-feed.csv"
                      className="w-full border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={feedBusy}
                      onClick={() => void handleFetchFeedUrl(feedUrl)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium cursor-pointer disabled:opacity-60"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-fg)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${feedBusy ? 'animate-spin' : ''}`} />
                      <span>Fetch &amp; Sync Feed Now</span>
                    </button>

                    <button
                      type="button"
                      disabled={feedBusy}
                      onClick={() => {
                        setFeedUrl('/api/sample-dealer-feed.csv');
                        void handleFetchFeedUrl('/api/sample-dealer-feed.csv');
                      }}
                      className="inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-medium cursor-pointer disabled:opacity-60"
                      style={{
                        backgroundColor: 'var(--bg-surface-alt)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      <span>Test Sample Dealer CSV</span>
                    </button>
                  </div>
                </section>

                {/* Manual CSV Upload */}
                <section
                  className="border p-6 space-y-4"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-card)',
                  }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <h2 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                        Manual CSV Inventory Upload
                      </h2>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        Upload a CSV spreadsheet or paste rows below.
                      </p>
                    </div>

                    <label
                      className="inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-surface-alt)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Choose .csv File</span>
                      <input type="file" accept=".csv,text/csv" onChange={handleCsvFileSelected} className="hidden" />
                    </label>
                  </div>

                  <textarea
                    rows={4}
                    value={csvText}
                    onChange={(e) => setCsvText(e.target.value)}
                    placeholder="Stock Number,Year,Make,Model,Trim,Color,Running Condition,Price,Discount Price&#10;STK-101,2024,Porsche,911,Carrera S,Chalk Gray,Runs & Drives,159000,141500"
                    className="w-full border px-3 py-2 font-mono text-xs"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />

                  <div className="flex items-center justify-between gap-3">
                    <a
                      href="/api/sample-dealer-feed.csv"
                      download="sample-dealer-feed.csv"
                      className="text-xs underline"
                      style={{ color: 'var(--accent)' }}
                    >
                      Download CSV Template
                    </a>

                    <button
                      type="button"
                      disabled={feedBusy}
                      onClick={() => void handleImportCsv()}
                      className="px-4 py-2 text-xs font-medium cursor-pointer disabled:opacity-60"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-fg)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      {feedBusy ? 'Processing Feed...' : 'Upload & Process CSV'}
                    </button>
                  </div>
                </section>
              </div>

              {feedError && (
                <div
                  className="border px-4 py-3 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: '#dc2626',
                    color: '#dc2626',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  {feedError}
                </div>
              )}

              {lastSyncResult && (
                <section
                  className="border p-6 space-y-4"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-card)',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-start gap-2.5">
                      {lastSyncResult.errorCount > 0 ? (
                        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                      ) : (
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                      )}
                      <div>
                        <h3 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                          Feed Processed: {lastSyncResult.importedCount} Vehicles Listed Online
                        </h3>
                        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          {lastSyncResult.errorCount === 0
                            ? 'All required fields and vehicle models validated cleanly.'
                            : `${lastSyncResult.errorCount} row(s) had missing fields or unknown models. Error Spreadsheet logged for Seller (${member.email}) and Admin (${adminEmail}).`}
                        </p>
                      </div>
                    </div>

                    {lastSyncResult.notification && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            downloadCsvSpreadsheet(
                              lastSyncResult.notification!.csvReportContent,
                              `feed-errors-${lastSyncResult.notification!.id}.csv`
                            )
                          }
                          className="inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-medium cursor-pointer"
                          style={{
                            backgroundColor: 'var(--bg-surface-alt)',
                            borderColor: 'var(--border-color)',
                            color: 'var(--text-primary)',
                            borderRadius: 'var(--radius-btn)',
                          }}
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download Error Spreadsheet (.csv)</span>
                        </button>
                        <a
                          href={`mailto:${encodeURIComponent(
                            `${member.email},${adminEmail}`
                          )}?subject=${encodeURIComponent(
                            `Feed Error Spreadsheet (${lastSyncResult.errorCount} items listed for review)`
                          )}&body=${encodeURIComponent(
                            `Feed Report:\n\n${lastSyncResult.notification.csvReportContent}`
                          )}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium"
                          style={{
                            backgroundColor: 'var(--accent)',
                            color: 'var(--accent-fg)',
                            borderRadius: 'var(--radius-btn)',
                          }}
                        >
                          <Mail className="h-3.5 w-3.5" />
                          <span>Email Seller &amp; Admin</span>
                        </a>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {notifications.length > 0 && (
                <section
                  className="border p-5 space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-card)',
                  }}
                >
                  <h3 className="font-display text-base" style={{ color: 'var(--text-primary)' }}>
                    Seller &amp; Admin Error Spreadsheet History ({notifications.length})
                  </h3>
                  <div className="space-y-2">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className="flex flex-wrap items-center justify-between gap-3 border p-3 text-xs"
                        style={{
                          backgroundColor: 'var(--bg-surface-alt)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        <div className="space-y-0.5">
                          <p className="font-medium" style={{ color: 'var(--text-primary)' }}>
                            {n.deliveryStatus}
                          </p>
                          <p style={{ color: 'var(--text-muted)' }}>
                            {n.createdAt.slice(0, 16).replace('T', ' ')} · {n.errorCount} flagged of {n.totalImported} vehicles
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => downloadCsvSpreadsheet(n.csvReportContent, `errors-${n.id}.csv`)}
                          className="inline-flex items-center gap-1 border px-3 py-1.5 font-medium cursor-pointer"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-color)',
                            color: 'var(--text-primary)',
                            borderRadius: 'var(--radius-btn)',
                          }}
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download CSV</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 4: ACCOUNT PROFILE & SECURITY SETTINGS */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Account & Dealership Branding Form */}
          <form
            onSubmit={handleSaveProfile}
            className="border p-6 space-y-5 lg:col-span-7"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-card)',
            }}
          >
            <div className="space-y-1">
              <h2 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                Account Information &amp; Dealership Branding
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Update your contact details, showroom info, and uploaded logo shown across your active vehicle listings.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-5 border p-4" style={{ backgroundColor: 'var(--bg-surface-alt)', borderColor: 'var(--border-color)', borderRadius: 'var(--radius-btn)' }}>
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt="Dealership logo preview"
                  className="h-16 w-16 rounded-lg object-cover border bg-white"
                  style={{ borderColor: 'var(--border-color)' }}
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-lg border" style={{ borderColor: 'var(--border-color)' }}>
                  <Building2 className="h-7 w-7 opacity-40" />
                </div>
              )}

              <div className="flex-1 space-y-2 min-w-[200px]">
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    className="inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{logoBusy ? 'Resizing...' : 'Upload Dealership Logo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={logoBusy}
                      onChange={(e) => void handleLogoFileUpload(e)}
                      className="hidden"
                    />
                  </label>

                  {logoUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setLogoUrl('');
                        setLogoOptimizeNote('');
                      }}
                      className="text-xs underline text-red-600 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
                {logoOptimizeNote && (
                  <p className="text-[11px] font-medium" style={{ color: 'var(--accent)' }}>
                    {logoOptimizeNote}
                  </p>
                )}
                <input
                  type="url"
                  value={logoUrl.startsWith('data:') ? '' : logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="Or paste logo image URL (https://...)"
                  className="w-full border px-3 py-1.5 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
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
                  Account Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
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
                  Phone / WhatsApp
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (555) 234-5678"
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
                  Seller Type
                </label>
                <select
                  value={accountType}
                  onChange={(e) =>
                    setAccountType(e.target.value as 'Private Seller' | 'Dealership')
                  }
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <option value="Dealership">Dealership / Showroom</option>
                  <option value="Private Seller">Private Seller</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Showroom / Company Name
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                    City
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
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
                    Country
                  </label>
                  <select
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full border px-2 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    {COUNTRIES_LIST.filter((c) => c !== 'All Countries').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                Dealership / Seller Bio
              </label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell buyers about your dealership, inspection standards, or showroom hours..."
                className="w-full border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-color)',
                  borderRadius: 'var(--radius-btn)',
                }}
              />
            </div>

            {profileMsg && (
              <p className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                {profileMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={profileSaving}
              className="inline-flex min-h-[42px] items-center gap-1.5 px-5 py-2.5 text-sm font-medium cursor-pointer disabled:opacity-60"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              <Save className="h-4 w-4" />
              <span>{profileSaving ? 'Saving...' : 'Save Account Profile'}</span>
            </button>
          </form>

          {/* Security: Password Change & Notification Preferences */}
          <div className="space-y-6 lg:col-span-5">
            <form
              onSubmit={handleChangePassword}
              className="border p-6 space-y-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                <h2 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                  Change Password
                </h2>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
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
                  New Password (8+ characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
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
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                />
              </div>

              {pwdErr && <p className="text-xs text-red-600">{pwdErr}</p>}
              {pwdMsg && (
                <p className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                  {pwdMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={pwdSaving}
                className="w-full min-h-[42px] px-4 py-2 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                {pwdSaving ? 'Updating Password...' : 'Update Account Password'}
              </button>
            </form>

            {/* Security & Alert Preferences */}
            <section
              className="border p-6 space-y-3"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                <h2 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
                  Security &amp; Alert Preferences
                </h2>
              </div>

              {(
                [
                  {
                    key: 'pushSubscriptionAlerts',
                    label: 'Push notifications for subscription & billing status',
                  },
                  {
                    key: 'emailBillingReceipts',
                    label: 'Email receipts & renewal reminders (PayPal billing)',
                  },
                  {
                    key: 'emailLeadAlerts',
                    label: 'Instant email alerts on new buyer vehicle inquiries',
                  },
                  {
                    key: 'loginAlertsEnabled',
                    label: 'Security alert notifications on new device sign-in',
                  },
                ] as { key: keyof MemberPreferences; label: string }[]
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-3 border p-3 text-xs cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    disabled={prefsSaving}
                    checked={prefs[item.key]}
                    onChange={(e) =>
                      void handleSavePreferences({ ...prefs, [item.key]: e.target.checked })
                    }
                    className="h-4 w-4 shrink-0"
                    style={{ accentColor: 'var(--accent)' }}
                  />
                </label>
              ))}

              {prefsMsg && (
                <p className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                  {prefsMsg}
                </p>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 5: PUSH NOTIFICATIONS & SUBSCRIPTION ALERTS */}
      {activeTab === 'notifications' && (
        <div className="space-y-6">
          <section
            className="border p-6 space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-card)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-display text-xl flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <Bell className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                  <span>Browser Push Notifications for Subscription Status</span>
                </h2>
                <p className="text-xs max-w-2xl" style={{ color: 'var(--text-muted)' }}>
                  Stay informed on PayPal monthly renewals, trial expiration reminders, tier changes, and listing boosts via our Service Worker push channel.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isPushSupported() && pushPerm !== 'granted' && (
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={() => void handleEnablePush()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <Bell className="h-3.5 w-3.5" />
                    <span>{pushBusy ? 'Enabling...' : 'Enable Push Notifications'}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={() => void handleSendTestPush()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 border px-3.5 py-2 text-xs font-medium cursor-pointer disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <span>Send Test Subscription Push</span>
                </button>
              </div>
            </div>

            <div className="text-xs flex flex-wrap items-center gap-4 border-t pt-3" style={{ borderColor: 'var(--border-color)', color: 'var(--text-muted)' }}>
              <span>
                Browser Permission:{' '}
                <strong style={{ color: pushPerm === 'granted' ? '#15803d' : 'var(--text-primary)' }}>
                  {pushPerm === 'granted'
                    ? 'Enabled (Active)'
                    : pushPerm === 'denied'
                      ? 'Blocked in browser settings'
                      : pushPerm === 'unsupported'
                        ? 'Not supported in this browser'
                        : 'Not yet enabled'}
                </strong>
              </span>
              {pushMsg && (
                <span className="font-medium" style={{ color: 'var(--accent)' }}>
                  {pushMsg}
                </span>
              )}
            </div>
          </section>

          <section
            className="border p-6 space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-card)',
            }}
          >
            <h3 className="font-display text-lg" style={{ color: 'var(--text-primary)' }}>
              Subscription &amp; Account Alert Feed ({subNotifications.length})
            </h3>
            {subNotifications.length === 0 ? (
              <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                No subscription status notifications yet. Test a push alert above or update your PayPal billing plan.
              </p>
            ) : (
              <div className="space-y-2.5">
                {subNotifications.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 border p-4 text-xs"
                    style={{
                      backgroundColor: item.read ? 'var(--bg-surface-alt)' : 'var(--bg-surface)',
                      borderColor: item.read ? 'var(--border-color)' : 'var(--accent)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {item.title}
                        </span>
                        {!item.read && (
                          <span className="text-[10px] font-semibold uppercase" style={{ color: 'var(--accent)' }}>
                            Unread
                          </span>
                        )}
                      </div>
                      <p style={{ color: 'var(--text-muted)' }}>{item.body}</p>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {item.createdAt.slice(0, 16).replace('T', ' ')} · {item.type}
                      </p>
                    </div>
                    {!item.read && (
                      <button
                        type="button"
                        onClick={() => void handleMarkAlertRead(item.id)}
                        className="border px-3 py-1.5 text-xs font-medium cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-surface-alt)',
                          borderColor: 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        Mark Read
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {paymentModal && (
        <PaymentPortalModal
          isOpen={Boolean(paymentModal)}
          onClose={() => {
            setPaymentModal(null);
            void loadDashboard();
          }}
          purpose={paymentModal.purpose}
          title={paymentModal.title}
          subtitle={paymentModal.subtitle}
          estimatedAmountUsd={paymentModal.amountUsd}
          vehicleId={paymentModal.vehicleId}
          token={token}
          defaultName={member.fullName}
          defaultEmail={member.email}
          buyerCurrency={buyerCurrency}
          exchangeRates={exchangeRates}
          onPaymentConfirmed={(updatedMember) => {
            if (updatedMember) onUpdateMember(updatedMember);
            void loadDashboard();
            void onVehiclesSynced();
          }}
        />
      )}
    </div>
  );
};
