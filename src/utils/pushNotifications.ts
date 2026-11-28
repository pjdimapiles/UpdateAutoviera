export type PushPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator
  );
}

export function getPushPermissionState(): PushPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    return await navigator.serviceWorker.register('/sw.js');
  } catch {
    return null;
  }
}

export async function requestAndRegisterPush(
  token: string
): Promise<{
  ok: boolean;
  permission: PushPermissionState;
  endpoint?: string;
  message: string;
  error?: string;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    const err = 'Browser notifications are not supported in this browser.';
    return {
      ok: false,
      permission: 'unsupported',
      message: err,
      error: err,
    };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      const err =
        permission === 'denied'
          ? 'Notification permission was denied in browser settings.'
          : 'Notification permission prompt was dismissed.';
      return {
        ok: false,
        permission,
        message: err,
        error: err,
      };
    }

    const reg = await registerServiceWorker();
    let endpoint = `local-sw://${window.location.origin}/member-push`;
    let p256dh = '';
    let auth = '';

    if (reg && 'pushManager' in reg) {
      try {
        const existingSub = await reg.pushManager.getSubscription();
        if (existingSub) {
          const json = existingSub.toJSON();
          endpoint = existingSub.endpoint || endpoint;
          p256dh = json.keys?.p256dh || '';
          auth = json.keys?.auth || '';
        }
      } catch {
        // Fallback to active Service Worker showNotification delivery
      }
    }

    await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        endpoint,
        keys: { p256dh, auth },
        userAgent: navigator.userAgent.slice(0, 140),
      }),
    });

    await triggerBrowserNotification(
      'Subscription Push Alerts Enabled',
      'You will now receive instant updates on your membership status, PayPal renewals, and buyer leads.'
    );

    return {
      ok: true,
      permission: 'granted',
      endpoint,
      message: 'Browser push alerts enabled for your subscription status.',
    };
  } catch {
    const err = 'Could not enable push notifications right now.';
    return {
      ok: false,
      permission: getPushPermissionState(),
      message: err,
      error: err,
    };
  }
}

export async function triggerBrowserNotification(
  title: string,
  body: string
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  try {
    const reg = await registerServiceWorker();
    if (reg) {
      await reg.showNotification(title, {
        body,
        tag: `autogrid-${Date.now()}`,
      });
      return true;
    }
  } catch {
    // Fallback to Notification constructor
  }

  try {
    new Notification(title, { body });
    return true;
  } catch {
    return false;
  }
}
