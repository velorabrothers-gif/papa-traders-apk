import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  type MapMouseEvent,
  Pin,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Compass,
  Loader2,
  MapPin,
  Navigation,
  Search,
  Truck,
} from 'lucide-react';
import {
  formatINR,
  haversineDistanceKm,
  sortDistanceSlabs,
} from '../lib/defaults';
import type {
  DeliveryEstimate,
  DistanceSlab,
  StoreSettings,
} from '../types';

const DEFAULT_BIHAR_CAMERA = { lat: 26.22, lng: 84.36 };

function triggerQuotaBannerIfNeeded(errText: string, quotaFlag?: boolean) {
  const lower = errText.toLowerCase();
  if (
    quotaFlag ||
    lower.includes('resource_exhausted') ||
    lower.includes('over_query_limit') ||
    lower.includes('overquotamaperror') ||
    lower.includes('quotaexceedederror')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

interface AutocompleteItem {
  id: string;
  label: string;
  toPlace: () => {
    fetchFields: (opts: { fields: string[] }) => Promise<unknown>;
    formattedAddress?: string | null;
    location?: { lat: () => number; lng: () => number } | null;
  };
}

function usePlacesAutocomplete(queryText: string, enabled: boolean) {
  const placesLib = useMapsLibrary('places');
  const tokenRef = useRef<unknown>(null);
  const [suggestions, setSuggestions] = useState<AutocompleteItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled || !placesLib || queryText.trim().length < 3) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
        if (!tokenRef.current) {
          tokenRef.current = new AutocompleteSessionToken();
        }
        setLoading(true);
        const res = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: queryText.trim(),
          includedRegionCodes: ['in'],
          sessionToken: tokenRef.current as never,
        });
        if (cancelled) return;
        interface RawSuggestion {
          placePrediction?: {
            placeId?: string;
            text?: { text?: string };
            toPlace: () => unknown;
          } | null;
        }
        const rawList = (res.suggestions || []) as RawSuggestion[];
        const mapped: AutocompleteItem[] = rawList
          .filter((s: RawSuggestion) => Boolean(s.placePrediction))
          .slice(0, 5)
          .map((s: RawSuggestion, idx: number) => {
            const pred = s.placePrediction!;
            return {
              id: pred.placeId || `sug_${idx}`,
              label: pred.text?.text || '',
              toPlace: () => pred.toPlace() as ReturnType<AutocompleteItem['toPlace']>,
            };
          });
        setSuggestions(mapped);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        triggerQuotaBannerIfNeeded(msg);
        if (!cancelled) setSuggestions([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [enabled, placesLib, queryText]);

  const resetSession = useCallback(() => {
    tokenRef.current = null;
    setSuggestions([]);
  }, []);

  return { suggestions, loading, resetSession };
}

// ---------------------------------------------------------------------------
// 1. Owner Store Location Picker (Admin Settings)
// ---------------------------------------------------------------------------
interface OwnerStoreMapPickerProps {
  mapsApiKey: string;
  address: string;
  lat: number;
  lng: number;
  hasCoordinates: boolean;
  onChangeLocation: (next: {
    address: string;
    lat: number;
    lng: number;
    hasCoordinates: boolean;
  }) => void;
}

