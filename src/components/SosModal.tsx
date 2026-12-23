import { useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { AlertTriangle, Loader2, MapPin, Phone, ShieldAlert, Users, X } from 'lucide-react';
import { formatCoords, getZonesContainingPoint } from '../lib/geo';
import {
  DEFAULT_EMERGENCY_NUMBERS,
  type CircleContact,
  type CircleMember,
  type LatLngPoint,
  type SafeZone,
} from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (message: string, placeName?: string) => Promise<void>;
  currentLocation: LatLngPoint | null;
  circleName: string;
  zones: SafeZone[];
  members: CircleMember[];
  currentUid: string;
  emergencyNumbers: CircleContact[];
  extraContacts: CircleContact[];
}

const PRESET_MESSAGES = [
  'Besoin d’aide immédiatement, appelez-moi.',
  'Problème de véhicule / panne sur la route.',
  'Malaise ou souci de santé, j’ai besoin d’un proche.',
  'Je suis perdu(e) et je souhaite être rejoint(e).',
];

function toTelHref(phone: string): string {
  return `tel:${phone.replace(/[^+0-9]/g, '')}`;
}

export function SosModal({
  isOpen,
  onClose,
  onConfirm,
  currentLocation,
  circleName,
  zones,
  members,
  currentUid,
  emergencyNumbers,
  extraContacts,
}: Props) {
  const placesLib = useMapsLibrary('places');

  const [message, setMessage] = useState(PRESET_MESSAGES[0]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [resolvedPlaceName, setResolvedPlaceName] = useState<string | null>(null);
  const [resolvedPlaceAddress, setResolvedPlaceAddress] = useState<string | null>(null);
  const [resolvingPlace, setResolvingPlace] = useState(false);

  const lastFetchedKeyRef = useRef<string | null>(null);
  const zonesRef = useRef<SafeZone[]>(zones);
  zonesRef.current = zones;

  const lat = currentLocation?.lat ?? null;
  const lng = currentLocation?.lng ?? null;

  useEffect(() => {
    if (!isOpen || lat === null || lng === null) {
      setResolvingPlace(false);
      if (lat === null || lng === null) {
        setResolvedPlaceName(null);
        setResolvedPlaceAddress(null);
        lastFetchedKeyRef.current = null;
      }
      return;
    }

    // 1. Prefer matching family safe zone (instant, no API quota usage)
    const matchingZones = getZonesContainingPoint({ lat, lng }, zonesRef.current);
    if (matchingZones.length > 0) {
      const zone = matchingZones[0];
      setResolvedPlaceName(zone.name);
      setResolvedPlaceAddress(zone.address ?? null);
      setResolvingPlace(false);
      lastFetchedKeyRef.current = `zone:${zone.id}:${lat.toFixed(4)},${lng.toFixed(4)}`;
      return;
    }

    // 2. Otherwise resolve nearest place via modern Places API (New)
    if (!placesLib) return;

    const requestKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
    if (lastFetchedKeyRef.current === requestKey) return;
    lastFetchedKeyRef.current = requestKey;

    let cancelled = false;
    setResolvingPlace(true);

    placesLib.Place.searchNearby({
      fields: ['displayName', 'formattedAddress'],
      locationRestriction: {
        center: { lat, lng },
        radius: 150,
      },
      maxResultCount: 1,
      rankPreference: placesLib.SearchNearbyRankPreference.DISTANCE,
      language: 'fr',
      region: 'FR',
    })
      .then((res) => {
        if (cancelled) return;
        const first = res.places?.[0];
        if (first) {
          const name = first.displayName?.trim() || first.formattedAddress?.trim() || null;
          const address =
            first.displayName?.trim() && first.formattedAddress?.trim()
              ? first.formattedAddress.trim()
              : null;
          setResolvedPlaceName(name);
          setResolvedPlaceAddress(address);
        } else {
          setResolvedPlaceName(null);
          setResolvedPlaceAddress(null);
        }
        setResolvingPlace(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('429') ||
          msg.includes('OVER_QUERY_LIMIT')
        ) {
          window.dispatchEvent(new Event('gmp-quota-exceeded'));
        }
        setResolvedPlaceName(null);
        setResolvedPlaceAddress(null);
        setResolvingPlace(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, lat, lng, placesLib]);

  if (!isOpen) return null;

  const officialNumbers =
    emergencyNumbers.length > 0 ? emergencyNumbers : DEFAULT_EMERGENCY_NUMBERS;
  const membersWithPhone = members.filter(
    (m) => typeof m.phoneNumber === 'string' && m.phoneNumber.trim().length > 0
  );

  const handleSend = async () => {
    setSending(true);
    setError(null);
    try {
      await onConfirm(message.trim() || PRESET_MESSAGES[0], resolvedPlaceName ?? undefined);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’envoyer l’alerte SOS.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sos-modal-title"
    >
      <div className="w-full sm:max-w-lg max-h-[90vh] flex flex-col bg-white rounded-t-3xl sm:rounded-2xl border border-red-200 overflow-hidden shadow-2xl">
        <div className="shrink-0 bg-red-600 text-white px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 id="sos-modal-title" className="font-display text-base font-bold leading-tight">
                Alerte SOS — Cercle {circleName}
              </h2>
              <p className="text-xs text-red-100">
                Notification immédiate aux membres de votre famille
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">
          {/* Official emergency numbers (customizable by circle admin) */}
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-950 leading-relaxed">
            <p className="font-semibold flex items-center gap-1.5 mb-1">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              Important : cette alerte prévient uniquement votre cercle familial.
            </p>
            <p className="text-amber-900 mb-2">
              En cas d’urgence vitale ou de danger immédiat, contactez directement les secours
              officiels :
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono font-semibold text-amber-950">
              {officialNumbers.map((item) => (
                <a
                  key={item.id}
                  href={toTelHref(item.phone)}
                  className="inline-flex items-center gap-1 underline hover:text-red-700 min-h-[28px]"
                >
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <span className="tabular-nums">{item.phone}</span>
                  <span className="font-sans font-normal">({item.label})</span>
                </a>
              ))}
            </div>
          </div>

          {/* Family & extra emergency contacts */}
          {(membersWithPhone.length > 0 || extraContacts.length > 0) && (
            <div className="space-y-3">
              {membersWithPhone.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-slate-600 mb-1.5 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-slate-400" />
                    Membres du cercle
                  </p>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/60 overflow-hidden">
                    {membersWithPhone.map((member) => (
                      <a
                        key={member.uid}
                        href={toTelHref(member.phoneNumber!)}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-100 transition-colors min-h-[42px]"
                      >
                        <span className="text-xs font-medium text-slate-900 truncate">
                          {member.displayName}
                          {member.uid === currentUid ? ' (vous)' : ''}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums font-semibold text-[#0B6E75] shrink-0">
                          <Phone className="w-3.5 h-3.5" />
                          {member.phoneNumber}
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {extraContacts.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-slate-600 mb-1.5 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    Autres numéros utiles
                  </p>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/60 overflow-hidden">
                    {extraContacts.map((contact) => (
                      <a
                        key={contact.id}
                        href={toTelHref(contact.phone)}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-100 transition-colors min-h-[42px]"
                      >
                        <span className="text-xs font-medium text-slate-900 truncate">
                          {contact.label}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums font-semibold text-[#0B6E75] shrink-0">
                          <Phone className="w-3.5 h-3.5" />
                          {contact.phone}
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Preset reasons */}
          <div>
            <p className="text-xs font-medium text-slate-600 mb-2">Motif rapide</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {PRESET_MESSAGES.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setMessage(preset)}
                  className={`text-left px-3 py-2 rounded-xl border text-xs transition-colors cursor-pointer min-h-[40px] ${
                    message === preset
                      ? 'border-red-500 bg-red-50 text-red-900 font-medium'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Custom message */}
          <div>
            <label htmlFor="sos-message" className="block text-xs font-medium text-slate-600 mb-1.5">
              Message joint à l’alerte
            </label>
            <textarea
              id="sos-message"
              rows={2}
              maxLength={240}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500 resize-none"
            />
          </div>

          {/* Location with resolved place name */}
          <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-xs text-slate-600">
            <MapPin className="w-4 h-4 text-[#0B6E75] shrink-0 mt-0.5" />
            {currentLocation ? (
              <div className="min-w-0">
                <p className="font-medium text-slate-900">
                  Position jointe
                  {resolvingPlace && (
                    <span className="inline-flex items-center gap-1 ml-2 text-slate-500 font-normal">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Recherche du lieu…
                    </span>
                  )}
                </p>
                {resolvedPlaceName && (
                  <p className="text-sm font-semibold text-slate-900 mt-0.5 break-words">
                    {resolvedPlaceName}
                  </p>
                )}
                {resolvedPlaceAddress && (
                  <p className="text-[11px] text-slate-500 mt-0.5 break-words">
                    {resolvedPlaceAddress}
                  </p>
                )}
                <p className="font-mono tabular-nums text-[11px] text-slate-500 mt-1">
                  {formatCoords(currentLocation.lat, currentLocation.lng)}
                </p>
              </div>
            ) : (
              <span>Position GPS indisponible — l’alerte sera envoyée sans coordonnées exactes.</span>
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2"
            >
              {error}
            </p>
          )}
        </div>

        <div className="shrink-0 px-6 py-4 border-t border-slate-100 bg-white flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={sending}
            className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            <ShieldAlert className="w-4 h-4" />
            {sending ? 'Envoi…' : 'Envoyer l’alerte SOS'}
          </button>
        </div>
      </div>
    </div>
  );
}
