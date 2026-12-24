import React, { useRef, useState } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import {
  ArrowRight,
  Bell,
  Compass,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandIcon } from './BrandIcon';
import { PWAInstallButton } from './PWAInstallButton';
import { GuideAboutModal, type GuideAboutTab } from './GuideAboutModal';
import { APPFORGE_V3_CONFIG } from '../lib/appforgeConfig';

const HERO_IMAGE_URL = '/src/assets/images/gpsfamily_hero_welcome_1798028039303.jpg';

export function WelcomeScreen() {
  const {
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    sendPhoneOtp,
    confirmPhoneOtp,
    signingIn,
    authError,
    clearAuthError,
  } = useAuth();

  const [showAltAuth, setShowAltAuth] = useState(false);
  const [altChannel, setAltChannel] = useState<'phone' | 'email'>('phone');

  // Email & password state
  const [emailMode, setEmailMode] = useState<'login' | 'register' | 'reset'>('register');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Phone (SMS) state
  const [phoneName, setPhoneName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [smsConfirmation, setSmsConfirmation] = useState<ConfirmationResult | null>(null);
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);

  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<GuideAboutTab>('guide');

  const handleChannelChange = (channel: 'phone' | 'email') => {
    setAltChannel(channel);
    setInfoMsg(null);
    clearAuthError();
  };

  const handleModeChange = (nextMode: 'login' | 'register' | 'reset') => {
    setEmailMode(nextMode);
    setInfoMsg(null);
    clearAuthError();
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoMsg(null);
    try {
      if (emailMode === 'login') {
        await signInWithEmail(email, password);
      } else if (emailMode === 'register') {
        await signUpWithEmail(displayName, email, password);
      } else {
        await sendPasswordReset(email);
        setInfoMsg('E-mail de réinitialisation envoyé. Vérifiez votre boîte de réception.');
      }
    } catch {
      // AuthContext stores user-facing error in authError
    }
  };

  const handleSendSms = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoMsg(null);
    if (!recaptchaContainerRef.current) return;
    try {
      const confirmation = await sendPhoneOtp(phoneNumber, recaptchaContainerRef.current);
      setSmsConfirmation(confirmation);
      setInfoMsg('Code envoyé par SMS. Saisissez les 6 chiffres reçus.');
    } catch {
      // AuthContext stores user-facing error in authError
    }
  };

  const handleVerifySms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smsConfirmation) return;
    setInfoMsg(null);
    try {
      await confirmPhoneOtp(smsConfirmation, smsCode, phoneName);
    } catch {
      // AuthContext stores user-facing error in authError
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#0F172A] flex flex-col">
      {/* Top Bar Contract: single-row 3-zone header */}
      <header className="w-full border-b border-slate-200/80 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 h-16 flex items-center justify-between gap-6">
          <a
            href="#accueil"
            className="inline-flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            <BrandIcon className="w-8 h-8 shrink-0" />
            <span>GPSFamily</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#fonctionnalites" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Carte en direct
            </a>
            <a href="#fonctionnalites" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Zones & alertes
            </a>
            <a href="#confidentialite" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Confidentialité
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={signingIn}
              className="px-4 py-2 rounded-lg bg-[#0B6E75] text-white text-sm font-semibold hover:bg-[#09585E] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {signingIn ? 'Connexion…' : 'Se connecter'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Hero */}
      <main id="accueil" className="flex-1 flex flex-col justify-center">
        <section className="max-w-7xl w-full mx-auto px-6 lg:px-10 py-10 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            {/* Left Copy Column */}
            <div className="lg:col-span-5 flex flex-col justify-center">
              <p className="text-xs font-medium text-[#0B6E75] mb-3">
                Partage familial privé · Consentement révocable
              </p>

              <h1
                className="font-display font-extrabold text-slate-900 tracking-tight leading-[1.08] mb-5"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.35rem)', textWrap: 'balance' }}
              >
                Gardez vos proches sereinement à portée de carte.
              </h1>

              <p className="text-[16px] leading-[1.65] text-slate-600 max-w-xl mb-7">
                Suivez les déplacements de votre cercle familial sur Google Maps, recevez des alertes
                automatiques d’entrée et de sortie sur vos zones sûres (maison, école, travail) et
                calculez un itinéraire en un geste.
              </p>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-3">
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  disabled={signingIn}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-[#0B6E75] text-white text-sm font-semibold hover:bg-[#09585E] transition-colors shadow-sm cursor-pointer disabled:opacity-60 whitespace-nowrap min-h-[46px]"
                >
                  <span>{signingIn ? 'Connexion en cours…' : 'Continuer avec Google'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowAltAuth((prev) => !prev);
                    clearAuthError();
                    setInfoMsg(null);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap min-h-[46px]"
                >
                  <Phone className="w-4 h-4 text-[#0B6E75]" />
                  <span>Sans compte Google</span>
                </button>
              </div>

              {showAltAuth && (
                <div className="mt-3 p-4 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-3">
                  {/* Channel selector: Phone SMS vs Email/Password */}
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
                    <button
                      type="button"
                      onClick={() => handleChannelChange('phone')}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                        altChannel === 'phone'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Par téléphone (SMS)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleChannelChange('email')}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                        altChannel === 'email'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Par e-mail</span>
                    </button>
                  </div>

                  {altChannel === 'phone' ? (
                    !smsConfirmation ? (
                      <form onSubmit={(e) => void handleSendSms(e)} className="space-y-3">
                        <div>
                          <label htmlFor="auth-phone-name" className="block text-xs font-medium text-slate-600 mb-1">
                            Prénom ou nom affiché (pour un nouveau compte)
                          </label>
                          <input
                            id="auth-phone-name"
                            type="text"
                            maxLength={80}
                            value={phoneName}
                            onChange={(e) => setPhoneName(e.target.value)}
                            placeholder="Ex. Lucas"
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B6E75]/25 focus:border-[#0B6E75]"
                          />
                        </div>
                        <div>
                          <label htmlFor="auth-phone-number" className="block text-xs font-medium text-slate-600 mb-1">
                            Numéro de mobile
                          </label>
                          <input
                            id="auth-phone-number"
                            type="tel"
                            required
                            value={phoneNumber}
                            onChange={(e) => setPhoneNumber(e.target.value)}
                            placeholder="+33 6 12 34 56 78"
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0B6E75]/25 focus:border-[#0B6E75]"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={signingIn}
                          className="w-full min-h-[42px] py-2.5 px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {signingIn ? 'Envoi du SMS…' : 'Recevoir un code par SMS'}
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={(e) => void handleVerifySms(e)} className="space-y-3">
                        <div>
                          <label htmlFor="auth-sms-code" className="block text-xs font-medium text-slate-600 mb-1">
                            Code reçu par SMS ({phoneNumber})
                          </label>
                          <input
                            id="auth-sms-code"
                            type="text"
                            inputMode="numeric"
                            required
                            maxLength={10}
                            value={smsCode}
                            onChange={(e) => setSmsCode(e.target.value)}
                            placeholder="123456"
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono tracking-widest tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0B6E75]/25 focus:border-[#0B6E75]"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSmsConfirmation(null);
                              setSmsCode('');
                              setInfoMsg(null);
                              clearAuthError();
                            }}
                            className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Modifier
                          </button>
                          <button
                            type="submit"
                            disabled={signingIn}
                            className="flex-1 min-h-[42px] py-2.5 px-4 rounded-xl bg-[#0B6E75] text-white text-xs font-semibold hover:bg-[#09585E] transition-colors cursor-pointer disabled:opacity-60"
                          >
                            {signingIn ? 'Vérification…' : 'Valider le code'}
                          </button>
                        </div>
                      </form>
                    )
                  ) : (
                    <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3">
                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => handleModeChange('register')}
                          className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                            emailMode === 'register'
                              ? 'bg-[#0B6E75]/10 text-[#0B6E75]'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Créer un compte
                        </button>
                        <button
                          type="button"
                          onClick={() => handleModeChange('login')}
                          className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                            emailMode === 'login' || emailMode === 'reset'
                              ? 'bg-[#0B6E75]/10 text-[#0B6E75]'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Déjà inscrit
                        </button>
                      </div>

                      {emailMode === 'register' && (
                        <div>
                          <label htmlFor="auth-name" className="block text-xs font-medium text-slate-600 mb-1">
                            Prénom ou nom affiché
                          </label>
                          <input
                            id="auth-name"
                            type="text"
                            required
                            maxLength={80}
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            placeholder="Ex. Mamie Claire"
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B6E75]/25 focus:border-[#0B6E75]"
                          />
                        </div>
                      )}

                      <div>
                        <label htmlFor="auth-email" className="block text-xs font-medium text-slate-600 mb-1">
                          Adresse e-mail (Orange, Free, Outlook, iCloud, Yahoo…)
                        </label>
                        <input
                          id="auth-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="nom@exemple.fr"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B6E75]/25 focus:border-[#0B6E75]"
                        />
                      </div>

                      {emailMode !== 'reset' && (
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label htmlFor="auth-password" className="text-xs font-medium text-slate-600">
                              Mot de passe
                            </label>
                            {emailMode === 'login' && (
                              <button
                                type="button"
                                onClick={() => handleModeChange('reset')}
                                className="text-[11px] font-medium text-[#0B6E75] hover:underline cursor-pointer"
                              >
                                Mot de passe oublié ?
                              </button>
                            )}
                          </div>
                          <input
                            id="auth-password"
                            type="password"
                            required
                            minLength={6}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="6 caractères minimum"
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B6E75]/25 focus:border-[#0B6E75]"
                          />
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={signingIn}
                        className="w-full min-h-[42px] py-2.5 px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {signingIn
                          ? 'Traitement…'
                          : emailMode === 'register'
                          ? 'Créer mon compte par e-mail'
                          : emailMode === 'reset'
                          ? 'Envoyer le lien de réinitialisation'
                          : 'Se connecter avec cet e-mail'}
                      </button>

                      {emailMode === 'reset' && (
                        <button
                          type="button"
                          onClick={() => handleModeChange('login')}
                          className="w-full text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          Retour à la connexion
                        </button>
                      )}
                    </form>
                  )}

                  {infoMsg && (
                    <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                      {infoMsg}
                    </p>
                  )}
                </div>
              )}

              {/* Invisible reCAPTCHA anchor for Firebase Phone Auth */}
              <div ref={recaptchaContainerRef} />

              {authError && (
                <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mt-2">
                  {authError}
                </p>
              )}

              <p id="confidentialite" className="text-xs text-slate-500 mt-4 leading-relaxed">
                Chaque membre contrôle son partage GPS à tout moment. Aucune adresse e-mail n’est
                exposée aux autres membres du cercle.
              </p>
            </div>

            {/* Right Visual Column */}
            <div className="lg:col-span-7 relative rounded-2xl overflow-hidden bg-slate-200 min-h-[300px] lg:min-h-[440px]">
              <img
                src={HERO_IMAGE_URL}
                alt="Famille souriante marchant ensemble dans une allée arborée en fin d’après-midi"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover lg:h-full"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-slate-900/15 to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4 text-white">
                <div>
                  <p className="text-sm font-semibold">Cercle familial chiffré & privé</p>
                  <p className="text-xs text-white/85 mt-0.5">
                    Invitation par code unique · Alertes de zones · Itinéraires en direct
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Full-width Feature Strip below the hero split */}
          <div
            id="fonctionnalites"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-12 pt-10 border-t border-slate-200"
          >
            <div>
              <MapPin className="w-5 h-5 text-[#0B6E75] mb-3" />
              <h2 className="font-display text-sm font-bold text-slate-900 mb-1">
                Positions en temps réel
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Visualisez vos proches sur Google Maps avec distance, niveau de batterie et heure du
                dernier signal.
              </p>
            </div>

            <div>
              <Bell className="w-5 h-5 text-[#0B6E75] mb-3" />
              <h2 className="font-display text-sm font-bold text-slate-900 mb-1">
                Alertes de zones sûres
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Configurez un rayon autour de la maison ou de l’école et recevez une alerte à
                chaque entrée ou sortie.
              </p>
            </div>

            <div>
              <Compass className="w-5 h-5 text-[#0B6E75] mb-3" />
              <h2 className="font-display text-sm font-bold text-slate-900 mb-1">
                Itinéraires directs
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Tracez le chemin le plus rapide vers un membre en voiture, à pied, à vélo ou en
                transports.
              </p>
            </div>

            <div>
              <ShieldCheck className="w-5 h-5 text-[#0B6E75] mb-3" />
              <h2 className="font-display text-sm font-bold text-slate-900 mb-1">
                Check-ins & SOS famille
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Annoncez votre arrivée en un geste ou envoyez une alerte immédiate à tout le cercle
                en cas de besoin.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/80 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span className="flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            GPSFamily · Données privées et partage sous contrôle explicite
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                setGuideTab('guide');
                setGuideOpen(true);
              }}
              className="font-semibold text-[#0B6E75] hover:underline cursor-pointer"
            >
              Guide utilisateur
            </button>
            <button
              type="button"
              onClick={() => {
                setGuideTab('about');
                setGuideOpen(true);
              }}
              className="font-mono tabular-nums text-slate-500 hover:text-slate-900 hover:underline cursor-pointer"
            >
              v{APPFORGE_V3_CONFIG.version} · À propos
            </button>
          </div>
        </div>
      </footer>

      <GuideAboutModal
        isOpen={guideOpen}
        initialTab={guideTab}
        onClose={() => setGuideOpen(false)}
      />
    </div>
  );
}
