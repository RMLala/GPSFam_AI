import React, { useEffect, useState } from 'react';
import {
  BellRing,
  BookOpen,
  Check,
  Copy,
  Info,
  KeyRound,
  LocateFixed,
  Lock,
  LogOut,
  Pencil,
  Phone,
  Plus,
  Settings2,
  Shield,
  Trash2,
  Unlock,
  UserMinus,
  Users,
} from 'lucide-react';
import { getInitials } from '../lib/geo';
import { APPFORGE_V3_CONFIG } from '../lib/appforgeConfig';
import { InfoTip } from './InfoTip';
import type { GuideAboutTab } from './GuideAboutModal';
import {
  DEFAULT_EMERGENCY_NUMBERS,
  type AdminRequest,
  type AdminRequestType,
  type Circle,
  type CircleContact,
  type CircleMember,
  type UserMembership,
} from '../types';

interface Props {
  circle: Circle | null;
  memberships: UserMembership[];
  members: CircleMember[];
  emergencyNumbers: CircleContact[];
  extraContacts: CircleContact[];
  adminRequests: AdminRequest[];
  currentUid: string;
  userEmail?: string | null;
  onSelectCircle: (circleId: string) => void;
  onCreateCircle: (name: string) => Promise<void>;
  onJoinCircle: (code: string) => Promise<void>;
  onRenameCircle: (name: string) => Promise<void>;
  onUpdateAdminSettings: (settings: {
    lockLocationSharing?: boolean;
    preventMemberLeave?: boolean;
    requireAdminForSignOut?: boolean;
  }) => Promise<void>;
  onCreateAdminRequest: (type: AdminRequestType) => Promise<void>;
  onDecideAdminRequest: (request: AdminRequest, decision: 'approved' | 'rejected') => Promise<void>;
  onDeleteAdminRequest: (requestId: string) => Promise<void>;
  onUpdateMyPhone: (phone: string) => Promise<void>;
  onSaveEmergencyNumber: (input: { id?: string; label: string; phone: string }) => Promise<void>;
  onDeleteEmergencyNumber: (id: string) => Promise<void>;
  onLoadDefaultEmergencyNumbers: () => Promise<void>;
  onSaveExtraContact: (input: { id?: string; label: string; phone: string }) => Promise<void>;
  onDeleteExtraContact: (id: string) => Promise<void>;
  onLeaveCircle: () => Promise<void>;
  onRemoveMember: (memberUid: string) => Promise<void>;
  onRenameMember: (memberUid: string, name: string) => Promise<void>;
  onUpdateMemberPhone: (memberUid: string, phone: string) => Promise<void>;
  onUpdateMemberRole: (memberUid: string, role: 'owner' | 'co_admin' | 'member') => Promise<void>;
  onTriggerMemberRing: (memberUid: string) => Promise<void>;
  onClearMemberRing: (memberUid: string) => Promise<void>;
  onToggleMemberAppLock: (memberUid: string, locked: boolean) => Promise<void>;
  onRequestMemberGpsPing: (memberUid: string) => Promise<void>;
  onClearMyLocation: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onOpenGuide?: (tab: GuideAboutTab) => void;
}

