import { initializeApp, getApps } from "firebase/app";
import {
  connectAuthEmulator, createUserWithEmailAndPassword, getAuth,
  onIdTokenChanged, sendPasswordResetEmail, signInWithEmailAndPassword,
  signOut, updateProfile, type Auth, type User,
} from "firebase/auth";
import { getCloudConfig } from "./firebaseConfig";

let auth: Auth | undefined;
export function getFirebaseAuth(): Auth {
  if (auth) return auth;
  const config = getCloudConfig();
  if (!config?.apiKey || !config.projectId || !config.appId) {
    throw new Error("Cloud accounts are not configured. You can continue as a guest.");
  }
  const app = getApps().find((a) => a.name === "layam") ?? initializeApp(config, "layam");
  auth = getAuth(app);
  if (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATORS === "true") {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  }
  return auth;
}

export async function authenticate(email: string, password: string, name?: string): Promise<User> {
  const instance = getFirebaseAuth();
  const result = name === undefined
    ? await signInWithEmailAndPassword(instance, email.trim(), password)
    : await createUserWithEmailAndPassword(instance, email.trim(), password);
  if (name !== undefined) await updateProfile(result.user, { displayName: name.trim() });
  return result.user;
}

export async function logoutFirebase(): Promise<void> {
  if (auth) await signOut(auth);
}

export async function resetPassword(email: string): Promise<void> {
  if (!email.trim()) throw new Error("Enter your email address first.");
  await sendPasswordResetEmail(getFirebaseAuth(), email.trim());
}

export function observeSession(next: (user: User | null) => void): () => void {
  return onIdTokenChanged(getFirebaseAuth(), next);
}

export function accountError(error: unknown): string {
  const code = (error as { code?: string })?.code;
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found": return "Email or password is incorrect.";
    case "auth/email-already-in-use": return "An account already uses this email.";
    case "auth/invalid-email": return "Enter a valid email address.";
    case "auth/weak-password": return "Choose a stronger password (at least 6 characters).";
    case "auth/too-many-requests": return "Too many attempts. Please try again later.";
    case "auth/network-request-failed": return "Cannot reach the account service. Check your connection.";
    case "auth/operation-not-allowed": return "Email sign-in is not enabled for this Firebase project.";
    case "auth/unauthorized-domain": return "This site is not authorized for sign-in in Firebase.";
    case "auth/configuration-not-found": return "The Firebase sign-in setup is incomplete.";
    default: return error instanceof Error && !code ? error.message : "The account request failed. Please try again.";
  }
}
