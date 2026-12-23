import { useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  LogIn,
  LogOut,
  MapPin,
  MessageSquare,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { formatClockTime, formatRelativeTime } from '../lib/geo';
import type { FamilyEvent } from '../types';

interface Props {
  events: FamilyEvent[];
  currentUid: string;
  isOwner: boolean;
  notificationsEnabled: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
  onEnableNotifications: () => Promise<void>;
  onResolveEvent: (eventId: string) => Promise<void>;
  onDeleteEvent: (eventId: string) => Promise<void>;
  onFocusEventLocation: (event: FamilyEvent) => void;
  onQuickCheckIn: () => Promise<void>;
  onOpenSos: () => void;
}

type FilterKey = 'all' | 'zones' | 'checkins' | 'sos';

export function AlertsPanel({
  events,
  currentUid,
  isOwner,
  notificationsEnabled,
  notificationPermission,
  onEnableNotifications,
  onResolveEvent,
  onDeleteEvent,
  onFocusEventLocation,
  onQuickCheckIn,
  onOpenSos,
}: Props) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [unresolvedOnly, setUnresolvedOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const actorOptions = Array.from(
    new Map(events.map((ev) => [ev.actorUid, ev.actorName])).entries()
  ).map(([uid, name]) => ({ uid, name }));

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filtered = events.filter((ev) => {
    if (filter === 'zones' && ev.type !== 'zone_enter' && ev.type !== 'zone_exit') return false;
    if (filter === 'checkins' && ev.type !== 'checkin' && ev.type !== 'status') return false;
    if (filter === 'sos' && ev.type !== 'sos') return false;
    if (memberFilter !== 'all' && ev.actorUid !== memberFilter) return false;
    if (unresolvedOnly && ev.resolved) return false;
    if (normalizedSearch) {
      const hay = `${ev.actorName} ${ev.message} ${ev.placeName || ''}`.toLowerCase();
      if (!hay.includes(normalizedSearch)) return false;
    }
    return true;
  });

  const activeSosCount = events.filter((e) => e.type === 'sos' && !e.resolved).length;
  const unresolvedZoneEvents = events.filter(
    (e) => !e.resolved && (e.type === 'zone_enter' || e.type === 'zone_exit')
  );

  const handleMarkAllZonesSeen = async () => {
    for (const ev of unresolvedZoneEvents) {
      await onResolveEvent(ev.id);
    }
  };

  const renderEventIcon = (type: FamilyEvent['type']) => {
    switch (type) {
      case 'sos':
        return <ShieldAlert className="w-4 h-4 text-red-600" />;
      case 'zone_enter':
        return <LogIn className="w-4 h-4 text-emerald-700" />;
      case 'zone_exit':
        return <LogOut className="w-4 h-4 text-amber-700" />;
      case 'checkin':
        return <CheckCircle2 className="w-4 h-4 text-[#0B6E75]" />;
      case 'status':
        return <MessageSquare className="w-4 h-4 text-slate-600" />;
    }
  };

  const renderEventLabel = (type: FamilyEvent['type']) => {
    switch (type) {
      case 'sos':
        return 'Alerte SOS';
      case 'zone_enter':
        return 'Entrée de zone';
      case 'zone_exit':
        return 'Sortie de zone';
      case 'checkin':
        return 'Check-in';
      case 'status':
        return 'Statut';
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-slate-200 bg-white space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              Alertes & activité
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {events.length} {events.length > 1 ? 'événements récents' : 'événement récent'}
              {activeSosCount > 0 ? ` · ${activeSosCount} SOS actif` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSos}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            SOS
          </button>
        </div>

        {/* Browser notification opt-in */}
        {notificationPermission !== 'unsupported' && (
          <div className="flex items-center justify-between gap-3 py-2 px-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-2 min-w-0">
              {notificationsEnabled && notificationPermission === 'granted' ? (
                <BellRing className="w-4 h-4 text-[#0B6E75] shrink-0" />
              ) : (
                <Bell className="w-4 h-4 text-slate-500 shrink-0" />
              )}
              <span className="text-xs text-slate-700 truncate">
                {notificationsEnabled && notificationPermission === 'granted'
                  ? 'Notifications d’alertes actives'
                  : notificationPermission === 'denied'
                  ? 'Notifications bloquées dans le navigateur'
                  : 'Activer les alertes navigateur'}
              </span>
            </div>
            {notificationPermission !== 'denied' && (
              <button
                type="button"
                onClick={() => void onEnableNotifications()}
                className="text-xs font-semibold text-[#0B6E75] hover:text-[#09585E] cursor-pointer whitespace-nowrap shrink-0"
              >
                {notificationsEnabled && notificationPermission === 'granted' ? 'Désactiver' : 'Activer'}
              </button>
            )}
          </div>
        )}

        {/* Search + member filter */}
        <div className="flex gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher alerte, lieu…"
              aria-label="Rechercher dans les alertes"
              className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B6E75]/25 focus:border-[#0B6E75]"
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
          {actorOptions.length > 1 && (
            <select
              aria-label="Filtrer par membre"
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value)}
              className="max-w-[130px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700 focus:outline-none focus:border-[#0B6E75]"
            >
              <option value="all">Tous</option>
              {actorOptions.map((a) => (
                <option key={a.uid} value={a.uid}>
                  {a.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Category segmented control */}
        <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
          {(
            [
              { key: 'all', label: 'Tout' },
              { key: 'zones', label: 'Zones' },
              { key: 'checkins', label: 'Check-ins' },
              { key: 'sos', label: 'SOS' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className={`py-1.5 px-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                filter === item.key
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={unresolvedOnly}
              onChange={(e) => setUnresolvedOnly(e.target.checked)}
              className="w-3.5 h-3.5 accent-[#0B6E75]"
            />
            Non résolues uniquement
          </label>
          {unresolvedZoneEvents.length > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAllZonesSeen()}
              className="font-semibold text-[#0B6E75] hover:underline cursor-pointer"
            >
              Tout marquer vu
            </button>
          )}
        </div>
      </div>

      {/* Events Feed */}
      <div className="flex-1 overflow-y-auto panel-scroll divide-y divide-slate-100">
        {filtered.length === 0 ? (
          <div className="p-8 text-center">
            <Bell className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <h3 className="font-display text-sm font-bold text-slate-900 mb-1">
              Aucune alerte dans cette vue
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed mb-4">
              {events.length === 0
                ? 'Les entrées et sorties de zones sûres, vos check-ins et les alertes SOS apparaîtront ici en temps réel.'
                : 'Aucune alerte ne correspond aux filtres sélectionnés.'}
            </p>
            {events.length > 0 && (filter !== 'all' || memberFilter !== 'all' || unresolvedOnly || searchQuery) ? (
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                  setMemberFilter('all');
                  setUnresolvedOnly(false);
                  setSearchQuery('');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Réinitialiser les filtres
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onQuickCheckIn()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B6E75] text-white text-xs font-semibold hover:bg-[#09585E] cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                Envoyer un check-in
              </button>
            )}
          </div>
        ) : (
          filtered.map((ev) => {
            const isActiveSos = ev.type === 'sos' && !ev.resolved;
            const canDelete = isOwner || ev.actorUid === currentUid;
            const hasCoords = typeof ev.lat === 'number' && typeof ev.lng === 'number';

            return (
              <div
                key={ev.id}
                className={`p-4 ${isActiveSos ? 'bg-red-50/75' : 'bg-white'}`}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 shrink-0">{renderEventIcon(ev.type)}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {ev.actorName}{' '}
                        <span className="font-normal text-slate-500">
                          · {renderEventLabel(ev.type)}
                        </span>
                      </p>
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        {formatClockTime(ev.createdAt)}
                      </span>
                    </div>

                    <p className="text-sm text-slate-800 mt-1 leading-snug">{ev.message}</p>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 mt-1.5">
                      <span>{formatRelativeTime(ev.createdAt)}</span>
                      {ev.placeName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-slate-700">{ev.placeName}</span>
                        </>
                      )}
                      {ev.resolved && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 font-medium inline-flex items-center gap-0.5">
                            <Check className="w-3 h-3" /> Résolu
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 mt-2.5">
                      {hasCoords && (
                        <button
                          type="button"
                          onClick={() => onFocusEventLocation(ev)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B6E75] hover:text-[#09585E] cursor-pointer"
                        >
                          <MapPin className="w-3 h-3" />
                          Localiser
                        </button>
                      )}
                      {!ev.resolved && (ev.type === 'sos' || ev.type === 'zone_enter' || ev.type === 'zone_exit') && (
                        <button
                          type="button"
                          onClick={() => void onResolveEvent(ev.id)}
                          className={`inline-flex items-center gap-1 text-xs font-semibold cursor-pointer ${
                            isActiveSos
                              ? 'text-red-700 hover:text-red-800'
                              : 'text-slate-700 hover:text-slate-900'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                          {isActiveSos ? 'Marquer résolu' : 'Vu'}
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => void onDeleteEvent(ev.id)}
                          aria-label="Supprimer cet événement"
                          className="text-slate-400 hover:text-red-700 cursor-pointer ml-auto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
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
