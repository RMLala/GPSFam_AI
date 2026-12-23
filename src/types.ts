import type { Timestamp } from 'firebase/firestore';

export type MemberRole = 'owner' | 'co_admin' | 'member';
export type ZoneCategory = 'home' | 'school' | 'work' | 'sport' | 'other';
export type FamilyEventType = 'checkin' | 'sos' | 'status' | 'zone_enter' | 'zone_exit';
export type ActiveTab = 'members' | 'zones' | 'chat' | 'alerts' | 'circle';
export type TravelModeKey = 'DRIVING' | 'WALKING' | 'BICYCLING' | 'TRANSIT';
export type ChatMessageKind = 'text' | 'where_are_you' | 'location_ping';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  activeCircleId?: string;
  notificationsEnabled?: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface UserMembership {
  circleId: string;
  circleName: string;
  role: MemberRole;
  joinedAt: Timestamp;
}

export interface Circle {
  id: string;
  name: string;
  inviteCode: string;
  ownerId: string;
  lockLocationSharing?: boolean;
  preventMemberLeave?: boolean;
  requireAdminForSignOut?: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CircleContact {
  id: string;
  label: string;
  phone: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CircleInvite {
  inviteCode: string;
  circleId: string;
  circleName: string;
  ownerId: string;
  createdAt: Timestamp;
}

export interface CircleMember {
  uid: string;
  displayName: string;
  photoURL?: string;
  phoneNumber?: string;
  role: MemberRole;
  color: string;
  joinCode: string;
  sharingEnabled: boolean;
  lat?: number;
  lng?: number;
  accuracy?: number;
  heading?: number;
  batteryLevel?: number;
  statusMessage?: string;
  ringRequestedAt?: Timestamp;
  ringRequestedBy?: string;
  appLocked?: boolean;
  appLockMessage?: string;
  pingRequestedAt?: Timestamp;
  lastLocationAt?: Timestamp;
  joinedAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SafeZone {
  id: string;
  name: string;
  category: ZoneCategory;
  address?: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  notifyOnEnter: boolean;
  notifyOnExit: boolean;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface FamilyEvent {
  id: string;
  type: FamilyEventType;
  actorUid: string;
  actorName: string;
  message: string;
  placeId?: string;
  placeName?: string;
  lat?: number;
  lng?: number;
  resolved: boolean;
  resolvedBy?: string;
  resolvedAt?: Timestamp;
  createdAt: Timestamp;
}

export type AdminRequestType = 'sign_out' | 'clear_location';
export type AdminRequestStatus = 'pending' | 'approved' | 'rejected';

export interface AdminRequest {
  id: string;
  type: AdminRequestType;
  requesterUid: string;
  requesterName: string;
  status: AdminRequestStatus;
  decidedBy?: string;
  createdAt: Timestamp;
  decidedAt?: Timestamp;
}

export interface ChatMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderColor: string;
  kind: ChatMessageKind;
  text: string;
  targetUid?: string;
  targetName?: string;
  lat?: number;
  lng?: number;
  placeName?: string;
  createdAt: Timestamp;
}

export interface RouteTarget {
  id: string;
  label: string;
  destination: LatLngPoint;
  travelMode: TravelModeKey;
}

export interface RouteSummary {
  distanceMeters: number;
  durationMillis: number;
}

export interface AppToast {
  id: string;
  title: string;
  body: string;
  tone: 'info' | 'zone_enter' | 'zone_exit' | 'sos' | 'error';
}

// Validation limits synced verbatim with firebase-blueprint.json
export const BLUEPRINT_LIMITS = {
  idMax: 128,
  displayNameMax: 80,
  photoUrlMax: 500,
  phoneMax: 30,
  contactLabelMin: 2,
  contactLabelMax: 60,
  circleNameMin: 2,
  circleNameMax: 60,
  inviteCodeMin: 6,
  inviteCodeMax: 12,
  statusMessageMax: 140,
  zoneNameMin: 2,
  zoneNameMax: 60,
  addressMax: 200,
  radiusMin: 50,
  radiusMax: 5000,
  eventMessageMax: 240,
  placeNameMax: 60,
  chatTextMax: 500,
} as const;

export const DEFAULT_EMERGENCY_NUMBERS: Array<{ id: string; label: string; phone: string }> = [
  { id: 'default_112', label: 'Urgences', phone: '112' },
  { id: 'default_15', label: 'SAMU', phone: '15' },
  { id: 'default_17', label: 'Police', phone: '17' },
  { id: 'default_18', label: 'Pompiers', phone: '18' },
];

export const ZONE_CATEGORY_LABELS: Record<ZoneCategory, string> = {
  home: 'Maison',
  school: 'École',
  work: 'Travail',
  sport: 'Sport',
  other: 'Autre lieu',
};

export const ZONE_CATEGORY_COLORS: Record<ZoneCategory, string> = {
  home: '#0B6E75',
  school: '#2563EB',
  work: '#475569',
  sport: '#15803D',
  other: '#7C3AED',
};

export const MEMBER_COLORS = [
  '#0B6E75',
  '#2563EB',
  '#15803D',
  '#B45309',
  '#9333EA',
  '#BE123C',
  '#0F766E',
  '#4338CA',
] as const;

export const DEFAULT_MAP_CENTER: LatLngPoint = {
  lat: 48.8566,
  lng: 2.3522,
};
