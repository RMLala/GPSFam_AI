import React, { useState } from 'react';
import {
  BatteryCharging,
  CheckCircle2,
  Crosshair,
  EyeOff,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  Search,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  formatDistance,
  formatRelativeTime,
  getInitials,
  getZonesContainingPoint,
  metersBetween,
} from '../lib/geo';
import type { CircleMember, FamilyEvent, LatLngPoint, SafeZone } from '../types';

interface Props {
  members: CircleMember[];
  currentUid: string;
  myLocation: LatLngPoint | null;
  zones: SafeZone[];
  activeSosEvents: FamilyEvent[];
  gpsStatus: 'idle' | 'locating' | 'active' | 'denied' | 'error';
  gpsError: string | null;
  sharingEnabled: boolean;
  locationLocked: boolean;
  onToggleSharing: (next: boolean) => void;
  onRefreshGps: () => void;
  onToggleManualPick: () => void;
  manualPickActive: boolean;
  onSelectMember: (member: CircleMember) => void;
  onStartRoute: (member: CircleMember) => void;
  onQuickCheckIn: () => Promise<void>;
  onSendStatus: (message: string) => Promise<void>;
  onOpenSos: () => void;
}

type MemberFilterKey = 'all' | 'active' | 'in_zone' | 'paused';

