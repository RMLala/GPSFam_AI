import React, { useState } from 'react';
import {
  Bell,
  BellOff,
  LogIn,
  LogOut,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { ZoneAutocomplete } from './ZoneAutocomplete';
import {
  ZONE_CATEGORY_COLORS,
  ZONE_CATEGORY_LABELS,
  type CircleMember,
  type LatLngPoint,
  type SafeZone,
  type ZoneCategory,
} from '../types';
import { getZonesContainingPoint } from '../lib/geo';
import type { SafeZoneInput } from '../lib/familyService';

interface Props {
  zones: SafeZone[];
  members: CircleMember[];
  currentUid: string;
  isOwner: boolean;
  myLocation: LatLngPoint | null;
  draftCenter: LatLngPoint | null;
  draftRadius: number;
  onDraftCenterChange: (point: LatLngPoint | null) => void;
  onDraftRadiusChange: (radius: number) => void;
  onPickModeChange: (active: boolean) => void;
  onSaveZone: (input: SafeZoneInput) => Promise<void>;
  onToggleAlert: (
    zoneId: string,
    field: 'notifyOnEnter' | 'notifyOnExit',
    value: boolean
  ) => Promise<void>;
  onDeleteZone: (zoneId: string) => Promise<void>;
  onFocusZone: (zone: SafeZone) => void;
  onRouteToZone: (zone: SafeZone) => void;
  onTriggerZoneEvent: (zone: SafeZone, direction: 'enter' | 'exit') => Promise<void>;
}

const CATEGORIES: ZoneCategory[] = ['home', 'school', 'work', 'sport', 'other'];

export function ZonesPanel({
  zones,
  members,
  currentUid,
  isOwner,
  myLocation,
  draftCenter,
  draftRadius,
  onDraftCenterChange,
  onDraftRadiusChange,
  onPickModeChange,
  onSaveZone,
  onToggleAlert,
  onDeleteZone,
  onFocusZone,
  onRouteToZone,
  onTriggerZoneEvent,
}: Props) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ZoneCategory>('home');
  const [address, setAddress] = useState('');
  const [notifyOnEnter, setNotifyOnEnter] = useState(true);
  const [notifyOnExit, setNotifyOnExit] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const openCreateForm = () => {
    setEditingId(undefined);
    setName('');
    setCategory('home');
    setAddress('');
    setNotifyOnEnter(true);
    setNotifyOnExit(true);
    setFormError(null);
    onDraftRadiusChange(250);
    onDraftCenterChange(myLocation ?? null);
    setFormOpen(true);
    onPickModeChange(true);
  };

  const openEditForm = (zone: SafeZone) => {
    setEditingId(zone.id);
    setName(zone.name);
    setCategory(zone.category);
    setAddress(zone.address || '');
    setNotifyOnEnter(zone.notifyOnEnter);
    setNotifyOnExit(zone.notifyOnExit);
    setFormError(null);
    onDraftRadiusChange(zone.radiusMeters);
    onDraftCenterChange({ lat: zone.lat, lng: zone.lng });
    setFormOpen(true);
    onPickModeChange(true);
    onFocusZone(zone);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(undefined);
    setFormError(null);
    onDraftCenterChange(null);
    onPickModeChange(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftCenter) {
      setFormError('Recherchez une adresse ou cliquez sur la carte pour placer la zone.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await onSaveZone({
        id: editingId,
        name: name.trim(),
        category,
        address: address.trim() || undefined,
        lat: draftCenter.lat,
        lng: draftCenter.lng,
        radiusMeters: draftRadius,
        notifyOnEnter,
        notifyOnExit,
      });
      closeForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  };

  const membersInsideByZone = (zone: SafeZone): CircleMember[] =>
    members.filter((m) => {
      if (typeof m.lat !== 'number' || typeof m.lng !== 'number') return false;
      if (!m.sharingEnabled && m.uid !== currentUid) return false;
      return getZonesContainingPoint({ lat: m.lat, lng: m.lng }, [zone]).length > 0;
    });

  return (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-slate-200 bg-white flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900">
            Zones sûres & alertes
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {zones.length} {zones.length > 1 ? 'zones configurées' : 'zone configurée'} · Entrée & sortie
          </p>
        </div>
        {!formOpen && (
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B6E75] text-white text-xs font-semibold hover:bg-[#09585E] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Ajouter
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto panel-scroll">
        {formOpen ? (
          <form onSubmit={(e) => void handleSubmit(e)} className="p-4 space-y-4 bg-white">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">
                {editingId ? 'Modifier la zone' : 'Nouvelle zone sûre'}
              </h3>
              <button
                type="button"
                onClick={closeForm}
                aria-label="Fermer le formulaire"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Adresse ou lieu
              </label>
              <ZoneAutocomplete
                initialValue={address}
                locationBias={myLocation}
                onSelect={(place) => {
                  setAddress(place.address);
                  if (!name.trim()) setName(place.name.slice(0, 60));
                  onDraftCenterChange(place.location);
                }}
              />
              <p className="text-[11px] text-slate-500 mt-1">
                {draftCenter
                  ? `Centre sélectionné (${draftCenter.lat.toFixed(4)}, ${draftCenter.lng.toFixed(4)})`
                  : 'Ou cliquez directement sur la carte.'}
              </p>
            </div>

            <div>
              <label htmlFor="zone-name" className="block text-xs font-medium text-slate-700 mb-1">
                Nom de la zone
              </label>
              <input
                id="zone-name"
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex. Maison, École Jean-Jaurès…"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B6E75]/30 focus:border-[#0B6E75]"
              />
            </div>

            <div>
              <p className="text-xs font-medium text-slate-700 mb-1.5">Catégorie</p>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      category === cat
                        ? 'bg-[#0B6E75] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                    }`}
                  >
                    {ZONE_CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="zone-radius" className="font-medium text-slate-700">
                  Rayon de détection
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {draftRadius} m
                </span>
              </div>
              <input
                id="zone-radius"
                type="range"
                min={100}
                max={2000}
                step={50}
                value={draftRadius}
                onChange={(e) => onDraftRadiusChange(Number(e.target.value))}
                className="w-full accent-[#0B6E75]"
              />
              <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                <span>100 m</span>
                <span>1 km</span>
                <span>2 km</span>
              </div>
            </div>

            {/* Zone Alert Toggles */}
            <div className="pt-2 border-t border-slate-100 space-y-2.5">
              <p className="text-xs font-semibold text-slate-800">Alertes de cette zone</p>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs text-slate-700">
                  Alerter à l’entrée d’un membre
                </span>
                <input
                  type="checkbox"
                  checked={notifyOnEnter}
                  onChange={(e) => setNotifyOnEnter(e.target.checked)}
                  className="w-4 h-4 accent-[#0B6E75]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs text-slate-700">
                  Alerter à la sortie d’un membre
                </span>
                <input
                  type="checkbox"
                  checked={notifyOnExit}
                  onChange={(e) => setNotifyOnExit(e.target.checked)}
                  className="w-4 h-4 accent-[#0B6E75]"
                />
              </label>
            </div>

            {formError && (
              <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {formError}
              </p>
            )}

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={closeForm}
                className="flex-1 py-2.5 px-3 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 py-2.5 px-3 rounded-xl bg-[#0B6E75] text-white text-xs font-semibold hover:bg-[#09585E] disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Enregistrement…' : editingId ? 'Mettre à jour' : 'Créer la zone'}
              </button>
            </div>
          </form>
        ) : zones.length === 0 ? (
          <div className="p-8 text-center">
            <MapPin className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <h3 className="font-display text-sm font-bold text-slate-900 mb-1">
              Aucune zone sûre définie
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed mb-4">
              Ajoutez votre maison, l’école ou le travail pour être averti automatiquement lors des
              entrées et sorties de votre famille.
            </p>
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0B6E75] text-white text-xs font-semibold hover:bg-[#09585E] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Créer ma première zone
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {zones.map((zone) => {
              const color = ZONE_CATEGORY_COLORS[zone.category] || '#0B6E75';
              const inside = membersInsideByZone(zone);
              const canDelete = isOwner || zone.createdBy === currentUid;

              return (
                <div key={zone.id} className="p-4 bg-white">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onFocusZone(zone)}
                        className="font-display text-sm font-bold text-slate-900 hover:text-[#0B6E75] text-left cursor-pointer flex items-center gap-2"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: color }}
                        />
                        <span className="truncate">{zone.name}</span>
                      </button>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {ZONE_CATEGORY_LABELS[zone.category]} · Rayon {zone.radiusMeters} m
                      </p>
                      {zone.address && (
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">{zone.address}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditForm(zone)}
                        aria-label={`Modifier ${zone.name}`}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => void onDeleteZone(zone.id)}
                          aria-label={`Supprimer ${zone.name}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Who is currently inside */}
                  <p className="text-xs mt-2 text-slate-600">
                    {inside.length > 0 ? (
                      <>
                        Présent(s) :{' '}
                        <span className="font-semibold text-slate-900">
                          {inside.map((m) => m.displayName.split(' ')[0]).join(', ')}
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-400">Aucun membre actuellement dans la zone</span>
                    )}
                  </p>

                  {/* Interactive Zone Alert Toggles */}
                  <div className="flex items-center gap-2 mt-3">
                    <button
                      type="button"
                      onClick={() =>
                        void onToggleAlert(zone.id, 'notifyOnEnter', !zone.notifyOnEnter)
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        zone.notifyOnEnter
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border border-transparent hover:bg-slate-200/70'
                      }`}
                    >
                      {zone.notifyOnEnter ? (
                        <Bell className="w-3 h-3" />
                      ) : (
                        <BellOff className="w-3 h-3" />
                      )}
                      Alerte entrée
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void onToggleAlert(zone.id, 'notifyOnExit', !zone.notifyOnExit)
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        zone.notifyOnExit
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'bg-slate-100 text-slate-500 border border-transparent hover:bg-slate-200/70'
                      }`}
                    >
                      {zone.notifyOnExit ? (
                        <Bell className="w-3 h-3" />
                      ) : (
                        <BellOff className="w-3 h-3" />
                      )}
                      Alerte sortie
                    </button>
                  </div>

                  {/* Manual Zone Check-in / Exit & Route */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-3 pt-2.5 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => void onTriggerZoneEvent(zone, 'enter')}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                    >
                      <LogIn className="w-3 h-3" />
                      Signaler arrivée
                    </button>
                    <button
                      type="button"
                      onClick={() => void onTriggerZoneEvent(zone, 'exit')}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:text-amber-800 cursor-pointer"
                    >
                      <LogOut className="w-3 h-3" />
                      Signaler départ
                    </button>
                    <button
                      type="button"
                      onClick={() => onRouteToZone(zone)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B6E75] hover:text-[#09585E] cursor-pointer ml-auto"
                    >
                      <Navigation className="w-3 h-3" />
                      Itinéraire
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
