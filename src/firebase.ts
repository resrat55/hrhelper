import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  getDocFromServer,
  getDocs,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { Employee, Attendance, AdvanceRequest, DirectMessage, AssignedManager } from './types';

// Initialize Firebase App
const app = initializeApp(firebaseConfig);

// CRITICAL: Initialize Firestore with custom Database ID from config
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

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
  EMPLOYEES: 'employees',
  ATTENDANCE: 'attendance',
  ADVANCES: 'advances',
  MESSAGES: 'messages',
  MANAGERS: 'managers',
};

// Firestore CRUD Operations
export async function syncManagerToDb(manager: AssignedManager): Promise<void> {
  const path = `${COLLECTIONS.MANAGERS}/${manager.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.MANAGERS, manager.id), manager, { merge: true });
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
    await setDoc(doc(db, COLLECTIONS.EMPLOYEES, employee.id), employee, { merge: true });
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
    await setDoc(doc(db, COLLECTIONS.ATTENDANCE, attendance.id), attendance, { merge: true });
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

export async function syncAdvanceToDb(advance: AdvanceRequest): Promise<void> {
  const path = `${COLLECTIONS.ADVANCES}/${advance.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.ADVANCES, advance.id), advance, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncMessageToDb(message: DirectMessage): Promise<void> {
  const path = `${COLLECTIONS.MESSAGES}/${message.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.MESSAGES, message.id), message, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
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

// Google Authentication
export async function signInWithGooglePopup(): Promise<User | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error: any) {
    const errorCode = error?.code || '';
    const errorMessage = error?.message || '';

    // Gracefully handle standard user cancellation, popup closure, or provider dismissal
    if (
      errorCode === 'auth/popup-closed-by-user' ||
      errorCode === 'auth/user-cancelled' ||
      errorCode === 'auth/cancelled-popup-request' ||
      errorCode === 'auth/popup-blocked' ||
      errorMessage.includes('user-cancelled') ||
      errorMessage.includes('popup-closed-by-user') ||
      errorMessage.includes('IdP denied access')
    ) {
      console.info('Google Sign-In popup was closed or cancelled by user.');
      return null;
    }

    console.warn('Google Sign-In could not be completed:', errorMessage || error);
    return null;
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
  onManagersChange?: (managers: AssignedManager[]) => void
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

  return () => {
    unsubEmployees();
    unsubAttendance();
    unsubAdvances();
    unsubMessages();
    unsubManagers?.();
  };
}
