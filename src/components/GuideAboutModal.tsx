import { useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  ChevronDown,
  Info,
  Mail,
  MapPin,
  MessageCircle,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { BrandIcon } from './BrandIcon';
import { APPFORGE_V3_CONFIG } from '../lib/appforgeConfig';

export type GuideAboutTab = 'guide' | 'about';

interface Props {
  isOpen: boolean;
  initialTab?: GuideAboutTab;
  onClose: () => void;
  circleName?: string | null;
  userEmail?: string | null;
  isSignedIn?: boolean;
}

interface GuideEntry {
  id: string;
  icon: typeof Users;
  title: string;
  summary: string;
  steps: string[];
}

const GUIDE_ENTRIES: GuideEntry[] = [
  {
    id: 'circle',
    icon: Users,
    title: 'Créer ou rejoindre un cercle familial',
    summary: 'Un cercle est un espace privé partagé uniquement avec vos proches.',
    steps: [
      'Ouvrez l’onglet Cercle pour créer un groupe ou saisir un code d’invitation à 6 caractères.',
      'Partagez le code affiché avec vos proches pour qu’ils rejoignent immédiatement la même carte.',
      'Chaque membre garde le contrôle sur son partage GPS, sauf si l’administrateur active le verrouillage parental.',
    ],
  },
  {
    id: 'map',
    icon: MapPin,
    title: 'Carte en direct et itinéraires',
    summary: 'Visualisez les positions récentes, la batterie et tracez un chemin.',
    steps: [
      'Touchez un membre dans la liste ou sur la carte pour centrer la vue et voir l’heure du dernier signal.',
      'Utilisez le bouton Itinéraire pour afficher le trajet en voiture, à pied, à vélo ou en transports.',
      'Depuis l’onglet Cercle (administrateur / co-admin), demandez une actualisation GPS à distance si nécessaire.',
    ],
  },
  {
    id: 'zones',
    icon: Bell,
    title: 'Zones sûres et alertes automatiques',
    summary: 'Soyez prévenu à l’entrée ou à la sortie d’un lieu clé (maison, école, travail).',
    steps: [
      'Ouvrez l’onglet Zones et choisissez une adresse ou touchez directement la carte.',
      'Réglez le rayon en mètres puis activez les alertes d’entrée et/ou de sortie.',
      'Les événements apparaissent dans l’onglet Alertes et sous forme de notification discrète.',
    ],
  },
  {
    id: 'chat',
    icon: MessageCircle,
    title: 'Chat familial',
    summary: 'Échangez rapidement avec tous les membres du cercle.',
    steps: [
      'Ouvrez l’onglet Chat pour envoyer un message instantané ou partager un check-in d’arrivée.',
      'Les messages sont synchronisés en temps réel uniquement pour les membres du cercle actif.',
    ],
  },
  {
    id: 'sos',
    icon: ShieldAlert,
    title: 'Alerte SOS et numéros de secours',
    summary: 'Prévenez immédiatement la famille avec votre position exacte.',
    steps: [
      'Appuyez sur le bouton rouge Alerte SOS en haut à droite (accessible même si l’app est verrouillée).',
      'L’alerte transmet votre nom, votre position et l’appel direct vers les numéros de secours configurés.',
      'L’administrateur peut personnaliser les numéros de secours officiels (ex. 112, 117, 118) dans Cercle > Administration.',
    ],
  },
  {
    id: 'admin',
    icon: ShieldCheck,
    title: 'Rôles, co-administrateurs et commandes',
    summary: 'Gérez la sécurité du cercle et les appareils de vos enfants.',
    steps: [
      'Le créateur du cercle (Admin) peut promouvoir un membre en Co-administrateur.',
      'Les commandes à distance permettent de faire sonner un appareil pendant 3 secondes, actualiser le GPS ou verrouiller l’accès (le SOS reste toujours disponible).',
    ],
  },
  {
    id: 'android',
    icon: Smartphone,
    title: 'Astuces Android & connexion',
    summary: 'Dépannage rapide sur téléphone.',
    steps: [
      'Si la connexion Google est bloquée sur Android, l’application bascule automatiquement en redirection, ou vous pouvez utiliser la connexion par e-mail ou téléphone (SMS).',
      'Pensez à autoriser la localisation (« Toujours autoriser » ou « Lorsque l’application est active ») dans les réglages Android.',
    ],
  },
];

export function GuideAboutModal({
  isOpen,
  initialTab = 'guide',
  onClose,
  circleName,
  userEmail,
  isSignedIn = false,
}: Props) {
  const [tab, setTab] = useState<GuideAboutTab>(initialTab);
  const [openId, setOpenId] = useState<string>('circle');
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    if (isOpen) setTab(initialTab);
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const syncOnline = () => setIsOnline(navigator.onLine);
    window.addEventListener('keydown', onKey);
    window.addEventListener('online', syncOnline);
    window.addEventListener('offline', syncOnline);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('online', syncOnline);
      window.removeEventListener('offline', syncOnline);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Guide utilisateur et À propos"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[88vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandIcon className="w-8 h-8 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-slate-900 truncate">
                Aide & À propos
              </h2>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {APPFORGE_V3_CONFIG.appName} · v{APPFORGE_V3_CONFIG.version} (build{' '}
                {APPFORGE_V3_CONFIG.versionCode})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-100 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setTab('guide')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                tab === 'guide'
                  ? 'bg-white text-[#0B6E75] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Guide & FAQ
            </button>
            <button
              type="button"
              onClick={() => setTab('about')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                tab === 'about'
                  ? 'bg-white text-[#0B6E75] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Info className="w-3.5 h-3.5" />
              À propos & Support
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto panel-scroll p-5 space-y-3">
          {tab === 'guide' ? (
            <>
              <p className="text-xs text-slate-600 leading-relaxed">
                Retrouvez l’essentiel pour utiliser {APPFORGE_V3_CONFIG.appName} sereinement. Sur
                les écrans de réglage, touchez les icônes <strong className="text-slate-800">?</strong>{' '}
                pour afficher une info-bulle rapide.
              </p>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                {GUIDE_ENTRIES.map((entry) => {
                  const Icon = entry.icon;
                  const expanded = openId === entry.id;
                  return (
                    <div key={entry.id} className="bg-white">
                      <button
                        type="button"
                        onClick={() => setOpenId(expanded ? '' : entry.id)}
                        aria-expanded={expanded}
                        className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-lg bg-[#0B6E75]/10 text-[#0B6E75] flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 truncate">
                              {entry.title}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">{entry.summary}</p>
                          </div>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                            expanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {expanded && (
                        <ul className="px-4 pb-3.5 pt-0.5 space-y-1.5 text-xs text-slate-600 leading-relaxed bg-slate-50/60">
                          {entry.steps.map((step, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="w-4 h-4 rounded-full bg-[#0B6E75]/15 text-[#0B6E75] text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                                {idx + 1}
                              </span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-3.5 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <BrandIcon className="w-12 h-12 shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-extrabold text-slate-900 leading-tight">
                    {APPFORGE_V3_CONFIG.appName}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {APPFORGE_V3_CONFIG.edition}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 mt-1 tabular-nums">
                    Version {APPFORGE_V3_CONFIG.version} · Build {APPFORGE_V3_CONFIG.versionCode} ·{' '}
                    {APPFORGE_V3_CONFIG.releaseDate}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] text-slate-500">Standard & licence</p>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    AppForge {APPFORGE_V3_CONFIG.standardVersion} · Mode individuel
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Essai standard : {APPFORGE_V3_CONFIG.trialDays} jours (
                    {APPFORGE_V3_CONFIG.trialHours} h)
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] text-slate-500">État actuel</p>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {isOnline ? 'En ligne (synchronisation active)' : 'Hors ligne'}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    {isSignedIn
                      ? circleName
                        ? `Cercle actif : ${circleName}`
                        : userEmail || 'Session connectée'
                      : 'Non connecté'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3.5 space-y-2 text-xs text-slate-600">
                <p className="font-semibold text-slate-900">Confidentialité & support</p>
                <p className="leading-relaxed">
                  Vos positions restent privées et réservées à votre cercle familial. Aucun partage
                  OAuth Google Drive n’est activé dans l’application ; la synchronisation temps réel
                  repose sur Firebase Firestore sécurisé.
                </p>
                <a
                  href={`mailto:${APPFORGE_V3_CONFIG.supportEmail}?subject=${encodeURIComponent(
                    `${APPFORGE_V3_CONFIG.appName} v${APPFORGE_V3_CONFIG.version} — Support`
                  )}`}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#0B6E75] hover:underline"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {APPFORGE_V3_CONFIG.supportEmail}
                </a>
              </div>

              <div className="text-center pt-1 text-[11px] text-slate-500">
                <p className="font-semibold text-slate-700">{APPFORGE_V3_CONFIG.signature}</p>
                <p>{APPFORGE_V3_CONFIG.origin}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
