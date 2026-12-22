import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { AppSettings, Chapter, Lesson, Subject } from '../types/mayelio';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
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

let connectionTested = false;

export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export const ADMIN_OWNER_EMAILS = ['elvysmoutou6@gmail.com', 'moutouelvys7@gmail.com'];

export function isVerifiedOwnerEmail(email: string | null | undefined, emailVerified: boolean | undefined): boolean {
  if (!email || !emailVerified) return false;
  return ADMIN_OWNER_EMAILS.includes(email.toLowerCase());
}

export async function signInAdminWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutFirebase() {
  await signOut(auth);
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) || 'item';
}

export interface FirestorePublicCatalog {
  subjects: Partial<Subject>[];
  chapters: Partial<Chapter>[];
  lessons: Partial<Lesson>[];
  settings: Partial<AppSettings> | null;
}

/**
 * Bounded one-time reads (Spark free-tier safe, no persistent listeners).
 */
export async function loadPublicCatalogFromFirestore(): Promise<FirestorePublicCatalog | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  try {
    const [settingsSnap, subjectsSnap, chaptersSnap, lessonsSnap] = await Promise.all([
      getDoc(doc(db, 'settings', 'public')),
      getDocs(query(collection(db, 'subjects'), limit(50))),
      getDocs(query(collection(db, 'chapters'), limit(150))),
      getDocs(query(collection(db, 'lessons'), where('isPublished', '==', true), limit(300))),
    ]);

    const settings = settingsSnap.exists()
      ? (settingsSnap.data() as Partial<AppSettings>)
      : null;

    const subjects: Partial<Subject>[] = subjectsSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name || ''),
        slug: String(data.slug || d.id),
        shortDesc: String(data.shortDesc || ''),
        sortOrder: Number(data.sortOrder ?? 1),
      };
    });

    const chapters: Partial<Chapter>[] = chaptersSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        subjectId: String(data.subjectId || ''),
        title: String(data.title || ''),
        summary: String(data.summary || ''),
        sortOrder: Number(data.sortOrder ?? 1),
      };
    });

    const lessons: Partial<Lesson>[] = lessonsSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        subjectId: String(data.subjectId || ''),
        chapterId: String(data.chapterId || ''),
        title: String(data.title || ''),
        summary: String(data.summary || ''),
        isFree: Boolean(data.isFree),
        isPublished: Boolean(data.isPublished),
        estimatedMinutes: Number(data.estimatedMinutes ?? 10),
      };
    });

    if (subjects.length === 0 && chapters.length === 0 && lessons.length === 0 && !settings) {
      return null;
    }
    return { subjects, chapters, lessons, settings };
  } catch {
    // Gracefully fall back to local catalog if offline or rules not yet initialized
    return null;
  }
}

export async function syncCatalogToFirestore(
  subjects: Subject[],
  chapters: Chapter[],
  lessons: Lesson[],
  settings: AppSettings
): Promise<{ syncedSubjects: number; syncedChapters: number; syncedLessons: number }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Connectez-vous avec Google avant de synchroniser vers Cloud Firestore.');
  }

  const ownerId = sanitizeId(user.uid);
  const privatePath = `users/${ownerId}/private`;
  try {
    await setDoc(doc(db, privatePath, 'profile'), {
      userId: ownerId,
      email: (user.email || '').slice(0, 160),
      displayName: (user.displayName || user.email || 'Admin Mayélio').slice(0, 100),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${privatePath}/profile`);
  }

  const settingsPath = 'settings/public';
  try {
    await setDoc(doc(db, 'settings', 'public'), {
      monthlyPriceFcfa: Math.max(100, Math.min(500000, Math.round(settings.monthlyPriceFcfa))),
      passBepcPriceFcfa: Math.max(100, Math.min(1000000, Math.round(settings.passBepcPriceFcfa))),
      examDateIso: /^\d{4}-\d{2}-\d{2}$/.test(settings.examDateIso)
        ? settings.examDateIso
        : '2027-07-02',
      whatsappPhone: settings.whatsappPhone.slice(0, 20),
      mtnMomoNumber: settings.mtnMomoNumber.slice(0, 20),
      airtelMoneyNumber: settings.airtelMoneyNumber.slice(0, 20),
      paymentAccountName: settings.paymentAccountName.slice(0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, settingsPath);
  }

  let syncedSubjects = 0;
  for (const subj of subjects) {
    const sid = sanitizeId(subj.id);
    const sPath = `subjects/${sid}`;
    try {
      await setDoc(doc(db, 'subjects', sid), {
        ownerId,
        name: subj.name.slice(0, 80),
        slug: sanitizeId(subj.slug).slice(0, 80),
        shortDesc: subj.shortDesc.slice(0, 240),
        sortOrder: Math.max(0, Math.min(1000, Math.round(subj.sortOrder))),
        updatedAt: serverTimestamp(),
      });
      syncedSubjects += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, sPath);
    }
  }

  let syncedChapters = 0;
  for (const ch of chapters) {
    const cid = sanitizeId(ch.id);
    const cPath = `chapters/${cid}`;
    try {
      await setDoc(doc(db, 'chapters', cid), {
        ownerId,
        subjectId: sanitizeId(ch.subjectId),
        title: ch.title.slice(0, 160),
        summary: (ch.summary || '').slice(0, 400),
        sortOrder: Math.max(0, Math.min(1000, Math.round(ch.sortOrder ?? 1))),
        updatedAt: serverTimestamp(),
      });
      syncedChapters += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, cPath);
    }
  }

  let syncedLessons = 0;
  for (const lesson of lessons) {
    const lid = sanitizeId(lesson.id);
    const lPath = `lessons/${lid}`;
    try {
      await setDoc(doc(db, 'lessons', lid), {
        ownerId,
        subjectId: sanitizeId(lesson.subjectId),
        chapterId: sanitizeId(lesson.chapterId),
        title: lesson.title.slice(0, 160),
        summary: lesson.summary.slice(0, 400),
        isFree: Boolean(lesson.isFree),
        isPublished: Boolean(lesson.isPublished),
        estimatedMinutes: Math.max(1, Math.min(180, Math.round(lesson.estimatedMinutes || 10))),
        updatedAt: serverTimestamp(),
      });
      syncedLessons += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, lPath);
    }
  }

  return { syncedSubjects, syncedChapters, syncedLessons };
}
