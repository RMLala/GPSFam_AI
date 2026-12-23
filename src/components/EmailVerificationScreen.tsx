import { useState } from 'react';
import { CheckCircle2, LogOut, MailCheck, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandIcon } from './BrandIcon';

export function EmailVerificationScreen() {
  const { user, checkEmailVerified, resendVerificationEmail, signOut } = useAuth();
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCheck = async () => {
    setChecking(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const ok = await checkEmailVerified();
      if (!ok) {
        setErrorMsg(
          'Votre e-mail n’apparaît pas encore comme confirmé. Cliquez sur le lien reçu dans votre boîte mail (pensez aux courriers indésirables).'
        );
      }
    } catch {
      setErrorMsg('Impossible de vérifier le statut pour le moment.');
    } finally {
      setChecking(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await resendVerificationEmail();
      setStatusMsg('Un nouvel e-mail de confirmation vient d’être envoyé.');
    } catch {
      setErrorMsg('Patientez quelques instants avant de demander un nouvel envoi.');
    } finally {
      setResending(false);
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
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#0B6E75]/10 text-[#0B6E75] flex items-center justify-center mx-auto mb-4">
            <MailCheck className="w-6 h-6" />
          </div>

          <h1 className="font-display text-xl font-bold text-slate-900 mb-2">
            Confirmez votre adresse e-mail
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            Un lien de vérification a été envoyé à{' '}
            <span className="font-semibold text-slate-900">{user?.email || 'votre adresse'}</span>.
            Ouvrez-le pour sécuriser l’accès à votre cercle familial, puis cliquez ci-dessous.
          </p>

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => void handleCheck()}
              disabled={checking}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#0B6E75] text-white text-sm font-semibold hover:bg-[#09585E] transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              {checking ? 'Vérification…' : 'J’ai vérifié mon e-mail'}
            </button>

            <button
              type="button"
              onClick={() => void handleResend()}
              disabled={resending}
              className="w-full min-h-[42px] py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {resending ? 'Envoi…' : 'Renvoyer l’e-mail de confirmation'}
            </button>
          </div>

          {statusMsg && (
            <p className="mt-4 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
              {statusMsg}
            </p>
          )}
          {errorMsg && (
            <p role="alert" className="mt-4 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
              {errorMsg}
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
