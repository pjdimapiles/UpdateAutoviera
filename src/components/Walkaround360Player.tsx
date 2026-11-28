import React, { useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  AlertCircle,
  ExternalLink,
  MoveHorizontal,
  Pause,
  Play,
  RotateCw,
  Server,
  Video,
  Youtube,
} from 'lucide-react';
import { parseSellerVideoUrl } from '../utils/videoUrl';

interface Walkaround360PlayerProps {
  videoUrl: string;
  label: string;
  fallbackImages: string[];
  vehicleTitle: string;
}

export const Walkaround360Player: React.FC<Walkaround360PlayerProps> = ({
  videoUrl,
  label,
  fallbackImages,
  vehicleTitle,
}) => {
  const parsed = useMemo(() => parseSellerVideoUrl(videoUrl), [videoUrl]);

  const [viewMode, setViewMode] = useState<'video' | 'turntable'>(
    parsed.kind === 'turntable' || !parsed.isValid ? 'turntable' : 'video'
  );
  const [useSiteProxy, setUseSiteProxy] = useState(
    import.meta.env.VITE_STATIC_EDITION !== 'true'
  );
  const [streamErrorMsg, setStreamErrorMsg] = useState('');
  const [triedDirectFallback, setTriedDirectFallback] = useState(false);

  // Turntable state
  const [isSpinning, setIsSpinning] = useState(true);
  const [angleDeg, setAngleDeg] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartX = useRef<number | null>(null);
  const dragStartAngle = useRef<number>(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    setAngleDeg(0);
    setIsSpinning(true);
    setStreamErrorMsg('');
    setTriedDirectFallback(false);
    setUseSiteProxy(import.meta.env.VITE_STATIC_EDITION !== 'true');
    setViewMode(parsed.kind === 'turntable' || !parsed.isValid ? 'turntable' : 'video');
  }, [videoUrl, parsed.kind, parsed.isValid]);

  // Attach hls.js for .m3u8 streams
  useEffect(() => {
    if (viewMode !== 'video' || parsed.kind !== 'hls' || !parsed.safeUrl) return;
    const videoEl = videoRef.current;
    if (!videoEl) return;

    let hls: Hls | null = null;
    if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
      videoEl.src = parsed.safeUrl;
    } else if (Hls.isSupported()) {
      hls = new Hls({ enableWorker: true });
      hls.loadSource(parsed.safeUrl);
      hls.attachMedia(videoEl);
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          setStreamErrorMsg('Unable to decode this HLS video stream inline.');
        }
      });
    } else {
      setStreamErrorMsg('Your browser does not support HLS video playback.');
    }

    return () => {
      if (hls) {
        hls.destroy();
      }
    };
  }, [viewMode, parsed.kind, parsed.safeUrl]);

  // Smooth continuous 360-degree turntable playback when in turntable mode
  useEffect(() => {
    if (viewMode !== 'turntable') return;
    if (!isSpinning || isDragging) return;

    const timer = window.setInterval(() => {
      setAngleDeg((prev) => (prev + 1) % 360);
    }, 45);

    return () => window.clearInterval(timer);
  }, [viewMode, isSpinning, isDragging]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDragging(true);
    dragStartX.current = e.clientX;
    dragStartAngle.current = angleDeg;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || dragStartX.current === null) return;
    const delta = e.clientX - dragStartX.current;
    const nextAngle = ((dragStartAngle.current + Math.round(delta * 0.6)) % 360 + 360) % 360;
    setAngleDeg(nextAngle);
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartX.current = null;
  };

  const handleDirectVideoError = () => {
    if (useSiteProxy && !triedDirectFallback && parsed.safeUrl) {
      // Automatically try direct browser playback once if proxy was blocked by upstream CDN
      setTriedDirectFallback(true);
      setUseSiteProxy(false);
      return;
    }
    setStreamErrorMsg(
      'This provider link did not return a direct playable video stream. Use "Open Seller Video" or inspect the 360° Photo Reel.'
    );
  };

  // 1. Embedded Provider Streaming (YouTube, Vimeo, Dailymotion, Loom, Streamable, Google Drive, Wistia)
  if (viewMode === 'video' && parsed.kind === 'embed' && parsed.embedUrl) {
    return (
      <div className="space-y-3">
        <div
          className="relative aspect-[16/10] w-full overflow-hidden border bg-black"
          style={{
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          <iframe
            src={parsed.embedUrl}
            title={`${vehicleTitle} — ${parsed.providerName} Walkaround Video`}
            className="h-full w-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{ color: 'var(--text-muted)' }}
        >
          <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--text-primary)' }}>
            {parsed.provider === 'youtube' ? (
              <Youtube className="h-3.5 w-3.5 text-red-600" />
            ) : (
              <Video className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            )}
            Streaming Inline on AutoGrid · {parsed.providerName}
          </span>

          <div className="flex flex-wrap items-center gap-3">
            {fallbackImages.length > 0 && (
              <button
                type="button"
                onClick={() => setViewMode('turntable')}
                className="inline-flex items-center gap-1 font-medium hover:underline cursor-pointer"
                style={{ color: 'var(--text-primary)' }}
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span>View 360° Photo Orbit</span>
              </button>
            )}
            {parsed.safeUrl && (
              <a
                href={parsed.safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                <span>Open on {parsed.providerName}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 2. Direct Video / HLS / External File Streaming Locally via Site Player + Proxy
  if (viewMode === 'video' && (parsed.kind === 'direct-video' || parsed.kind === 'hls') && parsed.safeUrl) {
    const activeVideoSrc =
      parsed.kind === 'hls'
        ? parsed.safeUrl
        : useSiteProxy && parsed.streamProxyUrl
          ? parsed.streamProxyUrl
          : parsed.safeUrl;

    return (
      <div className="space-y-3">
        <div
          className="relative aspect-[16/10] w-full overflow-hidden border bg-black"
          style={{
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-card)',
          }}
        >
          {streamErrorMsg ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
              <AlertCircle className="h-8 w-8 text-amber-400" />
              <p className="max-w-md text-xs sm:text-sm text-white/85">{streamErrorMsg}</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {fallbackImages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setViewMode('turntable')}
                    className="inline-flex items-center gap-1.5 bg-white px-3 py-1.5 text-xs font-semibold text-black cursor-pointer"
                    style={{ borderRadius: 'var(--radius-btn)' }}
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>Switch to 360° Photo Orbit</span>
                  </button>
                )}
                <a
                  href={parsed.safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 border border-white/30 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
                  style={{ borderRadius: 'var(--radius-btn)' }}
                >
                  <span>Open Seller Video</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          ) : (
            <video
              ref={videoRef}
              key={activeVideoSrc}
              src={parsed.kind === 'hls' ? undefined : activeVideoSrc}
              controls
              playsInline
              preload="metadata"
              onError={parsed.kind === 'hls' ? undefined : handleDirectVideoError}
              className="h-full w-full object-contain"
            />
          )}
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{ color: 'var(--text-muted)' }}
        >
          <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--text-primary)' }}>
            <Server className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            {parsed.kind === 'hls'
              ? 'Streaming Inline · HLS Adaptive Player'
              : useSiteProxy
                ? `Streaming Locally via AutoGrid Proxy (${parsed.providerName})`
                : `Direct Video Stream (${parsed.providerName})`}
          </span>

          <div className="flex flex-wrap items-center gap-3">
            {parsed.kind === 'direct-video' && parsed.streamProxyUrl && (
              <button
                type="button"
                onClick={() => {
                  setStreamErrorMsg('');
                  setUseSiteProxy((prev) => !prev);
                }}
                className="font-medium hover:underline cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                {useSiteProxy ? 'Try Direct CDN Stream' : 'Stream via Site Proxy'}
              </button>
            )}
            {fallbackImages.length > 0 && (
              <button
                type="button"
                onClick={() => setViewMode('turntable')}
                className="inline-flex items-center gap-1 font-medium hover:underline cursor-pointer"
                style={{ color: 'var(--text-primary)' }}
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span>360° Photo Orbit</span>
              </button>
            )}
            <a
              href={parsed.safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium hover:underline"
              style={{ color: 'var(--text-muted)' }}
            >
              <span>Original URL</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  // 3. Interactive 360° Turntable Walkaround Showcase for sample vehicles or photo-orbit fallback
  const frameCount = Math.max(fallbackImages.length, 1);
  const activeFrameIndex = Math.floor((angleDeg / 360) * frameCount) % frameCount;
  const activeSrc = fallbackImages[activeFrameIndex] || fallbackImages[0];
  const panOffsetPct = ((angleDeg % 120) / 120 - 0.5) * 8;
  const hasExternalVideo = parsed.isValid && parsed.kind !== 'turntable';

  return (
    <div className="space-y-3">
      <div
        className="relative aspect-[16/10] w-full select-none overflow-hidden border cursor-grab active:cursor-grabbing"
        style={{
          backgroundColor: '#0e1116',
          borderColor: 'var(--border-color)',
          borderRadius: 'var(--radius-card)',
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        {activeSrc ? (
          <img
            src={activeSrc}
            alt={`${vehicleTitle} 360 walkaround`}
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-full w-full object-cover transition-transform duration-150"
            style={{
              transform: `scale(1.09) translateX(${panOffsetPct}%)`,
            }}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-sm text-white/70">
            No 360° video stream available
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />

        {/* Top Indicator */}
        <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 bg-black/65 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm rounded">
          <RotateCw className={`h-3.5 w-3.5 ${isSpinning && !isDragging ? 'animate-spin' : ''}`} />
          <span>360° Photo Orbit Showcase</span>
        </div>

        {/* Bottom Scrubber & Playback Bar */}
        <div className="absolute inset-x-3 bottom-3 space-y-2 text-white">
          <div className="flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsSpinning((prev) => !prev);
                }}
                className="inline-flex items-center gap-1.5 bg-black/65 px-2.5 py-1.5 font-medium backdrop-blur-sm hover:bg-black/85 cursor-pointer"
                style={{ borderRadius: 'var(--radius-btn)' }}
              >
                {isSpinning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{isSpinning ? 'Pause 360°' : 'Play 360°'}</span>
              </button>
              <span className="hidden sm:inline-flex items-center gap-1 text-white/80">
                <MoveHorizontal className="h-3.5 w-3.5" />
                Drag horizontally to inspect orbit
              </span>
            </div>

            <span className="tabular-nums font-mono bg-black/65 px-2.5 py-1 rounded">
              {angleDeg}° / 360°
            </span>
          </div>

          <input
            type="range"
            min={0}
            max={359}
            value={angleDeg}
            aria-label="Scrub 360-degree walkaround angle"
            onChange={(e) => {
              setIsSpinning(false);
              setAngleDeg(Number(e.target.value));
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className="w-full accent-white cursor-pointer"
          />
        </div>
      </div>

      <div
        className="flex flex-wrap items-center justify-between gap-2 text-xs"
        style={{ color: 'var(--text-muted)' }}
      >
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Video className="h-3.5 w-3.5" />
          {label}
        </span>

        <div className="flex flex-wrap items-center gap-3">
          {hasExternalVideo && (
            <button
              type="button"
              onClick={() => {
                setStreamErrorMsg('');
                setViewMode('video');
              }}
              className="inline-flex items-center gap-1 font-medium hover:underline cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              <Play className="h-3.5 w-3.5" />
              <span>Play Seller {parsed.providerName} Video</span>
            </button>
          )}
          {!hasExternalVideo && <span>Seller-supplied 360° orbit enabled</span>}
        </div>
      </div>
    </div>
  );
};
