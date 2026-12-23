import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
  onSnapshot,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { generateInviteCode, generateSafeId, pickMemberColor } from './geo';
import {
  BLUEPRINT_LIMITS,
  type AdminRequest,
  type AdminRequestType,
  type ChatMessage,
  type ChatMessageKind,
  type Circle,
  type CircleContact,
  type CircleInvite,
  type CircleMember,
  type FamilyEvent,
  type FamilyEventType,
  type SafeZone,
  type UserMembership,
  type UserProfile,
  type ZoneCategory,
} from '../types';
import type { User } from 'firebase/auth';

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function sanitizeDisplayName(name?: string | null): string {
  const cleaned = clampString(name || 'Membre', BLUEPRINT_LIMITS.displayNameMax);
  return cleaned.length > 0 ? cleaned : 'Membre';
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const userPath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/info`;
  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'info');

  try {
    const snap = await getDoc(userRef);
    const displayName = sanitizeDisplayName(user.displayName);
    const safePhoto =
      user.photoURL && user.photoURL.length <= BLUEPRINT_LIMITS.photoUrlMax
        ? user.photoURL
        : undefined;

    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        displayName,
        notificationsEnabled: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safePhoto) payload.photoURL = safePhoto;
      await setDoc(userRef, payload);
    } else if (user.displayName && snap.data()?.displayName === 'Membre' && displayName !== 'Membre') {
      await updateDoc(userRef, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }

    if (user.email) {
      await setDoc(privateRef, {
        email: clampString(user.email, 254),
        updatedAt: serverTimestamp(),
      });
    }

    const refreshed = await getDoc(userRef);
    return refreshed.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, snapExistsErrorPath(userPath, privatePath));
  }
}

function snapExistsErrorPath(primary: string, _secondary: string): string {
  return primary;
}

export async function updateUserActiveCircle(uid: string, circleId: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeCircleId: clampString(circleId, BLUEPRINT_LIMITS.idMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserNotificationsPref(uid: string, enabled: boolean): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      notificationsEnabled: enabled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createCircle(user: User, rawName: string): Promise<string> {
  const name = clampString(rawName, BLUEPRINT_LIMITS.circleNameMax);
  if (name.length < BLUEPRINT_LIMITS.circleNameMin) {
    throw new Error('Le nom du cercle doit contenir au moins 2 caractères.');
  }

  const circleId = generateSafeId('cir');
  const inviteCode = generateInviteCode(8);
  const displayName = sanitizeDisplayName(user.displayName);
  const color = pickMemberColor(user.uid);
  const safePhoto =
    user.photoURL && user.photoURL.length <= BLUEPRINT_LIMITS.photoUrlMax
      ? user.photoURL
      : undefined;

  const batch = writeBatch(db);

  batch.set(doc(db, 'circles', circleId), {
    id: circleId,
    name,
    inviteCode,
    ownerId: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const safePhone = user.phoneNumber ? sanitizePhone(user.phoneNumber) : '';
  const memberPayload: Record<string, unknown> = {
    uid: user.uid,
    displayName,
    role: 'owner',
    color,
    joinCode: inviteCode,
    sharingEnabled: false,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (safePhoto) memberPayload.photoURL = safePhoto;
  if (safePhone) memberPayload.phoneNumber = safePhone;

  batch.set(doc(db, 'circles', circleId, 'members', user.uid), memberPayload);

  batch.set(doc(db, 'circleInvites', inviteCode), {
    inviteCode,
    circleId,
    circleName: name,
    ownerId: user.uid,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', user.uid, 'memberships', circleId), {
    circleId,
    circleName: name,
    role: 'owner',
    joinedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', user.uid), {
    activeCircleId: circleId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return circleId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `circles/${circleId}`);
  }
}

export async function joinCircleByCode(user: User, rawCode: string): Promise<string> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < BLUEPRINT_LIMITS.inviteCodeMin || code.length > BLUEPRINT_LIMITS.inviteCodeMax) {
    throw new Error('Veuillez saisir un code d’invitation valide (6 à 12 caractères).');
  }

  let invite: CircleInvite | null = null;
  try {
    const inviteSnap = await getDoc(doc(db, 'circleInvites', code));
    if (!inviteSnap.exists()) {
      throw new Error('Code d’invitation introuvable. Vérifiez-le auprès d’un membre de la famille.');
    }
    invite = inviteSnap.data() as CircleInvite;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Code d’invitation introuvable')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, `circleInvites/${code}`);
  }

  const circleId = invite.circleId;

  // Ensure user profile doc exists before batch.update on users/{uid}
  const userSnap = await getDoc(doc(db, 'users', user.uid));
  if (!userSnap.exists()) {
    await ensureUserProfile(user);
  }

  // Check if already a member
  try {
    const existingMember = await getDoc(doc(db, 'circles', circleId, 'members', user.uid));
    if (existingMember.exists()) {
      await updateUserActiveCircle(user.uid, circleId);
      return circleId;
    }
  } catch {
    // Non-member get returns permission denied before join — expected, proceed with batch.
  }

  const displayName = sanitizeDisplayName(user.displayName);
  const color = pickMemberColor(user.uid);
  const safePhoto =
    user.photoURL && user.photoURL.length <= BLUEPRINT_LIMITS.photoUrlMax
      ? user.photoURL
      : undefined;

  const batch = writeBatch(db);

  const safePhone = user.phoneNumber ? sanitizePhone(user.phoneNumber) : '';
  const memberPayload: Record<string, unknown> = {
    uid: user.uid,
    displayName,
    role: 'member',
    color,
    joinCode: code,
    sharingEnabled: false,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (safePhoto) memberPayload.photoURL = safePhoto;
  if (safePhone) memberPayload.phoneNumber = safePhone;

  batch.set(doc(db, 'circles', circleId, 'members', user.uid), memberPayload);

  batch.set(doc(db, 'users', user.uid, 'memberships', circleId), {
    circleId,
    circleName: clampString(invite.circleName, BLUEPRINT_LIMITS.circleNameMax),
    role: 'member',
    joinedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', user.uid), {
    activeCircleId: circleId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return circleId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `circles/${circleId}/members/${user.uid}`);
  }
}

export async function removeOrphanedMembership(uid: string, circleId: string): Promise<void> {
  const path = `users/${uid}/memberships/${circleId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'memberships', circleId));
  } catch (error) {
    console.warn('Could not clean up orphaned membership:', path, error);
  }
}