export function MembersPanel({
  members,
  currentUid,
  myLocation,
  zones,
  activeSosEvents,
  gpsStatus,
  gpsError,
  sharingEnabled,
  locationLocked,
  onToggleSharing,
  onRefreshGps,
  onToggleManualPick,
  manualPickActive,
  onSelectMember,
  onStartRoute,
  onQuickCheckIn,
  onSendStatus,
  onOpenSos,
}: Props) {
  const [showStatusForm, setShowStatusForm] = useState(false);
  const [statusDraft, setStatusDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [memberFilter, setMemberFilter] = useState<MemberFilterKey>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const sosUidSet = new Set(activeSosEvents.map((e) => e.actorUid));
  const sortedMembers = [...members].sort((a, b) => {
    const aSos = sosUidSet.has(a.uid) ? 1 : 0;
    const bSos = sosUidSet.has(b.uid) ? 1 : 0;
    if (aSos !== bSos) return bSos - aSos;
    if (a.uid === currentUid) return -1;
    if (b.uid === currentUid) return 1;
    return a.displayName.localeCompare(b.displayName, 'fr');
  });

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredMembers = sortedMembers.filter((member) => {
    const isMe = member.uid === currentUid;
    const hasCoords = typeof member.lat === 'number' && typeof member.lng === 'number';
    const visibleCoords = hasCoords && (member.sharingEnabled || isMe);
    const insideZones = visibleCoords
      ? getZonesContainingPoint({ lat: member.lat!, lng: member.lng! }, zones)
      : [];

    if (memberFilter === 'active' && !member.sharingEnabled) return false;
    if (memberFilter === 'paused' && member.sharingEnabled) return false;
    if (memberFilter === 'in_zone' && insideZones.length === 0) return false;

    if (normalizedSearch) {
      const nameMatch = member.displayName.toLowerCase().includes(normalizedSearch);
      const zoneMatch = insideZones.some((z) => z.name.toLowerCase().includes(normalizedSearch));
      const statusMatch = (member.statusMessage || '').toLowerCase().includes(normalizedSearch);
      if (!nameMatch && !zoneMatch && !statusMatch) return false;
    }
    return true;
  });

  const handleStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusDraft.trim()) return;
    setSending(true);
    try {
      await onSendStatus(statusDraft.trim());
      setStatusDraft('');
      setShowStatusForm(false);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Consent & Live Sharing Control */}
      <div className="p-4 border-b border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-slate-900">
              Partage de ma position
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              {locationLocked
                ? 'Position fixée par l’administrateur'
                : sharingEnabled
                ? gpsStatus === 'locating'
                  ? 'Recherche du signal GPS…'
                  : gpsStatus === 'active'
                  ? 'Visible par ce cercle familial'
                  : 'Activé · En attente d’une position'
                : 'En pause · Invisible pour les autres'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={sharingEnabled}
            aria-label="Partager ma position avec le cercle"
            disabled={locationLocked}
            onClick={() => onToggleSharing(!sharingEnabled)}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
              locationLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
            } ${sharingEnabled ? 'bg-[#0B6E75]' : 'bg-slate-300'}`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                sharingEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center gap-2 mt-3">
          <button
            type="button"
            onClick={onRefreshGps}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-xs font-semibold text-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Crosshair className="w-3.5 h-3.5 text-[#0B6E75]" />
            Actualiser GPS
          </button>
          <button
            type="button"
            onClick={onToggleManualPick}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              manualPickActive
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-800'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            {manualPickActive ? 'Annuler le clic' : 'Placer sur carte'}
          </button>
        </div>

        {gpsError && (
          <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-2.5">
            {gpsError}
          </p>
        )}
      </div>

      {/* Quick Family Actions */}
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => void onQuickCheckIn()}
            className="inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-white border border-slate-200 hover:border-[#0B6E75]/50 text-xs font-semibold text-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>Arrivé(e)</span>
          </button>
          <button
            type="button"
            onClick={() => setShowStatusForm((v) => !v)}
            className="inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-white border border-slate-200 hover:border-[#0B6E75]/50 text-xs font-semibold text-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#0B6E75] shrink-0" />
            <span>Statut</span>
          </button>
          <button
            type="button"
            onClick={onOpenSos}
            className="inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>SOS</span>
          </button>
        </div>

        {showStatusForm && (
          <form onSubmit={(e) => void handleStatusSubmit(e)} className="mt-2.5 flex gap-2">
            <input
              type="text"
              maxLength={140}
              value={statusDraft}
              onChange={(e) => setStatusDraft(e.target.value)}
              placeholder="Ex. En route, j’arrive dans 10 min…"
              className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#0B6E75]/30 focus:border-[#0B6E75]"
            />
            <button
              type="submit"
              disabled={sending || !statusDraft.trim()}
              aria-label="Publier le statut"
              className="px-3 py-2 rounded-lg bg-[#0B6E75] text-white hover:bg-[#09585E] disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        )}
      </div>

      {/* Family Search & Filters */}
      <div className="px-4 py-3 border-b border-slate-200 bg-white space-y-2.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrer par nom, zone ou statut…"
            aria-label="Filtrer les membres de la famille"
            className="w-full pl-8 pr-8 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B6E75]/25 focus:border-[#0B6E75]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Effacer la recherche"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
          {(
            [
              { key: 'all', label: 'Tous' },
              { key: 'active', label: 'Actifs' },
              { key: 'in_zone', label: 'En zone' },
              { key: 'paused', label: 'En pause' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setMemberFilter(item.key)}
              className={`py-1.5 px-1.5 text-[11px] font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                memberFilter === item.key
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Member List */}
      <div className="flex-1 overflow-y-auto panel-scroll divide-y divide-slate-100">
        {filteredMembers.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 space-y-2">
            <p>
              {members.length === 0
                ? 'Aucun membre trouvé dans ce cercle.'
                : 'Aucun membre ne correspond à ce filtre.'}
            </p>
            {(memberFilter !== 'all' || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setMemberFilter('all');
                  setSearchQuery('');
                }}
                className="text-xs font-semibold text-[#0B6E75] hover:underline cursor-pointer"
              >
                Réinitialiser le filtre
              </button>
            )}
          </div>
        ) : (
          filteredMembers.map((member) => {
            const isMe = member.uid === currentUid;
            const isSos = sosUidSet.has(member.uid);
            const hasCoords = typeof member.lat === 'number' && typeof member.lng === 'number';
            const visibleCoords = hasCoords && (member.sharingEnabled || isMe);
            const insideZones = visibleCoords
              ? getZonesContainingPoint({ lat: member.lat!, lng: member.lng! }, zones)
              : [];
            const distanceMeters =
              visibleCoords && myLocation && !isMe
                ? metersBetween(myLocation, { lat: member.lat!, lng: member.lng! })
                : null;

            return (
              <div
                key={member.uid}
                className={`p-4 transition-colors ${
                  isSos ? 'bg-red-50/70' : 'bg-white hover:bg-slate-50/80'
                }`}
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onSelectMember(member)}
                    className="relative shrink-0 cursor-pointer focus:outline-none"
                    aria-label={`Centrer sur ${member.displayName}`}
                  >
                    <div
                      className="w-11 h-11 rounded-full overflow-hidden flex items-center justify-center text-white text-xs font-bold"
                      style={{
                        backgroundColor: isSos ? '#DC2626' : member.color || '#0B6E75',
                        border: `2px solid ${isSos ? '#DC2626' : member.color || '#0B6E75'}`,
                      }}
                    >
                      {member.photoURL ? (
                        <img
                          src={member.photoURL}
                          alt={member.displayName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        getInitials(member.displayName)
                      )}
                    </div>
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectMember(member)}
                        className="font-display text-sm font-bold text-slate-900 truncate hover:text-[#0B6E75] text-left cursor-pointer"
                      >
                        {member.displayName}
                        {isMe ? ' (Moi)' : ''}
                      </button>
                      {isSos && (
                        <span className="text-[11px] font-bold text-red-700 shrink-0">
                          Alerte SOS
                        </span>
                      )}
                    </div>

                    {/* Clean unboxed metadata row */}
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 mt-0.5 tabular-nums">
                      {!member.sharingEnabled && !isMe ? (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <EyeOff className="w-3 h-3" />
                          Partage en pause
                        </span>
                      ) : visibleCoords ? (
                        <>
                          <span>{formatRelativeTime(member.lastLocationAt)}</span>
                          {distanceMeters !== null && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{formatDistance(distanceMeters)}</span>
                            </>
                          )}
                          {typeof member.batteryLevel === 'number' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`inline-flex items-center gap-0.5 ${
                                  member.batteryLevel <= 20 ? 'text-amber-700 font-medium' : ''
                                }`}
                              >
                                <BatteryCharging className="w-3 h-3" />
                                {member.batteryLevel}%
                              </span>
                            </>
                          )}
                        </>
                      ) : (
                        <span>Position non partagée</span>
                      )}
                    </div>

                    {insideZones.length > 0 && (
                      <p className="text-xs font-medium text-[#0B6E75] mt-1">
                        {insideZones.map((z) => z.name).join(' · ')}
                      </p>
                    )}

                    {member.statusMessage && (
                      <p className="text-xs text-slate-700 mt-1.5 leading-snug">
                        « {member.statusMessage} »
                      </p>
                    )}

                    {(visibleCoords || (member.phoneNumber && !isMe)) && (
                      <div className="flex flex-wrap items-center gap-3 mt-2.5">
                        {visibleCoords && (
                          <button
                            type="button"
                            onClick={() => onSelectMember(member)}
                            className="text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
                          >
                            Voir sur carte
                          </button>
                        )}
                        {visibleCoords && !isMe && (
                          <button
                            type="button"
                            onClick={() => onStartRoute(member)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B6E75] hover:text-[#09585E] cursor-pointer"
                          >
                            <Navigation className="w-3 h-3" />
                            Itinéraire
                          </button>
                        )}
                        {member.phoneNumber && !isMe && (
                          <a
                            href={`tel:${member.phoneNumber.replace(/[^+0-9]/g, '')}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-[#0B6E75]"
                          >
                            <Phone className="w-3 h-3" />
                            Appeler
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
