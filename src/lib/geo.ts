import { MEMBER_COLORS, type LatLngPoint, type SafeZone } from '../types';
import type { Timestamp } from 'firebase/firestore';

export function metersBetween(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters)) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(meters < 10000 ? 1 : 0).replace('.', ',')} km`;
}

export function formatDuration(millis: number): string {
  const totalMinutes = Math.max(1, Math.round(millis / 60000));
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours} h ${mins} min` : `${hours} h`;
}

export function formatCoords(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

export function formatRelativeTime(ts?: Timestamp | Date | null): string {
  if (!ts) return 'Aucune position';
  const date = ts instanceof Date ? ts : ts.toDate();
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 30) return "À l'instant";
  if (diffSec < 60) return `Il y a ${diffSec} s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `Il y a ${diffHour} h`;
  const diffDay = Math.floor(diffHour / 24);
  return diffDay === 1 ? 'Hier' : `Il y a ${diffDay} j`;
}

export function formatClockTime(ts?: Timestamp | Date | null): string {
  if (!ts) return '';
  const date = ts instanceof Date ? ts : ts.toDate();
  return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'MF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function generateInviteCode(length = 8): string {
  // Unambiguous uppercase alphanumeric characters (matches ^[A-Z0-9]+$)
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  const array = new Uint8Array(length);
  crypto.getRandomValues(array);
  for (let i = 0; i < length; i++) {
    result += chars[array[i] % chars.length];
  }
  return result;
}

export function generateSafeId(prefix: string): string {
  const raw =
    typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${raw}`;
}

export function pickMemberColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return MEMBER_COLORS[hash % MEMBER_COLORS.length];
}

export function getZonesContainingPoint(
  point: LatLngPoint,
  zones: SafeZone[]
): SafeZone[] {
  return zones.filter(
    (zone) => metersBetween(point, { lat: zone.lat, lng: zone.lng }) <= zone.radiusMeters
  );
}

export function formatErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message) as { error?: string };
      if (parsed.error) {
        if (parsed.error.includes('permission-denied') || parsed.error.includes('insufficient permissions')) {
          return 'Accès refusé par les règles de sécurité. Vérifiez votre appartenance au cercle.';
        }
        return parsed.error;
      }
    } catch {
      // Not a JSON error message
    }
    if (err.message.includes('permission-denied') || err.message.includes('insufficient permissions')) {
      return 'Accès refusé. Veuillez réessayer après reconnexion.';
    }
    return err.message;
  }
  return 'Une erreur inattendue est survenue.';
}
