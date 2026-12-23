import React, { useState } from 'react';
import { ArrowRight, KeyRound, LogOut, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { createCircle, joinCircleByCode } from '../lib/familyService';
import { formatErrorMessage } from '../lib/geo';
import { BrandIcon } from './BrandIcon';

interface Props {
  onCircleReady: (circleId: string) => void;
}

export function CircleOnboarding({ onCircleReady }: Props) {
  const { user, signOut } = useAuth();
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [circleName, setCircleName] = useState('Famille');
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSubmitting(true);
    setError(null);

    try {
      const id =
        mode === 'create'
          ? await createCircle(user, circleName)
          : await joinCircleByCode(user, inviteCode);
      onCircleReady(id);
    } catch (err) {
      setError(formatErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 h-14 flex items-center justify-between">
        <span className="inline-flex items-center gap-2 font-display text-lg font-extrabold tracking-tight text-slate-900">
          <BrandIcon className="w-7 h-7 shrink-0" />
          <span>GPSFamily</span>
        </span>
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Déconnexion
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-8">
          <p className="text-xs font-medium text-[#0B6E75] mb-2">
            Bonjour {user?.displayName?.split(' ')[0] || 'à vous'}
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight mb-2">
            Créez ou rejoignez votre cercle familial
          </h1>
          <p className="text-sm text-slate-600 mb-6 leading-relaxed">
            Un cercle regroupe uniquement les proches invités via un code privé. Vous pourrez
            configurer vos zones sûres et vos alertes juste après.
          </p>

          {/* Segmented control */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('create');
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'create'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-4 h-4" />
              Créer un cercle
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('join');
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'join'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <KeyRound className="w-4 h-4" />
              Rejoindre
            </button>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {mode === 'create' ? (
              <div>
                <label
                  htmlFor="circle-name"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Nom du cercle
                </label>
                <input
                  id="circle-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={circleName}
                  onChange={(e) => setCircleName(e.target.value)}
                  placeholder="Ex. Famille Martin"
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B6E75]/30 focus:border-[#0B6E75]"
                />
                <p className="text-xs text-slate-500 mt-1.5">
                  Un code d’invitation unique sera généré pour inviter vos proches.
                </p>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="invite-code"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Code d’invitation
                </label>
                <input
                  id="invite-code"
                  type="text"
                  required
                  minLength={6}
                  maxLength={12}
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="Ex. AB3K9P2M"
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 font-mono text-base tracking-widest uppercase text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B6E75]/30 focus:border-[#0B6E75]"
                />
                <p className="text-xs text-slate-500 mt-1.5">
                  Demandez ce code à l’administrateur de votre cercle GPSFamily.
                </p>
              </div>
            )}

            {error && (
              <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl bg-[#0B6E75] text-white text-sm font-semibold hover:bg-[#09585E] transition-colors cursor-pointer disabled:opacity-60"
            >
              <span>
                {submitting
                  ? 'Veuillez patienter…'
                  : mode === 'create'
                  ? 'Créer mon cercle familial'
                  : 'Rejoindre ce cercle'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