export const OwnerStoreMapPicker: React.FC<OwnerStoreMapPickerProps> = ({
  mapsApiKey,
  address,
  lat,
  lng,
  hasCoordinates,
  onChangeLocation,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [cameraCenter, setCameraCenter] = useState<{ lat: number; lng: number }>(
    hasCoordinates ? { lat, lng } : DEFAULT_BIHAR_CAMERA
  );
  const [cameraZoom, setCameraZoom] = useState<number>(hasCoordinates ? 15 : 9);

  const { suggestions, resetSession } = usePlacesAutocomplete(
    searchInput,
    Boolean(mapsApiKey)
  );

  useEffect(() => {
    if (hasCoordinates && (lat !== 0 || lng !== 0)) {
      setCameraCenter({ lat, lng });
      setCameraZoom(15);
    }
  }, [hasCoordinates, lat, lng]);

  const applySelectedPoint = async (
    nextLat: number,
    nextLng: number,
    explicitAddress?: string
  ) => {
    const roundedLat = Number(nextLat.toFixed(6));
    const roundedLng = Number(nextLng.toFixed(6));
    let resolvedAddress = explicitAddress ?? address;

    if (!explicitAddress) {
      try {
        const res = await fetch('/api/maps/geocode', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lat: roundedLat, lng: roundedLng }),
        });
        const data = (await res.json()) as {
          formattedAddress?: string;
          quotaExceeded?: boolean;
        };
        if (data.quotaExceeded) triggerQuotaBannerIfNeeded('quota', true);
        if (res.ok && data.formattedAddress) {
          resolvedAddress = data.formattedAddress;
        }
      } catch {
        // Keep manual address intact if reverse geocoding unavailable
      }
    }

    setCameraCenter({ lat: roundedLat, lng: roundedLng });
    setCameraZoom(15);
    onChangeLocation({
      address: resolvedAddress,
      lat: roundedLat,
      lng: roundedLng,
      hasCoordinates: true,
    });
  };

  const handleGeocodeSearch = async () => {
    const q = (searchInput || address).trim();
    if (!q) {
      setStatusMsg('Enter a town, village, or store address to locate on map.');
      return;
    }
    setBusy(true);
    setStatusMsg('');
    try {
      const res = await fetch('/api/maps/geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: q }),
      });
      const data = (await res.json()) as {
        lat?: number;
        lng?: number;
        formattedAddress?: string;
        error?: string;
        quotaExceeded?: boolean;
      };
      if (data.quotaExceeded) triggerQuotaBannerIfNeeded(data.error || '', true);
      if (!res.ok || typeof data.lat !== 'number' || typeof data.lng !== 'number') {
        setStatusMsg(data.error || 'Could not locate that address. Tap the map or use GPS.');
        return;
      }
      resetSession();
      setSearchInput('');
      await applySelectedPoint(
        data.lat,
        data.lng,
        address.trim() ? address : data.formattedAddress || q
      );
      setStatusMsg('Store pin updated on map. Tap Save Store Settings below to publish.');
    } catch {
      setStatusMsg('Network error looking up address. You can enter coordinates or tap GPS.');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectSuggestion = async (sug: AutocompleteItem) => {
    setBusy(true);
    setStatusMsg('');
    try {
      const place = sug.toPlace();
      await place.fetchFields({ fields: ['formattedAddress', 'location'] });
      const loc = place.location;
      if (loc) {
        const nextLat = loc.lat();
        const nextLng = loc.lng();
        const formatted = place.formattedAddress || sug.label;
        setSearchInput('');
        resetSession();
        await applySelectedPoint(
          nextLat,
          nextLng,
          address.trim() ? address : formatted
        );
        setStatusMsg('Location selected from map search. Remember to save settings.');
      }
    } catch (err) {
      triggerQuotaBannerIfNeeded(err instanceof Error ? err.message : String(err));
      setStatusMsg('Could not read place coordinates. Try tapping the map directly.');
    } finally {
      setBusy(false);
    }
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setStatusMsg('Browser GPS is not available on this device.');
      return;
    }
    setBusy(true);
    setStatusMsg('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        await applySelectedPoint(pos.coords.latitude, pos.coords.longitude);
        setBusy(false);
        setStatusMsg('Phone GPS coordinates captured. Click Save to keep.');
      },
      () => {
        setBusy(false);
        setStatusMsg('Location permission denied. Tap the map or type Lat/Lng manually.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleMapClick = async (ev: MapMouseEvent) => {
    const ll = ev.detail.latLng;
    if (!ll) return;
    setBusy(true);
    await applySelectedPoint(ll.lat, ll.lng);
    setBusy(false);
    setStatusMsg('Pin moved on map. Click Save Store Settings to persist.');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search store area / landmark on Google Maps..."
            className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-500"
          />
          {suggestions.length > 0 && (
            <ul className="absolute left-0 right-0 top-full mt-1 z-30 rounded-xl bg-[#18181F] border border-white/15 shadow-xl overflow-hidden divide-y divide-white/10">
              {suggestions.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectSuggestion(s)}
                    className="w-full px-3.5 py-2.5 text-left text-xs text-zinc-200 hover:bg-violet-600/20 flex items-center gap-2"
                  >
                    <MapPin className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                    <span className="truncate">{s.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleGeocodeSearch}
          className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs sm:text-sm font-medium text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4 text-violet-400" />}
          <span>Locate Address</span>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={handleUseGps}
          className="min-h-[44px] px-4 rounded-xl bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/40 text-xs sm:text-sm font-medium text-violet-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
        >
          <Compass className="w-4 h-4 text-violet-400" />
          <span>Use Phone GPS</span>
        </button>
      </div>

      {mapsApiKey ? (
        <div className="rounded-2xl overflow-hidden border border-white/10 bg-[#09090B]">
          <div className="h-[260px] sm:h-[320px] w-full">
            <GoogleMap
              mapId="DEMO_MAP_ID"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              center={cameraCenter}
              zoom={cameraZoom}
              onCameraChanged={(ev) => {
                setCameraCenter(ev.detail.center);
                setCameraZoom(ev.detail.zoom);
              }}
              onClick={handleMapClick}
              gestureHandling="greedy"
              style={{ width: '100%', height: '100%' }}
            >
              {hasCoordinates && (
                <AdvancedMarker position={{ lat, lng }} title="PAPA TRADERS Yard">
                  <Pin background="#7C3AED" borderColor="#DDD6FE" glyphColor="#FFFFFF" />
                </AdvancedMarker>
              )}
            </GoogleMap>
          </div>
          <div className="px-3.5 py-2 bg-[#131318] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
            <span>Tap anywhere on the map to pin your PAPA TRADERS store/yard location.</span>
            {hasCoordinates && (
              <span className="font-mono text-violet-300">
                {lat.toFixed(5)}, {lng.toFixed(5)}
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-[#09090B] border border-white/10 p-4 text-xs text-zinc-400">
          Interactive map preview unavailable without a Maps key, but you can still capture GPS
          coordinates or enter Latitude &amp; Longitude manually below.
        </div>
      )}

      {/* Manual Lat / Lng Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-zinc-400 mb-1" htmlFor="store-lat">
            Store Latitude
          </label>
          <input
            id="store-lat"
            type="number"
            step="any"
            value={hasCoordinates ? lat : ''}
            placeholder="e.g. 26.2243"
            onChange={(e) => {
              const v = e.target.value === '' ? 0 : Number(e.target.value);
              const valid = Number.isFinite(v) && v >= -90 && v <= 90;
              if (valid) {
                onChangeLocation({
                  address,
                  lat: v,
                  lng,
                  hasCoordinates: v !== 0 || lng !== 0,
                });
              }
            }}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm font-mono text-white"
          />
        </div>
        <div>
          <label className="block text-xs text-zinc-400 mb-1" htmlFor="store-lng">
            Store Longitude
          </label>
          <input
            id="store-lng"
            type="number"
            step="any"
            value={hasCoordinates ? lng : ''}
            placeholder="e.g. 84.3612"
            onChange={(e) => {
              const v = e.target.value === '' ? 0 : Number(e.target.value);
              const valid = Number.isFinite(v) && v >= -180 && v <= 180;
              if (valid) {
                onChangeLocation({
                  address,
                  lat,
                  lng: v,
                  hasCoordinates: lat !== 0 || v !== 0,
                });
              }
            }}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm font-mono text-white"
          />
        </div>
      </div>

      {statusMsg && <p className="text-xs text-violet-300">{statusMsg}</p>}
    </div>
  );
};

// ---------------------------------------------------------------------------
// 2. Storefront Read-Only Yard Map Viewer
// ---------------------------------------------------------------------------
export const StoreLocationViewerMap: React.FC<{
  mapsApiKey: string;
  lat: number;
  lng: number;
  storeName: string;
}> = ({ mapsApiKey, lat, lng, storeName }) => {
  if (!mapsApiKey || (lat === 0 && lng === 0)) return null;
  return (
    <div className="rounded-xl overflow-hidden border border-white/10 h-[210px] w-full bg-[#09090B]">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        defaultCenter={{ lat, lng }}
        defaultZoom={14}
        gestureHandling="cooperative"
        style={{ width: '100%', height: '100%' }}
      >
        <AdvancedMarker position={{ lat, lng }} title={storeName}>
          <Pin background="#7C3AED" borderColor="#DDD6FE" glyphColor="#FFFFFF" />
        </AdvancedMarker>
      </GoogleMap>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 3. Customer Distance & Delivery Fee Estimator (Shown Before Checkout & In Checkout)
// ---------------------------------------------------------------------------
interface CustomerDistanceEstimatorProps {
  mapsApiKey: string;
  settings: StoreSettings;
  estimate: DeliveryEstimate;
  onUpdateEstimate: (next: DeliveryEstimate) => void;
  deliveryFee: number;
  matchedSlab: DistanceSlab | null;
  isFreeByThreshold: boolean;
  beyondMaxSlab: boolean;
  addressText: string;
  onAddressTextChange?: (addr: string) => void;
  compact?: boolean;
}

export const CustomerDistanceEstimator: React.FC<CustomerDistanceEstimatorProps> = ({
  mapsApiKey,
  settings,
  estimate,
  onUpdateEstimate,
  deliveryFee,
  matchedSlab,
  isFreeByThreshold,
  beyondMaxSlab,
  addressText,
  onAddressTextChange,
  compact = false,
}) => {
  const [localQuery, setLocalQuery] = useState(addressText);
  const [showMap, setShowMap] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [calcMsg, setCalcMsg] = useState('');

  useEffect(() => {
    if (addressText && !localQuery) {
      setLocalQuery(addressText);
    }
  }, [addressText, localQuery]);

  const sortedSlabs = sortDistanceSlabs(settings.deliverySlabs || []);
  const { suggestions, resetSession } = usePlacesAutocomplete(
    localQuery,
    Boolean(mapsApiKey)
  );

  const computeDistanceFromCoords = async (
    destLat: number,
    destLng: number,
    formattedAddr?: string
  ) => {
    if (!settings.hasStoreCoordinates || (settings.storeLat === 0 && settings.storeLng === 0)) {
      setCalcMsg(
        'Store coordinates are not pinned yet. Select your approximate distance range below if available.'
      );
      onUpdateEstimate({
        deliveryLat: destLat,
        deliveryLng: destLng,
        distanceKm: 0,
        distanceSource: 'unavailable',
        formattedAddress: formattedAddr,
      });
      return;
    }

    setCalculating(true);
    setCalcMsg('');
    try {
      const res = await fetch('/api/maps/distance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: { lat: settings.storeLat, lng: settings.storeLng },
          destination: { lat: destLat, lng: destLng },
        }),
      });
      const data = (await res.json()) as {
        distanceKm?: number;
        durationText?: string;
        quotaExceeded?: boolean;
      };
      if (data.quotaExceeded) triggerQuotaBannerIfNeeded('quota', true);
      if (res.ok && typeof data.distanceKm === 'number') {
        onUpdateEstimate({
          deliveryLat: destLat,
          deliveryLng: destLng,
          distanceKm: data.distanceKm,
          distanceSource: 'google_routes',
          durationText: data.durationText,
          formattedAddress: formattedAddr,
          selectedSlabId: undefined,
        });
        setCalcMsg(`Road distance calculated: ${data.distanceKm} km${data.durationText ? ` (${data.durationText})` : ''}`);
        return;
      }
    } catch {
      // Fall back cleanly to GPS Haversine distance
    } finally {
      setCalculating(false);
    }

    const straightKm = haversineDistanceKm(
      settings.storeLat,
      settings.storeLng,
      destLat,
      destLng
    );
    onUpdateEstimate({
      deliveryLat: destLat,
      deliveryLng: destLng,
      distanceKm: straightKm,
      distanceSource: 'gps_haversine',
      formattedAddress: formattedAddr,
      selectedSlabId: undefined,
    });
    setCalcMsg(`Estimated distance from store: ${straightKm} km`);
  };

  const handleCalculateAddress = async () => {
    const q = (localQuery || addressText).trim();
    if (!q) {
      setCalcMsg('Enter your delivery village, town, or address first.');
      return;
    }
    if (onAddressTextChange && q !== addressText) {
      onAddressTextChange(q);
    }
    setCalculating(true);
    setCalcMsg('');
    try {
      const res = await fetch('/api/maps/geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: q }),
      });
      const data = (await res.json()) as {
        lat?: number;
        lng?: number;
        formattedAddress?: string;
        error?: string;
        quotaExceeded?: boolean;
      };
      if (data.quotaExceeded) triggerQuotaBannerIfNeeded(data.error || '', true);
      if (!res.ok || typeof data.lat !== 'number' || typeof data.lng !== 'number') {
        setCalcMsg(
          data.error ||
            'Automatic address lookup unavailable. Try GPS, pin on map, or select a distance slab below.'
        );
        setCalculating(false);
        return;
      }
      resetSession();
      await computeDistanceFromCoords(data.lat, data.lng, data.formattedAddress || q);
    } catch {
      setCalcMsg(
        'Automatic distance lookup unavailable right now. Use GPS or pick a distance slab below.'
      );
      setCalculating(false);
    }
  };

  const handleSelectPlace = async (sug: AutocompleteItem) => {
    setCalculating(true);
    setCalcMsg('');
    try {
      const place = sug.toPlace();
      await place.fetchFields({ fields: ['formattedAddress', 'location'] });
      const loc = place.location;
      const formatted = place.formattedAddress || sug.label;
      setLocalQuery(formatted);
      onAddressTextChange?.(formatted);
      resetSession();
      if (loc) {
        await computeDistanceFromCoords(loc.lat(), loc.lng(), formatted);
      } else {
        setCalculating(false);
      }
    } catch (err) {
      triggerQuotaBannerIfNeeded(err instanceof Error ? err.message : String(err));
      setCalculating(false);
    }
  };

  const handleCustomerGps = () => {
    if (!navigator.geolocation) {
      setCalcMsg('GPS is unavailable on this browser.');
      return;
    }
    setCalculating(true);
    setCalcMsg('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        await computeDistanceFromCoords(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        setCalculating(false);
        setCalcMsg('Location permission denied. Type your address or select a distance slab.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSelectManualSlab = (slab: DistanceSlab) => {
    const midKm = Math.round(((slab.minKm + slab.maxKm) / 2) * 10) / 10;
    onUpdateEstimate({
      deliveryLat: estimate.deliveryLat,
      deliveryLng: estimate.deliveryLng,
      distanceKm: midKm,
      distanceSource: 'manual_slab',
      selectedSlabId: slab.id,
    });
    setCalcMsg(`Manual distance selected: ${slab.minKm}–${slab.maxKm} km`);
  };

  const hasCustomerPin = estimate.deliveryLat !== 0 || estimate.deliveryLng !== 0;

  return (
    <div className="rounded-xl bg-[#131318] border border-white/10 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Truck className="w-4 h-4 text-violet-400 shrink-0" />
          <h3 className="text-xs sm:text-sm font-semibold text-white">
            Distance &amp; Delivery Charge Calculator
          </h3>
        </div>
        {estimate.distanceSource !== 'unavailable' && estimate.distanceKm > 0 && (
          <span className="font-mono text-xs text-violet-300 font-semibold">
            {estimate.distanceKm} km
          </span>
        )}
      </div>

      <div className="space-y-2">
        <div className="relative flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              value={localQuery}
              onChange={(e) => {
                setLocalQuery(e.target.value);
                onAddressTextChange?.(e.target.value);
              }}
              placeholder="Enter delivery village / area for distance check"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#09090B] border border-white/10 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-500"
            />
            {suggestions.length > 0 && (
              <ul className="absolute left-0 right-0 top-full mt-1 z-30 rounded-xl bg-[#18181F] border border-white/15 shadow-xl overflow-hidden divide-y divide-white/10">
                {suggestions.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectPlace(s)}
                      className="w-full px-3 py-2 text-left text-xs text-zinc-200 hover:bg-violet-600/20 flex items-center gap-2"
                    >
                      <MapPin className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                      <span className="truncate">{s.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            disabled={calculating}
            onClick={handleCalculateAddress}
            className="min-h-[42px] px-3.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            {calculating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Navigation className="w-3.5 h-3.5" />
            )}
            <span>Check Distance</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={calculating}
            onClick={handleCustomerGps}
            className="min-h-[36px] px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 inline-flex items-center gap-1.5"
          >
            <Compass className="w-3.5 h-3.5 text-violet-400" />
            <span>Use My GPS</span>
          </button>

          {mapsApiKey && !compact && (
            <button
              type="button"
              onClick={() => setShowMap((v) => !v)}
              className="min-h-[36px] px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 inline-flex items-center gap-1.5"
            >
              <MapPin className="w-3.5 h-3.5 text-violet-400" />
              <span>{showMap ? 'Hide Map Pin' : 'Pin Site on Map'}</span>
            </button>
          )}
        </div>
      </div>

      {mapsApiKey && showMap && !compact && (
        <div className="rounded-xl overflow-hidden border border-white/10 h-[210px] w-full bg-[#09090B]">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            defaultCenter={
              hasCustomerPin
                ? { lat: estimate.deliveryLat, lng: estimate.deliveryLng }
                : settings.hasStoreCoordinates
                ? { lat: settings.storeLat, lng: settings.storeLng }
                : DEFAULT_BIHAR_CAMERA
            }
            defaultZoom={12}
            onClick={(ev) => {
              const ll = ev.detail.latLng;
              if (ll) {
                void computeDistanceFromCoords(ll.lat, ll.lng);
              }
            }}
            gestureHandling="greedy"
            style={{ width: '100%', height: '100%' }}
          >
            {settings.hasStoreCoordinates && (
              <AdvancedMarker
                position={{ lat: settings.storeLat, lng: settings.storeLng }}
                title={`${settings.storeName} Yard`}
              >
                <Pin background="#7C3AED" borderColor="#DDD6FE" glyphColor="#FFFFFF" />
              </AdvancedMarker>
            )}
            {hasCustomerPin && (
              <AdvancedMarker
                position={{ lat: estimate.deliveryLat, lng: estimate.deliveryLng }}
                title="Delivery Site"
              >
                <Pin background="#10B981" borderColor="#A7F3D0" glyphColor="#FFFFFF" />
              </AdvancedMarker>
            )}
          </GoogleMap>
        </div>
      )}

      {/* Manual distance slab fallback selector if auto calculation unavailable or user wants to pick slab */}
      {sortedSlabs.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <p className="text-[11px] text-zinc-400">
            Distance Pricing Slabs (auto-matched by km, or select manually if GPS is off):
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {sortedSlabs.map((slab) => {
              const isActive = matchedSlab?.id === slab.id;
              return (
                <button
                  key={slab.id}
                  type="button"
                  onClick={() => handleSelectManualSlab(slab)}
                  className={`px-2.5 py-2 rounded-lg border text-left text-[11px] transition-colors flex items-center justify-between gap-1 ${
                    isActive
                      ? 'bg-violet-600/20 border-violet-500 text-white'
                      : 'bg-[#09090B] border-white/10 text-zinc-300 hover:border-white/25'
                  }`}
                >
                  <span className="truncate">
                    {slab.minKm}–{slab.maxKm} km
                  </span>
                  <span className="font-mono font-semibold text-violet-300 shrink-0">
                    {slab.charge === 0 ? 'Free' : formatINR(slab.charge)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Summary Bar */}
      <div className="rounded-lg bg-[#09090B] border border-white/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="text-zinc-400">
          {isFreeByThreshold ? (
            <span className="text-emerald-400 font-medium">
              Free delivery unlocked above {formatINR(settings.freeDeliveryAbove)}
            </span>
          ) : matchedSlab ? (
            <span>
              Slab: <strong className="text-zinc-200">{matchedSlab.minKm}–{matchedSlab.maxKm} km</strong>
              {matchedSlab.label ? ` (${matchedSlab.label})` : ''}
              {beyondMaxSlab ? ' · Beyond slab fallback applied' : ''}
            </span>
          ) : (
            <span>
              {settings.deliverySlabs.length > 0
                ? 'Calculate distance or pick slab above'
                : 'Standard yard delivery rate'}
            </span>
          )}
        </div>
        <span className="font-mono font-bold text-violet-300">
          {deliveryFee === 0 ? 'Free' : formatINR(deliveryFee)}
        </span>
      </div>

      {calcMsg && <p className="text-[11px] text-zinc-300">{calcMsg}</p>}
    </div>
  );
};