export async function leaveCircle(user: User, circleId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'circles', circleId, 'members', user.uid));
  batch.delete(doc(db, 'users', user.uid, 'memberships', circleId));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `circles/${circleId}/members/${user.uid}`);
  }
}

export async function removeMemberFromCircle(circleId: string, memberUid: string): Promise<void> {
  const path = `circles/${circleId}/members/${memberUid}`;
  try {
    await deleteDoc(doc(db, 'circles', circleId, 'members', memberUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function renameCircle(circleId: string, rawName: string, ownerUid: string): Promise<void> {
  const name = clampString(rawName, BLUEPRINT_LIMITS.circleNameMax);
  if (name.length < BLUEPRINT_LIMITS.circleNameMin) {
    throw new Error('Le nom du cercle doit contenir au moins 2 caractères.');
  }
  const batch = writeBatch(db);
  batch.update(doc(db, 'circles', circleId), {
    name,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', ownerUid, 'memberships', circleId), {
    circleName: name,
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `circles/${circleId}`);
  }
}

export async function updateMemberSharing(
  circleId: string,
  uid: string,
  sharingEnabled: boolean
): Promise<void> {
  const path = `circles/${circleId}/members/${uid}`;
  try {
    await updateDoc(doc(db, 'circles', circleId, 'members', uid), {
      sharingEnabled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateMemberLocation(
  circleId: string,
  uid: string,
  coords: {
    lat: number;
    lng: number;
    accuracy?: number | null;
    heading?: number | null;
    batteryLevel?: number | null;
  },
  ensureSharing = false
): Promise<void> {
  const path = `circles/${circleId}/members/${uid}`;
  const payload: Record<string, unknown> = {
    lat: Math.max(-90, Math.min(90, coords.lat)),
    lng: Math.max(-180, Math.min(180, coords.lng)),
    lastLocationAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (ensureSharing) {
    payload.sharingEnabled = true;
  }
  if (typeof coords.accuracy === 'number' && Number.isFinite(coords.accuracy)) {
    payload.accuracy = Math.max(0, Math.min(100000, Math.round(coords.accuracy)));
  }
  if (typeof coords.heading === 'number' && Number.isFinite(coords.heading)) {
    payload.heading = Math.max(0, Math.min(360, Math.round(coords.heading)));
  }
  if (typeof coords.batteryLevel === 'number' && Number.isFinite(coords.batteryLevel)) {
    payload.batteryLevel = Math.max(0, Math.min(100, Math.round(coords.batteryLevel)));
  }

  try {
    await updateDoc(doc(db, 'circles', circleId, 'members', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function clearMemberLocation(circleId: string, uid: string): Promise<void> {
  const path = `circles/${circleId}/members/${uid}`;
  try {
    await updateDoc(doc(db, 'circles', circleId, 'members', uid), {
      sharingEnabled: false,
      lat: deleteField(),
      lng: deleteField(),
      accuracy: deleteField(),
      heading: deleteField(),
      lastLocationAt: deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateMemberStatusMessage(
  circleId: string,
  uid: string,
  rawMessage: string
): Promise<void> {
  const path = `circles/${circleId}/members/${uid}`;
  const statusMessage = clampString(rawMessage, BLUEPRINT_LIMITS.statusMessageMax);
  try {
    await updateDoc(doc(db, 'circles', circleId, 'members', uid), {
      statusMessage,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function sanitizePhone(raw: string): string {
  return raw.replace(/[^+0-9 ()\-]/g, '').trim().slice(0, BLUEPRINT_LIMITS.phoneMax);
}

export async function updateMemberPhoneNumber(
  circleId: string,
  uid: string,
  rawPhone: string
): Promise<void> {
  const path = `circles/${circleId}/members/${uid}`;
  const phoneNumber = sanitizePhone(rawPhone);
  try {
    await updateDoc(doc(db, 'circles', circleId, 'members', uid), {
      phoneNumber,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateMemberDisplayName(
  circleId: string,
  memberUid: string,
  rawName: string,
  isSelf: boolean
): Promise<void> {
  const displayName = clampString(rawName, BLUEPRINT_LIMITS.displayNameMax);
  if (displayName.length < 2) {
    throw new Error('Le nom du membre doit contenir au moins 2 caractères.');
  }
  const path = `circles/${circleId}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, 'circles', circleId, 'members', memberUid), {
      displayName,
      updatedAt: serverTimestamp(),
    });
    if (isSelf) {
      await updateDoc(doc(db, 'users', memberUid), {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateMemberRole(
  circleId: string,
  memberUid: string,
  role: 'owner' | 'co_admin' | 'member'
): Promise<void> {
  const path = `circles/${circleId}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, 'circles', circleId, 'members', memberUid), {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function triggerMemberRing(
  circleId: string,
  memberUid: string,
  adminName?: string | null
): Promise<void> {
  const path = `circles/${circleId}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, 'circles', circleId, 'members', memberUid), {
      ringRequestedAt: serverTimestamp(),
      ringRequestedBy: sanitizeDisplayName(adminName),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function clearMemberRing(circleId: string, memberUid: string): Promise<void> {
  const path = `circles/${circleId}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, 'circles', circleId, 'members', memberUid), {
      ringRequestedAt: deleteField(),
      ringRequestedBy: deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setMemberAppLock(
  circleId: string,
  memberUid: string,
  locked: boolean,
  rawMessage?: string
): Promise<void> {
  const path = `circles/${circleId}/members/${memberUid}`;
  const payload: Record<string, unknown> = {
    appLocked: locked,
    updatedAt: serverTimestamp(),
  };
  if (locked && rawMessage && rawMessage.trim()) {
    payload.appLockMessage = clampString(rawMessage, BLUEPRINT_LIMITS.statusMessageMax);
  } else {
    payload.appLockMessage = deleteField();
  }
  try {
    await updateDoc(doc(db, 'circles', circleId, 'members', memberUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function requestMemberGpsPing(circleId: string, memberUid: string): Promise<void> {
  const path = `circles/${circleId}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, 'circles', circleId, 'members', memberUid), {
      pingRequestedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function clearMemberGpsPing(circleId: string, memberUid: string): Promise<void> {
  const path = `circles/${circleId}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, 'circles', circleId, 'members', memberUid), {
      pingRequestedAt: deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCircleAdminSettings(
  circleId: string,
  settings: {
    lockLocationSharing?: boolean;
    preventMemberLeave?: boolean;
    requireAdminForSignOut?: boolean;
  }
): Promise<void> {
  const path = `circles/${circleId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof settings.lockLocationSharing === 'boolean') {
    payload.lockLocationSharing = settings.lockLocationSharing;
  }
  if (typeof settings.preventMemberLeave === 'boolean') {
    payload.preventMemberLeave = settings.preventMemberLeave;
  }
  if (typeof settings.requireAdminForSignOut === 'boolean') {
    payload.requireAdminForSignOut = settings.requireAdminForSignOut;
  }
  try {
    await updateDoc(doc(db, 'circles', circleId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createAdminRequest(
  circleId: string,
  user: { uid: string; displayName?: string | null },
  type: AdminRequestType
): Promise<string> {
  const requestId = generateSafeId('req');
  const path = `circles/${circleId}/adminRequests/${requestId}`;
  try {
    await setDoc(doc(db, 'circles', circleId, 'adminRequests', requestId), {
      id: requestId,
      type,
      requesterUid: user.uid,
      requesterName: sanitizeDisplayName(user.displayName),
      status: 'pending',
      createdAt: serverTimestamp(),
    });
    return requestId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function decideAdminRequest(
  circleId: string,
  request: AdminRequest,
  adminUid: string,
  decision: 'approved' | 'rejected'
): Promise<void> {
  const reqRef = doc(db, 'circles', circleId, 'adminRequests', request.id);
  const path = `circles/${circleId}/adminRequests/${request.id}`;
  const batch = writeBatch(db);
  batch.update(reqRef, {
    status: decision,
    decidedBy: adminUid,
    decidedAt: serverTimestamp(),
  });
  if (decision === 'approved' && request.type === 'clear_location') {
    const memberRef = doc(db, 'circles', circleId, 'members', request.requesterUid);
    batch.update(memberRef, {
      sharingEnabled: false,
      lat: deleteField(),
      lng: deleteField(),
      accuracy: deleteField(),
      heading: deleteField(),
      lastLocationAt: deleteField(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdminRequest(circleId: string, requestId: string): Promise<void> {
  const path = `circles/${circleId}/adminRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'circles', circleId, 'adminRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCircleContact(
  circleId: string,
  uid: string,
  kind: 'emergencyNumbers' | 'contacts',
  input: { id?: string; label: string; phone: string }
): Promise<string> {
  const label = clampString(input.label, BLUEPRINT_LIMITS.contactLabelMax);
  const phone = sanitizePhone(input.phone);
  if (label.length < BLUEPRINT_LIMITS.contactLabelMin) {
    throw new Error('Le libellé doit contenir au moins 2 caractères.');
  }
  if (phone.length < 2) {
    throw new Error('Veuillez saisir un numéro de téléphone valide.');
  }

  if (input.id) {
    const path = `circles/${circleId}/${kind}/${input.id}`;
    try {
      await updateDoc(doc(db, 'circles', circleId, kind, input.id), {
        label,
        phone,
        updatedAt: serverTimestamp(),
      });
      return input.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  const contactId = generateSafeId(kind === 'emergencyNumbers' ? 'emg' : 'cnt');
  const path = `circles/${circleId}/${kind}/${contactId}`;
  try {
    await setDoc(doc(db, 'circles', circleId, kind, contactId), {
      id: contactId,
      label,
      phone,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return contactId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCircleContact(
  circleId: string,
  kind: 'emergencyNumbers' | 'contacts',
  contactId: string
): Promise<void> {
  const path = `circles/${circleId}/${kind}/${contactId}`;
  try {
    await deleteDoc(doc(db, 'circles', circleId, kind, contactId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface SafeZoneInput {
  id?: string;
  name: string;
  category: ZoneCategory;
  address?: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  notifyOnEnter: boolean;
  notifyOnExit: boolean;
}

export async function saveSafeZone(
  circleId: string,
  uid: string,
  input: SafeZoneInput
): Promise<string> {
  const name = clampString(input.name, BLUEPRINT_LIMITS.zoneNameMax);
  if (name.length < BLUEPRINT_LIMITS.zoneNameMin) {
    throw new Error('Le nom de la zone doit contenir au moins 2 caractères.');
  }
  const lat = Math.max(-90, Math.min(90, input.lat));
  const lng = Math.max(-180, Math.min(180, input.lng));
  const radiusMeters = Math.max(
    BLUEPRINT_LIMITS.radiusMin,
    Math.min(BLUEPRINT_LIMITS.radiusMax, Math.round(input.radiusMeters))
  );
  const address = input.address
    ? clampString(input.address, BLUEPRINT_LIMITS.addressMax)
    : undefined;

  if (input.id) {
    const path = `circles/${circleId}/places/${input.id}`;
    const updatePayload: Record<string, unknown> = {
      name,
      category: input.category,
      lat,
      lng,
      radiusMeters,
      notifyOnEnter: input.notifyOnEnter,
      notifyOnExit: input.notifyOnExit,
      updatedAt: serverTimestamp(),
    };
    if (address) updatePayload.address = address;
    try {
      await updateDoc(doc(db, 'circles', circleId, 'places', input.id), updatePayload);
      return input.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  const placeId = generateSafeId('zn');
  const path = `circles/${circleId}/places/${placeId}`;
  const createPayload: Record<string, unknown> = {
    id: placeId,
    name,
    category: input.category,
    lat,
    lng,
    radiusMeters,
    notifyOnEnter: input.notifyOnEnter,
    notifyOnExit: input.notifyOnExit,
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (address) createPayload.address = address;

  try {
    await setDoc(doc(db, 'circles', circleId, 'places', placeId), createPayload);
    return placeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleZoneAlert(
  circleId: string,
  placeId: string,
  field: 'notifyOnEnter' | 'notifyOnExit',
  value: boolean
): Promise<void> {
  const path = `circles/${circleId}/places/${placeId}`;
  try {
    await updateDoc(doc(db, 'circles', circleId, 'places', placeId), {
      [field]: value,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSafeZone(circleId: string, placeId: string): Promise<void> {
  const path = `circles/${circleId}/places/${placeId}`;
  try {
    await deleteDoc(doc(db, 'circles', circleId, 'places', placeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CreateEventInput {
  type: FamilyEventType;
  message: string;
  placeId?: string;
  placeName?: string;
  lat?: number;
  lng?: number;
}

export async function createFamilyEvent(
  circleId: string,
  user: { uid: string; displayName?: string | null },
  input: CreateEventInput
): Promise<string> {
  const eventId = generateSafeId('evt');
  const path = `circles/${circleId}/events/${eventId}`;

  const payload: Record<string, unknown> = {
    id: eventId,
    type: input.type,
    actorUid: user.uid,
    actorName: sanitizeDisplayName(user.displayName),
    message: clampString(input.message, BLUEPRINT_LIMITS.eventMessageMax) || 'Mise à jour familiale',
    resolved: false,
    createdAt: serverTimestamp(),
  };

  if (input.placeId) {
    payload.placeId = clampString(input.placeId, BLUEPRINT_LIMITS.idMax);
  }
  if (input.placeName) {
    payload.placeName = clampString(input.placeName, BLUEPRINT_LIMITS.placeNameMax);
  }
  if (typeof input.lat === 'number' && Number.isFinite(input.lat)) {
    payload.lat = Math.max(-90, Math.min(90, input.lat));
  }
  if (typeof input.lng === 'number' && Number.isFinite(input.lng)) {
    payload.lng = Math.max(-180, Math.min(180, input.lng));
  }

  try {
    await setDoc(doc(db, 'circles', circleId, 'events', eventId), payload);
    return eventId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function resolveFamilyEvent(
  circleId: string,
  eventId: string,
  resolverUid: string
): Promise<void> {
  const path = `circles/${circleId}/events/${eventId}`;
  try {
    await updateDoc(doc(db, 'circles', circleId, 'events', eventId), {
      resolved: true,
      resolvedBy: resolverUid,
      resolvedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFamilyEvent(circleId: string, eventId: string): Promise<void> {
  const path = `circles/${circleId}/events/${eventId}`;
  try {
    await deleteDoc(doc(db, 'circles', circleId, 'events', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Real-time Subscriptions (bounded with limit) ---

export function subscribeMemberships(
  uid: string,
  onData: (items: UserMembership[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `users/${uid}/memberships`;
  const q = query(collection(db, 'users', uid, 'memberships'), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as UserMembership));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeCircle(
  circleId: string,
  onData: (circle: Circle | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `circles/${circleId}`;
  return onSnapshot(
    doc(db, 'circles', circleId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as Circle) : null);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeCircleMembers(
  circleId: string,
  onData: (members: CircleMember[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `circles/${circleId}/members`;
  const q = query(collection(db, 'circles', circleId, 'members'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as CircleMember));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeSafeZones(
  circleId: string,
  onData: (zones: SafeZone[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `circles/${circleId}/places`;
  const q = query(collection(db, 'circles', circleId, 'places'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as SafeZone));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeEmergencyNumbers(
  circleId: string,
  onData: (items: CircleContact[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `circles/${circleId}/emergencyNumbers`;
  const q = query(collection(db, 'circles', circleId, 'emergencyNumbers'), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as CircleContact));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeCircleContacts(
  circleId: string,
  onData: (items: CircleContact[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `circles/${circleId}/contacts`;
  const q = query(collection(db, 'circles', circleId, 'contacts'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as CircleContact));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeAdminRequests(
  circleId: string,
  uid: string,
  isOwner: boolean,
  onData: (items: AdminRequest[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `circles/${circleId}/adminRequests`;
  const q = isOwner
    ? query(collection(db, 'circles', circleId, 'adminRequests'), limit(30))
    : query(
        collection(db, 'circles', circleId, 'adminRequests'),
        where('requesterUid', '==', uid),
        limit(20)
      );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as AdminRequest));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeEvents(
  circleId: string,
  onData: (events: FamilyEvent[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `circles/${circleId}/events`;
  const q = query(
    collection(db, 'circles', circleId, 'events'),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as FamilyEvent));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export interface SendChatMessageInput {
  kind: ChatMessageKind;
  text: string;
  targetUid?: string;
  targetName?: string;
  lat?: number;
  lng?: number;
  placeName?: string;
}

export async function sendChatMessage(
  circleId: string,
  sender: { uid: string; displayName?: string | null; color?: string },
  input: SendChatMessageInput
): Promise<string> {
  const cleanText = clampString(input.text, BLUEPRINT_LIMITS.chatTextMax);
  if (!cleanText) {
    throw new Error('Le message ne peut pas être vide.');
  }

  const messageId = generateSafeId('msg');
  const path = `circles/${circleId}/messages/${messageId}`;
  const senderColor =
    sender.color && /^#[0-9A-Fa-f]{6}$/.test(sender.color)
      ? sender.color
      : pickMemberColor(sender.uid);

  const payload: Record<string, unknown> = {
    id: messageId,
    senderUid: sender.uid,
    senderName: sanitizeDisplayName(sender.displayName),
    senderColor,
    kind: input.kind,
    text: cleanText,
    createdAt: serverTimestamp(),
  };

  if (input.targetUid) {
    payload.targetUid = clampString(input.targetUid, BLUEPRINT_LIMITS.idMax);
  }
  if (input.targetName) {
    payload.targetName = clampString(input.targetName, BLUEPRINT_LIMITS.displayNameMax);
  }
  if (typeof input.lat === 'number' && Number.isFinite(input.lat)) {
    payload.lat = Math.max(-90, Math.min(90, input.lat));
  }
  if (typeof input.lng === 'number' && Number.isFinite(input.lng)) {
    payload.lng = Math.max(-180, Math.min(180, input.lng));
  }
  if (input.placeName) {
    payload.placeName = clampString(input.placeName, BLUEPRINT_LIMITS.placeNameMax);
  }

  try {
    await setDoc(doc(db, 'circles', circleId, 'messages', messageId), payload);
    return messageId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteChatMessage(circleId: string, messageId: string): Promise<void> {
  const path = `circles/${circleId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'circles', circleId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeChatMessages(
  circleId: string,
  onData: (messages: ChatMessage[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `circles/${circleId}/messages`;
  const q = query(
    collection(db, 'circles', circleId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(80)
  );
  return onSnapshot(
    q,
    (snap) => {
      // Return in chronological order (oldest first, newest at bottom)
      const list = snap.docs.map((d) => d.data() as ChatMessage).reverse();
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
