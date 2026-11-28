import React, { useMemo, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Link2, RotateCw, Video, Youtube } from 'lucide-react';
import { normalizeInputVideoUrl, parseSellerVideoUrl } from '../utils/videoUrl';
import { Walkaround360Player } from './Walkaround360Player';

interface SellerVideoUrlFieldProps {
  value: string;
  onChange: (nextUrl: string) => void;
  fallbackImages?: string[];
  vehicleTitle?: string;
  compact?: boolean;
}

export const SellerVideoUrlField: React.FC<SellerVideoUrlFieldProps> = ({
  value,
  onChange,
  fallbackImages = [],
  vehicleTitle = 'Seller Vehicle',
  compact = false,
}) => {
  const [showYoutubeModalBar, setShowYoutubeModalBar] = useState(false);
  const [youtubeDraft, setYoutubeDraft] = useState('');
  const [youtubeDraftError, setYoutubeDraftError] = useState('');
  const [showLivePreview, setShowLivePreview] = useState(false);

  const parsedCurrent = useMemo(() => parseSellerVideoUrl(value), [value]);

  const handleAttachYoutube = () => {
    setYoutubeDraftError('');
    const normalized = normalizeInputVideoUrl(youtubeDraft);
    const parsedYt = parseSellerVideoUrl(normalized);
    if (!parsedYt.isValid || parsedYt.provider !== 'youtube') {
      setYoutubeDraftError(
        'Please paste a valid YouTube link (youtube.com/watch?v=..., youtu.be/..., or youtube.com/shorts/...).'
      );
      return;
    }
    onChange(parsedYt.safeUrl || normalized);
    setYoutubeDraft('');
    setShowYoutubeModalBar(false);
    setShowLivePreview(true);
  };

  return (
    <div
      className="border p-4 space-y-3"
      style={{
        backgroundColor: compact ? 'var(--bg-canvas)' : 'var(--bg-surface-alt)',
        borderColor: 'var(--border-color)',
        borderRadius: 'var(--radius-card)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4
            className="font-display text-sm flex items-center gap-1.5"
            style={{ color: 'var(--text-primary)' }}
          >
            <Video className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            Vehicle Walkaround Video URL (Seller-Provided)
          </h4>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Paste a YouTube link or URL from Vimeo, Google Drive, Loom, Streamable, Dropbox, HLS (.m3u8), or direct MP4/WebM. Buyers play it directly on AutoGrid.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowYoutubeModalBar((prev) => !prev);
              setYoutubeDraftError('');
            }}
            className="inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: showYoutubeModalBar ? '#dc2626' : 'var(--border-color)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            <Youtube className="h-3.5 w-3.5 text-red-600" />
            <span>Add YouTube Link</span>
          </button>

          {parsedCurrent.isValid && (
            <button
              type="button"
              onClick={() => setShowLivePreview((prev) => !prev)}
              className="inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              {showLivePreview ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>Hide Player Preview</span>
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  <span>Preview Buyer Player</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Dedicated YouTube Quick-Attach Box */}
      {showYoutubeModalBar && (
        <div
          className="border p-3 space-y-2"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)',
            borderRadius: 'var(--radius-btn)',
          }}
        >
          <label
            className="block text-xs font-medium"
            style={{ color: 'var(--text-primary)' }}
          >
            Paste YouTube Video or Shorts URL
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={youtubeDraft}
              onChange={(e) => {
                setYoutubeDraft(e.target.value);
                if (youtubeDraftError) setYoutubeDraftError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAttachYoutube();
                }
              }}
              placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
              className="flex-1 border px-3 py-1.5 text-xs"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
                borderRadius: 'var(--radius-btn)',
              }}
            />
            <button
              type="button"
              onClick={handleAttachYoutube}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: '#dc2626',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              <Youtube className="h-3.5 w-3.5" />
              <span>Attach YouTube Video</span>
            </button>
          </div>
          {youtubeDraftError && (
            <p className="text-xs text-red-600">{youtubeDraftError}</p>
          )}
        </div>
      )}

      {/* Primary Video URL Field */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Link2
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onBlur={() => {
              const normalized = normalizeInputVideoUrl(value);
              if (normalized !== value) onChange(normalized);
            }}
            placeholder="https://www.youtube.com/watch?v=... or Vimeo / Drive / MP4 URL"
            className="w-full border pl-8 pr-3 py-2 text-xs"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-btn)',
            }}
          />
        </div>

        {fallbackImages.length > 0 && !value.trim() && (
          <button
            type="button"
            onClick={() => onChange(`turntable://seller-${Date.now()}`)}
            className="inline-flex items-center justify-center gap-1.5 border px-3 py-2 text-xs font-medium cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span>Use 360° Photo Reel Instead</span>
          </button>
        )}
      </div>

      {/* Detected Provider Status */}
      {value.trim() && (
        <div className="text-xs">
          {parsedCurrent.isValid ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {parsedCurrent.kind === 'embed'
                ? `${parsedCurrent.providerName} link detected — streams inline inside AutoGrid for buyers.`
                : parsedCurrent.kind === 'hls'
                  ? 'HLS adaptive stream (.m3u8) detected — plays inline on AutoGrid.'
                  : parsedCurrent.kind === 'direct-video'
                    ? `${parsedCurrent.providerName} detected — streams locally through AutoGrid player.`
                    : '360° Photo Orbit Reel active from listing photos.'}
            </span>
          ) : (
            <span className="text-red-600">{parsedCurrent.errorReason}</span>
          )}
        </div>
      )}

      {/* Optional Live Preview Inside Seller Editor */}
      {showLivePreview && parsedCurrent.isValid && (
        <div className="pt-2 border-t" style={{ borderColor: 'var(--border-color)' }}>
          <Walkaround360Player
            videoUrl={value}
            label="Buyer Player Preview"
            fallbackImages={fallbackImages}
            vehicleTitle={vehicleTitle}
          />
        </div>
      )}
    </div>
  );
};
