import React, { useEffect, useRef, useState } from 'react';
import {
  MapPin,
  MessageCircle,
  Navigation,
  Send,
  Trash2,
} from 'lucide-react';
import { formatClockTime, formatCoords, getZonesContainingPoint } from '../lib/geo';
import type { ChatMessage, CircleMember, LatLngPoint, SafeZone } from '../types';

interface Props {
  circleName: string;
  messages: ChatMessage[];
  members: CircleMember[];
  zones: SafeZone[];
  currentUid: string;
  isOwner: boolean;
  myLocation: LatLngPoint | null;
  onSendMessage: (input: {
    kind: ChatMessage['kind'];
    text: string;
    targetUid?: string;
    targetName?: string;
    lat?: number;
    lng?: number;
    placeName?: string;
  }) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onFocusLocation: (lat: number, lng: number) => void;
}

export function ChatPanel({
  circleName,
  messages,
  members,
  zones,
  currentUid,
  isOwner,
  myLocation,
  onSendMessage,
  onDeleteMessage,
  onFocusLocation,
}: Props) {
  const [draft, setDraft] = useState('');
  const [targetUid, setTargetUid] = useState<string>('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const otherMembers = members.filter((m) => m.uid !== currentUid);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendPayload = async (payload: {
    kind: ChatMessage['kind'];
    text: string;
    targetUid?: string;
    targetName?: string;
    lat?: number;
    lng?: number;
    placeName?: string;
  }) => {
    setSending(true);
    try {
      await onSendMessage(payload);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setDraft('');
    await sendPayload({ kind: 'text', text });
  };

  const handleAskWhereAreYou = async () => {
    if (sending) return;
    const target = otherMembers.find((m) => m.uid === targetUid);
    if (target) {
      await sendPayload({
        kind: 'where_are_you',
        text: `${target.displayName}, où es-tu en ce moment ?`,
        targetUid: target.uid,
        targetName: target.displayName,
      });
    } else {
      await sendPayload({
        kind: 'where_are_you',
        text: 'Où êtes-vous tous en ce moment ?',
      });
    }
  };

  const handleShareLocationInChat = async () => {
    if (!myLocation || sending) return;
    const inside = getZonesContainingPoint(myLocation, zones);
    const placeName = inside[0]?.name;
    const text = placeName
      ? `Voici ma position actuelle : ${placeName}.`
      : `Voici ma position actuelle (${formatCoords(myLocation.lat, myLocation.lng)}).`;
    await sendPayload({
      kind: 'location_ping',
      text,
      lat: myLocation.lat,
      lng: myLocation.lng,
      placeName,
    });
  };

  return (
    <div className="flex flex-col h-full bg-white overflow-hidden">
      {/* Header & Quick "Où es-tu ?" Bar */}
      <div className="p-4 border-b border-slate-200 space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              Chat familial · {circleName}
            </h2>
            <p className="text-[11px] text-slate-500">
              Échangez en direct avec les membres du cercle.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Membre à qui demander sa position"
            value={targetUid}
            onChange={(e) => setTargetUid(e.target.value)}
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-800 bg-white focus:outline-none focus:border-[#0B6E75]"
          >
            <option value="">Toute la famille</option>
            {otherMembers.map((m) => (
              <option key={m.uid} value={m.uid}>
                {m.displayName}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={sending}
            onClick={() => void handleAskWhereAreYou()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B6E75]/10 text-[#0B6E75] text-xs font-semibold hover:bg-[#0B6E75]/20 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <MapPin className="w-3.5 h-3.5" />
            Où es-tu ?
          </button>
        </div>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 panel-scroll bg-[#F8FAFC]">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8">
            <div className="w-11 h-11 rounded-full bg-slate-100 text-[#0B6E75] flex items-center justify-center mb-3">
              <MessageCircle className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-slate-800">
              Aucun message pour l’instant
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-[240px]">
              Demandez où se trouve un proche ou envoyez votre position directement ici.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.senderUid === currentUid;
            const canDelete = isOwner || isMine;
            const hasCoords = typeof msg.lat === 'number' && typeof msg.lng === 'number';
            const canQuickReplyLocation =
              !isMine &&
              msg.kind === 'where_are_you' &&
              (!msg.targetUid || msg.targetUid === currentUid) &&
              Boolean(myLocation);

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-1.5 mb-1 px-1">
                  {!isMine && (
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: msg.senderColor || '#0B6E75' }}
                    />
                  )}
                  <span className="text-[11px] font-semibold text-slate-700">
                    {isMine ? 'Moi' : msg.senderName}
                  </span>
                  <span className="text-[10px] text-slate-400 tabular-nums">
                    {formatClockTime(msg.createdAt) || 'À l’instant'}
                  </span>
                </div>

                <div
                  className={`group relative max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-xs ${
                    isMine
                      ? 'bg-[#0B6E75] text-white rounded-tr-sm'
                      : msg.kind === 'where_are_you'
                      ? 'bg-amber-50 border border-amber-200 text-slate-900 rounded-tl-sm'
                      : 'bg-white border border-slate-200 text-slate-900 rounded-tl-sm'
                  }`}
                >
                  {msg.kind === 'where_are_you' && (
                    <p
                      className={`text-[10px] font-bold uppercase tracking-wide mb-1 ${
                        isMine ? 'text-teal-100' : 'text-amber-700'
                      }`}
                    >
                      Demande de position
                    </p>
                  )}
                  {msg.kind === 'location_ping' && (
                    <p
                      className={`text-[10px] font-bold uppercase tracking-wide mb-1 ${
                        isMine ? 'text-teal-100' : 'text-[#0B6E75]'
                      }`}
                    >
                      Position partagée
                    </p>
                  )}

                  <p className="whitespace-pre-wrap break-words">{msg.text}</p>

                  {hasCoords && (
                    <button
                      type="button"
                      onClick={() => onFocusLocation(msg.lat!, msg.lng!)}
                      className={`mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                        isMine
                          ? 'bg-white/15 text-white hover:bg-white/25'
                          : 'bg-[#0B6E75]/10 text-[#0B6E75] hover:bg-[#0B6E75]/20'
                      }`}
                    >
                      <Navigation className="w-3 h-3" />
                      {msg.placeName ? `Voir · ${msg.placeName}` : 'Voir sur la carte'}
                    </button>
                  )}

                  {canQuickReplyLocation && (
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => void handleShareLocationInChat()}
                      className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0B6E75] text-white text-[11px] font-semibold hover:bg-[#09585E] cursor-pointer disabled:opacity-60"
                    >
                      <MapPin className="w-3 h-3" />
                      Répondre avec ma position
                    </button>
                  )}

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => void onDeleteMessage(msg.id)}
                      aria-label="Supprimer ce message"
                      className={`mt-1 ml-2 inline-flex items-center opacity-60 hover:opacity-100 cursor-pointer align-middle ${
                        isMine ? 'text-teal-100 hover:text-white' : 'text-slate-400 hover:text-red-600'
                      }`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="p-3 border-t border-slate-200 bg-white space-y-2 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            disabled={!myLocation || sending}
            onClick={() => void handleShareLocationInChat()}
            title={
              myLocation
                ? 'Envoyer votre position actuelle dans le chat'
                : 'Activez le partage GPS ou placez votre position sur la carte'
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold text-[#0B6E75] hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <MapPin className="w-3 h-3" />
            Ma position
          </button>
          {['Bien arrivé(e)', 'En route', 'Appelle-moi'].map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={sending}
              onClick={() => void sendPayload({ kind: 'text', text: preset })}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {preset}
            </button>
          ))}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex items-center gap-2">
          <input
            type="text"
            maxLength={500}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Écrire un message à la famille…"
            className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B6E75]/30 focus:border-[#0B6E75]"
          />
          <button
            type="submit"
            disabled={!draft.trim() || sending}
            aria-label="Envoyer le message"
            className="p-2.5 rounded-xl bg-[#0B6E75] text-white hover:bg-[#09585E] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
