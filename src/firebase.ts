import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  reload,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  getDoc,
  getDocFromServer,
  getDocs,
  writeBatch,
  query,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { Employee, Attendance, AdvanceRequest, DirectMessage, AssignedManager, AssignedBoss, Company, PlatformAdmin, CompanyExpense } from './types';

// Initialize Firebase App
const app = initializeApp(firebaseConfig);

// CRITICAL: Initialize Firestore with custom Database ID from config
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export { onAuthStateChanged };
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

// Guard against internal Firebase Auth assertion race conditions (e.g. pending promise in iframe popups)
if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    const msg = typeof reason === 'string' ? reason : (reason?.message || '');
    if (
      msg.includes('Pending promise was never set') ||
      msg.includes('INTERNAL ASSERTION FAILED')
    ) {
      // Prevent uncaught console error crashing devtools or alerting error boundaries
      event.preventDefault();
      console.warn('Handled benign Firebase Auth popup race condition:', msg);
    }
  });
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map((provider) => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Connectivity test mandated by Firebase Skill
export async function testFirestoreConnection(): Promise<boolean> {
  const path = 'test/connection';
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    // Attempt ping write
    try {
      await setDoc(doc(db, 'test', 'connection'), {
        status: 'online',
        timestamp: new Date().toISOString(),
      });
      return true;
    } catch {
      return false;
    }
  }
}

// Call test connection immediately on load
testFirestoreConnection().catch((err) => console.warn('Firestore initial test ping:', err));

// Collection references
export const COLLECTIONS = {
  COMPANIES: 'companies',
  PLATFORM_ADMINS: 'platform_admins',
  EMPLOYEES: 'employees',
  ATTENDANCE: 'attendance',
  ADVANCES: 'advances',
  MESSAGES: 'messages',
  EXPENSES: 'expenses',
  MANAGERS: 'managers',
  BOSSES: 'bosses',
};

