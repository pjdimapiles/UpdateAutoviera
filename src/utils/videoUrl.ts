export type VideoProviderId =
  | 'turntable'
  | 'youtube'
  | 'vimeo'
  | 'dailymotion'
  | 'loom'
  | 'streamable'
  | 'gdrive'
  | 'wistia'
  | 'dropbox'
  | 'hls'
  | 'direct'
  | 'unsupported';

export type VideoPlaybackKind = 'turntable' | 'embed' | 'hls' | 'direct-video' | 'unsupported';

export interface ParsedSellerVideo {
  isValid: boolean;
  kind: VideoPlaybackKind;
  provider: VideoProviderId;
  providerName: string;
  originalUrl: string;
  safeUrl?: string;
  embedUrl?: string;
  streamProxyUrl?: string;
  videoId?: string;
  errorReason?: string;
}

function parseYouTubeStartSeconds(url: URL): number | undefined {
  const raw = url.searchParams.get('t') || url.searchParams.get('start');
  if (!raw) return undefined;
  if (/^\d+$/.test(raw)) {
    return Number(raw);
  }
  const match = raw.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i);
  if (!match) return undefined;
  const hours = Number(match[1] || 0);
  const mins = Number(match[2] || 0);
  const secs = Number(match[3] || 0);
  const total = hours * 3600 + mins * 60 + secs;
  return total > 0 ? total : undefined;
}

export function extractYouTubeVideoId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const parts = url.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be' && parts[0]) {
    return /^[a-zA-Z0-9_-]{6,20}$/.test(parts[0]) ? parts[0] : null;
  }

  if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    const vParam = url.searchParams.get('v');
    if (vParam && /^[a-zA-Z0-9_-]{6,20}$/.test(vParam)) {
      return vParam;
    }
    if (
      parts.length >= 2 &&
      ['embed', 'shorts', 'live', 'v'].includes(parts[0].toLowerCase()) &&
      /^[a-zA-Z0-9_-]{6,20}$/.test(parts[1])
    ) {
      return parts[1];
    }
  }

  return null;
}

