import { ImagePlus, RotateCcw, Save, Trash2, Upload } from 'lucide-react';
import { type ChangeEvent, type FormEvent, useEffect, useState } from 'react';
import { apiRequest } from '../api.ts';
import { BrandLogo } from '../components/BrandLogo.tsx';
import type { BrandingSettings } from '../types.ts';

interface AdminBrandingSectionProps {
  branding: BrandingSettings;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'ok' | 'err') => void;
}

const BANNER_PRESETS = [
  {
    label: 'Datacenter Corridor',
    url: '/src/assets/images/arixa_datacenter_hero_1798127901726.jpg',
  },
  {
    label: 'Blade Hardware',
    url: '/src/assets/images/arixa_node_hardware_1798127902278.jpg',
  },
  {
    label: 'Gradient Only',
    url: '',
  },
];

const ACCENT_OPTIONS: Array<{ id: BrandingSettings['accentTheme']; label: string; swatch: string }> = [
  { id: 'emerald', label: 'Minecraft Emerald', swatch: 'from-emerald-500 via-teal-400 to-cyan-500' },
  { id: 'sapphire', label: 'Royal Sapphire', swatch: 'from-blue-600 via-indigo-600 to-cyan-400' },
  { id: 'amethyst', label: 'Nether Amethyst', swatch: 'from-violet-600 via-fuchsia-500 to-amber-400' },
  { id: 'obsidian', label: 'Obsidian Lava', swatch: 'from-rose-500 via-orange-500 to-yellow-400' },
  { id: 'cyan', label: 'Diamond Cyan', swatch: 'from-cyan-400 via-sky-500 to-indigo-500' },
];

