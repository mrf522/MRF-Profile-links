import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  Search,
} from 'lucide-react';
import type { LocaleCode } from '../types';

interface LocationMapPickerProps {
  locale: LocaleCode;
  lat: string;
  lng: string;
  onChange: (nextLat: string, nextLng: string, placeName?: string) => void;
}

interface NominatimHit {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

export function extractCoordsFromMapsUrl(input: string): { lat: string; lng: string } | null {
  const s = (input || '').trim();
  if (!s) return null;

  // Pattern 1: @33.3152,44.3661
  const atMatch = s.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (atMatch) return { lat: Number(atMatch[1]).toFixed(6), lng: Number(atMatch[2]).toFixed(6) };

  // Pattern 2: !3d33.3152!4d44.3661
  const bangMatch = s.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (bangMatch) return { lat: Number(bangMatch[1]).toFixed(6), lng: Number(bangMatch[2]).toFixed(6) };

  // Pattern 3: geo:33.3152,44.3661 or q=33.3152,44.3661 or ll=33.3152,44.3661
  const paramMatch = s.match(/(?:geo:|q=|ll=|center=)(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/i);
  if (paramMatch) return { lat: Number(paramMatch[1]).toFixed(6), lng: Number(paramMatch[2]).toFixed(6) };

  // Pattern 4: Plain "33.3152, 44.3661"
  const plainMatch = s.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (plainMatch) {
    const la = Number(plainMatch[1]);
    const ln = Number(plainMatch[2]);
    if (la >= -90 && la <= 90 && ln >= -180 && ln <= 180) {
      return { lat: la.toFixed(6), lng: ln.toFixed(6) };
    }
  }
  return null;
}

export function LocationMapPicker({ locale, lat, lng, onChange }: LocationMapPickerProps) {
  const isAr = locale === 'ar';
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<NominatimHit[]>([]);
  const [locating, setLocating] = useState(false);
  const [zoom, setZoom] = useState(15);
  const [showManual, setShowManual] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [selectedLabel, setSelectedLabel] = useState<string>('');

  const latNum = Number(lat);
  const lngNum = Number(lng);
  const hasValidCoords =
    lat.trim() !== '' &&
    lng.trim() !== '' &&
    Number.isFinite(latNum) &&
    Number.isFinite(lngNum) &&
    latNum >= -90 &&
    latNum <= 90 &&
    lngNum >= -180 &&
    lngNum <= 180;

  const delta = 0.16 / Math.pow(2, Math.max(0, zoom - 11));
  const osmEmbedUrl = hasValidCoords
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${(lngNum - delta).toFixed(6)}%2C${(
        latNum - delta
      ).toFixed(6)}%2C${(lngNum + delta).toFixed(6)}%2C${(latNum + delta).toFixed(
        6
      )}&layer=mapnik&marker=${latNum.toFixed(6)}%2C${lngNum.toFixed(6)}`
    : null;
  const googleMapsHref = hasValidCoords
    ? `https://www.google.com/maps?q=${latNum.toFixed(6)},${lngNum.toFixed(6)}`
    : null;

  const handleSearch = async () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setHint(null);
    setResults([]);

    // Instant check if user pasted a Google Maps link or raw coordinates
    const extracted = extractCoordsFromMapsUrl(trimmed);
    if (extracted) {
      onChange(extracted.lat, extracted.lng);
      setSelectedLabel(`${extracted.lat}, ${extracted.lng}`);
      setZoom(16);
      setHint(isAr ? 'تم استخراج الموقع من الرابط بنجاح.' : 'Location extracted from link.');
      return;
    }

    setSearching(true);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=${
        isAr ? 'ar,en' : 'en,ar'
      }&q=${encodeURIComponent(trimmed)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('search failed');
      const data = (await res.json()) as NominatimHit[];
      if (!Array.isArray(data) || data.length === 0) {
        setHint(
          isAr
            ? 'لم نجد هذا المكان. جرب اسماً أقرب أو الصق رابط خرائط جوجل.'
            : 'No place found. Try a broader name or paste a Google Maps link.'
        );
      } else {
        setResults(data);
      }
    } catch {
      setHint(
        isAr
          ? 'تعذر البحث الآن. يمكنك استخدام زر "موقعي الحالي" أو لصق رابط خرائط جوجل.'
          : 'Search unavailable right now. Use "My Location" or paste a Google Maps link.'
      );
    } finally {
      setSearching(false);
    }
  };

  const handlePickResult = (hit: NominatimHit) => {
    const nextLat = Number(hit.lat).toFixed(6);
    const nextLng = Number(hit.lon).toFixed(6);
    const shortName = hit.display_name.split(',').slice(0, 2).join(', ').trim();
    onChange(nextLat, nextLng, shortName);
    setSelectedLabel(hit.display_name);
    setResults([]);
    setZoom(16);
    setHint(null);
  };

  const handleUseGps = () => {
    setHint(null);
    if (!navigator.geolocation) {
      setHint(isAr ? 'تحديد الموقع غير مدعوم في هذا المتصفح.' : 'GPS is not supported on this device.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = pos.coords.latitude.toFixed(6);
        const nextLng = pos.coords.longitude.toFixed(6);
        onChange(nextLat, nextLng);
        setSelectedLabel(isAr ? 'موقعي الحالي (GPS)' : 'My Current Location (GPS)');
        setZoom(17);
        setResults([]);
        setLocating(false);
      },
      () => {
        setLocating(false);
        setHint(
          isAr
            ? 'يرجى السماح بالوصول للموقع أو ابحث عن اسم المكان في الأعلى.'
            : 'Location permission denied. Search for your place above instead.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="space-y-2.5">
      {/* Search or paste Google Maps link */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              const v = e.target.value;
              setQuery(v);
              const quick = extractCoordsFromMapsUrl(v);
              if (quick) {
                onChange(quick.lat, quick.lng);
                setSelectedLabel(`${quick.lat}, ${quick.lng}`);
                setResults([]);
                setZoom(16);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleSearch();
              }
            }}
            placeholder={
              isAr
                ? 'ابحث عن اسم المكان أو الصق رابط خرائط جوجل...'
                : 'Search place name or paste Google Maps link...'
            }
            className="w-full ps-9 pe-3 py-2.5 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:border-[#0B1221]"
          />
        </div>

        <div className="flex gap-2 shrink-0">
          <button
            type="button"
            disabled={searching || !query.trim()}
            onClick={() => void handleSearch()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#0B1221] text-[#F5F2EB] text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5 text-[#D9AE57]" />}
            <span>{isAr ? 'بحث' : 'Search'}</span>
          </button>

          <button
            type="button"
            disabled={locating}
            onClick={handleUseGps}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#D9AE57] hover:bg-[#E4BE70] text-[#0B1221] text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LocateFixed className="w-3.5 h-3.5" />}
            <span>{isAr ? 'موقعي' : 'My Location'}</span>
          </button>
        </div>
      </div>

      {/* Clickable Search Results */}
      {results.length > 0 && (
        <div className="rounded-xl border border-[#D4D0C5] bg-white divide-y divide-[#ECEAE3] overflow-hidden">
          {results.map((hit) => (
            <button
              key={hit.place_id}
              type="button"
              onClick={() => handlePickResult(hit)}
              className="w-full px-3 py-2.5 text-start flex items-start gap-2 hover:bg-[#F8F7F4] transition-colors cursor-pointer"
            >
              <MapPin className="w-4 h-4 text-[#D9AE57] shrink-0 mt-0.5" />
              <span className="text-xs font-medium text-[#0F172A] leading-snug line-clamp-2">
                {hit.display_name}
              </span>
            </button>
          ))}
        </div>
      )}

      {hint && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          {hint}
        </p>
      )}

      {/* Embedded Live Map Preview */}
      {osmEmbedUrl && (
        <div className="rounded-xl overflow-hidden border border-[#D4D0C5] bg-[#0F1015]">
          <div className="relative h-48 sm:h-52 w-full">
            <iframe
              key={`${latNum.toFixed(5)}-${lngNum.toFixed(5)}-${zoom}`}
              title={isAr ? 'معاينة الموقع على الخريطة' : 'Selected Map Location'}
              src={osmEmbedUrl}
              className="w-full h-full border-0 bg-slate-100"
              loading="lazy"
            />
            <div className="absolute top-2 end-2 flex flex-col gap-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(18, z + 1))}
                aria-label="Zoom in"
                className="w-8 h-8 rounded-lg bg-[#0B1221]/90 text-[#F5F2EB] flex items-center justify-center border border-white/15 cursor-pointer hover:bg-[#0B1221]"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(10, z - 1))}
                aria-label="Zoom out"
                className="w-8 h-8 rounded-lg bg-[#0B1221]/90 text-[#F5F2EB] flex items-center justify-center border border-white/15 cursor-pointer hover:bg-[#0B1221]"
              >
                <Minus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-[#F8F7F4] border-t border-[#E2DFD7]">
            <div className="min-w-0 flex-1 flex items-center gap-1.5 text-xs text-slate-600">
              <MapPin className="w-3.5 h-3.5 text-[#D9AE57] shrink-0" />
              <span className="truncate font-semibold">
                {selectedLabel || `${latNum.toFixed(5)}, ${lngNum.toFixed(5)}`}
              </span>
            </div>
            {googleMapsHref && (
              <a
                href={googleMapsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1E40AF] hover:underline shrink-0"
              >
                <ExternalLink className="w-3 h-3" />
                <span>{isAr ? 'فتح في خرائط جوجل' : 'Verify in Google Maps'}</span>
              </a>
            )}
          </div>
        </div>
      )}

      {/* Optional manual coordinates toggle (hidden by default so UI stays simple) */}
      <div className="pt-0.5">
        <button
          type="button"
          onClick={() => setShowManual((v) => !v)}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-[#0F172A] cursor-pointer"
        >
          {showManual ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{isAr ? 'إدخال الإحداثيات يدوياً (متقدم)' : 'Enter coordinates manually (optional)'}</span>
        </button>

        {showManual && (
          <div className="grid grid-cols-2 gap-2.5 mt-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {isAr ? 'خط العرض' : 'Latitude'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={lat}
                onChange={(e) => onChange(e.target.value, lng)}
                placeholder="33.3152"
                className="w-full px-3 py-2 text-xs font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {isAr ? 'خط الطول' : 'Longitude'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={lng}
                onChange={(e) => onChange(lat, e.target.value)}
                placeholder="44.3661"
                className="w-full px-3 py-2 text-xs font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