export function CirclePanel({
  circle,
  memberships,
  members,
  emergencyNumbers,
  extraContacts,
  adminRequests,
  currentUid,
  userEmail,
  onSelectCircle,
  onCreateCircle,
  onJoinCircle,
  onRenameCircle,
  onUpdateAdminSettings,
  onCreateAdminRequest,
  onDecideAdminRequest,
  onDeleteAdminRequest,
  onUpdateMyPhone,
  onSaveEmergencyNumber,
  onDeleteEmergencyNumber,
  onLoadDefaultEmergencyNumbers,
  onSaveExtraContact,
  onDeleteExtraContact,
  onLeaveCircle,
  onRemoveMember,
  onRenameMember,
  onUpdateMemberPhone,
  onUpdateMemberRole,
  onTriggerMemberRing,
  onClearMemberRing,
  onToggleMemberAppLock,
  onRequestMemberGpsPing,
  onClearMyLocation,
  onSignOut,
  onOpenGuide,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [actionMode, setActionMode] = useState<'none' | 'create' | 'join' | 'rename'>('none');
  const [inputValue, setInputValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const myMember = members.find((m) => m.uid === currentUid) ?? null;
  const [myPhoneDraft, setMyPhoneDraft] = useState(myMember?.phoneNumber || '');
  const [savingPhone, setSavingPhone] = useState(false);

  const [editingMemberUid, setEditingMemberUid] = useState<string | null>(null);
  const [memberNameDraft, setMemberNameDraft] = useState('');
  const [memberPhoneDraft, setMemberPhoneDraft] = useState('');
  const [savingMemberEdit, setSavingMemberEdit] = useState(false);

  useEffect(() => {
    setMyPhoneDraft(myMember?.phoneNumber || '');
  }, [myMember?.phoneNumber]);

  // Extra contacts form state
  const [contactFormOpen, setContactFormOpen] = useState(false);
  const [contactLabel, setContactLabel] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [editingContactId, setEditingContactId] = useState<string | undefined>(undefined);

  // Official emergency numbers form state (owner only)
  const [emgFormOpen, setEmgFormOpen] = useState(false);
  const [emgLabel, setEmgLabel] = useState('');
  const [emgPhone, setEmgPhone] = useState('');
  const [editingEmgId, setEditingEmgId] = useState<string | undefined>(undefined);

  const isOwner = circle?.ownerId === currentUid;
  const locationLockedForMe = Boolean(circle?.lockLocationSharing && !isOwner);
  const leavePreventedForMe = Boolean(circle?.preventMemberLeave && !isOwner);
  const signOutLockedForMe = Boolean(circle?.requireAdminForSignOut && !isOwner);

  const pendingRequests = adminRequests.filter((r) => r.status === 'pending');
  const myPendingClearReq = adminRequests.find(
    (r) => r.requesterUid === currentUid && r.type === 'clear_location' && r.status === 'pending'
  );
  const myPendingSignOutReq = adminRequests.find(
    (r) => r.requesterUid === currentUid && r.type === 'sign_out' && r.status === 'pending'
  );
  const myApprovedSignOutReq = adminRequests.find(
    (r) => r.requesterUid === currentUid && r.type === 'sign_out' && r.status === 'approved'
  );
  const myRejectedSignOutReq = adminRequests.find(
    (r) => r.requesterUid === currentUid && r.type === 'sign_out' && r.status === 'rejected'
  );
  const myRejectedClearReq = adminRequests.find(
    (r) => r.requesterUid === currentUid && r.type === 'clear_location' && r.status === 'rejected'
  );

  const displayedEmergencyNumbers =
    emergencyNumbers.length > 0 ? emergencyNumbers : DEFAULT_EMERGENCY_NUMBERS;
  const usingDefaultEmergency = emergencyNumbers.length === 0;

  const handleCopyCode = async () => {
    if (!circle?.inviteCode) return;
    try {
      await navigator.clipboard.writeText(circle.inviteCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setFeedback(`Code à partager : ${circle.inviteCode}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      if (actionMode === 'create') {
        await onCreateCircle(inputValue.trim());
      } else if (actionMode === 'join') {
        await onJoinCircle(inputValue.trim());
      } else if (actionMode === 'rename') {
        await onRenameCircle(inputValue.trim());
      }
      setActionMode('none');
      setInputValue('');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Action impossible.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMyPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPhone(true);
    setFeedback(null);
    try {
      await onUpdateMyPhone(myPhoneDraft);
      setFeedback('Numéro de téléphone enregistré et visible dans les SOS du cercle.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Enregistrement impossible.');
    } finally {
      setSavingPhone(false);
    }
  };

  const handleSubmitExtraContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await onSaveExtraContact({
        id: editingContactId,
        label: contactLabel.trim(),
        phone: contactPhone.trim(),
      });
      setContactFormOpen(false);
      setEditingContactId(undefined);
      setContactLabel('');
      setContactPhone('');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Impossible d’enregistrer ce numéro.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitEmergencyNumber = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await onSaveEmergencyNumber({
        id: editingEmgId,
        label: emgLabel.trim(),
        phone: emgPhone.trim(),
      });
      setEmgFormOpen(false);
      setEditingEmgId(undefined);
      setEmgLabel('');
      setEmgPhone('');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Impossible d’enregistrer ce secours.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto panel-scroll bg-white">
      {/* Circle Switcher */}
      <div className="p-4 border-b border-slate-200 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-bold text-slate-900">
            Cercle familial
          </h2>
          <div className="flex items-center gap-2">
            {(isOwner || !circle) && (
              <button
                type="button"
                onClick={() => {
                  setActionMode('create');
                  setInputValue('');
                  setFeedback(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B6E75] hover:text-[#09585E] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Nouveau
              </button>
            )}
            {!leavePreventedForMe && (
              <button
                type="button"
                onClick={() => {
                  setActionMode('join');
                  setInputValue('');
                  setFeedback(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Rejoindre
              </button>
            )}
          </div>
        </div>

        {memberships.length > 1 && (
          <select
            aria-label="Choisir le cercle actif"
            value={circle?.id || ''}
            onChange={(e) => onSelectCircle(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#0B6E75]/30 focus:border-[#0B6E75]"
          >
            {memberships.map((m) => (
              <option key={m.circleId} value={m.circleId}>
                {m.circleName}
              </option>
            ))}
          </select>
        )}

        {actionMode !== 'none' && (
          <form onSubmit={(e) => void handleSubmit(e)} className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
            <p className="text-xs font-semibold text-slate-800">
              {actionMode === 'create'
                ? 'Créer un nouveau cercle'
                : actionMode === 'join'
                ? 'Rejoindre avec un code'
                : 'Renommer ce cercle'}
            </p>
            <input
              type="text"
              required
              minLength={actionMode === 'join' ? 6 : 2}
              maxLength={actionMode === 'join' ? 12 : 60}
              value={inputValue}
              onChange={(e) =>
                setInputValue(actionMode === 'join' ? e.target.value.toUpperCase() : e.target.value)
              }
              placeholder={actionMode === 'join' ? 'Code ex. AB3K9P2M' : 'Ex. Famille Dupont'}
              className={`w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white ${
                actionMode === 'join' ? 'font-mono tracking-widest uppercase' : ''
              }`}
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setActionMode('none')}
                className="flex-1 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 bg-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 py-1.5 rounded-lg bg-[#0B6E75] text-white text-xs font-semibold hover:bg-[#09585E] disabled:opacity-60 cursor-pointer"
              >
                Valider
              </button>
            </div>
          </form>
        )}

        {feedback && (
          <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            {feedback}
          </p>
        )}
      </div>

      {/* Invite Code Box */}
      {circle && (
        <div className="p-4 border-b border-slate-200">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs font-medium text-slate-500">Code d’invitation</p>
            {isOwner && (
              <button
                type="button"
                onClick={() => {
                  setActionMode('rename');
                  setInputValue(circle.name);
                }}
                className="text-xs font-medium text-[#0B6E75] hover:underline cursor-pointer"
              >
                Renommer
              </button>
            )}
          </div>
          <div className="flex items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 mt-1.5">
            <span className="font-mono text-lg font-semibold tracking-widest text-slate-900 tabular-nums">
              {circle.inviteCode}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copié' : 'Copier'}
            </button>
          </div>
        </div>
      )}

      {/* My Phone Number */}
      <div className="p-4 border-b border-slate-200">
        <label htmlFor="my-phone" className="flex items-center gap-1.5 text-xs font-bold text-slate-900 mb-2">
          <Phone className="w-3.5 h-3.5 text-[#0B6E75]" />
          Mon numéro de téléphone (affiché dans SOS)
        </label>
        <form onSubmit={(e) => void handleSaveMyPhone(e)} className="flex gap-2">
          <input
            id="my-phone"
            type="tel"
            maxLength={30}
            value={myPhoneDraft}
            onChange={(e) => setMyPhoneDraft(e.target.value)}
            placeholder="Ex. +33 6 12 34 56 78"
            className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B6E75]/30 focus:border-[#0B6E75]"
          />
          <button
            type="submit"
            disabled={savingPhone}
            className="px-3.5 py-2 rounded-lg bg-[#0B6E75] text-white text-xs font-semibold hover:bg-[#09585E] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            {savingPhone ? '…' : 'Enregistrer'}
          </button>
        </form>
      </div>

      {/* Roster */}
      <div className="p-4 border-b border-slate-200">
        <div className="flex items-center gap-1.5 mb-3">
          <Users className="w-4 h-4 text-slate-500" />
          <h3 className="font-display text-xs font-bold text-slate-900">
            Membres ({members.length})
          </h3>
        </div>
        <div className="space-y-3">
          {members.map((m) => {
            const canRename = isOwner || m.uid === currentUid;
            const isEditingThis = editingMemberUid === m.uid;

            return (
              <div key={m.uid} className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center text-white text-[11px] font-bold shrink-0"
                      style={{ backgroundColor: m.color || '#0B6E75' }}
                    >
                      {m.photoURL ? (
                        <img
                          src={m.photoURL}
                          alt={m.displayName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        getInitials(m.displayName)
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {m.displayName}
                        {m.uid === currentUid ? ' (Moi)' : ''}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {m.role === 'owner'
                          ? 'Administrateur'
                          : m.role === 'co_admin'
                          ? 'Co-administrateur'
                          : 'Membre'}{' '}
                        · {m.sharingEnabled ? 'Partage actif' : 'Partage en pause'}
                        {m.appLocked ? ' · Verrouillé' : ''}
                        {m.ringRequestedAt ? ' · Sonnerie' : ''}
                      </p>
                      {m.phoneNumber && (
                        <a
                          href={`tel:${m.phoneNumber.replace(/[^+0-9]/g, '')}`}
                          className="inline-flex items-center gap-1 text-[11px] font-mono text-[#0B6E75] hover:underline mt-0.5"
                        >
                          <Phone className="w-3 h-3" />
                          {m.phoneNumber}
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {canRename && !m.phoneNumber && !isEditingThis && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMemberUid(m.uid);
                          setMemberNameDraft(m.displayName);
                          setMemberPhoneDraft('');
                        }}
                        className="px-2 py-1 rounded-lg bg-slate-100 text-[11px] font-semibold text-[#0B6E75] hover:bg-slate-200 cursor-pointer whitespace-nowrap"
                      >
                        + Tél.
                      </button>
                    )}
                    {canRename && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditingThis) {
                            setEditingMemberUid(null);
                          } else {
                            setEditingMemberUid(m.uid);
                            setMemberNameDraft(m.displayName);
                            setMemberPhoneDraft(m.phoneNumber || '');
                          }
                        }}
                        aria-label={`Modifier ${m.displayName}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {isOwner && m.uid !== currentUid && (
                      <button
                        type="button"
                        onClick={() => void onRemoveMember(m.uid)}
                        aria-label={`Retirer ${m.displayName}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                      >
                        <UserMinus className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {isEditingThis && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setSavingMemberEdit(true);
                      setFeedback(null);
                      try {
                        const cleanName = memberNameDraft.trim();
                        const cleanPhone = memberPhoneDraft.trim();
                        if (cleanName !== m.displayName) {
                          await onRenameMember(m.uid, cleanName);
                        }
                        if (cleanPhone !== (m.phoneNumber || '')) {
                          await onUpdateMemberPhone(m.uid, cleanPhone);
                        }
                        setEditingMemberUid(null);
                      } catch (err) {
                        setFeedback(err instanceof Error ? err.message : 'Impossible de mettre à jour ce membre.');
                      } finally {
                        setSavingMemberEdit(false);
                      }
                    }}
                    className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 ml-10 space-y-2"
                  >
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                        Nom du membre
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={memberNameDraft}
                        onChange={(e) => setMemberNameDraft(e.target.value)}
                        placeholder="Nom affiché"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900 bg-white focus:outline-none focus:border-[#0B6E75]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                        Téléphone (affiché dans SOS)
                      </label>
                      <input
                        type="tel"
                        maxLength={30}
                        value={memberPhoneDraft}
                        onChange={(e) => setMemberPhoneDraft(e.target.value)}
                        placeholder="Ex. +33 6 12 34 56 78"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono text-slate-900 bg-white focus:outline-none focus:border-[#0B6E75]"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingMemberUid(null)}
                        className="flex-1 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        disabled={savingMemberEdit}
                        className="flex-1 py-1.5 rounded-lg bg-[#0B6E75] text-white text-xs font-semibold hover:bg-[#09585E] disabled:opacity-60 cursor-pointer"
                      >
                        {savingMemberEdit ? '…' : 'Enregistrer'}
                      </button>
                    </div>
                  </form>
                )}
                {isOwner && m.uid !== currentUid && !isEditingThis && (
                  <div className="flex flex-wrap items-center gap-1.5 pl-10">
                    <button
                      type="button"
                      onClick={() =>
                        void (m.ringRequestedAt
                          ? onClearMemberRing(m.uid)
                          : onTriggerMemberRing(m.uid))
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                        m.ringRequestedAt
                          ? 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <BellRing className="w-3 h-3" />
                      {m.ringRequestedAt ? 'Arrêter sonnerie' : 'Faire sonner'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onToggleMemberAppLock(m.uid, !m.appLocked)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                        m.appLocked
                          ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {m.appLocked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                      {m.appLocked ? 'Déverrouiller' : 'Verrouiller'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onRequestMemberGpsPing(m.uid)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-[#0B6E75] hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <LocateFixed className="w-3 h-3" />
                      GPS
                    </button>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateMemberRole(
                            m.uid,
                            m.role === 'co_admin' ? 'member' : 'co_admin'
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer transition-colors"
                      >
                        {m.role === 'co_admin' ? 'Rétrograder membre' : 'Promouvoir co-admin'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Extra Contacts for SOS */}
      <div className="p-4 border-b border-slate-200 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Phone className="w-4 h-4 text-[#0B6E75]" />
            <h3 className="font-display text-xs font-bold text-slate-900">
              Autres numéros utiles ({extraContacts.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingContactId(undefined);
              setContactLabel('');
              setContactPhone('');
              setContactFormOpen((v) => !v);
            }}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B6E75] hover:text-[#09585E] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Ajouter
          </button>
        </div>

        <p className="text-[11px] text-slate-500">
          Ces numéros apparaissent également dans la fenêtre SOS (médecin, voisin, proche…).
        </p>

        {contactFormOpen && (
          <form
            onSubmit={(e) => void handleSubmitExtraContact(e)}
            className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2"
          >
            <input
              type="text"
              required
              minLength={2}
              maxLength={60}
              value={contactLabel}
              onChange={(e) => setContactLabel(e.target.value)}
              placeholder="Nom (ex. Médecin, Mamie, Voisin)"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            />
            <input
              type="tel"
              required
              minLength={2}
              maxLength={30}
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="Numéro (ex. +33 6 00 00 00 00)"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono bg-white"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setContactFormOpen(false)}
                className="flex-1 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 py-1.5 rounded-lg bg-[#0B6E75] text-white text-xs font-semibold hover:bg-[#09585E] disabled:opacity-60 cursor-pointer"
              >
                Enregistrer
              </button>
            </div>
          </form>
        )}

        {extraContacts.length > 0 && (
          <div className="divide-y divide-slate-100">
            {extraContacts.map((c) => {
              const canManage = isOwner || c.createdBy === currentUid;
              return (
                <div key={c.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{c.label}</p>
                    <a
                      href={`tel:${c.phone.replace(/[^+0-9]/g, '')}`}
                      className="text-xs font-mono text-[#0B6E75] hover:underline"
                    >
                      {c.phone}
                    </a>
                  </div>
                  {canManage && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingContactId(c.id);
                          setContactLabel(c.label);
                          setContactPhone(c.phone);
                          setContactFormOpen(true);
                        }}
                        aria-label={`Modifier ${c.label}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteExtraContact(c.id)}
                        aria-label={`Supprimer ${c.label}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Administration Section (Owner Only) */}
      {isOwner && circle && (
        <div className="p-4 border-b border-slate-200 space-y-4 bg-slate-50/50">
          <div className="flex items-center gap-1.5">
            <Settings2 className="w-4 h-4 text-[#0B6E75]" />
            <h3 className="font-display text-xs font-bold text-slate-900">
              Administration du cercle
            </h3>
          </div>

          {/* Lock location sharing toggle */}
          <label className="flex items-start justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5">
                Fixer la localisation des membres
                <InfoTip
                  label="Fixer la localisation"
                  content="Empêche les autres membres de couper leur partage GPS ou d’effacer leur position sans votre validation."
                  align="left"
                />
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                Empêche les membres de couper le partage GPS ou d’effacer leur position.
              </p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(circle.lockLocationSharing)}
              onChange={(e) =>
                void onUpdateAdminSettings({ lockLocationSharing: e.target.checked })
              }
              className="w-4 h-4 mt-0.5 accent-[#0B6E75] shrink-0"
            />
          </label>

          {/* Prevent member leave toggle */}
          <label className="flex items-start justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5">
                Ne pas autoriser les membres à quitter le cercle
                <InfoTip
                  label="Interdire le départ"
                  content="Retire le bouton « Quitter le cercle » pour les membres standards. Vous seul pouvez retirer un membre."
                  align="left"
                />
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                Seul l’administrateur peut retirer un membre.
              </p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(circle.preventMemberLeave)}
              onChange={(e) =>
                void onUpdateAdminSettings({ preventMemberLeave: e.target.checked })
              }
              className="w-4 h-4 mt-0.5 accent-[#0B6E75] shrink-0"
            />
          </label>

          {/* Require admin approval for sign-out toggle */}
          <label className="flex items-start justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5">
                Autorisation admin requise pour se déconnecter
                <InfoTip
                  label="Déconnexion encadrée"
                  content="Lorsqu’un membre souhaite se déconnecter, une demande arrive ici. Il ne pourra fermer sa session qu’après votre accord."
                  align="left"
                />
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                Les membres devront envoyer une demande avant d’utiliser « Se déconnecter » dans l’application.
              </p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(circle.requireAdminForSignOut)}
              onChange={(e) =>
                void onUpdateAdminSettings({ requireAdminForSignOut: e.target.checked })
              }
              className="w-4 h-4 mt-0.5 accent-[#0B6E75] shrink-0"
            />
          </label>

          {/* Pending authorization requests inbox (Owner Only) */}
          {pendingRequests.length > 0 && (
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <p className="text-xs font-bold text-amber-800">
                Demandes en attente ({pendingRequests.length})
              </p>
              <div className="space-y-2">
                {pendingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 space-y-2"
                  >
                    <p className="text-xs text-amber-950 leading-snug">
                      <span className="font-semibold">{req.requesterName}</span> demande l’autorisation de{' '}
                      <span className="font-semibold">
                        {req.type === 'sign_out'
                          ? 'se déconnecter'
                          : 'effacer sa position enregistrée'}
                      </span>
                      .
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void onDecideAdminRequest(req, 'rejected')}
                        className="flex-1 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Refuser
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDecideAdminRequest(req, 'approved')}
                        className="flex-1 py-1.5 rounded-lg bg-[#0B6E75] text-white text-xs font-semibold hover:bg-[#09585E] cursor-pointer"
                      >
                        {req.type === 'clear_location' ? 'Autoriser & effacer' : 'Autoriser'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Customizable Official Emergency Numbers */}
          <div className="pt-3 border-t border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5">
                Secours officiels (SOS)
                <InfoTip
                  label="Secours officiels"
                  content="Adaptez ces numéros à votre pays (ex. 117 Police, 118 Pompiers à Madagascar ou 112 en Europe). Ils s’affichent dans l’écran Alerte SOS."
                  align="left"
                />
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingEmgId(undefined);
                  setEmgLabel('');
                  setEmgPhone('');
                  setEmgFormOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B6E75] hover:text-[#09585E] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Ajouter
              </button>
            </div>

            {usingDefaultEmergency && (
              <div className="text-[11px] text-slate-600 flex items-center justify-between gap-2">
                <span>Valeurs par défaut (France).</span>
                <button
                  type="button"
                  onClick={() => void onLoadDefaultEmergencyNumbers()}
                  className="text-[#0B6E75] font-semibold hover:underline cursor-pointer whitespace-nowrap"
                >
                  Personnaliser
                </button>
              </div>
            )}

            {emgFormOpen && (
              <form
                onSubmit={(e) => void handleSubmitEmergencyNumber(e)}
                className="bg-white border border-slate-200 rounded-xl p-3 space-y-2"
              >
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={emgLabel}
                  onChange={(e) => setEmgLabel(e.target.value)}
                  placeholder="Service (ex. Urgences, Police, Pompiers)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
                <input
                  type="tel"
                  required
                  minLength={2}
                  maxLength={30}
                  value={emgPhone}
                  onChange={(e) => setEmgPhone(e.target.value)}
                  placeholder="Numéro (ex. 112, 117, 118, 911)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEmgFormOpen(false)}
                    className="flex-1 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 py-1.5 rounded-lg bg-[#0B6E75] text-white text-xs font-semibold hover:bg-[#09585E] disabled:opacity-60 cursor-pointer"
                  >
                    Enregistrer
                  </button>
                </div>
              </form>
            )}

            <div className="divide-y divide-slate-200/70">
              {displayedEmergencyNumbers.map((item) => {
                const isDefault = usingDefaultEmergency;
                return (
                  <div key={item.id} className="py-1.5 flex items-center justify-between gap-2">
                    <div className="min-w-0 text-xs">
                      <span className="font-mono font-bold text-slate-900">{item.phone}</span>
                      <span className="text-slate-500"> · {item.label}</span>
                    </div>
                    {!isDefault && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEmgId(item.id);
                            setEmgLabel(item.label);
                            setEmgPhone(item.phone);
                            setEmgFormOpen(true);
                          }}
                          aria-label={`Modifier ${item.label}`}
                          className="p-1 rounded text-slate-400 hover:bg-slate-200/60 hover:text-slate-900 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteEmergencyNumber(item.id)}
                          aria-label={`Supprimer ${item.label}`}
                          className="p-1 rounded text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Privacy & Account Controls */}
      <div className="p-4 space-y-3">
        <div className="flex items-center gap-1.5">
          <Shield className="w-4 h-4 text-[#0B6E75]" />
          <h3 className="font-display text-xs font-bold text-slate-900">
            Confidentialité & compte
          </h3>
        </div>

        {userEmail && (
          <p className="text-xs text-slate-500">
            Connecté : <span className="text-slate-700 font-medium">{userEmail}</span>
            <span className="block text-[11px] text-slate-400 mt-0.5">
              Votre e-mail reste privé et n’est jamais partagé avec le cercle.
            </span>
          </p>
        )}

        {locationLockedForMe ? (
          <div className="rounded-xl bg-slate-100 p-3 space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-700">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Position fixée par l’administrateur du cercle.</span>
            </div>
            {myPendingClearReq ? (
              <div className="flex items-center justify-between gap-2 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">
                <span>Demande d’effacement en attente de validation.</span>
                <button
                  type="button"
                  onClick={() => void onDeleteAdminRequest(myPendingClearReq.id)}
                  className="font-semibold underline shrink-0 cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            ) : (
              <>
                {myRejectedClearReq && (
                  <p className="text-[11px] text-red-700">
                    Dernière demande d’effacement refusée par l’administrateur.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => void onCreateAdminRequest('clear_location')}
                  className="w-full py-2 px-3 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  Demander l’effacement à l’administrateur
                </button>
              </>
            )}
          </div>
        ) : !confirmClear ? (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Effacer ma dernière position enregistrée
          </button>
        ) : (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2">
            <p className="text-xs text-amber-950">
              Supprimer vos coordonnées GPS de ce cercle et mettre le partage en pause ?
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="flex-1 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  void onClearMyLocation();
                  setConfirmClear(false);
                }}
                className="flex-1 py-1.5 rounded-lg bg-amber-700 text-white text-xs font-semibold cursor-pointer"
              >
                Effacer
              </button>
            </div>
          </div>
        )}

        {circle &&
          (leavePreventedForMe ? (
            <div className="flex items-center gap-2 py-2.5 px-3 rounded-xl bg-slate-100 text-xs text-slate-600">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>L’administrateur n’autorise pas de quitter ce cercle.</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void onLeaveCircle()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
            >
              Quitter « {circle.name} »
            </button>
          ))}

        {signOutLockedForMe ? (
          myApprovedSignOutReq ? (
            <button
              type="button"
              onClick={async () => {
                await onDeleteAdminRequest(myApprovedSignOutReq.id);
                await onSignOut();
              }}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Autorisation accordée — Se déconnecter
            </button>
          ) : myPendingSignOutReq ? (
            <div className="flex items-center justify-between gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5">
              <span>Déconnexion en attente de validation admin.</span>
              <button
                type="button"
                onClick={() => void onDeleteAdminRequest(myPendingSignOutReq.id)}
                className="font-semibold underline shrink-0 cursor-pointer"
              >
                Annuler
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              {myRejectedSignOutReq && (
                <p className="text-[11px] text-red-700">
                  Dernière demande de déconnexion refusée par l’administrateur.
                </p>
              )}
              <button
                type="button"
                onClick={() => void onCreateAdminRequest('sign_out')}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-slate-200 text-slate-800 text-xs font-semibold hover:bg-slate-300 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Demander l’autorisation de se déconnecter
              </button>
            </div>
          )
        ) : (
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Se déconnecter
          </button>
        )}
        {/* Compact Version, Guide & About Footer */}
        <div className="pt-3 mt-1 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500">
          <span className="font-mono tabular-nums">
            v{APPFORGE_V3_CONFIG.version} (build {APPFORGE_V3_CONFIG.versionCode})
          </span>
          {onOpenGuide && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenGuide('guide')}
                className="inline-flex items-center gap-1 font-semibold text-[#0B6E75] hover:underline cursor-pointer"
              >
                <BookOpen className="w-3 h-3" />
                Guide
              </button>
              <button
                type="button"
                onClick={() => onOpenGuide('about')}
                className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
              >
                <Info className="w-3 h-3" />
                À propos
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
