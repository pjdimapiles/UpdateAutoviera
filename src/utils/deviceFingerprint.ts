const DEVICE_TOKEN_KEY = 'autogrid_device_token_v1';

export interface DeviceFingerprintPayload {
  deviceFingerprint: string;
  deviceToken: string;
  deviceSummary: string;
}

function getOrCreateDeviceToken(): string {
  try {
    const existing = localStorage.getItem(DEVICE_TOKEN_KEY);
    if (existing && existing.length >= 16) return existing;
    const generated =
      typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(DEVICE_TOKEN_KEY, generated);
    return generated;
  } catch {
    return 'ephemeral-device-token';
  }
}

function getWebGlRenderer(): string {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl') ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) return 'no-webgl';
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (!debugInfo) return gl.getParameter(gl.RENDERER) || 'webgl';
    const vendor = gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) || '';
    const renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '';
    return `${vendor}|${renderer}`;
  } catch {
    return 'webgl-unavailable';
  }
}

function getCanvasSignature(): string {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 'no-2d';
    ctx.textBaseline = 'top';
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#0f4c81';
    ctx.fillRect(12, 8, 90, 20);
    ctx.fillStyle = '#111418';
    ctx.fillText('AutoGrid-Device-Check-360', 8, 12);
    return canvas.toDataURL().slice(-64);
  } catch {
    return 'canvas-unavailable';
  }
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const buffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic non-crypto fallback if subtle is unavailable
  let h1 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h1 ^= input.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return `fallback-${(h1 >>> 0).toString(16).padStart(16, '0')}`;
}

export async function getDeviceFingerprint(): Promise<DeviceFingerprintPayload> {
  const deviceToken = getOrCreateDeviceToken();
  const screenInfo = `${window.screen.width}x${window.screen.height}x${window.screen.colorDepth}@${window.devicePixelRatio || 1}`;
  const cores = navigator.hardwareConcurrency || 0;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 0;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const lang = navigator.language || 'en-US';
  const platform = navigator.platform || 'unknown';
  const gpu = getWebGlRenderer();
  const canvasSig = getCanvasSignature();

  const rawHardwareVector = [
    platform,
    screenInfo,
    cores,
    mem,
    tz,
    lang,
    gpu,
    canvasSig,
  ].join('::');

  const deviceFingerprint = await sha256Hex(rawHardwareVector);
  const shortGpu = gpu.split('|').pop()?.slice(0, 32) || 'Standard GPU';
  const deviceSummary = `${platform} · ${window.screen.width}x${window.screen.height} · ${shortGpu}`;

  return {
    deviceFingerprint,
    deviceToken,
    deviceSummary,
  };
}