// Firestore CRUD Operations for Companies (Multi-tenant organizations)
export async function syncCompanyToDb(company: Company): Promise<void> {
  const path = `${COLLECTIONS.COMPANIES}/${company.id}`;
  try {
    const safeData = JSON.parse(JSON.stringify(company));
    await setDoc(doc(db, COLLECTIONS.COMPANIES, company.id), safeData, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCompanyFromDb(companyId: string): Promise<void> {
  const path = `${COLLECTIONS.COMPANIES}/${companyId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.COMPANIES, companyId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteCompanyCascadeFromDb(companyId: string): Promise<void> {
  try {
    const tenantCollections = [
      COLLECTIONS.EMPLOYEES,
      COLLECTIONS.ATTENDANCE,
      COLLECTIONS.ADVANCES,
      COLLECTIONS.MESSAGES,
      COLLECTIONS.EXPENSES,
      COLLECTIONS.MANAGERS,
      COLLECTIONS.BOSSES,
    ];
    for (const colName of tenantCollections) {
      const q = query(collection(db, colName), where('companyId', '==', companyId));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
    await deleteDoc(doc(db, COLLECTIONS.COMPANIES, companyId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${COLLECTIONS.COMPANIES}/${companyId}`);
  }
}

export async function clearCompanyDbData(companyId?: string): Promise<void> {
  try {
    const collectionsToClear = [
      COLLECTIONS.EMPLOYEES,
      COLLECTIONS.ATTENDANCE,
      COLLECTIONS.ADVANCES,
      COLLECTIONS.MESSAGES,
      COLLECTIONS.EXPENSES,
    ];
    for (const colName of collectionsToClear) {
      const snap = companyId
        ? await getDocs(query(collection(db, colName), where('companyId', '==', companyId)))
        : await getDocs(collection(db, colName));
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'batch-clear-company');
  }
}

// One-time fresh-launch purge guarded by a Firestore sentinel document (runs exactly once)
export async function purgeAllDatabaseRecordsOnce(): Promise<boolean> {
  const sentinelRef = doc(db, 'test', 'fresh_launch_v2');
  try {
    const sentinelSnap = await getDoc(sentinelRef);
    if (sentinelSnap.exists()) {
      return false;
    }

    const allCollections = [
      COLLECTIONS.COMPANIES,
      COLLECTIONS.PLATFORM_ADMINS,
      COLLECTIONS.BOSSES,
      COLLECTIONS.MANAGERS,
      COLLECTIONS.EMPLOYEES,
      COLLECTIONS.ATTENDANCE,
      COLLECTIONS.ADVANCES,
      COLLECTIONS.MESSAGES,
      COLLECTIONS.EXPENSES,
    ];

    for (const colName of allCollections) {
      const snap = await getDocs(collection(db, colName));
      if (!snap.empty) {
        const docs = snap.docs;
        // Chunk batches below Firestore's 500-op limit
        for (let i = 0; i < docs.length; i += 400) {
          const batch = writeBatch(db);
          docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      }
    }

    await setDoc(sentinelRef, {
      status: 'fresh',
      wipedAt: new Date().toISOString(),
    });
    return true;
  } catch (err) {
    console.warn('Fresh launch purge check notice:', err);
    return false;
  }
}

// Firestore CRUD Operations for Company Expenses / Other Costs
export async function syncExpenseToDb(expense: CompanyExpense): Promise<void> {
  const path = `${COLLECTIONS.EXPENSES}/${expense.id}`;
  try {
    const safeData = JSON.parse(JSON.stringify(expense));
    await setDoc(doc(db, COLLECTIONS.EXPENSES, expense.id), safeData, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteExpenseFromDb(expenseId: string): Promise<void> {
  const path = `${COLLECTIONS.EXPENSES}/${expenseId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.EXPENSES, expenseId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Firestore CRUD Operations for Platform Admins
export async function syncPlatformAdminToDb(admin: PlatformAdmin): Promise<void> {
  const path = `${COLLECTIONS.PLATFORM_ADMINS}/${admin.id}`;
  try {
    const safeData = JSON.parse(JSON.stringify(admin));
    await setDoc(doc(db, COLLECTIONS.PLATFORM_ADMINS, admin.id), safeData, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deletePlatformAdminFromDb(adminId: string, email?: string): Promise<void> {
  const path = `${COLLECTIONS.PLATFORM_ADMINS}/${adminId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.PLATFORM_ADMINS, adminId));
    const targetEmail = (email || '').trim().toLowerCase();
    if (targetEmail) {
      const snap = await getDocs(collection(db, COLLECTIONS.PLATFORM_ADMINS));
      const duplicateDeletes: Promise<void>[] = [];
      snap.forEach((docSnap) => {
        if (docSnap.id === adminId) return;
        const data = docSnap.data() as Partial<PlatformAdmin>;
        if ((data.email || '').trim().toLowerCase() === targetEmail) {
          duplicateDeletes.push(deleteDoc(doc(db, COLLECTIONS.PLATFORM_ADMINS, docSnap.id)));
        }
      });
      if (duplicateDeletes.length > 0) {
        await Promise.all(duplicateDeletes);
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Firestore CRUD Operations for Executive Bosses
export async function syncBossToDb(boss: AssignedBoss): Promise<void> {
  const path = `${COLLECTIONS.BOSSES}/${boss.id}`;
  try {
    const safeBossData = JSON.parse(JSON.stringify(boss));
    await setDoc(doc(db, COLLECTIONS.BOSSES, boss.id), safeBossData, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteBossFromDb(bossId: string): Promise<void> {
  const path = `${COLLECTIONS.BOSSES}/${bossId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.BOSSES, bossId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Firestore CRUD Operations
export async function syncManagerToDb(manager: AssignedManager): Promise<void> {
  const path = `${COLLECTIONS.MANAGERS}/${manager.id}`;
  try {
    const safeData = JSON.parse(JSON.stringify(manager));
    await setDoc(doc(db, COLLECTIONS.MANAGERS, manager.id), safeData, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteManagerFromDb(managerId: string): Promise<void> {
  const path = `${COLLECTIONS.MANAGERS}/${managerId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.MANAGERS, managerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncEmployeeToDb(employee: Employee): Promise<void> {
  const path = `${COLLECTIONS.EMPLOYEES}/${employee.id}`;
  try {
    // Strip undefined properties before writing to Firestore
    const safeEmployeeData = JSON.parse(JSON.stringify(employee));
    await setDoc(doc(db, COLLECTIONS.EMPLOYEES, employee.id), safeEmployeeData, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteEmployeeFromDb(employeeId: string): Promise<void> {
  const path = `${COLLECTIONS.EMPLOYEES}/${employeeId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.EMPLOYEES, employeeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncAttendanceToDb(attendance: Attendance): Promise<void> {
  const path = `${COLLECTIONS.ATTENDANCE}/${attendance.id}`;
  try {
    const safeData = JSON.parse(JSON.stringify(attendance));
    await setDoc(doc(db, COLLECTIONS.ATTENDANCE, attendance.id), safeData, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteAttendanceFromDb(attendanceId: string): Promise<void> {
  const path = `${COLLECTIONS.ATTENDANCE}/${attendanceId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.ATTENDANCE, attendanceId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteAttendancesByEmployeeIdFromDb(employeeId: string): Promise<void> {
  try {
    const q = query(collection(db, COLLECTIONS.ATTENDANCE), where('employeeId', '==', employeeId));
    const snap = await getDocs(q);
    const promises = snap.docs.map((docSnap) => deleteDoc(docSnap.ref));
    await Promise.all(promises);
  } catch (err) {
    console.error(`Failed to delete attendances for employee ${employeeId}:`, err);
  }
}

export async function syncAdvanceToDb(advance: AdvanceRequest): Promise<void> {
  const path = `${COLLECTIONS.ADVANCES}/${advance.id}`;
  try {
    const safeData = JSON.parse(JSON.stringify(advance));
    await setDoc(doc(db, COLLECTIONS.ADVANCES, advance.id), safeData, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteAdvanceFromDb(advanceId: string): Promise<void> {
  const path = `${COLLECTIONS.ADVANCES}/${advanceId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.ADVANCES, advanceId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteAdvancesByEmployeeIdFromDb(employeeId: string): Promise<void> {
  try {
    const q = query(collection(db, COLLECTIONS.ADVANCES), where('employeeId', '==', employeeId));
    const snap = await getDocs(q);
    const promises = snap.docs.map((docSnap) => deleteDoc(docSnap.ref));
    await Promise.all(promises);
  } catch (err) {
    console.error(`Failed to delete advances for employee ${employeeId}:`, err);
  }
}

export async function syncMessageToDb(message: DirectMessage): Promise<void> {
  const path = `${COLLECTIONS.MESSAGES}/${message.id}`;
  try {
    const safeData = JSON.parse(JSON.stringify(message));
    await setDoc(doc(db, COLLECTIONS.MESSAGES, message.id), safeData, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteMessageFromDb(messageId: string): Promise<void> {
  const path = `${COLLECTIONS.MESSAGES}/${messageId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.MESSAGES, messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function purgeDemoDocumentsFromDb(
  demoEmployeeIds: Set<string>,
  demoAttendanceIds: Set<string>,
  demoAdvanceIds: Set<string>,
  demoMessageIds: Set<string>,
  demoManagerIds?: Set<string>
): Promise<void> {
  try {
    const batch = writeBatch(db);
    let count = 0;

    // Delete known demo employee docs
    demoEmployeeIds.forEach((id) => {
      batch.delete(doc(db, COLLECTIONS.EMPLOYEES, id));
      count++;
    });

    // Delete known demo attendance docs
    demoAttendanceIds.forEach((id) => {
      batch.delete(doc(db, COLLECTIONS.ATTENDANCE, id));
      count++;
    });

    // Delete known demo advance docs
    demoAdvanceIds.forEach((id) => {
      batch.delete(doc(db, COLLECTIONS.ADVANCES, id));
      count++;
    });

    // Delete known demo message docs
    demoMessageIds.forEach((id) => {
      batch.delete(doc(db, COLLECTIONS.MESSAGES, id));
      count++;
    });

    // Delete known demo manager docs
    if (demoManagerIds) {
      demoManagerIds.forEach((id) => {
        batch.delete(doc(db, COLLECTIONS.MANAGERS, id));
        count++;
      });
    }

    if (count > 0) {
      await batch.commit();
      console.info(`Purged demo artifacts from Firestore (${count} targets). Ready to launch.`);
    }
  } catch (err) {
    console.warn('Demo purge notice:', err);
  }
}

export async function clearAllDbData(): Promise<void> {
  try {
    const collectionsToClear = [
      COLLECTIONS.EMPLOYEES,
      COLLECTIONS.ATTENDANCE,
      COLLECTIONS.ADVANCES,
      COLLECTIONS.MESSAGES,
    ];

    for (const colName of collectionsToClear) {
      const snap = await getDocs(collection(db, colName));
      const batch = writeBatch(db);
      snap.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'batch-clear');
  }
}

// Google Authentication (Popup for desktop/iframe, Redirect for Android WebView / Web-to-APK)
export const GOOGLE_REDIRECT_FLAG_KEY = 'chronospay_google_redirect_pending';
export type GoogleRedirectOrigin = 'login' | 'company_register';

export function isInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isAndroidWebView(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);
  const hasWv = /;\s*wv\)/i.test(ua) || /\bwv\b/i.test(ua);
  const isVersionChrome =
    isAndroid && /Version\/\d+(\.\d+)?/i.test(ua) && /Chrome\/\d+/i.test(ua);
  const hasBridge =
    typeof (window as any).Capacitor !== 'undefined' ||
    typeof (window as any).cordova !== 'undefined' ||
    typeof (window as any).Android !== 'undefined' ||
    typeof (window as any).ReactNativeWebView !== 'undefined';
  return hasWv || isVersionChrome || hasBridge;
}

export function shouldUseGoogleRedirect(): boolean {
  // Never redirect inside an iframe (e.g. AI Studio preview) where popups are required
  return !isInIframe() && isAndroidWebView();
}

export function getGoogleAuthErrorMessage(errorCode?: string, errorMessage?: string): string {
  const code = errorCode || '';
  const msg = errorMessage || '';
  if (code === 'auth/disallowed-useragent' || msg.includes('disallowed_useragent')) {
    return 'Google blocks OAuth inside this embedded app browser. Please sign in with your Email & Password, or open the app in Chrome.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This app domain is not authorized in Firebase Console (Authentication → Settings → Authorized domains). Please add it or sign in with Email & Password.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Google Sign-In is not enabled in Firebase Console (Authentication → Sign-in method). Please enable Google or sign in with Email & Password.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while connecting to Google. Please check your internet connection and try again.';
  }
  return msg || 'Google Sign-In could not be completed. Please try again or use Email & Password.';
}

let cachedRedirectPromise: Promise<{ user: User | null; error?: any }> | null = null;

function getRedirectResultOnce(): Promise<{ user: User | null; error?: any }> {
  if (!cachedRedirectPromise) {
    cachedRedirectPromise = getRedirectResult(auth)
      .then((res) => ({ user: res?.user || null }))
      .catch((error) => ({ user: null, error }));
  }
  return cachedRedirectPromise;
}

export function getPendingGoogleRedirectOrigin(): GoogleRedirectOrigin | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = localStorage.getItem(GOOGLE_REDIRECT_FLAG_KEY);
    return val === 'login' || val === 'company_register' ? val : null;
  } catch {
    return null;
  }
}

export function clearPendingGoogleRedirectOrigin(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(GOOGLE_REDIRECT_FLAG_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function signInWithGoogleRedirect(origin: GoogleRedirectOrigin = 'login'): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(GOOGLE_REDIRECT_FLAG_KEY, origin);
    } catch {
      // ignore storage errors
    }
  }
  cachedRedirectPromise = null;
  await signInWithRedirect(auth, googleProvider);
}

export async function consumeGoogleRedirectResult(
  expectedOrigin: GoogleRedirectOrigin
): Promise<{
  status: 'none' | 'success' | 'empty' | 'error';
  user?: User;
  message?: string;
}> {
  const pendingOrigin = getPendingGoogleRedirectOrigin();
  const { user, error } = await getRedirectResultOnce();

  if (pendingOrigin && pendingOrigin !== expectedOrigin) {
    return { status: 'none' };
  }

  if (error) {
    if (pendingOrigin === expectedOrigin) {
      clearPendingGoogleRedirectOrigin();
    }
    const code = error?.code || '';
    const msg = error?.message || String(error || '');
    if (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/user-cancelled' ||
      code === 'auth/cancelled-popup-request'
    ) {
      return { status: 'none' };
    }
    return { status: 'error', message: getGoogleAuthErrorMessage(code, msg) };
  }

  if (user) {
    if (pendingOrigin === expectedOrigin) {
      clearPendingGoogleRedirectOrigin();
    }
    return { status: 'success', user };
  }

  // Fallback: some WebViews lose the redirect result token due to storage partitioning even after signing in
  if (pendingOrigin === expectedOrigin) {
    try {
      if (typeof auth.authStateReady === 'function') {
        await auth.authStateReady();
      }
    } catch {
      // ignore
    }
    const current = auth.currentUser;
    const isGoogleUser = Boolean(
      current?.providerData?.some((p) => p?.providerId === 'google.com')
    );
    clearPendingGoogleRedirectOrigin();
    if (current && isGoogleUser) {
      return { status: 'success', user: current };
    }
    return {
      status: 'empty',
      message:
        'Google Sign-In did not return a session inside this app browser. Please sign in with your Email & Password, or open the app in Chrome.',
    };
  }

  return { status: 'none' };
}

export async function signInWithGooglePopup(): Promise<User | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error: any) {
    const errorCode = error?.code || '';
    const errorMessage = error?.message || String(error || '');

    // Gracefully handle standard user cancellation, popup closure, provider dismissal, or iframe assertion timing artifacts
    if (
      errorCode === 'auth/popup-closed-by-user' ||
      errorCode === 'auth/user-cancelled' ||
      errorCode === 'auth/cancelled-popup-request' ||
      errorCode === 'auth/popup-blocked' ||
      errorMessage.includes('user-cancelled') ||
      errorMessage.includes('popup-closed-by-user') ||
      errorMessage.includes('IdP denied access') ||
      errorMessage.includes('Pending promise was never set') ||
      errorMessage.includes('INTERNAL ASSERTION FAILED')
    ) {
      console.info('Google Sign-In popup was closed, cancelled, or superseded:', errorMessage || errorCode);
      return null;
    }

    if (
      errorCode === 'auth/disallowed-useragent' ||
      errorCode === 'auth/unauthorized-domain' ||
      errorCode === 'auth/operation-not-allowed' ||
      errorCode === 'auth/network-request-failed'
    ) {
      throw new Error(getGoogleAuthErrorMessage(errorCode, errorMessage));
    }

    console.warn('Google Sign-In notice:', errorMessage || error);
    return null;
  }
}

// Email & Password Authentication with Email Verification
export async function signUpWithFirebaseEmail(
  email: string,
  pass: string,
  displayName?: string
): Promise<{ user: User; emailSent: boolean }> {
  const cred = await createUserWithEmailAndPassword(auth, email, pass);
  if (displayName && cred.user) {
    try {
      await updateProfile(cred.user, { displayName });
    } catch (e) {
      console.warn('Could not set displayName on Firebase user:', e);
    }
  }

  let emailSent = false;
  try {
    await sendEmailVerification(cred.user);
    emailSent = true;
  } catch (err) {
    console.warn('sendEmailVerification caught:', err);
  }

  return { user: cred.user, emailSent };
}

function getProvisioningAuth() {
  const existing = getApps().find((a) => a.name === 'provisioning');
  const secApp = existing || initializeApp(firebaseConfig, 'provisioning');
  return getAuth(secApp);
}

function generateTempAuthPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$';
  let out = 'Tmp#';
  const buf = new Uint32Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length; i++) {
      out += chars[buf[i] % chars.length];
    }
  } else {
    for (let i = 0; i < 12; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
  }
  return out;
}

export interface ProvisionVerificationResult {
  status: 'sent' | 'already_verified' | 'already_exists' | 'disabled' | 'failed';
  emailSent: boolean;
  message: string;
}

/**
 * Provisions a newly assigned user into a secondary Firebase Auth instance with the
 * initial password provided by the authority and sends the native Firebase
 * Email Address Verification email (without signing out the current user).
 */
export async function provisionAndSendVerificationEmail(
  email: string,
  password?: string,
  displayName?: string
): Promise<ProvisionVerificationResult> {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      status: 'failed',
      emailSent: false,
      message: 'A valid email address is required to send the verification email.',
    };
  }

  const cleanDisplayName = (displayName || cleanEmail.split('@')[0]).trim();
  const safeProvidedPass = (password || '').trim();
  const initialPass = safeProvidedPass.length >= 6 ? safeProvidedPass : generateTempAuthPassword();
  const provAuth = getProvisioningAuth();

  try {
    const cred = await createUserWithEmailAndPassword(provAuth, cleanEmail, initialPass);
    if (cleanDisplayName && cred.user) {
      try {
        await updateProfile(cred.user, { displayName: cleanDisplayName });
      } catch {
        // non-fatal
      }
    }

    try {
      await sendEmailVerification(cred.user);
      await firebaseSignOut(provAuth).catch(() => {});
      return {
        status: 'sent',
        emailSent: true,
        message: `Verification email sent to ${cleanEmail}.`,
      };
    } catch (sendErr: any) {
      console.warn('Secondary sendEmailVerification notice:', sendErr?.message || sendErr);
      await firebaseSignOut(provAuth).catch(() => {});
      return {
        status: 'failed',
        emailSent: false,
        message: `Account created for ${cleanEmail}, but the verification email could not be sent right now.`,
      };
    }
  } catch (err: any) {
    const code = err?.code || '';
    if (code === 'auth/email-already-in-use') {
      if (safeProvidedPass.length >= 6) {
        try {
          const existingCred = await signInWithEmailAndPassword(provAuth, cleanEmail, safeProvidedPass);
          if (existingCred.user.emailVerified) {
            await firebaseSignOut(provAuth).catch(() => {});
            return {
              status: 'already_verified',
              emailSent: true,
              message: `${cleanEmail} is already verified in Firebase Authentication.`,
            };
          }
          await sendEmailVerification(existingCred.user);
          await firebaseSignOut(provAuth).catch(() => {});
          return {
            status: 'sent',
            emailSent: true,
            message: `Verification email sent to ${cleanEmail}.`,
          };
        } catch {
          await firebaseSignOut(provAuth).catch(() => {});
          return {
            status: 'already_exists',
            emailSent: false,
            message: `${cleanEmail} already exists in authentication with a different password. Use "Send Reset Link" if they need to reset their password.`,
          };
        }
      }
      await firebaseSignOut(provAuth).catch(() => {});
      return {
        status: 'already_exists',
        emailSent: false,
        message: `${cleanEmail} already exists in authentication. Use "Send Reset Link" if they need to reset their password.`,
      };
    }
    await firebaseSignOut(provAuth).catch(() => {});
    if (code === 'auth/operation-not-allowed') {
      return {
        status: 'disabled',
        emailSent: false,
        message:
          'Email/Password sign-up is disabled in Firebase Console. Enable it under Authentication → Sign-in method to send verification emails.',
      };
    }
    if (code === 'auth/too-many-requests') {
      return {
        status: 'failed',
        emailSent: false,
        message: 'Too many requests. Please wait a few minutes before sending another verification email.',
      };
    }
    return {
      status: 'failed',
      emailSent: false,
      message: err?.message || `Could not send verification email to ${cleanEmail}.`,
    };
  }
}

/**
 * Dedicated Reset Password email link action (native Firebase sendPasswordResetEmail).
 */
export async function sendUserInvitationLink(
  email: string,
  _password?: string,
  _displayName?: string
): Promise<ProvisionVerificationResult> {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      status: 'failed',
      emailSent: false,
      message: 'A valid email address is required to send the password reset link.',
    };
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
    return {
      status: 'sent',
      emailSent: true,
      message: `Password reset email sent to ${cleanEmail}. Check inbox/spam to choose a new password.`,
    };
  } catch (err: any) {
    if (err?.code === 'auth/too-many-requests') {
      return {
        status: 'failed',
        emailSent: false,
        message: 'Too many requests. Please wait a few minutes and try again.',
      };
    }
    return {
      status: 'failed',
      emailSent: false,
      message: err?.message || `Could not send password reset email to ${cleanEmail}.`,
    };
  }
}

export async function checkPlatformAdminsExistInDb(): Promise<boolean> {
  const snap = await getDocs(collection(db, COLLECTIONS.PLATFORM_ADMINS));
  return !snap.empty;
}

export async function signInWithFirebaseEmail(
  email: string,
  pass: string
): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email, pass);
  return cred.user;
}

export async function sendFirebaseEmailVerification(user?: User): Promise<boolean> {
  const targetUser = user || auth.currentUser;
  if (!targetUser) {
    throw new Error('No active user account found to send verification email.');
  }
  await sendEmailVerification(targetUser);
  return true;
}

export async function reloadFirebaseUser(user?: User): Promise<User | null> {
  const targetUser = user || auth.currentUser;
  if (!targetUser) return null;
  await reload(targetUser);
  if (targetUser.emailVerified) {
    // Refresh cached JWT so Firestore rules receive email_verified == true immediately
    await targetUser.getIdToken(true);
  }
  return targetUser;
}

export async function refreshVerifiedAuthSession(
  expectedEmail: string
): Promise<{ verified: boolean; user: User | null }> {
  const current = auth.currentUser;
  if (!current || !current.email) {
    return { verified: false, user: null };
  }
  if (current.email.toLowerCase() !== expectedEmail.trim().toLowerCase()) {
    return { verified: false, user: current };
  }
  await reload(current);
  if (current.emailVerified) {
    await current.getIdToken(true);
    return { verified: true, user: current };
  }
  return { verified: false, user: current };
}

export async function sendFirebasePasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email);
}

export async function requestPasswordResetLink(
  email: string,
  displayName?: string
): Promise<{ success: boolean; message: string }> {
  const cleanEmail = (email || '').trim();
  if (!cleanEmail) {
    return { success: false, message: 'Please provide a valid email address.' };
  }

  try {
    await sendPasswordResetEmail(auth, cleanEmail);
    return {
      success: true,
      message: `Password reset link sent to ${cleanEmail}! Please check your email inbox to set your new password.`,
    };
  } catch (err: any) {
    const code = err?.code || '';
    // If account not yet registered in Firebase (e.g. initial demo/local account), register it and send reset link
    if (code === 'auth/user-not-found' || err?.message?.includes('user-not-found')) {
      try {
        const tempKey = 'Sec#' + Math.random().toString(36).slice(-8) + '9X!';
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, tempKey);
        if (displayName && cred.user) {
          try {
            await updateProfile(cred.user, { displayName });
          } catch {}
        }
        await sendPasswordResetEmail(auth, cleanEmail);
        return {
          success: true,
          message: `Password reset link sent to ${cleanEmail}! Please check your email inbox to set your new password.`,
        };
      } catch (innerErr: any) {
        return {
          success: false,
          message: innerErr?.message || 'Unable to generate password reset link for this email.',
        };
      }
    }
    if (code === 'auth/invalid-email') {
      return { success: false, message: 'The specified email address is invalid.' };
    }
    if (code === 'auth/too-many-requests') {
      return { success: false, message: 'Too many requests. Please wait a moment before trying again.' };
    }
    return {
      success: false,
      message: err?.message || 'Failed to send password reset email. Please try again.',
    };
  }
}

export async function logOutFirebase(): Promise<void> {
  try {
    await firebaseSignOut(auth);
  } catch (error: any) {
    console.warn('Firebase Sign-Out notice:', error?.message || error);
  }
}

// Subscriptions
export function subscribeToFirestore(
  onEmployeesChange: (employees: Employee[]) => void,
  onAttendanceChange: (attendance: Attendance[]) => void,
  onAdvancesChange: (advances: AdvanceRequest[]) => void,
  onMessagesChange: (messages: DirectMessage[]) => void,
  onError?: (err: Error) => void,
  onManagersChange?: (managers: AssignedManager[]) => void,
  onBossesChange?: (bosses: AssignedBoss[]) => void
) {
  const unsubEmployees = onSnapshot(
    collection(db, COLLECTIONS.EMPLOYEES),
    (snapshot) => {
      const list: Employee[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as Employee);
      });
      onEmployeesChange(list);
    },
    (err) => {
      onError?.(err);
      handleFirestoreError(err, OperationType.GET, COLLECTIONS.EMPLOYEES);
    }
  );

  const unsubAttendance = onSnapshot(
    collection(db, COLLECTIONS.ATTENDANCE),
    (snapshot) => {
      const list: Attendance[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as Attendance);
      });
      onAttendanceChange(list);
    },
    (err) => {
      onError?.(err);
      handleFirestoreError(err, OperationType.GET, COLLECTIONS.ATTENDANCE);
    }
  );

  const unsubAdvances = onSnapshot(
    collection(db, COLLECTIONS.ADVANCES),
    (snapshot) => {
      const list: AdvanceRequest[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as AdvanceRequest);
      });
      onAdvancesChange(list);
    },
    (err) => {
      onError?.(err);
      handleFirestoreError(err, OperationType.GET, COLLECTIONS.ADVANCES);
    }
  );

  const unsubMessages = onSnapshot(
    collection(db, COLLECTIONS.MESSAGES),
    (snapshot) => {
      const list: DirectMessage[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as DirectMessage);
      });
      onMessagesChange(list);
    },
    (err) => {
      onError?.(err);
      handleFirestoreError(err, OperationType.GET, COLLECTIONS.MESSAGES);
    }
  );

  let unsubManagers: (() => void) | undefined;
  if (onManagersChange) {
    unsubManagers = onSnapshot(
      collection(db, COLLECTIONS.MANAGERS),
      (snapshot) => {
        const list: AssignedManager[] = [];
        snapshot.forEach((d) => {
          list.push(d.data() as AssignedManager);
        });
        onManagersChange(list);
      },
      (err) => {
        onError?.(err);
        handleFirestoreError(err, OperationType.GET, COLLECTIONS.MANAGERS);
      }
    );
  }

  let unsubBosses: (() => void) | undefined;
  if (onBossesChange) {
    unsubBosses = onSnapshot(
      collection(db, COLLECTIONS.BOSSES),
      (snapshot) => {
        const list: AssignedBoss[] = [];
        snapshot.forEach((d) => {
          list.push(d.data() as AssignedBoss);
        });
        onBossesChange(list);
      },
      (err) => {
        onError?.(err);
        handleFirestoreError(err, OperationType.GET, COLLECTIONS.BOSSES);
      }
    );
  }

  return () => {
    unsubEmployees();
    unsubAttendance();
    unsubAdvances();
    unsubMessages();
    unsubManagers?.();
    unsubBosses?.();
  };
}

