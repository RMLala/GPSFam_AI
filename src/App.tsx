import { useCallback, useEffect, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { updateProfile } from 'firebase/auth';
import {
  Bell,
  BellRing,
  HelpCircle,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  ShieldAlert,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { BrandIcon } from './components/BrandIcon';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { WelcomeScreen } from './components/WelcomeScreen';
import { EmailVerificationScreen } from './components/EmailVerificationScreen';
import { CircleOnboarding } from './components/CircleOnboarding';
import { FamilyMap } from './components/FamilyMap';
import { MembersPanel } from './components/MembersPanel';
import { ZonesPanel } from './components/ZonesPanel';
import { AlertsPanel } from './components/AlertsPanel';
import { ChatPanel } from './components/ChatPanel';
import { CirclePanel } from './components/CirclePanel';
import { SosModal } from './components/SosModal';
import { GuideAboutModal, type GuideAboutTab } from './components/GuideAboutModal';
import {
  clearMemberGpsPing,
  clearMemberLocation,
  clearMemberRing,
  createAdminRequest,
  createCircle,
  createFamilyEvent,
  decideAdminRequest,
  deleteAdminRequest,
  deleteChatMessage,
  deleteCircleContact,
  deleteFamilyEvent,
  deleteSafeZone,
  joinCircleByCode,
  leaveCircle,
  removeMemberFromCircle,
  removeOrphanedMembership,
  renameCircle,
  requestMemberGpsPing,
  resolveFamilyEvent,
  saveCircleContact,
  saveSafeZone,
  sendChatMessage,
  setMemberAppLock,
  subscribeAdminRequests,
  subscribeChatMessages,
  subscribeCircle,
  subscribeCircleContacts,
  subscribeCircleMembers,
  subscribeEmergencyNumbers,
  subscribeEvents,
  subscribeMemberships,
  subscribeSafeZones,
  toggleZoneAlert,
  triggerMemberRing,
  updateCircleAdminSettings,
  updateMemberDisplayName,
  updateMemberLocation,
  updateMemberPhoneNumber,
  updateMemberRole,
  updateMemberSharing,
  updateMemberStatusMessage,
  updateUserActiveCircle,
  updateUserNotificationsPref,
  type SafeZoneInput,
} from './lib/familyService';
import {
  formatErrorMessage,
  formatRelativeTime,
  getZonesContainingPoint,
  metersBetween,
} from './lib/geo';
import {
  DEFAULT_EMERGENCY_NUMBERS,
  type ActiveTab,
  type AdminRequest,
  type AppToast,
  type ChatMessage,
  type Circle,
  type CircleContact,
  type CircleMember,
  type FamilyEvent,
  type LatLngPoint,
  type RouteTarget,
  type SafeZone,
  type TravelModeKey,
  type UserMembership,
} from './types';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

async function readBatteryLevel(): Promise<number | null> {
  try {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{ level: number }>;
    };
    if (typeof nav.getBattery !== 'function') return null;
    const battery = await nav.getBattery();
    if (typeof battery.level === 'number') {
      return Math.round(battery.level * 100);
    }
    return null;
  } catch {
    return null;
  }
}

function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

function Workspace() {
  const { user, profile, authReady, accountVerified, signOut, refreshProfile } = useAuth();

  const [memberships, setMemberships] = useState<UserMembership[]>([]);
  const [membershipsLoaded, setMembershipsLoaded] = useState(false);
  const [activeCircleId, setActiveCircleId] = useState<string | null>(null);
  const [circle, setCircle] = useState<Circle | null>(null);
  const [members, setMembers] = useState<CircleMember[]>([]);
  const [zones, setZones] = useState<SafeZone[]>([]);
  const [events, setEvents] = useState<FamilyEvent[]>([]);
  const [emergencyNumbers, setEmergencyNumbers] = useState<CircleContact[]>([]);
  const [extraContacts, setExtraContacts] = useState<CircleContact[]>([]);
  const [adminRequests, setAdminRequests] = useState<AdminRequest[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  const [activeTab, setActiveTab] = useState<ActiveTab>('members');
  const [mobileShowMap, setMobileShowMap] = useState(true);

  const [selectedMemberUid, setSelectedMemberUid] = useState<string | null>(null);
  const [focusPoint, setFocusPoint] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    nonce: number;
  } | null>(null);
  const [routeTarget, setRouteTarget] = useState<RouteTarget | null>(null);

  const [mapPickMode, setMapPickMode] = useState<'none' | 'zone' | 'manual_position'>('none');
  const [draftZoneCenter, setDraftZoneCenter] = useState<LatLngPoint | null>(null);
  const [draftZoneRadius, setDraftZoneRadius] = useState(250);

  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'active' | 'denied' | 'error'>('idle');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [localCoords, setLocalCoords] = useState<LatLngPoint | null>(null);

  const [sosModalOpen, setSosModalOpen] = useState(false);
  const [guideModalOpen, setGuideModalOpen] = useState(false);
  const [guideInitialTab, setGuideInitialTab] = useState<GuideAboutTab>('guide');
  const [toasts, setToasts] = useState<AppToast[]>([]);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(getBrowserNotificationPermission);

  const lastWriteRef = useRef<{ at: number; point: LatLngPoint } | null>(null);
  const previousZoneIdsRef = useRef<Set<string> | null>(null);
  const seenEventIdsRef = useRef<Set<string> | null>(null);
  const seenChatIdsRef = useRef<Set<string> | null>(null);
  const activeTabRef = useRef<ActiveTab>(activeTab);
  activeTabRef.current = activeTab;
  const mobileShowMapRef = useRef<boolean>(mobileShowMap);
  mobileShowMapRef.current = mobileShowMap;
  const zonesRef = useRef<SafeZone[]>([]);
  zonesRef.current = zones;
  const userRef = useRef(user);
  userRef.current = user;
  const activeCircleIdRef = useRef(activeCircleId);
  activeCircleIdRef.current = activeCircleId;
  const notificationsEnabledRef = useRef(Boolean(profile?.notificationsEnabled));
  notificationsEnabledRef.current = Boolean(profile?.notificationsEnabled);

  const pushToast = useCallback(
    (title: string, body: string, tone: AppToast['tone'] = 'info') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [{ id, title, body, tone }, ...prev].slice(0, 3));
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 6500);
    },
    []
  );

  const fireBrowserNotification = useCallback((title: string, body: string) => {
    if (!notificationsEnabledRef.current) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    try {
      new Notification(title, { body });
    } catch {
      // Ignore environments blocking Notification constructor
    }
  }, []);

  // Subscribe to user's memberships
  useEffect(() => {
    if (!authReady || !user || !accountVerified) {
      setMemberships([]);
      setMembershipsLoaded(false);
      setActiveCircleId(null);
      return;
    }

    const unsub = subscribeMemberships(
      user.uid,
      (items) => {
        setMemberships(items);
        setMembershipsLoaded(true);
        setActiveCircleId((current) => {
          if (current && items.some((m) => m.circleId === current)) return current;
          if (profile?.activeCircleId && items.some((m) => m.circleId === profile.activeCircleId)) {
            return profile.activeCircleId;
          }
          return items[0]?.circleId ?? null;
        });
      },
      (err) => {
        console.error('Memberships error:', err);
        setMembershipsLoaded(true);
      }
    );
    return unsub;
  }, [authReady, user, accountVerified, profile?.activeCircleId]);

  // Subscribe to active circle data
  useEffect(() => {
    if (!authReady || !user || !accountVerified || !activeCircleId) {
      setCircle(null);
      setMembers([]);
      setZones([]);
      setEvents([]);
      setEmergencyNumbers([]);
      setExtraContacts([]);
      setChatMessages([]);
      setUnreadChatCount(0);
      previousZoneIdsRef.current = null;
      seenEventIdsRef.current = null;
      seenChatIdsRef.current = null;
      return;
    }

    previousZoneIdsRef.current = null;
    seenEventIdsRef.current = null;
    seenChatIdsRef.current = null;
    setUnreadChatCount(0);

    const unsubCircle = subscribeCircle(
      activeCircleId,
      (data) => setCircle(data),
      (err) => {
        setCircle(null);
        const code = (err as { code?: string })?.code;
        if (code === 'permission-denied') {
          void removeOrphanedMembership(user.uid, activeCircleId);
        }
      }
    );
    const unsubMembers = subscribeCircleMembers(
      activeCircleId,
      (data) => setMembers(data),
      (err) => pushToast('Synchronisation', formatErrorMessage(err), 'error')
    );
    const unsubZones = subscribeSafeZones(
      activeCircleId,
      (data) => setZones(data),
      (err) => pushToast('Zones sûres', formatErrorMessage(err), 'error')
    );
    const unsubEvents = subscribeEvents(
      activeCircleId,
      (data) => {
        if (seenEventIdsRef.current === null) {
          seenEventIdsRef.current = new Set(data.map((e) => e.id));
        } else {
          data.forEach((ev) => {
            if (!seenEventIdsRef.current!.has(ev.id)) {
              seenEventIdsRef.current!.add(ev.id);
              if (ev.actorUid !== user.uid) {
                const title =
                  ev.type === 'sos'
                    ? `Alerte SOS · ${ev.actorName}`
                    : ev.type === 'zone_enter'
                    ? `Arrivée · ${ev.actorName}`
                    : ev.type === 'zone_exit'
                    ? `Départ · ${ev.actorName}`
                    : ev.type === 'checkin'
                    ? `Check-in · ${ev.actorName}`
                    : ev.actorName;
                const tone: AppToast['tone'] =
                  ev.type === 'sos'
                    ? 'sos'
                    : ev.type === 'zone_enter'
                    ? 'zone_enter'
                    : ev.type === 'zone_exit'
                    ? 'zone_exit'
                    : 'info';
                pushToast(title, ev.message, tone);
                fireBrowserNotification(title, ev.message);
              }
            }
          });
        }
        setEvents(data);
      },
      (err) => pushToast('Alertes', formatErrorMessage(err), 'error')
    );

    const unsubEmergencyNumbers = subscribeEmergencyNumbers(
      activeCircleId,
      (data) => setEmergencyNumbers(data),
      (err) => pushToast('Secours officiels', formatErrorMessage(err), 'error')
    );
    const unsubContacts = subscribeCircleContacts(
      activeCircleId,
      (data) => setExtraContacts(data),
      (err) => pushToast('Contacts utiles', formatErrorMessage(err), 'error')
    );
    const unsubChat = subscribeChatMessages(
      activeCircleId,
      (data) => {
        if (seenChatIdsRef.current === null) {
          seenChatIdsRef.current = new Set(data.map((m) => m.id));
        } else {
          let newIncoming = 0;
          data.forEach((msg) => {
            if (!seenChatIdsRef.current!.has(msg.id)) {
              seenChatIdsRef.current!.add(msg.id);
              if (msg.senderUid !== user.uid) {
                newIncoming += 1;
                const isViewingChat =
                  activeTabRef.current === 'chat' &&
                  (!mobileShowMapRef.current || window.innerWidth >= 1024);
                if (!isViewingChat) {
                  const title =
                    msg.kind === 'where_are_you'
                      ? `${msg.senderName} demande votre position`
                      : `Message · ${msg.senderName}`;
                  pushToast(title, msg.text, 'info');
                  fireBrowserNotification(title, msg.text);
                }
              }
            }
          });
          const isViewingChat =
            activeTabRef.current === 'chat' &&
            (!mobileShowMapRef.current || window.innerWidth >= 1024);
          if (newIncoming > 0 && !isViewingChat) {
            setUnreadChatCount((c) => c + newIncoming);
          }
        }
        setChatMessages(data);
      },
      (err) => pushToast('Chat familial', formatErrorMessage(err), 'error')
    );

    return () => {
      unsubCircle();
      unsubMembers();
      unsubZones();
      unsubEvents();
      unsubEmergencyNumbers();
      unsubContacts();
      unsubChat();
    };
  }, [authReady, user, accountVerified, activeCircleId, pushToast, fireBrowserNotification]);

  useEffect(() => {
    if (activeTab === 'chat' && (!mobileShowMap || window.innerWidth >= 1024)) {
      setUnreadChatCount(0);
    }
  }, [activeTab, mobileShowMap]);

  const myMember = members.find((m) => m.uid === user?.uid) ?? null;
  const myLocation: LatLngPoint | null =
    localCoords ??
    (myMember && typeof myMember.lat === 'number' && typeof myMember.lng === 'number'
      ? { lat: myMember.lat, lng: myMember.lng }
      : null);
  const sharingEnabled = Boolean(myMember?.sharingEnabled);
  const isOwner = circle?.ownerId === user?.uid;
  const circleOwnerId = circle?.ownerId ?? null;
  const locationLockedForMe = Boolean(circle?.lockLocationSharing && !isOwner);
  const activeSosEvents = events.filter((e) => e.type === 'sos' && !e.resolved);

  // Subscribe to admin authorization requests once circle owner is known
  useEffect(() => {
    if (!authReady || !user || !accountVerified || !activeCircleId || !circleOwnerId) {
      setAdminRequests([]);
      return;
    }

    const ownerFlag = circleOwnerId === user.uid;
    const unsub = subscribeAdminRequests(
      activeCircleId,
      user.uid,
      ownerFlag,
      (items) => setAdminRequests(items),
      (err) => pushToast('Demandes admin', formatErrorMessage(err), 'error')
    );
    return unsub;
  }, [authReady, user, accountVerified, activeCircleId, circleOwnerId, pushToast]);

  // Automatic geofence transition detection (fires zone_enter / zone_exit events)
  const evaluateZoneTransitions = useCallback(
    async (point: LatLngPoint, emitEvents: boolean) => {
      const currentZones = zonesRef.current;
      const circleId = activeCircleIdRef.current;
      const u = userRef.current;
      if (!circleId || !u || currentZones.length === 0) return;

      const insideNow = getZonesContainingPoint(point, currentZones);
      const nextIds = new Set(insideNow.map((z) => z.id));

      if (previousZoneIdsRef.current === null) {
        previousZoneIdsRef.current = nextIds;
        return;
      }

      const prevIds = previousZoneIdsRef.current;
      previousZoneIdsRef.current = nextIds;

      if (!emitEvents) return;

      for (const zone of currentZones) {
        const wasIn = prevIds.has(zone.id);
        const isIn = nextIds.has(zone.id);

        if (!wasIn && isIn && zone.notifyOnEnter) {
          const msg = `Entrée dans la zone « ${zone.name} ».`;
          try {
            await createFamilyEvent(circleId, u, {
              type: 'zone_enter',
              message: msg,
              placeId: zone.id,
              placeName: zone.name,
              lat: point.lat,
              lng: point.lng,
            });
            pushToast(`Alerte de zone · ${zone.name}`, msg, 'zone_enter');
            fireBrowserNotification(`Arrivée : ${zone.name}`, msg);
          } catch (err) {
            console.error('Zone enter alert failed:', err);
          }
        } else if (wasIn && !isIn && zone.notifyOnExit) {
          const msg = `Sortie de la zone « ${zone.name} ».`;
          try {
            await createFamilyEvent(circleId, u, {
              type: 'zone_exit',
              message: msg,
              placeId: zone.id,
              placeName: zone.name,
              lat: point.lat,
              lng: point.lng,
            });
            pushToast(`Alerte de zone · ${zone.name}`, msg, 'zone_exit');
            fireBrowserNotification(`Départ : ${zone.name}`, msg);
          } catch (err) {
            console.error('Zone exit alert failed:', err);
          }
        }
      }
    },
    [pushToast, fireBrowserNotification]
  );

  // Publish location safely (throttled unless forced)
  const publishLocation = useCallback(
    async (
      point: LatLngPoint,
      meta: { accuracy?: number | null; heading?: number | null },
      options: { force?: boolean; ensureSharing?: boolean } = {}
    ) => {
      setLocalCoords(point);
      const circleId = activeCircleIdRef.current;
      const u = userRef.current;
      if (!circleId || !u) return;

      const now = Date.now();
      const prev = lastWriteRef.current;
      if (
        !options.force &&
        prev &&
        now - prev.at < 15000 &&
        metersBetween(prev.point, point) < 20
      ) {
        return;
      }

      lastWriteRef.current = { at: now, point };
      const batteryLevel = await readBatteryLevel();

      try {
        await updateMemberLocation(
          circleId,
          u.uid,
          {
            lat: point.lat,
            lng: point.lng,
            accuracy: meta.accuracy,
            heading: meta.heading,
            batteryLevel,
          },
          options.ensureSharing
        );
        await evaluateZoneTransitions(point, true);
      } catch (err) {
        console.error('Failed to publish location:', err);
        pushToast('Position', formatErrorMessage(err), 'error');
      }
    },
    [evaluateZoneTransitions, pushToast]
  );

  // Watch browser geolocation while sharing is enabled
  useEffect(() => {
    if (!authReady || !user || !activeCircleId || !sharingEnabled) {
      if (!sharingEnabled) setGpsStatus('idle');
      return;
    }

    if (!('geolocation' in navigator)) {
      setGpsStatus('error');
      setGpsError('Votre navigateur ne supporte pas la géolocalisation.');
      return;
    }

    setGpsStatus('locating');
    setGpsError(null);

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsStatus('active');
        setGpsError(null);
        void publishLocation(
          { lat: pos.coords.latitude, lng: pos.coords.longitude },
          { accuracy: pos.coords.accuracy, heading: pos.coords.heading }
        );
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus('denied');
          setGpsError(
            'Localisation refusée. Autorisez-la dans le navigateur ou utilisez « Placer sur carte ».'
          );
        } else {
          setGpsStatus('error');
          setGpsError('Signal GPS temporairement indisponible. Vous pouvez placer votre position sur la carte.');
        }
      },
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 15000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [authReady, user, activeCircleId, sharingEnabled, publishLocation]);

  // One-shot GPS refresh
  const handleRefreshGps = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsError('Géolocalisation indisponible sur cet appareil.');
      return;
    }
    setGpsStatus('locating');
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const pt = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setGpsStatus('active');
        setFocusPoint({ lat: pt.lat, lng: pt.lng, zoom: 15, nonce: Date.now() });
        void publishLocation(
          pt,
          { accuracy: pos.coords.accuracy, heading: pos.coords.heading },
          { force: true, ensureSharing: true }
        );
        pushToast('Position mise à jour', 'Votre position GPS a été partagée avec le cercle.');
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus('denied');
          setGpsError(
            'Autorisation GPS refusée. Vous pouvez utiliser « Placer sur carte » pour tester.'
          );
        } else {
          setGpsStatus('error');
          setGpsError('Impossible d’obtenir votre position actuelle.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }, [publishLocation, pushToast]);

  // Remote GPS ping handler triggered by circle owner
  const handledPingMillisRef = useRef<number>(0);
  const pingMillis = myMember?.pingRequestedAt?.toMillis?.() ?? 0;
  useEffect(() => {
    if (!authReady || !user || !activeCircleId || !pingMillis) return;
    if (handledPingMillisRef.current === pingMillis) return;
    handledPingMillisRef.current = pingMillis;
    handleRefreshGps();
    void clearMemberGpsPing(activeCircleId, user.uid);
  }, [authReady, user, activeCircleId, pingMillis, handleRefreshGps]);

  // Pre-unlock Web Audio on first user interaction so incoming 3s alerts play reliably
  const audioCtxRef = useRef<AudioContext | null>(null);
  useEffect(() => {
    const unlockAudio = () => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
          audioCtxRef.current = new AudioCtx();
        }
        if (audioCtxRef.current.state === 'suspended') {
          void audioCtxRef.current.resume().catch(() => undefined);
        }
      } catch {
        // Ignore AudioContext restriction errors
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  // Remote 3-second ringtone & vibration effect when owner triggers "Faire sonner"
  const isRingingForMe = Boolean(myMember?.ringRequestedAt);
  const [ringCountdown, setRingCountdown] = useState(3);
  useEffect(() => {
    if (!isRingingForMe || !activeCircleId || !user) return;

    setRingCountdown(3);

    const getAudioCtx = (): AudioContext | null => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
          audioCtxRef.current = new AudioCtx();
        }
        return audioCtxRef.current;
      } catch {
        return null;
      }
    };

    const playChime = () => {
      const ctx = getAudioCtx();
      if (!ctx) return;
      try {
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }
        const now = ctx.currentTime;
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(880, now);
        osc1.frequency.setValueAtTime(1108.73, now + 0.18);
        gain1.gain.setValueAtTime(0.001, now);
        gain1.gain.exponentialRampToValueAtTime(0.32, now + 0.04);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        osc1.connect(gain1);
        gain1.connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.56);
      } catch {
        // Browser may block audio until gesture
      }
    };

    try {
      if (navigator.vibrate) {
        navigator.vibrate([500, 150, 500, 150, 500, 150, 500]);
      }
    } catch {
      // Ignore vibrate failure
    }

    playChime();
    const t1 = window.setTimeout(() => {
      setRingCountdown(2);
      playChime();
    }, 1000);
    const t2 = window.setTimeout(() => {
      setRingCountdown(1);
      playChime();
    }, 2000);
    const tEnd = window.setTimeout(() => {
      try {
        if (navigator.vibrate) navigator.vibrate(0);
      } catch {
        // Ignore
      }
      void clearMemberRing(activeCircleId, user.uid);
    }, 3000);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(tEnd);
      try {
        if (navigator.vibrate) navigator.vibrate(0);
      } catch {
        // Ignore
      }
    };
  }, [isRingingForMe, activeCircleId, user]);

  const handleToggleSharing = async (next: boolean) => {
    if (!user || !activeCircleId) return;
    if (!next && locationLockedForMe) {
      pushToast(
        'Position fixée',
        'L’administrateur du cercle ne permet pas de désactiver le partage.',
        'error'
      );
      return;
    }
    try {
      await updateMemberSharing(activeCircleId, user.uid, next);
      if (next) {
        handleRefreshGps();
      } else {
        pushToast('Partage en pause', 'Votre position n’est plus visible par les membres.');
      }
    } catch (err) {
      pushToast('Partage', formatErrorMessage(err), 'error');
    }
  };

  const handleMapPick = async (point: LatLngPoint) => {
    if (mapPickMode === 'zone') {
      setDraftZoneCenter(point);
      return;
    }
    if (mapPickMode === 'manual_position') {
      setMapPickMode('none');
      setFocusPoint({ lat: point.lat, lng: point.lng, zoom: 15, nonce: Date.now() });
      await publishLocation(point, { accuracy: 25 }, { force: true, ensureSharing: true });
      pushToast('Position manuelle enregistrée', 'Les zones sûres ont été vérifiées.');
    }
  };

  const handleQuickCheckIn = async () => {
    if (!user || !activeCircleId) return;
    const inside = myLocation ? getZonesContainingPoint(myLocation, zones) : [];
    const zone = inside[0];
    const message = zone
      ? `Je suis bien arrivé(e) à ${zone.name}.`
      : 'Je suis bien arrivé(e), tout va bien.';

    try {
      await createFamilyEvent(activeCircleId, user, {
        type: 'checkin',
        message,
        placeId: zone?.id,
        placeName: zone?.name,
        lat: myLocation?.lat,
        lng: myLocation?.lng,
      });
      pushToast('Check-in envoyé', message);
    } catch (err) {
      pushToast('Check-in', formatErrorMessage(err), 'error');
    }
  };

  const handleSendStatus = async (message: string) => {
    if (!user || !activeCircleId) return;
    try {
      await updateMemberStatusMessage(activeCircleId, user.uid, message);
      await createFamilyEvent(activeCircleId, user, {
        type: 'status',
        message,
        lat: myLocation?.lat,
        lng: myLocation?.lng,
      });
      pushToast('Statut publié', message);
    } catch (err) {
      pushToast('Statut', formatErrorMessage(err), 'error');
    }
  };

  const handleSendSos = async (message: string, placeName?: string) => {
    if (!user || !activeCircleId) return;
    let loc = myLocation;
    if (!loc && 'geolocation' in navigator) {
      loc = await new Promise<LatLngPoint | null>((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
          () => resolve(null),
          { enableHighAccuracy: true, timeout: 4000 }
        );
      });
      if (loc) {
        await publishLocation(loc, {}, { force: true, ensureSharing: true });
      }
    }

    const fallbackZone = loc ? getZonesContainingPoint(loc, zones)[0] : undefined;
    const resolvedName = placeName?.trim() || fallbackZone?.name;

    await createFamilyEvent(activeCircleId, user, {
      type: 'sos',
      message,
      placeId: fallbackZone?.id,
      placeName: resolvedName,
      lat: loc?.lat,
      lng: loc?.lng,
    });
    pushToast('Alerte SOS envoyée', 'Tous les membres du cercle ont été alertés.', 'sos');
  };

  const handleSaveZone = async (input: SafeZoneInput) => {
    if (!user || !activeCircleId) return;
    await saveSafeZone(activeCircleId, user.uid, input);
    pushToast(
      input.id ? 'Zone mise à jour' : 'Zone sûre créée',
      `« ${input.name} » (${input.radiusMeters} m)`
    );
  };

  const handleToggleZoneAlert = async (
    zoneId: string,
    field: 'notifyOnEnter' | 'notifyOnExit',
    value: boolean
  ) => {
    if (!activeCircleId) return;
    try {
      await toggleZoneAlert(activeCircleId, zoneId, field, value);
      pushToast(
        'Alerte de zone',
        field === 'notifyOnEnter'
          ? value
            ? 'Alerte d’entrée activée.'
            : 'Alerte d’entrée désactivée.'
          : value
          ? 'Alerte de sortie activée.'
          : 'Alerte de sortie désactivée.'
      );
    } catch (err) {
      pushToast('Zones sûres', formatErrorMessage(err), 'error');
    }
  };

  const handleTriggerZoneEvent = async (zone: SafeZone, direction: 'enter' | 'exit') => {
    if (!user || !activeCircleId) return;
    const isEnter = direction === 'enter';
    const message = isEnter
      ? `Entrée dans la zone « ${zone.name} ».`
      : `Sortie de la zone « ${zone.name} ».`;
    try {
      await createFamilyEvent(activeCircleId, user, {
        type: isEnter ? 'zone_enter' : 'zone_exit',
        message,
        placeId: zone.id,
        placeName: zone.name,
        lat: zone.lat,
        lng: zone.lng,
      });
      if (isEnter) {
        setFocusPoint({ lat: zone.lat, lng: zone.lng, zoom: 15, nonce: Date.now() });
      }
      pushToast(
        isEnter ? `Arrivée · ${zone.name}` : `Départ · ${zone.name}`,
        message,
        isEnter ? 'zone_enter' : 'zone_exit'
      );
    } catch (err) {
      pushToast('Alerte de zone', formatErrorMessage(err), 'error');
    }
  };

  const handleEnableNotifications = async () => {
    if (!user || typeof window === 'undefined' || !('Notification' in window)) return;
    if (profile?.notificationsEnabled && Notification.permission === 'granted') {
      await updateUserNotificationsPref(user.uid, false);
      refreshProfile({ notificationsEnabled: false });
      return;
    }
    const perm = await Notification.requestPermission();
    setNotificationPermission(perm);
    if (perm === 'granted') {
      await updateUserNotificationsPref(user.uid, true);
      refreshProfile({ notificationsEnabled: true });
      pushToast('Notifications activées', 'Vous recevrez les alertes de zones et SOS.');
    }
  };

  const handleSelectCircle = async (circleId: string) => {
    setActiveCircleId(circleId);
    setRouteTarget(null);
    setSelectedMemberUid(null);
    if (user) {
      await updateUserActiveCircle(user.uid, circleId);
    }
  };

  const handleStartRouteToMember = (member: CircleMember) => {
    if (typeof member.lat !== 'number' || typeof member.lng !== 'number') return;
    setRouteTarget({
      id: member.uid,
      label: member.displayName,
      destination: { lat: member.lat, lng: member.lng },
      travelMode: 'DRIVING',
    });
    setMobileShowMap(true);
    setSelectedMemberUid(null);
  };

  const handleStartRouteToZone = (zone: SafeZone) => {
    setRouteTarget({
      id: zone.id,
      label: zone.name,
      destination: { lat: zone.lat, lng: zone.lng },
      travelMode: 'DRIVING',
    });
    setMobileShowMap(true);
  };

  const handleSelectMemberOnMap = (member: CircleMember) => {
    if (typeof member.lat === 'number' && typeof member.lng === 'number') {
      setSelectedMemberUid(member.uid);
      setFocusPoint({ lat: member.lat, lng: member.lng, zoom: 15, nonce: Date.now() });
      setMobileShowMap(true);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA]">
        <div className="flex items-center gap-2.5 text-sm text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-[#0B6E75]" />
          Chargement de GPSFamily…
        </div>
      </div>
    );
  }

  if (!user) {
    return <WelcomeScreen />;
  }

  if (!accountVerified) {
    return <EmailVerificationScreen />;
  }

  if (!membershipsLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA]">
        <div className="flex items-center gap-2.5 text-sm text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-[#0B6E75]" />
          Chargement de votre cercle familial…
        </div>
      </div>
    );
  }

  if (!activeCircleId || memberships.length === 0) {
    return (
      <CircleOnboarding
        onCircleReady={(id) => {
          setActiveCircleId(id);
          setActiveTab('members');
        }}
      />
    );
  }

  const pendingAdminCount = isOwner
    ? adminRequests.filter((r) => r.status === 'pending').length
    : 0;

  const navItems: Array<{ key: ActiveTab; label: string; icon: typeof Users; count?: number }> = [
    { key: 'members', label: 'Famille', icon: Users },
    { key: 'zones', label: 'Zones', icon: MapPin },
    {
      key: 'chat',
      label: 'Chat',
      icon: MessageCircle,
      count: unreadChatCount > 0 ? unreadChatCount : undefined,
    },
    {
      key: 'alerts',
      label: 'Alertes',
      icon: Bell,
      count: activeSosEvents.length > 0 ? activeSosEvents.length : undefined,
    },
    {
      key: 'circle',
      label: 'Cercle',
      icon: Navigation,
      count: pendingAdminCount > 0 ? pendingAdminCount : undefined,
    },
  ];

  const renderPanelContent = () => {
    switch (activeTab) {
      case 'members':
        return (
          <MembersPanel
            members={members}
            currentUid={user.uid}
            myLocation={myLocation}
            zones={zones}
            activeSosEvents={activeSosEvents}
            gpsStatus={gpsStatus}
            gpsError={gpsError}
            sharingEnabled={sharingEnabled}
            locationLocked={locationLockedForMe}
            onToggleSharing={(next) => void handleToggleSharing(next)}
            onRefreshGps={handleRefreshGps}
            onToggleManualPick={() => {
              const next = mapPickMode === 'manual_position' ? 'none' : 'manual_position';
              setMapPickMode(next);
              if (next === 'manual_position') setMobileShowMap(true);
            }}
            manualPickActive={mapPickMode === 'manual_position'}
            onSelectMember={handleSelectMemberOnMap}
            onStartRoute={handleStartRouteToMember}
            onQuickCheckIn={handleQuickCheckIn}
            onSendStatus={handleSendStatus}
            onOpenSos={() => setSosModalOpen(true)}
          />
        );
      case 'zones':
        return (
          <ZonesPanel
            zones={zones}
            members={members}
            currentUid={user.uid}
            isOwner={isOwner}
            myLocation={myLocation}
            draftCenter={draftZoneCenter}
            draftRadius={draftZoneRadius}
            onDraftCenterChange={(pt) => {
              setDraftZoneCenter(pt);
              if (pt) {
                setFocusPoint({ lat: pt.lat, lng: pt.lng, zoom: 15, nonce: Date.now() });
              }
            }}
            onDraftRadiusChange={setDraftZoneRadius}
            onPickModeChange={(active) => setMapPickMode(active ? 'zone' : 'none')}
            onSaveZone={handleSaveZone}
            onToggleAlert={handleToggleZoneAlert}
            onDeleteZone={async (zoneId) => {
              try {
                await deleteSafeZone(activeCircleId, zoneId);
                pushToast('Zone supprimée', 'Les alertes associées sont désactivées.');
              } catch (err) {
                pushToast('Zones sûres', formatErrorMessage(err), 'error');
              }
            }}
            onFocusZone={(zone) => {
              setFocusPoint({ lat: zone.lat, lng: zone.lng, zoom: 15, nonce: Date.now() });
              setMobileShowMap(true);
            }}
            onRouteToZone={handleStartRouteToZone}
            onTriggerZoneEvent={handleTriggerZoneEvent}
          />
        );
      case 'alerts':
        return (
          <AlertsPanel
            events={events}
            currentUid={user.uid}
            isOwner={isOwner}
            notificationsEnabled={Boolean(profile?.notificationsEnabled)}
            notificationPermission={notificationPermission}
            onEnableNotifications={handleEnableNotifications}
            onResolveEvent={async (eventId) => {
              try {
                await resolveFamilyEvent(activeCircleId, eventId, user.uid);
              } catch (err) {
                pushToast('Alertes', formatErrorMessage(err), 'error');
              }
            }}
            onDeleteEvent={async (eventId) => {
              try {
                await deleteFamilyEvent(activeCircleId, eventId);
              } catch (err) {
                pushToast('Alertes', formatErrorMessage(err), 'error');
              }
            }}
            onFocusEventLocation={(ev) => {
              if (typeof ev.lat === 'number' && typeof ev.lng === 'number') {
                setFocusPoint({ lat: ev.lat, lng: ev.lng, zoom: 16, nonce: Date.now() });
                setMobileShowMap(true);
              }
            }}
            onQuickCheckIn={handleQuickCheckIn}
            onOpenSos={() => setSosModalOpen(true)}
          />
        );
      case 'chat':
        return (
          <ChatPanel
            circleName={circle?.name || 'Familial'}
            messages={chatMessages}
            members={members}
            zones={zones}
            currentUid={user.uid}
            isOwner={isOwner}
            myLocation={myLocation}
            onSendMessage={async (input) => {
              try {
                await sendChatMessage(
                  activeCircleId,
                  {
                    uid: user.uid,
                    displayName: myMember?.displayName || profile?.displayName || user.displayName,
                    color: myMember?.color,
                  },
                  input
                );
              } catch (err) {
                pushToast('Chat familial', formatErrorMessage(err), 'error');
              }
            }}
            onDeleteMessage={async (messageId) => {
              try {
                await deleteChatMessage(activeCircleId, messageId);
              } catch (err) {
                pushToast('Chat familial', formatErrorMessage(err), 'error');
              }
            }}
            onFocusLocation={(lat, lng) => {
              setFocusPoint({ lat, lng, zoom: 16, nonce: Date.now() });
              setMobileShowMap(true);
            }}
          />
        );
      case 'circle':
        return (
          <CirclePanel
            circle={circle}
            memberships={memberships}
            members={members}
            emergencyNumbers={emergencyNumbers}
            extraContacts={extraContacts}
            adminRequests={adminRequests}
            currentUid={user.uid}
            userEmail={user.email}
            onSelectCircle={(id) => void handleSelectCircle(id)}
            onCreateCircle={async (name) => {
              const id = await createCircle(user, name);
              setActiveCircleId(id);
              pushToast('Cercle créé', `« ${name} » est prêt.`);
            }}
            onJoinCircle={async (code) => {
              const id = await joinCircleByCode(user, code);
              setActiveCircleId(id);
              pushToast('Cercle rejoint', 'Bienvenue dans votre nouveau cercle familial.');
            }}
            onRenameCircle={async (name) => {
              await renameCircle(activeCircleId, name, user.uid);
              pushToast('Cercle renommé', `Nouveau nom : « ${name} ».`);
            }}
            onUpdateAdminSettings={async (settings) => {
              await updateCircleAdminSettings(activeCircleId, settings);
              pushToast('Administration', 'Les paramètres du cercle ont été mis à jour.');
            }}
            onCreateAdminRequest={async (type) => {
              try {
                await createAdminRequest(activeCircleId, user, type);
                pushToast(
                  'Demande envoyée',
                  type === 'sign_out'
                    ? 'L’administrateur doit valider votre déconnexion.'
                    : 'L’administrateur doit valider l’effacement de votre position.'
                );
              } catch (err) {
                pushToast('Demande admin', formatErrorMessage(err), 'error');
              }
            }}
            onDecideAdminRequest={async (req, decision) => {
              try {
                await decideAdminRequest(activeCircleId, req, user.uid, decision);
                pushToast(
                  decision === 'approved' ? 'Demande autorisée' : 'Demande refusée',
                  req.type === 'clear_location' && decision === 'approved'
                    ? `La position de ${req.requesterName} a été effacée.`
                    : `Décision enregistrée pour ${req.requesterName}.`
                );
              } catch (err) {
                pushToast('Administration', formatErrorMessage(err), 'error');
              }
            }}
            onDeleteAdminRequest={async (requestId) => {
              try {
                await deleteAdminRequest(activeCircleId, requestId);
              } catch (err) {
                pushToast('Demande admin', formatErrorMessage(err), 'error');
              }
            }}
            onUpdateMyPhone={async (phone) => {
              await updateMemberPhoneNumber(activeCircleId, user.uid, phone);
              pushToast('Téléphone enregistré', phone ? `Numéro affiché dans les SOS : ${phone}` : 'Votre numéro a été retiré.');
            }}
            onSaveEmergencyNumber={async (input) => {
              await saveCircleContact(activeCircleId, user.uid, 'emergencyNumbers', input);
              pushToast('Secours officiels', input.id ? 'Numéro mis à jour.' : 'Numéro ajouté.');
            }}
            onDeleteEmergencyNumber={async (id) => {
              await deleteCircleContact(activeCircleId, 'emergencyNumbers', id);
              pushToast('Secours officiels', 'Numéro supprimé.');
            }}
            onLoadDefaultEmergencyNumbers={async () => {
              for (const item of DEFAULT_EMERGENCY_NUMBERS) {
                await saveCircleContact(activeCircleId, user.uid, 'emergencyNumbers', {
                  label: item.label,
                  phone: item.phone,
                });
              }
              pushToast('Secours officiels', 'Numéros par défaut ajoutés et personnalisables.');
            }}
            onSaveExtraContact={async (input) => {
              await saveCircleContact(activeCircleId, user.uid, 'contacts', input);
              pushToast('Numéro utile', input.id ? 'Contact mis à jour.' : 'Contact ajouté.');
            }}
            onDeleteExtraContact={async (id) => {
              await deleteCircleContact(activeCircleId, 'contacts', id);
              pushToast('Numéro utile', 'Contact supprimé.');
            }}
            onLeaveCircle={async () => {
              await leaveCircle(user, activeCircleId);
              setActiveCircleId(null);
            }}
            onRemoveMember={async (uid) => {
              try {
                await removeMemberFromCircle(activeCircleId, uid);
                pushToast('Membre retiré', 'L’accès au cercle a été révoqué.');
              } catch (err) {
                pushToast('Cercle', formatErrorMessage(err), 'error');
              }
            }}
            onRenameMember={async (uid, name) => {
              const isSelf = uid === user.uid;
              await updateMemberDisplayName(activeCircleId, uid, name, isSelf);
              if (isSelf) {
                try {
                  await updateProfile(user, { displayName: name.trim() });
                } catch {
                  // Ignore auth profile update errors
                }
                refreshProfile({ displayName: name.trim() });
              }
              pushToast('Nom modifié', `Nouveau nom : « ${name.trim()} ».`);
            }}
            onUpdateMemberPhone={async (uid, phone) => {
              await updateMemberPhoneNumber(activeCircleId, uid, phone);
              pushToast(
                'Téléphone enregistré',
                phone ? `Numéro enregistré : ${phone}` : 'Numéro retiré.'
              );
            }}
            onTriggerMemberRing={async (uid) => {
              try {
                await triggerMemberRing(
                  activeCircleId,
                  uid,
                  myMember?.displayName || profile?.displayName || user.displayName
                );
                pushToast('Sonnerie envoyée', 'L’appareil sonnera pendant 3 secondes si l’application est ouverte.');
              } catch (err) {
                pushToast('Commande à distance', formatErrorMessage(err), 'error');
              }
            }}
            onClearMemberRing={async (uid) => {
              try {
                await clearMemberRing(activeCircleId, uid);
              } catch (err) {
                pushToast('Commande à distance', formatErrorMessage(err), 'error');
              }
            }}
            onToggleMemberAppLock={async (uid, locked) => {
              try {
                await setMemberAppLock(activeCircleId, uid, locked);
                pushToast(
                  locked ? 'Application verrouillée' : 'Application déverrouillée',
                  locked
                    ? 'L’accès à GPSFamily est verrouillé pour ce membre.'
                    : 'Le membre peut de nouveau accéder à l’application.'
                );
              } catch (err) {
                pushToast('Commande à distance', formatErrorMessage(err), 'error');
              }
            }}
            onRequestMemberGpsPing={async (uid) => {
              try {
                await requestMemberGpsPing(activeCircleId, uid);
                pushToast('Actualisation demandée', 'Demande de position envoyée au membre.');
              } catch (err) {
                pushToast('Commande à distance', formatErrorMessage(err), 'error');
              }
            }}
            onUpdateMemberRole={async (uid, role) => {
              try {
                await updateMemberRole(activeCircleId, uid, role);
                pushToast(
                  'Rôle mis à jour',
                  role === 'co_admin'
                    ? 'Le membre a été promu co-administrateur.'
                    : 'Le membre est repassé au rôle standard.'
                );
              } catch (err) {
                pushToast('Administration', formatErrorMessage(err), 'error');
              }
            }}
            onClearMyLocation={async () => {
              if (locationLockedForMe) {
                pushToast(
                  'Position fixée',
                  'L’administrateur du cercle ne permet pas d’effacer votre position.',
                  'error'
                );
                return;
              }
              try {
                await clearMemberLocation(activeCircleId, user.uid);
                setLocalCoords(null);
                pushToast('Position effacée', 'Vos coordonnées GPS ont été supprimées.');
              } catch (err) {
                pushToast('Confidentialité', formatErrorMessage(err), 'error');
              }
            }}
            onSignOut={signOut}
            onOpenGuide={(tab) => {
              setGuideInitialTab(tab);
              setGuideModalOpen(true);
            }}
          />
        );
    }
  };

  const leadSos = activeSosEvents[0] ?? null;
  const leadSosPhone = leadSos
    ? members.find((m) => m.uid === leadSos.actorUid)?.phoneNumber || ''
    : '';

  return (
    <APIProvider apiKey={MAPS_API_KEY} language="fr" region="FR">
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F7F8FA]">
        {/* Top Bar Contract: single-row 3-zone header */}
        <header className="h-14 shrink-0 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-6 z-30">
          <button
            type="button"
            onClick={() => {
              setActiveTab('members');
              setMobileShowMap(true);
            }}
            className="inline-flex items-center gap-2 font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BrandIcon className="w-7 h-7 shrink-0" />
            <span>GPSFamily</span>
          </button>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium">
            {navItems.map((item) => {
              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.key);
                    if (item.key !== 'zones' && mapPickMode === 'zone') setMapPickMode('none');
                  }}
                  className={`relative py-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive ? 'text-[#0B6E75] font-semibold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {item.count ? ` (${item.count})` : ''}
                  {isActive && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#0B6E75]" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => {
                setGuideInitialTab('guide');
                setGuideModalOpen(true);
              }}
              aria-label="Guide utilisateur et À propos"
              title="Guide & À propos"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#0B6E75] hover:border-[#0B6E75]/40 transition-colors shrink-0 cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSosModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4" />
              <span>Alerte SOS</span>
            </button>
          </div>
        </header>

        {/* Active Family SOS Alert Banner */}
        {leadSos && (
          <div
            role="alert"
            className="shrink-0 bg-red-600 text-white px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 z-30"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold truncate">
                  Alerte SOS de {leadSos.actorName}
                  {leadSos.placeName ? ` · ${leadSos.placeName}` : ''} · {formatRelativeTime(leadSos.createdAt)}
                </p>
                <p className="text-xs text-red-100 truncate">{leadSos.message}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {leadSosPhone && leadSos.actorUid !== user.uid && (
                <a
                  href={`tel:${leadSosPhone.replace(/[^+0-9]/g, '')}`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white text-red-700 text-xs font-bold hover:bg-red-50 whitespace-nowrap"
                >
                  <Phone className="w-3.5 h-3.5" />
                  Appeler
                </a>
              )}
              {typeof leadSos.lat === 'number' && typeof leadSos.lng === 'number' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setFocusPoint({
                        lat: leadSos.lat!,
                        lng: leadSos.lng!,
                        zoom: 16,
                        nonce: Date.now(),
                      });
                      setMobileShowMap(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white text-red-700 text-xs font-bold hover:bg-red-50 cursor-pointer whitespace-nowrap"
                  >
                    Localiser
                  </button>
                  {leadSos.actorUid !== user.uid && (
                    <button
                      type="button"
                      onClick={() => {
                        setRouteTarget({
                          id: leadSos.id,
                          label: leadSos.actorName,
                          destination: { lat: leadSos.lat!, lng: leadSos.lng! },
                          travelMode: 'DRIVING',
                        });
                        setMobileShowMap(true);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-red-800 text-white text-xs font-bold hover:bg-red-900 cursor-pointer whitespace-nowrap"
                    >
                      Itinéraire
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={() => void resolveFamilyEvent(activeCircleId, leadSos.id, user.uid)}
                className="px-3 py-1.5 rounded-lg border border-white/40 text-white text-xs font-semibold hover:bg-white/15 cursor-pointer whitespace-nowrap"
              >
                Marquer résolu
              </button>
            </div>
          </div>
        )}

        {/* Main Workspace Split */}
        <div className="flex-1 min-h-0 flex relative overflow-hidden">
          {/* Desktop Left Side Panel */}
          <aside className="hidden lg:flex lg:w-[376px] lg:shrink-0 flex-col bg-white border-r border-slate-200 h-full overflow-hidden">
            {renderPanelContent()}
          </aside>

          {/* Interactive Google Map Canvas */}
          <main className="flex-1 min-w-0 h-full relative">
            <FamilyMap
              members={members}
              currentUid={user.uid}
              myLocation={myLocation}
              zones={zones}
              activeSosEvents={activeSosEvents}
              selectedMemberUid={selectedMemberUid}
              onSelectMember={setSelectedMemberUid}
              focusPoint={focusPoint}
              routeTarget={routeTarget}
              onChangeTravelMode={(mode: TravelModeKey) =>
                setRouteTarget((prev) => (prev ? { ...prev, travelMode: mode } : null))
              }
              onStartRouteToMember={handleStartRouteToMember}
              onClearRoute={() => setRouteTarget(null)}
              mapPickMode={mapPickMode}
              draftZoneCenter={draftZoneCenter}
              draftZoneRadius={draftZoneRadius}
              onMapPick={(pt) => void handleMapPick(pt)}
              onOpenSos={() => setSosModalOpen(true)}
              onRequestGps={handleRefreshGps}
            />
          </main>

          {/* Mobile Drawer Sheet when viewing non-map tab */}
          {!mobileShowMap && (
            <div className="lg:hidden absolute inset-0 bottom-14 bg-white z-20 flex flex-col overflow-hidden">
              {renderPanelContent()}
            </div>
          )}

          {/* Toast Stack */}
          {toasts.length > 0 && (
            <div className="pointer-events-none fixed top-16 right-4 z-40 flex flex-col gap-2 max-w-xs w-full">
              {toasts.map((t) => (
                <div
                  key={t.id}
                  className={`pointer-events-auto rounded-xl border shadow-lg px-3.5 py-2.5 flex items-start gap-2.5 bg-white ${
                    t.tone === 'sos'
                      ? 'border-red-300 bg-red-50'
                      : t.tone === 'zone_enter'
                      ? 'border-emerald-200'
                      : t.tone === 'zone_exit'
                      ? 'border-amber-200'
                      : t.tone === 'error'
                      ? 'border-red-200'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-slate-900">{t.title}</p>
                    <p className="text-xs text-slate-600 mt-0.5 leading-snug">{t.body}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                    aria-label="Fermer la notification"
                    className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Mobile Bottom Tab Bar (h-14 keeps aggregate sticky height <= 15%) */}
        <nav
          aria-label="Navigation principale mobile"
          className="lg:hidden h-14 shrink-0 bg-white border-t border-slate-200 grid grid-cols-6 items-center z-30"
        >
          <button
            type="button"
            onClick={() => setMobileShowMap(true)}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
              mobileShowMap ? 'text-[#0B6E75]' : 'text-slate-500'
            }`}
          >
            <Navigation className="w-5 h-5" />
            <span>Carte</span>
          </button>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isSelected = !mobileShowMap && activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveTab(item.key);
                  setMobileShowMap(false);
                }}
                className={`relative h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                  isSelected ? 'text-[#0B6E75]' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
                {item.count ? (
                  <span className="absolute top-1.5 right-3 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-bold flex items-center justify-center">
                    {item.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <SosModal
          isOpen={sosModalOpen}
          onClose={() => setSosModalOpen(false)}
          onConfirm={handleSendSos}
          currentLocation={myLocation}
          circleName={circle?.name || 'Familial'}
          zones={zones}
          members={members}
          currentUid={user.uid}
          emergencyNumbers={emergencyNumbers}
          extraContacts={extraContacts}
        />

        <GuideAboutModal
          isOpen={guideModalOpen}
          initialTab={guideInitialTab}
          onClose={() => setGuideModalOpen(false)}
          circleName={circle?.name ?? null}
          userEmail={user.email}
          isSignedIn
        />

        {/* Remote App Lock Overlay (non-owner only; SOS stays accessible) */}
        {Boolean(myMember?.appLocked) && !isOwner && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Application verrouillée"
            className="fixed inset-0 z-50 bg-slate-900/95 backdrop-blur-sm flex items-center justify-center p-6"
          >
            <div className="w-full max-w-sm bg-white rounded-2xl p-6 text-center space-y-4 shadow-2xl">
              <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Application verrouillée
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {myMember?.appLockMessage ||
                    'L’administrateur du cercle a temporairement verrouillé l’accès à GPSFamily sur cet appareil.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSosModalOpen(true)}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 transition-colors cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4" />
                Alerte SOS d’urgence
              </button>
              <p className="text-[11px] text-slate-400">
                Seul l’administrateur peut déverrouiller cet accès.
              </p>
            </div>
          </div>
        )}

        {/* Remote Ringing Overlay */}
        {isRingingForMe && (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Recherche d'appareil"
            className="fixed inset-0 z-[60] bg-red-700/95 backdrop-blur-sm flex items-center justify-center p-6"
          >
            <div className="w-full max-w-sm bg-white rounded-2xl p-6 text-center space-y-4 shadow-2xl">
              <div className="w-14 h-14 rounded-full bg-red-100 text-red-700 flex items-center justify-center mx-auto animate-pulse">
                <Volume2 className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <p className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-red-700">
                  <BellRing className="w-3.5 h-3.5" />
                  Sonnerie à distance
                </p>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Appareil recherché
                </h2>
                <p className="text-xs text-slate-600">
                  {myMember?.ringRequestedBy || 'L’administrateur'} fait sonner cet appareil.
                </p>
                <p className="text-[11px] font-semibold text-red-700 tabular-nums">
                  Arrêt automatique dans {ringCountdown} s
                </p>
              </div>
              <button
                type="button"
                onClick={() => void clearMemberRing(activeCircleId, user.uid)}
                className="w-full py-3 px-4 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 transition-colors cursor-pointer"
              >
                Arrêter maintenant
              </button>
            </div>
          </div>
        )}
      </div>
    </APIProvider>
  );
}

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handler = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <AuthProvider>
        <Workspace />
      </AuthProvider>
      <OfflineIndicator />
    </div>
  );
}