export function AdminBrandingSection({ branding, onRefresh, onToast }: AdminBrandingSectionProps) {
  const [form, setForm] = useState<BrandingSettings>(branding);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(branding);
  }, [branding]);

  function handleFileUpload(
    e: ChangeEvent<HTMLInputElement>,
    field: 'customLogoUrl' | 'bannerImageUrl' | 'panelBgImageUrl'
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
      onToast('Please upload a PNG, JPG, WebP, or GIF image.', 'err');
      e.target.value = '';
      return;
    }
    if (file.size > 1_800_000) {
      onToast('Image file must be under 1.8 MB.', 'err');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, [field]: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/admin/branding', {
        method: 'PATCH',
        body: JSON.stringify(form),
      });
      await onRefresh();
      onToast('Custom logo, banner background, and theme saved.');
    } catch (err) {
      onToast((err as Error).message, 'err');
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    setSaving(true);
    try {
      const res = await apiRequest<{ branding: BrandingSettings }>('/api/admin/branding', {
        method: 'PATCH',
        body: JSON.stringify({ reset: true }),
      });
      setForm(res.branding);
      await onRefresh();
      onToast('Restored default ARIXA branding.');
    } catch (err) {
      onToast((err as Error).message, 'err');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Live Hero Preview */}
      <div className="arixa-glass overflow-hidden rounded-2xl">
        <div className="relative flex min-h-[190px] flex-col justify-between p-6 sm:p-8">
          {form.bannerImageUrl && (
            <img
              src={form.bannerImageUrl}
              alt="Custom banner preview"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
          <div
            className="absolute inset-0"
            style={{
              background: form.bannerImageUrl
                ? `linear-gradient(105deg, rgba(4,10,28,${Math.max(0.45, form.bannerOverlayOpacity / 100)}) 0%, rgba(7,19,52,${Math.min(0.95, form.bannerOverlayOpacity / 100 + 0.14)}) 100%)`
                : 'linear-gradient(120deg, #071436 0%, #0d2154 55%, #191a4e 100%)',
            }}
          />
          <div className="relative z-10 flex items-center justify-between gap-4">
            <BrandLogo title={form.brandTitle} logoUrl={form.customLogoUrl} />
            <span className="text-xs font-medium text-sky-200/90">Live Banner Preview</span>
          </div>
          <div className="relative z-10 mt-6 max-w-xl">
            <h3 className="font-display text-2xl font-bold text-white">
              {form.bannerTitle || 'Your Panel Heading'}
            </h3>
            <p className="mt-1.5 text-sm text-slate-200/90">
              {form.bannerSubtitle || 'Your custom subtitle appears on the dashboard header and customer portal.'}
            </p>
          </div>
        </div>
      </div>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Custom Logo & Identity */}
        <div className="arixa-glass rounded-2xl p-6 space-y-5">
          <div>
            <h3 className="font-display text-base font-semibold text-white">Custom Logo & Brand Name</h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Shown in the sidebar, sign-in page, customer portal, and browser favicon
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border border-blue-500/30 bg-[#050d24]">
              <BrandLogo compact title={form.brandTitle} logoUrl={form.customLogoUrl} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="arixa-gradient-btn inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold text-white">
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Logo</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="sr-only"
                  onChange={(e) => handleFileUpload(e, 'customLogoUrl')}
                />
              </label>
              {form.customLogoUrl && (
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, customLogoUrl: '' }))}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-900/50 px-3 py-2 text-xs text-slate-300 hover:bg-blue-950/60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Or Logo Image URL</label>
            <input
              type="text"
              value={form.customLogoUrl.startsWith('data:') ? '' : form.customLogoUrl}
              onChange={(e) => setForm((prev) => ({ ...prev, customLogoUrl: e.target.value }))}
              placeholder={form.customLogoUrl.startsWith('data:') ? 'Uploaded image active (paste URL to replace)' : 'https://yourdomain.com/logo.png'}
              className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Brand Title</label>
              <input
                type="text"
                required
                value={form.brandTitle}
                onChange={(e) => setForm((prev) => ({ ...prev, brandTitle: e.target.value }))}
                className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Brand Tagline</label>
              <input
                type="text"
                value={form.brandSubtitle}
                onChange={(e) => setForm((prev) => ({ ...prev, brandSubtitle: e.target.value }))}
                className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-slate-300">Dark-Blue Accent Style</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {ACCENT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, accentTheme: opt.id }))}
                  className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                    form.accentTheme === opt.id
                      ? 'border-blue-400/70 bg-blue-600/20 text-white'
                      : 'border-blue-900/40 bg-[#050d22] text-slate-300 hover:border-blue-700/60'
                  }`}
                >
                  <span className={`h-4 w-4 shrink-0 rounded bg-gradient-to-br ${opt.swatch}`} />
                  <span className="truncate">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Custom Banner & Global Wallpaper */}
        <div className="arixa-glass rounded-2xl p-6 space-y-5">
          <div>
            <h3 className="font-display text-base font-semibold text-white">Custom Banner & Background Wallpaper</h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Upload your own hero banner and optional full-panel dark wallpaper
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="arixa-gradient-btn inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold text-white">
              <ImagePlus className="h-3.5 w-3.5" />
              <span>Upload Banner</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                onChange={(e) => handleFileUpload(e, 'bannerImageUrl')}
              />
            </label>
            {BANNER_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, bannerImageUrl: preset.url }))}
                className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  form.bannerImageUrl === preset.url
                    ? 'border-blue-400/60 bg-blue-600/25 text-white'
                    : 'border-blue-900/50 bg-[#050d22] text-slate-300 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Or Banner Image URL</label>
            <input
              type="text"
              value={form.bannerImageUrl.startsWith('data:') ? '' : form.bannerImageUrl}
              onChange={(e) => setForm((prev) => ({ ...prev, bannerImageUrl: e.target.value }))}
              placeholder={form.bannerImageUrl.startsWith('data:') ? 'Uploaded banner active (paste URL to replace)' : 'https://yourdomain.com/banner.jpg'}
              className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Banner Title</label>
              <input
                type="text"
                value={form.bannerTitle}
                onChange={(e) => setForm((prev) => ({ ...prev, bannerTitle: e.target.value }))}
                className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-300">
                <span>Banner Dark Overlay</span>
                <span className="font-mono text-sky-300">{form.bannerOverlayOpacity}%</span>
              </label>
              <input
                type="range"
                min={15}
                max={90}
                value={form.bannerOverlayOpacity}
                onChange={(e) => setForm((prev) => ({ ...prev, bannerOverlayOpacity: Number(e.target.value) }))}
                className="mt-2 w-full accent-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Banner Subtitle</label>
            <input
              type="text"
              value={form.bannerSubtitle}
              onChange={(e) => setForm((prev) => ({ ...prev, bannerSubtitle: e.target.value }))}
              className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          {/* Optional full-page wallpaper */}
          <div className="border-t border-blue-900/35 pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-300">Global Panel Background Wallpaper</span>
              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-600/20 px-3 py-1.5 text-xs font-medium text-sky-100 hover:bg-blue-600/35">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload Wallpaper</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="sr-only"
                    onChange={(e) => handleFileUpload(e, 'panelBgImageUrl')}
                  />
                </label>
                {form.panelBgImageUrl && (
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, panelBgImageUrl: '' }))}
                    className="rounded-lg border border-blue-900/50 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-blue-950/60"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <label className="flex items-center justify-between gap-4 text-xs text-slate-400">
              <span>Wallpaper visibility</span>
              <input
                type="range"
                min={0}
                max={55}
                value={form.panelBgOpacity}
                onChange={(e) => setForm((prev) => ({ ...prev, panelBgOpacity: Number(e.target.value) }))}
                className="w-44 accent-blue-500"
              />
              <span className="font-mono text-sky-300 w-9 text-right">{form.panelBgOpacity}%</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-4 border-t border-blue-900/35 pt-4 text-xs text-slate-200">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.showBannerOnDashboard}
                onChange={(e) => setForm((prev) => ({ ...prev, showBannerOnDashboard: e.target.checked }))}
                className="h-4 w-4 accent-blue-500"
              />
              <span>Show banner on Admin Dashboard</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.showBannerOnCustomer}
                onChange={(e) => setForm((prev) => ({ ...prev, showBannerOnCustomer: e.target.checked }))}
                className="h-4 w-4 accent-blue-500"
              />
              <span>Show banner on Customer Portal</span>
            </label>
          </div>
        </div>
      </div>

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          disabled={saving}
          onClick={handleReset}
          className="inline-flex items-center gap-2 rounded-lg border border-blue-900/50 bg-[#060f26] px-4 py-2.5 text-xs font-medium text-slate-200 hover:bg-blue-950/60 disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset Default</span>
        </button>
        <button
          type="submit"
          disabled={saving}
          className="arixa-gradient-btn inline-flex items-center gap-2 rounded-lg px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? 'Saving...' : 'Save Branding & Appearance'}</span>
        </button>
      </div>
    </form>
  );
}