export function normalizeInputVideoUrl(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('turntable://')) return trimmed;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return trimmed;
  }
  if (/^(www\.)?(youtube\.com|youtu\.be|vimeo\.com|dailymotion\.com|dai\.ly|loom\.com|streamable\.com|drive\.google\.com|dropbox\.com)/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function buildSiteVideoProxyUrl(safeHttpUrl: string): string {
  return `/api/media/stream-video?url=${encodeURIComponent(safeHttpUrl)}`;
}

export function parseSellerVideoUrl(rawUrl?: string | null): ParsedSellerVideo {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return {
      isValid: false,
      kind: 'unsupported',
      provider: 'unsupported',
      providerName: 'No Video URL',
      originalUrl: '',
      errorReason: 'Please enter a valid http:// or https:// video URL.',
    };
  }

  if (trimmed.startsWith('turntable://')) {
    return {
      isValid: true,
      kind: 'turntable',
      provider: 'turntable',
      providerName: '360° Photo Orbit Reel',
      originalUrl: trimmed,
      safeUrl: trimmed,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(normalizeInputVideoUrl(trimmed));
  } catch {
    return {
      isValid: false,
      kind: 'unsupported',
      provider: 'unsupported',
      providerName: 'Invalid URL',
      originalUrl: trimmed,
      errorReason: 'Enter a valid full URL starting with https:// or http://.',
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      isValid: false,
      kind: 'unsupported',
      provider: 'unsupported',
      providerName: 'Blocked URL Scheme',
      originalUrl: trimmed,
      errorReason: 'Only https://, http://, or turntable:// video URLs are allowed.',
    };
  }

  const safeUrl = parsed.toString();
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const pathLower = parsed.pathname.toLowerCase();
  const parts = parsed.pathname.split('/').filter(Boolean);

  // 1. YouTube
  const ytId = extractYouTubeVideoId(parsed);
  if (ytId) {
    const startSec = parseYouTubeStartSeconds(parsed);
    const params = new URLSearchParams({
      rel: '0',
      modestbranding: '1',
      playsinline: '1',
    });
    if (startSec) {
      params.set('start', String(startSec));
    }
    return {
      isValid: true,
      kind: 'embed',
      provider: 'youtube',
      providerName: 'YouTube',
      originalUrl: trimmed,
      safeUrl,
      videoId: ytId,
      embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytId)}?${params.toString()}`,
    };
  }

  // 2. Vimeo
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const numericPart = [...parts].reverse().find((seg) => /^\d{5,15}$/.test(seg));
    if (numericPart) {
      return {
        isValid: true,
        kind: 'embed',
        provider: 'vimeo',
        providerName: 'Vimeo',
        originalUrl: trimmed,
        safeUrl,
        videoId: numericPart,
        embedUrl: `https://player.vimeo.com/video/${numericPart}?title=0&byline=0&portrait=0`,
      };
    }
  }

  // 3. Dailymotion
  if (host === 'dailymotion.com' || host === 'geo.dailymotion.com' || host === 'dai.ly') {
    let dmId: string | undefined;
    if (host === 'dai.ly' && parts[0]) {
      dmId = parts[0];
    } else if (parts[0] === 'video' && parts[1]) {
      dmId = parts[1];
    } else if (parts[0] === 'embed' && parts[1] === 'video' && parts[2]) {
      dmId = parts[2];
    } else {
      dmId = parsed.searchParams.get('video') || undefined;
    }
    if (dmId && /^[a-zA-Z0-9_-]{4,24}$/.test(dmId)) {
      return {
        isValid: true,
        kind: 'embed',
        provider: 'dailymotion',
        providerName: 'Dailymotion',
        originalUrl: trimmed,
        safeUrl,
        videoId: dmId,
        embedUrl: `https://www.dailymotion.com/embed/video/${encodeURIComponent(dmId)}`,
      };
    }
  }

  // 4. Loom
  if (host === 'loom.com' && parts.length >= 2 && (parts[0] === 'share' || parts[0] === 'embed')) {
    const loomId = parts[1];
    if (/^[a-zA-Z0-9_-]{8,48}$/.test(loomId)) {
      return {
        isValid: true,
        kind: 'embed',
        provider: 'loom',
        providerName: 'Loom',
        originalUrl: trimmed,
        safeUrl,
        videoId: loomId,
        embedUrl: `https://www.loom.com/embed/${encodeURIComponent(loomId)}`,
      };
    }
  }

  // 5. Streamable
  if (host === 'streamable.com' && parts.length >= 1) {
    const stId = parts[0] === 'e' ? parts[1] : parts[0];
    if (stId && /^[a-zA-Z0-9_-]{4,20}$/.test(stId)) {
      return {
        isValid: true,
        kind: 'embed',
        provider: 'streamable',
        providerName: 'Streamable',
        originalUrl: trimmed,
        safeUrl,
        videoId: stId,
        embedUrl: `https://streamable.com/e/${encodeURIComponent(stId)}`,
      };
    }
  }

  // 6. Google Drive video share URLs
  if (host === 'drive.google.com') {
    const fileIdx = parts.indexOf('d');
    const driveId =
      (fileIdx >= 0 && parts[fileIdx + 1]) || parsed.searchParams.get('id') || '';
    if (driveId && /^[a-zA-Z0-9_-]{10,80}$/.test(driveId)) {
      return {
        isValid: true,
        kind: 'embed',
        provider: 'gdrive',
        providerName: 'Google Drive',
        originalUrl: trimmed,
        safeUrl,
        videoId: driveId,
        embedUrl: `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview`,
      };
    }
  }

  // 7. Wistia
  if (host.endsWith('wistia.com') && parts.length >= 2 && parts[0] === 'medias') {
    const wId = parts[1];
    if (/^[a-zA-Z0-9_-]{6,32}$/.test(wId)) {
      return {
        isValid: true,
        kind: 'embed',
        provider: 'wistia',
        providerName: 'Wistia',
        originalUrl: trimmed,
        safeUrl,
        videoId: wId,
        embedUrl: `https://fast.wistia.net/embed/iframe/${encodeURIComponent(wId)}`,
      };
    }
  }

  // 8. Dropbox direct file transform (?dl=0 -> ?raw=1)
  if (host === 'dropbox.com' || host === 'dl.dropboxusercontent.com') {
    const directDrop = new URL(safeUrl);
    if (host === 'dropbox.com') {
      directDrop.searchParams.delete('dl');
      directDrop.searchParams.set('raw', '1');
    }
    const normalizedDrop = directDrop.toString();
    return {
      isValid: true,
      kind: 'direct-video',
      provider: 'dropbox',
      providerName: 'Dropbox Video',
      originalUrl: trimmed,
      safeUrl: normalizedDrop,
      streamProxyUrl: buildSiteVideoProxyUrl(normalizedDrop),
    };
  }

  // 9. HLS Stream (.m3u8)
  if (pathLower.endsWith('.m3u8')) {
    return {
      isValid: true,
      kind: 'hls',
      provider: 'hls',
      providerName: 'HLS Adaptive Stream',
      originalUrl: trimmed,
      safeUrl,
      streamProxyUrl: buildSiteVideoProxyUrl(safeUrl),
    };
  }

  // 10. Direct video file (.mp4, .webm, .mov, .m4v, .ogv, .ogg) or other external video URL
  const isKnownDirectExt = /\.(mp4|webm|mov|m4v|ogv|ogg)$/i.test(pathLower);
  return {
    isValid: true,
    kind: 'direct-video',
    provider: 'direct',
    providerName: isKnownDirectExt ? 'Direct Video Stream' : 'External Video Stream',
    originalUrl: trimmed,
    safeUrl,
    streamProxyUrl: buildSiteVideoProxyUrl(safeUrl),
  };
}
