import React, { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  BatteryCharging,
  Bike,
  Car,
  Compass,
  Crosshair,
  Footprints,
  Layers,
  Navigation,
  ShieldAlert,
  TrainFront,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_MAP_CENTER,
  ZONE_CATEGORY_COLORS,
  ZONE_CATEGORY_LABELS,
  type CircleMember,
  type FamilyEvent,
  type LatLngPoint,
  type RouteSummary,
  type RouteTarget,
  type SafeZone,
  type TravelModeKey,
} from '../types';
import {
  formatCoords,
  formatDistance,
  formatDuration,
  formatRelativeTime,
  getInitials,
  getZonesContainingPoint,
  metersBetween,
} from '../lib/geo';

interface FamilyMapProps {
  members: CircleMember[];
  currentUid: string;
  myLocation: LatLngPoint | null;
  zones: SafeZone[];
  activeSosEvents: FamilyEvent[];
  selectedMemberUid: string | null;
  onSelectMember: (uid: string | null) => void;
  focusPoint: { lat: number; lng: number; zoom?: number; nonce: number } | null;
  routeTarget: RouteTarget | null;
  onChangeTravelMode: (mode: TravelModeKey) => void;
  onStartRouteToMember: (member: CircleMember) => void;
  onClearRoute: () => void;
  mapPickMode: 'none' | 'zone' | 'manual_position';
  draftZoneCenter: LatLngPoint | null;
  draftZoneRadius: number;
  onMapPick: (point: LatLngPoint) => void;
  onOpenSos: () => void;
  onRequestGps: () => void;
}

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

