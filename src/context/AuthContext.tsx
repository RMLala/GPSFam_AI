import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  GoogleAuthProvider,
  RecaptchaVerifier,
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  updateProfile,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { ensureUserProfile } from '../lib/familyService';
import { BLUEPRINT_LIMITS, type UserProfile } from '../types';
import { Capacitor } from '@capacitor/core';
import { GoogleAuth } from '@codetrix-studio/capacitor-google-auth';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  accountVerified: boolean;
  signingIn: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (displayName: string, email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  checkEmailVerified: () => Promise<boolean>;
  sendPhoneOtp: (phoneNumber: string, recaptchaContainer: HTMLElement) => Promise<ConfirmationResult>;
  confirmPhoneOtp: (
    confirmation: ConfirmationResult,
    code: string,
    displayName?: string
  ) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: (patch: Partial<UserProfile>) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function isUserVerified(u: User | null): boolean {
  if (!u) return false;
  return Boolean(u.emailVerified || (u.phoneNumber && u.phoneNumber.length >= 6));
}

function normalizePhoneE164(raw: string): string {
  const trimmed = raw.trim();
  // Strip spaces, dots, hyphens, parentheses
  const cleaned = trimmed.replace(/[\s.\-()]/g, '');
  // Convert common French local format 06/07... to +336/07...
  if (/^0[67]\d{8}$/.test(cleaned)) {
    return `+33${cleaned.slice(1)}`;
  }
  return cleaned;
}

function mapAuthError(err: unknown, fallback: string): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return '';
    case 'auth/popup-blocked':
      return 'La fenêtre de connexion a été bloquée par votre navigateur. Autorisez les pop-ups puis réessayez.';
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return 'Ce mode de connexion doit d’abord être activé dans Firebase Console (Authentication > Sign-in method).';
    case 'auth/email-already-in-use':
      return 'Un compte existe déjà avec cette adresse e-mail. Connectez-vous ou réinitialisez votre mot de passe.';
    case 'auth/invalid-email':
      return 'Adresse e-mail invalide.';
    case 'auth/weak-password':
      return 'Le mot de passe doit contenir au moins 6 caractères.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Identifiants incorrects.';
    case 'auth/invalid-phone-number':
      return 'Numéro invalide. Utilisez le format international, par ex. +33 6 12 34 56 78.';
    case 'auth/invalid-verification-code':
      return 'Code SMS incorrect. Vérifiez les 6 chiffres reçus.';
    case 'auth/code-expired':
      return 'Ce code SMS a expiré. Demandez un nouveau code.';
    case 'auth/captcha-check-failed':
      return 'La vérification anti-robot a échoué. Rechargez la page et réessayez.';
    case 'auth/quota-exceeded':
      return 'Quota de SMS dépassé sur ce projet Firebase.';
    case 'auth/billing-not-enabled':
      return 'L’envoi de vrais SMS nécessite un compte Firebase avec facturation activée (ou un numéro de test configuré dans Firebase Console).';
    case 'auth/too-many-requests':
      return 'Trop de tentatives. Patientez quelques instants avant de réessayer.';
    case 'auth/network-request-failed':
      return 'Problème de connexion réseau. Vérifiez votre accès internet.';
    default:
      return fallback;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [accountVerified, setAccountVerified] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      const webClientId = (import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID as string | undefined)?.trim();
      GoogleAuth.initialize({
        ...(webClientId ? { clientId: webClientId } : {}),
        scopes: ['profile', 'email'],
        grantOfflineAccess: false,
      }).catch((err) => console.error('GoogleAuth init error:', err));
    }

    getRedirectResult(auth).catch((err) => {
      console.error('Redirect sign-in result error:', err);
    });

    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      const verified = isUserVerified(nextUser);
      setAccountVerified(verified);

      if (nextUser) {
        if (!verified) {
          setProfile(null);
          setAuthError(null);
          setAuthReady(true);
          return;
        }
        try {
          const p = await ensureUserProfile(nextUser);
          setProfile(p);
          setAuthError(null);
        } catch (err) {
          console.error('Failed to ensure user profile:', err);
          setAuthError('Impossible de charger votre profil. Veuillez réessayer.');
        }
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      if (Capacitor.isNativePlatform()) {
        const googleUser = await GoogleAuth.signIn();
        const idToken = googleUser?.authentication?.idToken;
        if (!idToken) {
          throw new Error('Impossible d’obtenir le jeton d’authentification Google.');
        }
        const credential = GoogleAuthProvider.credential(idToken);
        await signInWithCredential(auth, credential);
      } else {
        await signInWithPopup(auth, googleProvider);
      }
    } catch (err: unknown) {
      const code = String((err as { code?: string | number })?.code ?? '');
      const rawMsg = err instanceof Error ? err.message : String(err ?? '');
      if (
        code === 'auth/popup-closed-by-user' ||
        code === '12501' ||
        rawMsg.includes('popup_closed_by_user') ||
        rawMsg.toLowerCase().includes('canceled')
      ) {
        setSigningIn(false);
        return;
      }
      if (Capacitor.isNativePlatform() && (code === '10' || rawMsg.includes('10'))) {
        setAuthError(
          'Configuration Google Android incomplète (code 10). Ajoutez le secret GOOGLE_WEB_CLIENT_ID et l’empreinte SHA-1 de l’APK signé dans Firebase Console.'
        );
        return;
      }
      try {
        if (!Capacitor.isNativePlatform()) {
          await signInWithRedirect(auth, googleProvider);
        } else {
          throw err;
        }
      } catch (redirectErr: unknown) {
        const mapped = mapAuthError(
          redirectErr,
          rawMsg || 'Connexion Google impossible. Veuillez réessayer.'
        );
        setAuthError(mapped || null);
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signInWithEmail = useCallback(async (rawEmail: string, password: string) => {
    const email = rawEmail.trim();
    if (!email || !password) {
      setAuthError('Veuillez saisir votre adresse e-mail et votre mot de passe.');
      return;
    }
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err: unknown) {
      setAuthError(mapAuthError(err, 'Impossible de vous connecter avec cet e-mail.'));
      throw err;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signUpWithEmail = useCallback(
    async (rawDisplayName: string, rawEmail: string, password: string) => {
      const cleanName = rawDisplayName.trim().slice(0, BLUEPRINT_LIMITS.displayNameMax);
      const email = rawEmail.trim();
      if (cleanName.length < 2) {
        const msg = 'Veuillez saisir un prénom ou nom (au moins 2 caractères).';
        setAuthError(msg);
        throw new Error(msg);
      }
      if (!email) {
        const msg = 'Veuillez saisir une adresse e-mail valide.';
        setAuthError(msg);
        throw new Error(msg);
      }
      if (password.length < 6) {
        const msg = 'Le mot de passe doit contenir au moins 6 caractères.';
        setAuthError(msg);
        throw new Error(msg);
      }

      setSigningIn(true);
      setAuthError(null);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(cred.user, { displayName: cleanName });
        await sendEmailVerification(cred.user);
        setUser(cred.user);
        setAccountVerified(isUserVerified(cred.user));
      } catch (err: unknown) {
        setAuthError(mapAuthError(err, 'Impossible de créer le compte pour le moment.'));
        throw err;
      } finally {
        setSigningIn(false);
      }
    },
    []
  );

  const sendPasswordReset = useCallback(async (rawEmail: string) => {
    const email = rawEmail.trim();
    if (!email) {
      const msg = 'Saisissez votre adresse e-mail pour recevoir le lien de réinitialisation.';
      setAuthError(msg);
      throw new Error(msg);
    }
    setSigningIn(true);
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (err: unknown) {
      setAuthError(mapAuthError(err, 'Impossible d’envoyer l’e-mail de réinitialisation.'));
      throw err;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return;
    await sendEmailVerification(current);
  }, []);

  const checkEmailVerified = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    await current.reload();
    if (isUserVerified(current)) {
      await current.getIdToken(true);
      const p = await ensureUserProfile(current);
      setProfile(p);
      setAccountVerified(true);
      setAuthError(null);
      return true;
    }
    return false;
  }, []);

  const sendPhoneOtp = useCallback(
    async (rawPhone: string, recaptchaContainer: HTMLElement): Promise<ConfirmationResult> => {
      const phone = normalizePhoneE164(rawPhone);
      if (!/^\+[1-9]\d{6,14}$/.test(phone)) {
        const msg =
          'Numéro invalide. Saisissez un numéro valide (ex. 06 12 34 56 78 ou +33 6 12 34 56 78).';
        setAuthError(msg);
        throw new Error(msg);
      }

      setSigningIn(true);
      setAuthError(null);
      try {
        if (recaptchaRef.current) {
          recaptchaRef.current.clear();
          recaptchaRef.current = null;
        }
        const verifier = new RecaptchaVerifier(auth, recaptchaContainer, {
          size: 'invisible',
        });
        recaptchaRef.current = verifier;
        const result = await signInWithPhoneNumber(auth, phone, verifier);
        return result;
      } catch (err: unknown) {
        if (recaptchaRef.current) {
          try {
            recaptchaRef.current.clear();
          } catch {
            // ignore cleanup errors
          }
          recaptchaRef.current = null;
        }
        setAuthError(mapAuthError(err, 'Impossible d’envoyer le code SMS pour le moment.'));
        throw err;
      } finally {
        setSigningIn(false);
      }
    },
    []
  );

  const confirmPhoneOtp = useCallback(
    async (confirmation: ConfirmationResult, rawCode: string, rawDisplayName?: string) => {
      const code = rawCode.replace(/\s+/g, '').trim();
      if (code.length < 4) {
        const msg = 'Saisissez le code reçu par SMS.';
        setAuthError(msg);
        throw new Error(msg);
      }

      setSigningIn(true);
      setAuthError(null);
      try {
        const cred = await confirmation.confirm(code);
        const cleanName = rawDisplayName?.trim().slice(0, BLUEPRINT_LIMITS.displayNameMax);
        if (cleanName && cleanName.length >= 2 && !cred.user.displayName) {
          await updateProfile(cred.user, { displayName: cleanName });
        }
        const p = await ensureUserProfile(cred.user);
        setProfile(p);
        setAccountVerified(true);
      } catch (err: unknown) {
        setAuthError(mapAuthError(err, 'Code SMS invalide ou expiré.'));
        throw err;
      } finally {
        setSigningIn(false);
      }
    },
    []
  );

  const signOut = useCallback(async () => {
    if (Capacitor.isNativePlatform()) {
      try {
        await GoogleAuth.signOut();
      } catch {
        // ignore if user signed in via email/SMS
      }
    }
    await firebaseSignOut(auth);
  }, []);

  const refreshProfile = useCallback((patch: Partial<UserProfile>) => {
    setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        accountVerified,
        signingIn,
        authError,
        clearAuthError,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        checkEmailVerified,
        sendPhoneOtp,
        confirmPhoneOtp,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