export function onBossesChange(callback: (bosses: AssignedBoss[]) => void) {
  return onSnapshot(
    collection(db, COLLECTIONS.BOSSES),
    (snapshot) => {
      const list: AssignedBoss[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as AssignedBoss);
      });
      callback(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, COLLECTIONS.BOSSES);
    }
  );
}

export function onCompaniesChange(
  callback: (companies: Company[]) => void,
  onError?: (err: Error) => void
) {
  return onSnapshot(
    collection(db, COLLECTIONS.COMPANIES),
    (snapshot) => {
      const list: Company[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as Company);
      });
      callback(list);
    },
    (err) => {
      onError?.(err);
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.COMPANIES);
    }
  );
}

export function onPlatformAdminsChange(
  callback: (admins: PlatformAdmin[]) => void,
  onError?: (err: Error) => void
) {
  return onSnapshot(
    collection(db, COLLECTIONS.PLATFORM_ADMINS),
    (snapshot) => {
      const list: PlatformAdmin[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as PlatformAdmin);
      });
      callback(list);
    },
    (err) => {
      onError?.(err);
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.PLATFORM_ADMINS);
    }
  );
}

export function onExpensesChange(
  callback: (expenses: CompanyExpense[]) => void,
  onError?: (err: Error) => void
) {
  return onSnapshot(
    collection(db, COLLECTIONS.EXPENSES),
    (snapshot) => {
      const list: CompanyExpense[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as CompanyExpense);
      });
      callback(list);
    },
    (err) => {
      onError?.(err);
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.EXPENSES);
    }
  );
}