function RouteOverlay({
  origin,
  target,
  onSummary,
}: {
  origin: LatLngPoint | null;
  target: RouteTarget | null;
  onSummary: (summary: RouteSummary | null, error: string | null, loading: boolean) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  const onSummaryRef = useRef(onSummary);

  useEffect(() => {
    onSummaryRef.current = onSummary;
  });

  const originLat = origin?.lat ?? null;
  const originLng = origin?.lng ?? null;
  const destLat = target?.destination.lat ?? null;
  const destLng = target?.destination.lng ?? null;
  const travelMode = target?.travelMode ?? 'DRIVING';

  useEffect(() => {
    if (originLat == null || originLng == null || destLat == null || destLng == null) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onSummaryRef.current(null, null, false);
      return;
    }

    if (!routesLib || !map) return;

    const requestKey = `${originLat.toFixed(5)},${originLng.toFixed(5)}->${destLat.toFixed(5)},${destLng.toFixed(5)}:${travelMode}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    let activePromise: ComputeRoutesPromise;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onSummaryRef.current(null, null, true);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        if (!routes || routes.length === 0) {
          onSummaryRef.current(null, 'Aucun itinéraire trouvé pour ce mode.', false);
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#0B6E75',
            strokeWeight: 6,
            strokeOpacity: 0.92,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 64);
        }

        onSummaryRef.current(
          {
            distanceMeters: primaryRoute.distanceMeters ?? 0,
            durationMillis: primaryRoute.durationMillis ?? 0,
          },
          null,
          false
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onSummaryRef.current(
          null,
          'Impossible de calculer cet itinéraire pour le moment.',
          false
        );
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originLat, originLng, destLat, destLng, travelMode]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

function SafeZoneCircles({
  zones,
  draftCenter,
  draftRadius,
}: {
  zones: SafeZone[];
  draftCenter: LatLngPoint | null;
  draftRadius: number;
}) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const circlesRef = useRef<google.maps.Circle[]>([]);
  const draftCircleRef = useRef<google.maps.Circle | null>(null);

  useEffect(() => {
    if (!map || !mapsLib) return;

    circlesRef.current.forEach((c) => c.setMap(null));
    circlesRef.current = zones.map((zone) => {
      const color = ZONE_CATEGORY_COLORS[zone.category] || '#0B6E75';
      const hasAlerts = zone.notifyOnEnter || zone.notifyOnExit;
      return new mapsLib.Circle({
        map,
        center: { lat: zone.lat, lng: zone.lng },
        radius: zone.radiusMeters,
        strokeColor: color,
        strokeOpacity: hasAlerts ? 0.85 : 0.45,
        strokeWeight: hasAlerts ? 2 : 1.5,
        fillColor: color,
        fillOpacity: hasAlerts ? 0.14 : 0.08,
        clickable: false,
      });
    });

    return () => {
      circlesRef.current.forEach((c) => c.setMap(null));
      circlesRef.current = [];
    };
  }, [map, mapsLib, zones]);

  const draftLat = draftCenter?.lat ?? null;
  const draftLng = draftCenter?.lng ?? null;

  useEffect(() => {
    if (!map || !mapsLib) return;
    if (draftLat == null || draftLng == null) {
      if (draftCircleRef.current) {
        draftCircleRef.current.setMap(null);
        draftCircleRef.current = null;
      }
      return;
    }

    if (!draftCircleRef.current) {
      draftCircleRef.current = new mapsLib.Circle({
        map,
        center: { lat: draftLat, lng: draftLng },
        radius: draftRadius,
        strokeColor: '#0B6E75',
        strokeOpacity: 0.95,
        strokeWeight: 2,
        fillColor: '#0B6E75',
        fillOpacity: 0.2,
        clickable: false,
      });
    } else {
      draftCircleRef.current.setMap(map);
      draftCircleRef.current.setCenter({ lat: draftLat, lng: draftLng });
      draftCircleRef.current.setRadius(draftRadius);
    }

    return () => {
      if (draftCircleRef.current) {
        draftCircleRef.current.setMap(null);
      }
    };
  }, [map, mapsLib, draftLat, draftLng, draftRadius]);

  return null;
}

function MapCameraController({
  focusPoint,
  members,
  zones,
  fitNonce,
}: {
  focusPoint: { lat: number; lng: number; zoom?: number; nonce: number } | null;
  members: CircleMember[];
  zones: SafeZone[];
  fitNonce: number;
}) {
  const map = useMap();
  const coreLib = useMapsLibrary('core');
  const didInitialFitRef = useRef(false);

  useEffect(() => {
    if (!map || !focusPoint) return;
    map.panTo({ lat: focusPoint.lat, lng: focusPoint.lng });
    if (focusPoint.zoom) {
      map.setZoom(focusPoint.zoom);
    }
  }, [map, focusPoint]);

  useEffect(() => {
    if (!map || !coreLib) return;
    const shouldFit = fitNonce > 0 || !didInitialFitRef.current;
    if (!shouldFit) return;

    const points: LatLngPoint[] = [];
    members.forEach((m) => {
      if (m.sharingEnabled && typeof m.lat === 'number' && typeof m.lng === 'number') {
        points.push({ lat: m.lat, lng: m.lng });
      }
    });
    zones.forEach((z) => points.push({ lat: z.lat, lng: z.lng }));

    if (points.length === 0) return;

    didInitialFitRef.current = true;
    if (points.length === 1) {
      map.panTo(points[0]);
      map.setZoom(14);
      return;
    }

    const bounds = new coreLib.LatLngBounds();
    points.forEach((pt) => bounds.extend(pt));
    map.fitBounds(bounds, 72);
  }, [map, coreLib, fitNonce, members, zones]);

  return null;
}

export function FamilyMap({
  members,
  currentUid,
  myLocation,
  zones,
  activeSosEvents,
  selectedMemberUid,
  onSelectMember,
  focusPoint,
  routeTarget,
  onChangeTravelMode,
  onStartRouteToMember,
  onClearRoute,
  mapPickMode,
  draftZoneCenter,
  draftZoneRadius,
  onMapPick,
  onOpenSos,
  onRequestGps,
}: FamilyMapProps) {
  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'satellite' | 'terrain'>('roadmap');
  const [showLayerMenu, setShowLayerMenu] = useState(false);
  const [fitNonce, setFitNonce] = useState(0);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);

  const sosUidSet = new Set(activeSosEvents.map((e) => e.actorUid));
  const selectedMember = members.find((m) => m.uid === selectedMemberUid) ?? null;

  const initialCenter = myLocation ??
    (members.find((m) => typeof m.lat === 'number' && typeof m.lng === 'number')
      ? {
          lat: members.find((m) => typeof m.lat === 'number' && typeof m.lng === 'number')!.lat!,
          lng: members.find((m) => typeof m.lat === 'number' && typeof m.lng === 'number')!.lng!,
        }
      : DEFAULT_MAP_CENTER);

  const travelModes: Array<{ key: TravelModeKey; label: string; icon: React.ReactNode }> = [
    { key: 'DRIVING', label: 'Voiture', icon: <Car className="w-3.5 h-3.5" /> },
    { key: 'WALKING', label: 'À pied', icon: <Footprints className="w-3.5 h-3.5" /> },
    { key: 'BICYCLING', label: 'Vélo', icon: <Bike className="w-3.5 h-3.5" /> },
    { key: 'TRANSIT', label: 'Transports', icon: <TrainFront className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="relative w-full h-full bg-slate-200 overflow-hidden">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        defaultCenter={initialCenter}
        defaultZoom={12}
        mapTypeId={mapTypeId}
        gestureHandling="greedy"
        disableDefaultUI
        zoomControl
        onClick={(ev) => {
          if (mapPickMode !== 'none' && ev.detail.latLng) {
            onMapPick({ lat: ev.detail.latLng.lat, lng: ev.detail.latLng.lng });
          } else {
            onSelectMember(null);
          }
        }}
        className="w-full h-full"
        style={{ width: '100%', height: '100%' }}
      >
        <MapCameraController
          focusPoint={focusPoint}
          members={members}
          zones={zones}
          fitNonce={fitNonce}
        />

        <SafeZoneCircles
          zones={zones}
          draftCenter={draftZoneCenter}
          draftRadius={draftZoneRadius}
        />

        <RouteOverlay
          origin={myLocation}
          target={routeTarget}
          onSummary={(summary, err, loading) => {
            setRouteSummary(summary);
            setRouteError(err);
            setRouteLoading(loading);
          }}
        />

        {/* Draft zone center pin */}
        {draftZoneCenter && (
          <AdvancedMarker position={draftZoneCenter} zIndex={15}>
            <div className="w-5 h-5 rounded-full bg-[#0B6E75] border-2 border-white shadow-md" />
          </AdvancedMarker>
        )}

        {/* Safe Zone label markers */}
        {zones.map((zone) => {
          const color = ZONE_CATEGORY_COLORS[zone.category] || '#0B6E75';
          const hasAlert = zone.notifyOnEnter || zone.notifyOnExit;
          return (
            <AdvancedMarker
              key={zone.id}
              position={{ lat: zone.lat, lng: zone.lng }}
              zIndex={10}
            >
              <div
                className="px-2 py-1 rounded-md bg-white/95 border shadow-sm text-[11px] font-semibold text-slate-800 whitespace-nowrap"
                style={{ borderColor: color }}
                title={`${ZONE_CATEGORY_LABELS[zone.category]} · Rayon ${zone.radiusMeters} m${
                  hasAlert ? ' · Alertes actives' : ''
                }`}
              >
                <span className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle" style={{ backgroundColor: color }} />
                {zone.name}
              </div>
            </AdvancedMarker>
          );
        })}

        {/* Family Member markers */}
        {members.map((member) => {
          if (typeof member.lat !== 'number' || typeof member.lng !== 'number') return null;
          if (!member.sharingEnabled && member.uid !== currentUid) return null;

          const isMe = member.uid === currentUid;
          const isSos = sosUidSet.has(member.uid);
          const isSelected = member.uid === selectedMemberUid;
          const ringColor = isSos ? '#DC2626' : member.color || '#0B6E75';

          return (
            <AdvancedMarker
              key={member.uid}
              position={{ lat: member.lat, lng: member.lng }}
              zIndex={isSos ? 100 : isSelected ? 60 : isMe ? 50 : 40}
              onClick={() => onSelectMember(member.uid)}
            >
              <button
                type="button"
                aria-label={`${member.displayName}${isSos ? ' — Alerte SOS active' : ''}`}
                className="group relative flex flex-col items-center cursor-pointer focus:outline-none"
              >
                {isSos && (
                  <span className="mb-1 px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold shadow">
                    SOS
                  </span>
                )}
                <div
                  className={`w-11 h-11 rounded-full bg-white p-0.5 shadow-lg transition-transform duration-150 ${
                    isSelected ? 'scale-110' : 'group-hover:scale-105'
                  }`}
                  style={{ border: `3px solid ${ringColor}` }}
                >
                  {member.photoURL ? (
                    <img
                      src={member.photoURL}
                      alt={member.displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full rounded-full object-cover"
                    />
                  ) : (
                    <div
                      className="w-full h-full rounded-full flex items-center justify-center text-white text-xs font-bold"
                      style={{ backgroundColor: ringColor }}
                    >
                      {getInitials(member.displayName)}
                    </div>
                  )}
                </div>
                <span className="mt-1 px-2 py-0.5 rounded bg-white/95 border border-slate-200 shadow-sm text-[11px] font-semibold text-slate-900 whitespace-nowrap max-w-[120px] truncate">
                  {isMe ? 'Moi' : member.displayName.split(' ')[0]}
                </span>
              </button>
            </AdvancedMarker>
          );
        })}

        {/* Member InfoWindow */}
        {selectedMember &&
          typeof selectedMember.lat === 'number' &&
          typeof selectedMember.lng === 'number' && (
            <InfoWindow
              position={{ lat: selectedMember.lat, lng: selectedMember.lng }}
              pixelOffset={[0, -54]}
              onCloseClick={() => onSelectMember(null)}
            >
              <div className="min-w-[220px] max-w-[260px] p-1 font-sans text-slate-900">
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <div>
                    <p className="font-display text-sm font-bold leading-tight">
                      {selectedMember.displayName}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {formatRelativeTime(selectedMember.lastLocationAt)}
                      {selectedMember.sharingEnabled ? '' : ' · Partage en pause'}
                    </p>
                  </div>
                </div>

                {(() => {
                  const insideZones = getZonesContainingPoint(
                    { lat: selectedMember.lat!, lng: selectedMember.lng! },
                    zones
                  );
                  if (insideZones.length > 0) {
                    return (
                      <p className="text-xs font-medium text-[#0B6E75] mb-1.5">
                        Dans la zone : {insideZones.map((z) => z.name).join(', ')}
                      </p>
                    );
                  }
                  return null;
                })()}

                {selectedMember.statusMessage && (
                  <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mb-2">
                    « {selectedMember.statusMessage} »
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-600 tabular-nums mb-2.5">
                  {myLocation && selectedMember.uid !== currentUid && (
                    <span>
                      À{' '}
                      {formatDistance(
                        metersBetween(myLocation, {
                          lat: selectedMember.lat!,
                          lng: selectedMember.lng!,
                        })
                      )}
                    </span>
                  )}
                  {typeof selectedMember.batteryLevel === 'number' && (
                    <span className="inline-flex items-center gap-1">
                      <BatteryCharging className="w-3 h-3" />
                      {selectedMember.batteryLevel}%
                    </span>
                  )}
                  <span className="font-mono text-[10px] text-slate-400">
                    {formatCoords(selectedMember.lat!, selectedMember.lng!)}
                  </span>
                </div>

                {selectedMember.uid !== currentUid && (
                  <button
                    type="button"
                    onClick={() => onStartRouteToMember(selectedMember)}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#0B6E75] text-white text-xs font-semibold hover:bg-[#09585E] transition-colors cursor-pointer"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    Itinéraire vers {selectedMember.displayName.split(' ')[0]}
                  </button>
                )}
              </div>
            </InfoWindow>
          )}
      </GoogleMap>

      {/* Pick-on-map helper banner */}
      {mapPickMode !== 'none' && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-medium whitespace-nowrap">
          {mapPickMode === 'zone'
            ? 'Cliquez sur la carte pour placer le centre de la zone sûre'
            : 'Cliquez sur la carte pour définir votre position manuelle'}
        </div>
      )}

      {/* Active Route Floating Summary Bar */}
      {routeTarget && (
        <div className="absolute bottom-24 lg:bottom-5 left-4 right-4 lg:right-auto lg:w-[390px] z-20 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl shadow-lg p-4">
          <div className="flex items-start justify-between gap-3 mb-2.5">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#0B6E75]">Itinéraire en cours</p>
              <p className="font-display text-sm font-bold text-slate-900 truncate">
                Vers {routeTarget.label}
              </p>
            </div>
            <button
              type="button"
              onClick={onClearRoute}
              aria-label="Fermer l’itinéraire"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Mode selector */}
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl mb-3">
            {travelModes.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => onChangeTravelMode(m.key)}
                className={`flex items-center justify-center gap-1 py-1.5 px-1.5 text-[11px] font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  routeTarget.travelMode === m.key
                    ? 'bg-white text-[#0B6E75] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.icon}
                <span className="hidden sm:inline">{m.label}</span>
              </button>
            ))}
          </div>

          {!myLocation ? (
            <p className="text-xs text-amber-800">
              Activez votre position GPS ou choisissez une position manuelle pour tracer l’itinéraire.
            </p>
          ) : routeLoading ? (
            <p className="text-xs text-slate-500">Calcul de l’itinéraire…</p>
          ) : routeError ? (
            <p className="text-xs text-red-700">{routeError}</p>
          ) : routeSummary ? (
            <div className="flex items-center gap-4 text-sm tabular-nums">
              <span className="font-display font-bold text-slate-900">
                {formatDuration(routeSummary.durationMillis)}
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="text-slate-600 font-medium">
                {formatDistance(routeSummary.distanceMeters)}
              </span>
            </div>
          ) : null}
        </div>
      )}

      {/* Map utility controls (top-right) */}
      <div className="absolute top-4 right-4 z-20 flex flex-col gap-2">
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowLayerMenu((v) => !v)}
            title="Changer le type de carte"
            aria-label="Changer le type de carte"
            className="w-11 h-11 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center justify-center text-slate-700 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
          >
            <Layers className="w-5 h-5" />
          </button>

          {showLayerMenu && (
            <div className="absolute right-13 top-0 bg-white border border-slate-200 rounded-xl shadow-lg p-1.5 flex items-center gap-1">
              {(
                [
                  { id: 'roadmap', label: 'Plan' },
                  { id: 'satellite', label: 'Satellite' },
                  { id: 'terrain', label: 'Relief' },
                ] as const
              ).map((layer) => (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => {
                    setMapTypeId(layer.id);
                    setShowLayerMenu(false);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    mapTypeId === layer.id
                      ? 'bg-[#0B6E75] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {layer.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setFitNonce((n) => n + 1)}
          title="Recentrer sur toute la famille"
          aria-label="Recentrer sur toute la famille"
          className="w-11 h-11 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center justify-center text-slate-700 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
        >
          <Users className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onRequestGps}
          title="Actualiser ma position GPS"
          aria-label="Actualiser ma position GPS"
          className="w-11 h-11 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center justify-center text-[#0B6E75] hover:bg-slate-50 cursor-pointer"
        >
          <Crosshair className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => {
            if (myLocation) {
              setFitNonce((n) => n + 1);
            } else {
              onRequestGps();
            }
          }}
          title="Voir les zones et repères"
          aria-label="Voir les zones et repères"
          className="hidden sm:flex w-11 h-11 rounded-xl bg-white border border-slate-200 shadow-sm items-center justify-center text-slate-700 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
        >
          <Compass className="w-5 h-5" />
        </button>
      </div>

      {/* Dedicated Emergency Family SOS Trigger (bottom-right) */}
      <button
        type="button"
        onClick={onOpenSos}
        aria-label="Déclencher une alerte SOS d'urgence pour la famille"
        className="absolute bottom-24 lg:bottom-6 right-4 z-20 inline-flex items-center gap-2 px-4 h-12 rounded-full bg-red-600 text-white text-sm font-bold shadow-lg shadow-red-600/30 hover:bg-red-700 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
      >
        <ShieldAlert className="w-5 h-5" />
        <span>SOS</span>
      </button>
    </div>
  );
}
