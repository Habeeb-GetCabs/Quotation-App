import React, { useEffect, useMemo, useRef } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  useMap,
} from '@vis.gl/react-google-maps';
import { MapPin, Navigation } from 'lucide-react';
import type { PlaceSelection, RouteMetrics } from '../types/quotation';

const GOOGLE_MAPS_API_KEY = (
  import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''
).trim();

const DEFAULT_CENTER = { lat: 12.9716, lng: 77.5946 }; // Bengaluru, India

/**
 * Decodes a Google Routes API encoded polyline string into LatLngLiteral coordinates.
 */
function decodeEncodedPolyline(encoded: string): Array<{ lat: number; lng: number }> {
  if (!encoded) return [];
  const points: Array<{ lat: number; lng: number }> = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const deltaLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += deltaLat;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const deltaLng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += deltaLng;

    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

interface RouteOverlayProps {
  encodedPolyline: string;
  origin?: { lat: number; lng: number };
  destination?: { lat: number; lng: number };
}

interface GmpPolylineInstance {
  setMap(map: unknown | null): void;
}

interface GmpLatLngBoundsInstance {
  extend(pt: { lat: number; lng: number }): void;
}

interface GmpMapsNamespace {
  Polyline: new (opts: {
    path: Array<{ lat: number; lng: number }>;
    strokeColor: string;
    strokeOpacity: number;
    strokeWeight: number;
    geodesic: boolean;
    map: unknown;
  }) => GmpPolylineInstance;
  LatLngBounds: new () => GmpLatLngBoundsInstance;
}

function getGoogleMapsNamespace(): GmpMapsNamespace | null {
  const g = (globalThis as unknown as { google?: { maps?: GmpMapsNamespace } }).google;
  return g?.maps ?? null;
}

function RoutePolylineOverlay({
  encodedPolyline,
  origin,
  destination,
}: RouteOverlayProps) {
  const map = useMap();
  const polylineRef = useRef<GmpPolylineInstance | null>(null);

  const originKey = origin ? `${origin.lat},${origin.lng}` : '';
  const destKey = destination ? `${destination.lat},${destination.lng}` : '';

  useEffect(() => {
    const gmaps = getGoogleMapsNamespace();
    if (!map || !gmaps) return;

    if (polylineRef.current) {
      polylineRef.current.setMap(null);
      polylineRef.current = null;
    }

    const path = decodeEncodedPolyline(encodedPolyline);
    const bounds = new gmaps.LatLngBounds();
    let hasBounds = false;

    if (path.length > 1) {
      const polyline = new gmaps.Polyline({
        path,
        strokeColor: '#141517',
        strokeOpacity: 0.92,
        strokeWeight: 5,
        geodesic: true,
        map,
      });
      polylineRef.current = polyline;
      path.forEach((pt) => {
        bounds.extend(pt);
        hasBounds = true;
      });
    } else {
      if (origin) {
        bounds.extend(origin);
        hasBounds = true;
      }
      if (destination) {
        bounds.extend(destination);
        hasBounds = true;
      }
    }

    if (hasBounds) {
      if (
        origin &&
        destination &&
        path.length <= 1 &&
        origin.lat === destination.lat &&
        origin.lng === destination.lng
      ) {
        map.setCenter(origin);
        map.setZoom(13);
      } else {
        map.fitBounds(bounds as never, { top: 48, right: 48, bottom: 48, left: 48 });
      }
    }

    return () => {
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
        polylineRef.current = null;
      }
    };
  }, [map, encodedPolyline, originKey, destKey]);

  return null;
}

interface RouteMapPreviewProps {
  pickup?: PlaceSelection;
  drop?: PlaceSelection;
  route?: RouteMetrics | null;
  heightClass?: string;
}

export function RouteMapPreview({
  pickup,
  drop,
  route,
  heightClass = 'h-[260px] sm:h-[320px]',
}: RouteMapPreviewProps) {
  const originPoint = useMemo(() => {
    if (route?.originLatLng) return route.originLatLng;
    if (typeof pickup?.lat === 'number' && typeof pickup?.lng === 'number') {
      return { lat: pickup.lat, lng: pickup.lng };
    }
    return undefined;
  }, [route?.originLatLng, pickup?.lat, pickup?.lng]);

  const destPoint = useMemo(() => {
    if (route?.destinationLatLng) return route.destinationLatLng;
    if (typeof drop?.lat === 'number' && typeof drop?.lng === 'number') {
      return { lat: drop.lat, lng: drop.lng };
    }
    return undefined;
  }, [route?.destinationLatLng, drop?.lat, drop?.lng]);

  const initialCenter = originPoint || destPoint || DEFAULT_CENTER;

  if (!GOOGLE_MAPS_API_KEY) {
    return (
      <div
        className={`${heightClass} w-full rounded-2xl bg-[#1C1E22] text-white border border-neutral-800 flex flex-col items-center justify-center p-6 text-center`}
      >
        <Navigation className="w-7 h-7 text-[#F5B800] mb-3" />
        <p className="text-sm font-medium">Interactive Route Map</p>
        <p className="text-xs text-neutral-400 mt-1 max-w-sm">
          Configure <code className="font-mono text-neutral-200">VITE_GOOGLE_MAPS_API_KEY</code> to display live interactive Google Maps route tiles.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`${heightClass} w-full rounded-2xl overflow-hidden border border-[#E5E5E0] bg-neutral-100 relative`}
      data-testid="route-map-container"
    >
      <APIProvider apiKey={GOOGLE_MAPS_API_KEY} language="en" region="IN">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={initialCenter}
          defaultZoom={originPoint ? 11 : 7}
          gestureHandling="cooperative"
          streetViewControl={false}
          mapTypeControl={false}
          fullscreenControl={true}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          className="w-full h-full"
        >
          {originPoint && (
            <AdvancedMarker position={originPoint} title={pickup?.address || 'Pickup'}>
              <div className="flex items-center gap-1.5 bg-[#141517] text-white px-2.5 py-1 rounded-lg shadow-md border border-white/20 text-xs font-semibold">
                <span className="w-4 h-4 rounded bg-[#F5B800] text-[#141517] flex items-center justify-center text-[10px] font-bold">
                  A
                </span>
                <span className="max-w-[120px] truncate">Pickup</span>
              </div>
            </AdvancedMarker>
          )}

          {destPoint && (
            <AdvancedMarker position={destPoint} title={drop?.address || 'Drop'}>
              <div className="flex items-center gap-1.5 bg-[#F5B800] text-[#141517] px-2.5 py-1 rounded-lg shadow-md border border-[#141517]/20 text-xs font-semibold">
                <MapPin className="w-3.5 h-3.5" />
                <span className="max-w-[120px] truncate">Drop</span>
              </div>
            </AdvancedMarker>
          )}

          <RoutePolylineOverlay
            encodedPolyline={route?.encodedPolyline || ''}
            origin={originPoint}
            destination={destPoint}
          />
        </GoogleMap>
      </APIProvider>
    </div>
  );
}
