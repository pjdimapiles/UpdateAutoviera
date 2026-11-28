import React, { useEffect, useState } from 'react';
import { CarFront, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';

interface AutoCarouselProps {
  images: string[];
  title: string;
  intervalMs?: number;
}

export const AutoCarousel: React.FC<AutoCarouselProps> = ({
  images,
  title,
  intervalMs = 3500,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const [failedIndices, setFailedIndices] = useState<Record<number, boolean>>({});

  const safeImages = images.length > 0 ? images : [''];

  useEffect(() => {
    setCurrentIndex(0);
    setFailedIndices({});
    setIsPlaying(true);
  }, [images]);

  useEffect(() => {
    if (!isPlaying || isHovered || safeImages.length <= 1) {
      return;
    }

    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % safeImages.length);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isPlaying, isHovered, safeImages.length, intervalMs]);

  const goPrev = () => {
    setCurrentIndex((prev) => (prev - 1 + safeImages.length) % safeImages.length);
  };

  const goNext = () => {
    setCurrentIndex((prev) => (prev + 1) % safeImages.length);
  };

  const handleImageError = (idx: number) => {
    setFailedIndices((prev) => ({ ...prev, [idx]: true }));
  };

  return (
    <div className="space-y-3">
      {/* Main Carousel Stage */}
      <div
        className="relative aspect-[16/10] w-full overflow-hidden border"
        style={{
          backgroundColor: 'var(--bg-surface-alt)',
          borderColor: 'var(--border-color)',
          borderRadius: 'var(--radius-card)',
        }}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        <div
          className="flex h-full w-full transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${currentIndex * 100}%)` }}
        >
          {safeImages.map((src, idx) => (
            <div key={`${src}-${idx}`} className="relative h-full w-full shrink-0">
              {src && !failedIndices[idx] ? (
                <img
                  src={src}
                  alt={`${title} — View ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  onError={() => handleImageError(idx)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center">
                  <CarFront className="h-10 w-10 opacity-40" style={{ color: 'var(--text-muted)' }} />
                  <span className="text-sm font-medium" style={{ color: 'var(--text-muted)' }}>
                    {title} — Photo {idx + 1}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Contrast Gradient Scrim for Controls */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />

        {/* Navigation Arrows */}
        {safeImages.length > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous vehicle image"
              className="absolute left-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center bg-black/55 text-white backdrop-blur-sm transition-opacity hover:bg-black/75 cursor-pointer"
              style={{ borderRadius: 'var(--radius-btn)' }}
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next vehicle image"
              className="absolute right-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center bg-black/55 text-white backdrop-blur-sm transition-opacity hover:bg-black/75 cursor-pointer"
              style={{ borderRadius: 'var(--radius-btn)' }}
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}

        {/* Bottom Auto-Carousel Controls Bar */}
        <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-4 text-xs text-white">
          <div className="flex items-center gap-2">
            {safeImages.length > 1 && (
              <button
                type="button"
                onClick={() => setIsPlaying((prev) => !prev)}
                className="inline-flex items-center gap-1.5 bg-black/60 px-2.5 py-1.5 font-medium backdrop-blur-sm hover:bg-black/80 cursor-pointer whitespace-nowrap"
                style={{ borderRadius: 'var(--radius-btn)' }}
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{isPlaying ? (isHovered ? 'Paused on Hover' : 'Auto-Carousel On') : 'Carousel Paused'}</span>
              </button>
            )}
          </div>

          <span className="tabular-nums bg-black/60 px-2.5 py-1.5 font-mono backdrop-blur-sm rounded">
            {currentIndex + 1} / {safeImages.length}
          </span>
        </div>
      </div>

      {/* Thumbnail Strip */}
      {safeImages.length > 1 && (
        <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
          {safeImages.map((src, idx) => {
            const active = idx === currentIndex;
            return (
              <button
                key={`thumb-${idx}`}
                type="button"
                onClick={() => setCurrentIndex(idx)}
                aria-label={`Select photo ${idx + 1}`}
                className="relative h-16 w-24 shrink-0 overflow-hidden border-2 transition-all cursor-pointer"
                style={{
                  borderColor: active ? 'var(--accent)' : 'var(--border-color)',
                  borderRadius: 'var(--radius-btn)',
                  opacity: active ? 1 : 0.68,
                }}
              >
                {src && !failedIndices[idx] ? (
                  <img
                    src={src}
                    alt={`${title} thumbnail ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div
                    className="flex h-full w-full items-center justify-center text-xs"
                    style={{ backgroundColor: 'var(--bg-surface-alt)', color: 'var(--text-muted)' }}
                  >
                    #{idx + 1}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
