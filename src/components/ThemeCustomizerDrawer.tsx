import React, { useState } from 'react';
import { Download, Palette, RotateCcw, Sliders, Type, Upload, X } from 'lucide-react';
import { DEFAULT_THEME_CONFIG, FONT_OPTIONS, THEME_PRESETS } from '../data/initialData';
import { ThemeColors, ThemeConfig } from '../types/marketplace';

interface ThemeCustomizerDrawerProps {
  isOpen: boolean;
  theme: ThemeConfig;
  onChangeTheme: (next: ThemeConfig) => void;
  onClose: () => void;
}

type StudioTab = 'presets' | 'colors' | 'typography' | 'layout';

const COLOR_LABELS: { key: keyof ThemeColors; label: string }[] = [
  { key: 'canvas', label: 'Page Background' },
  { key: 'surface', label: 'Card Surface' },
  { key: 'surfaceAlt', label: 'Secondary Surface' },
  { key: 'textPrimary', label: 'Primary Text' },
  { key: 'textMuted', label: 'Muted Metadata Text' },
  { key: 'border', label: 'Borders & Dividers' },
  { key: 'accent', label: 'Primary Accent / CTA' },
  { key: 'accentText', label: 'Accent Button Text' },
];

export const ThemeCustomizerDrawer: React.FC<ThemeCustomizerDrawerProps> = ({
  isOpen,
  theme,
  onChangeTheme,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTab>('presets');
  const [importError, setImportError] = useState('');

  if (!isOpen) return null;

  const updateColor = (key: keyof ThemeColors, value: string) => {
    onChangeTheme({
      ...theme,
      presetId: 'custom',
      colors: {
        ...theme.colors,
        [key]: value,
      },
    });
  };

  const applyPreset = (presetId: string) => {
    const preset = THEME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    onChangeTheme({
      ...theme,
      presetId: preset.id,
      colors: { ...preset.colors },
      typography: {
        ...theme.typography,
        ...preset.typography,
      },
    });
  };

  const handleExportTheme = () => {
    const blob = new Blob([JSON.stringify(theme, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${theme.siteName.toLowerCase().replace(/\s+/g, '-')}-theme.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportTheme = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError('');
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed && parsed.colors && parsed.typography && parsed.layout) {
          onChangeTheme(parsed as ThemeConfig);
        } else {
          setImportError('Invalid theme JSON file.');
        }
      } catch {
        setImportError('Could not parse JSON file.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/35" onClick={onClose}>
      <aside
        aria-label="Theme Studio Customizer"
        className="flex h-full w-full max-w-[420px] flex-col border-l shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-color)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div
          className="flex items-center justify-between gap-3 border-b px-5 py-4"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div>
            <h2 className="font-display text-lg">Site Theme Studio</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Changes apply live across the marketplace and save automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Theme Studio"
            className="flex h-9 w-9 items-center justify-center border cursor-pointer"
            style={{
              borderColor: 'var(--border-color)',
              borderRadius: 'var(--radius-btn)',
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Studio Section Tabs */}
        <div
          className="grid grid-cols-4 gap-1 border-b p-2"
          style={{
            backgroundColor: 'var(--bg-surface-alt)',
            borderColor: 'var(--border-color)',
          }}
        >
          {[
            { id: 'presets', label: 'Brand', icon: Sliders },
            { id: 'colors', label: 'Colors', icon: Palette },
            { id: 'typography', label: 'Fonts', icon: Type },
            { id: 'layout', label: 'Layout', icon: Sliders },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as StudioTab)}
                className="flex items-center justify-center gap-1.5 py-2 text-xs font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                  borderRadius: 'var(--radius-btn)',
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Controls */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {activeTab === 'presets' && (
            <>
              <div className="space-y-3">
                <h3 className="font-display text-sm">Brand & Hero Copy</h3>
                <div>
                  <label className="block text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                    Company / Marketplace Name
                  </label>
                  <input
                    type="text"
                    value={theme.siteName}
                    onChange={(e) => onChangeTheme({ ...theme, siteName: e.target.value })}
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
                    Hero Headline
                  </label>
                  <input
                    type="text"
                    value={theme.heroTitle}
                    onChange={(e) => onChangeTheme({ ...theme, heroTitle: e.target.value })}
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
                    Hero Subtitle
                  </label>
                  <textarea
                    rows={3}
                    value={theme.heroSubtitle}
                    onChange={(e) => onChangeTheme({ ...theme, heroSubtitle: e.target.value })}
                    className="w-full border px-3 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-color)',
                      borderRadius: 'var(--radius-btn)',
                    }}
                  />
                </div>
              </div>

              <div className="space-y-3 border-t pt-5" style={{ borderColor: 'var(--border-color)' }}>
                <h3 className="font-display text-sm">1-Click Theme Presets</h3>
                <div className="space-y-2.5">
                  {THEME_PRESETS.map((preset) => {
                    const isSelected = theme.presetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset.id)}
                        className="w-full border p-3 text-left transition-all cursor-pointer"
                        style={{
                          backgroundColor: isSelected
                            ? 'var(--bg-surface-alt)'
                            : 'var(--bg-surface)',
                          borderColor: isSelected ? 'var(--accent)' : 'var(--border-color)',
                          borderRadius: 'var(--radius-btn)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">{preset.name}</span>
                          <div className="flex items-center gap-1">
                            <span
                              className="h-4 w-4 rounded-full border"
                              style={{
                                backgroundColor: preset.colors.canvas,
                                borderColor: preset.colors.border,
                              }}
                            />
                            <span
                              className="h-4 w-4 rounded-full border"
                              style={{
                                backgroundColor: preset.colors.surface,
                                borderColor: preset.colors.border,
                              }}
                            />
                            <span
                              className="h-4 w-4 rounded-full"
                              style={{ backgroundColor: preset.colors.accent }}
                            />
                          </div>
                        </div>
                        <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                          {preset.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {activeTab === 'colors' && (
            <div className="space-y-4">
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Pick any custom color or enter exact hex codes for every surface and text token.
              </p>
              {COLOR_LABELS.map(({ key, label }) => (
                <div key={key} className="flex items-center justify-between gap-3">
                  <label className="text-xs font-medium">{label}</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={theme.colors[key]}
                      onChange={(e) => updateColor(key, e.target.value)}
                      className="h-8 w-10 cursor-pointer border p-0.5"
                      style={{
                        borderColor: 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                    <input
                      type="text"
                      value={theme.colors[key]}
                      onChange={(e) => updateColor(key, e.target.value)}
                      className="w-24 border px-2 py-1.5 font-mono text-xs uppercase"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'typography' && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  Display / Headings Font
                </label>
                <select
                  value={theme.typography.displayFont}
                  onChange={(e) =>
                    onChangeTheme({
                      ...theme,
                      typography: { ...theme.typography, displayFont: e.target.value },
                    })
                  }
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  {FONT_OPTIONS.map((font) => (
                    <option key={font.label} value={font.value}>
                      {font.label} ({font.category})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5">
                  Body & UI Copy Font
                </label>
                <select
                  value={theme.typography.bodyFont}
                  onChange={(e) =>
                    onChangeTheme({
                      ...theme,
                      typography: { ...theme.typography, bodyFont: e.target.value },
                    })
                  }
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  {FONT_OPTIONS.map((font) => (
                    <option key={font.label} value={font.value}>
                      {font.label} ({font.category})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5">
                  Heading Weight
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {([500, 600, 700] as const).map((weight) => (
                    <button
                      key={weight}
                      type="button"
                      onClick={() =>
                        onChangeTheme({
                          ...theme,
                          typography: { ...theme.typography, headingWeight: weight },
                        })
                      }
                      className="border py-2 text-xs font-medium tabular-nums cursor-pointer"
                      style={{
                        backgroundColor:
                          theme.typography.headingWeight === weight
                            ? 'var(--accent)'
                            : 'var(--bg-surface-alt)',
                        color:
                          theme.typography.headingWeight === weight
                            ? 'var(--accent-fg)'
                            : 'var(--text-primary)',
                        borderColor:
                          theme.typography.headingWeight === weight
                            ? 'var(--accent)'
                            : 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      {weight === 500 ? 'Medium (500)' : weight === 600 ? 'SemiBold (600)' : 'Bold (700)'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-medium">Base Text Scale</span>
                  <span className="tabular-nums font-mono">{theme.typography.baseFontSize}px</span>
                </div>
                <input
                  type="range"
                  min={14}
                  max={17}
                  step={1}
                  value={theme.typography.baseFontSize}
                  onChange={(e) =>
                    onChangeTheme({
                      ...theme,
                      typography: {
                        ...theme.typography,
                        baseFontSize: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full cursor-pointer"
                  style={{ accentColor: 'var(--accent)' }}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5">
                  Heading Letter Spacing
                </label>
                <select
                  value={theme.typography.headingTracking}
                  onChange={(e) =>
                    onChangeTheme({
                      ...theme,
                      typography: {
                        ...theme.typography,
                        headingTracking: e.target.value as ThemeConfig['typography']['headingTracking'],
                      },
                    })
                  }
                  className="w-full border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-color)',
                    borderRadius: 'var(--radius-btn)',
                  }}
                >
                  <option value="-0.03em">Tight (-0.03em)</option>
                  <option value="-0.015em">Editorial (-0.015em)</option>
                  <option value="0em">Neutral (0em)</option>
                  <option value="0.02em">Wide (+0.02em)</option>
                </select>
              </div>
            </div>
          )}

          {activeTab === 'layout' && (
            <div className="space-y-5">
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-medium">Top-Left Logo Height</span>
                  <span className="tabular-nums font-mono">{theme.layout.logoHeightPx || 40}px</span>
                </div>
                <input
                  type="range"
                  min={28}
                  max={56}
                  step={2}
                  value={theme.layout.logoHeightPx || 40}
                  onChange={(e) =>
                    onChangeTheme({
                      ...theme,
                      layout: {
                        ...theme.layout,
                        logoHeightPx: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full cursor-pointer"
                  style={{ accentColor: 'var(--accent)' }}
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-medium">Card Corner Radius</span>
                  <span className="tabular-nums font-mono">{theme.layout.cardRadius}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={18}
                  step={2}
                  value={theme.layout.cardRadius}
                  onChange={(e) => {
                    const cardRadius = Number(e.target.value);
                    onChangeTheme({
                      ...theme,
                      layout: {
                        ...theme.layout,
                        cardRadius,
                        buttonRadius: Math.max(cardRadius - 2, 0),
                      },
                    });
                  }}
                  className="w-full cursor-pointer"
                  style={{ accentColor: 'var(--accent)' }}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5">
                  Desktop Inventory Grid Columns
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {([2, 3] as const).map((cols) => (
                    <button
                      key={cols}
                      type="button"
                      onClick={() =>
                        onChangeTheme({
                          ...theme,
                          layout: { ...theme.layout, gridColumns: cols },
                        })
                      }
                      className="border py-2 text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor:
                          theme.layout.gridColumns === cols
                            ? 'var(--accent)'
                            : 'var(--bg-surface-alt)',
                        color:
                          theme.layout.gridColumns === cols
                            ? 'var(--accent-fg)'
                            : 'var(--text-primary)',
                        borderColor:
                          theme.layout.gridColumns === cols
                            ? 'var(--accent)'
                            : 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      {cols} Columns
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5">
                  Auto-Carousel Slide Speed
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Fast (2.5s)', value: 2500 },
                    { label: 'Standard (3.5s)', value: 3500 },
                    { label: 'Slow (5.5s)', value: 5500 },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        onChangeTheme({
                          ...theme,
                          layout: { ...theme.layout, carouselIntervalMs: opt.value },
                        })
                      }
                      className="border py-2 text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor:
                          theme.layout.carouselIntervalMs === opt.value
                            ? 'var(--accent)'
                            : 'var(--bg-surface-alt)',
                        color:
                          theme.layout.carouselIntervalMs === opt.value
                            ? 'var(--accent-fg)'
                            : 'var(--text-primary)',
                        borderColor:
                          theme.layout.carouselIntervalMs === opt.value
                            ? 'var(--accent)'
                            : 'var(--border-color)',
                        borderRadius: 'var(--radius-btn)',
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 border p-3 cursor-pointer" style={{ borderColor: 'var(--border-color)', borderRadius: 'var(--radius-btn)' }}>
                <span className="text-xs font-medium">Show Storefront Hero Showcase</span>
                <input
                  type="checkbox"
                  checked={theme.layout.showHero}
                  onChange={(e) =>
                    onChangeTheme({
                      ...theme,
                      layout: { ...theme.layout, showHero: e.target.checked },
                    })
                  }
                  className="h-4 w-4 cursor-pointer"
                  style={{ accentColor: 'var(--accent)' }}
                />
              </label>
            </div>
          )}
        </div>

        {/* Footer Actions: Export / Import / Reset */}
        <div
          className="border-t p-4 space-y-2.5"
          style={{
            backgroundColor: 'var(--bg-surface-alt)',
            borderColor: 'var(--border-color)',
          }}
        >
          {importError && <p className="text-xs text-red-600">{importError}</p>}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleExportTheme}
              className="inline-flex items-center justify-center gap-1.5 border py-2 px-2 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export</span>
            </button>

            <label
              className="inline-flex items-center justify-center gap-1.5 border py-2 px-2 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import</span>
              <input
                type="file"
                accept="application/json"
                onChange={handleImportTheme}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => onChangeTheme(DEFAULT_THEME_CONFIG)}
              className="inline-flex items-center justify-center gap-1.5 border py-2 px-2 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-color)',
                borderRadius: 'var(--radius-btn)',
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
};
