import { DEFAULT_SETTINGS, SEED_CHAPTERS, SEED_LESSONS, SEED_SUBJECTS, SEED_TRACKS } from '../data/seedData';
import type {
  AdminAuthState,
  AdminStudentSummary,
  AppSettings,
  AuthStudentResponse,
  CatalogResponse,
  Chapter,
  ChapterExamResult,
  DeletionRequest,
  Flashcard,
  Lesson,
  LessonAsset,
  LessonAssetType,
  LessonProgress,
  PaymentMethod,
  PaymentPlan,
  PaymentRequest,
  PublicLessonSummary,
  QuizQuestion,
  StudentProfile,
  Subject,
  Track,
} from '../types/mayelio';
import {
  ADMIN_OWNER_EMAILS,
  auth,
  isVerifiedOwnerEmail,
  loadPublicCatalogFromFirestore,
  signInAdminWithGoogle,
  signOutFirebase,
} from './firebase';
import { APP_IMAGES } from './assets';
import { normalizeCongoPhone } from './format';

const STATE_KEY = 'mayelio_client_state_v1';
const DEVICE_KEY = 'mayelio_device_id_v1';
const MEDIA_DB_NAME = 'mayelio-media-v1';
const MEDIA_STORE = 'blobs';

const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

interface StoredStudent extends StudentProfile {
  pinHash: string;
  pinSalt: string;
  failedAttempts: number;
  lockedUntil: string | null;
  activeDeviceId: string | null;
  sessionVersion: number;
}

interface StoredAdminAuth {
  email: string;
  passwordHash: string;
  passwordSalt: string;
  configuredAt: string;
}

interface ClientStoreState {
  version: 1;
  tracks: Track[];
  subjects: Subject[];
  chapters: Chapter[];
  lessons: Lesson[];
  settings: AppSettings;
  students: StoredStudent[];
  progressByStudent: Record<string, LessonProgress[]>;
  examsByStudent: Record<string, ChapterExamResult[]>;
  payments: PaymentRequest[];
  deletionRequests: DeletionRequest[];
  localAdmin: StoredAdminAuth | null;
}

export interface ClientError extends Error {
  code?: string;
  status?: number;
}

function makeError(message: string, code?: string, status = 400): ClientError {
  const err = new Error(message) as ClientError;
  err.code = code;
  err.status = status;
  return err;
}

function randomHex(byteLength = 16): string {
  const arr = new Uint8Array(byteLength);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

function randomSixDigitPin(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

function getDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_KEY);
    if (existing) return existing;
    const next = `dev-${randomHex(8)}`;
    localStorage.setItem(DEVICE_KEY, next);
    return next;
  } catch {
    return 'dev-memory';
  }
}

async function hashSecretPbkdf2(secret: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBytes = new Uint8Array(
    (saltHex.match(/.{1,2}/g) || []).map((byte) => parseInt(byte, 16))
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function isSafeMediaUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('local-idb:')) return true;
  if (url.startsWith('./') || url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

// -----------------------------------------------------------------------------
// IndexedDB media storage (zero paid Firebase Storage required)
// -----------------------------------------------------------------------------
function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponible'));
      return;
    }
    const req = indexedDB.open(MEDIA_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MEDIA_STORE)) {
        db.createObjectStore(MEDIA_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Erreur stockage média local'));
  });
}

async function saveLocalMediaBlob(id: string, blob: Blob, mimeType: string): Promise<void> {
  const db = await openMediaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE, 'readwrite');
    tx.objectStore(MEDIA_STORE).put({ id, blob, mimeType, savedAt: new Date().toISOString() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getLocalMediaDataUrl(id: string): Promise<string | null> {
  try {
    const db = await openMediaDb();
    const record = await new Promise<{ blob: Blob } | undefined>((resolve) => {
      const tx = db.transaction(MEDIA_STORE, 'readonly');
      const req = tx.objectStore(MEDIA_STORE).get(id);
      req.onsuccess = () => resolve(req.result as { blob: Blob } | undefined);
      req.onerror = () => resolve(undefined);
    });
    if (!record?.blob) return null;
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(record.blob);
    });
  } catch {
    return null;
  }
}

async function deleteLocalMediaBlob(id: string): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readwrite');
      tx.objectStore(MEDIA_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage cleanup errors
  }
}

// -----------------------------------------------------------------------------
// Client store persistence (localStorage JSON, atomic writes)
// -----------------------------------------------------------------------------
function createDefaultState(): ClientStoreState {
  return {
    version: 1,
    tracks: SEED_TRACKS.map((t) => ({ ...t })),
    subjects: SEED_SUBJECTS.map((s) => ({ ...s })),
    chapters: SEED_CHAPTERS.map((c) => ({ ...c })),
    lessons: SEED_LESSONS.map((l) => ({ ...l })),
    settings: { ...DEFAULT_SETTINGS },
    students: [],
    progressByStudent: {},
    examsByStudent: {},
    payments: [],
    deletionRequests: [],
    localAdmin: null,
  };
}

function hydrateSubjectCover(subject: Subject): Subject {
  if (subject.coverImage && (subject.coverImage.startsWith('data:') || subject.coverImage.startsWith('http') || subject.coverImage.includes('assets/'))) {
    return subject;
  }
  const slug = (subject.slug || '').toLowerCase();
  if (slug.includes('math')) return { ...subject, coverImage: APP_IMAGES.maths };
  if (slug.includes('phys') || slug.includes('svt') || slug.includes('scien')) {
    return { ...subject, coverImage: APP_IMAGES.sciences };
  }
  return { ...subject, coverImage: APP_IMAGES.letters };
}

function loadState(): ClientStoreState {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) {
      const fresh = createDefaultState();
      saveState(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<ClientStoreState>;
    const fresh = createDefaultState();
    return {
      version: 1,
      tracks: Array.isArray(parsed.tracks) && parsed.tracks.length ? parsed.tracks : fresh.tracks,
      subjects: Array.isArray(parsed.subjects) && parsed.subjects.length
        ? parsed.subjects.map(hydrateSubjectCover)
        : fresh.subjects,
      chapters: Array.isArray(parsed.chapters) && parsed.chapters.length ? parsed.chapters : fresh.chapters,
      lessons: Array.isArray(parsed.lessons) ? parsed.lessons : fresh.lessons,
      settings: parsed.settings ? { ...DEFAULT_SETTINGS, ...parsed.settings } : fresh.settings,
      students: Array.isArray(parsed.students) ? parsed.students : [],
      progressByStudent: parsed.progressByStudent || {},
      examsByStudent: parsed.examsByStudent || {},
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      deletionRequests: Array.isArray(parsed.deletionRequests) ? parsed.deletionRequests : [],
      localAdmin: parsed.localAdmin || null,
    };
  } catch {
    return createDefaultState();
  }
}

function saveState(state: ClientStoreState): void {
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
}

// Active sessions stay strictly in JS memory
let activeStudentSession: { studentId: string; deviceId: string; sessionVersion: number } | null = null;
let localAdminSessionActive = false;

function refreshPremiumStatus(student: StoredStudent): StoredStudent {
  if (student.premiumStatus === 'active' && student.premiumExpiresAt) {
    if (new Date(student.premiumExpiresAt).getTime() <= Date.now()) {
      student.premiumStatus = 'expired';
    }
  }
  return student;
}

function toPublicStudent(student: StoredStudent): StudentProfile {
  refreshPremiumStatus(student);
  return {
    id: student.id,
    fullName: student.fullName,
    className: student.className,
    phone: student.phone,
    isMinor: student.isMinor,
    parentalConsentAt: student.parentalConsentAt,
    privacyConsentAt: student.privacyConsentAt,
    memberCode: student.memberCode,
    premiumStatus: student.premiumStatus,
    premiumPlan: student.premiumPlan,
    premiumExpiresAt: student.premiumExpiresAt,
    streakDays: student.streakDays,
    lastStudyDate: student.lastStudyDate,
    lastLessonId: student.lastLessonId,
    createdAt: student.createdAt,
    activeDeviceLabel: student.activeDeviceLabel,
  };
}

function requireActiveStudent(state: ClientStoreState): StoredStudent {
  if (!activeStudentSession) {
    throw makeError('Connectez-vous pour accéder à cette action.', 'UNAUTHORIZED', 401);
  }
  const student = state.students.find((s) => s.id === activeStudentSession?.studentId);
  if (!student) {
    activeStudentSession = null;
    throw makeError('Compte élève introuvable.', 'UNAUTHORIZED', 401);
  }
  if (
    student.activeDeviceId !== activeStudentSession.deviceId ||
    student.sessionVersion !== activeStudentSession.sessionVersion
  ) {
    activeStudentSession = null;
    throw makeError(
      'Votre compte a été ouvert sur un autre appareil. Reconnectez-vous ici (1 seul appareil actif).',
      'SESSION_REPLACED',
      401
    );
  }
  return refreshPremiumStatus(student);
}

function computeLessonSizes(lesson: Lesson): { lightSizeBytes: number; fullSizeBytes: number } {
  const baseText = {
    title: lesson.title,
    summary: lesson.summary,
    mindMapBranches: lesson.mindMapBranches || [],
    infographicBlocks: lesson.infographicBlocks || [],
    flashcards: lesson.flashcards || [],
    quizQuestions: lesson.quizQuestions || [],
  };
  let light = new TextEncoder().encode(JSON.stringify(baseText)).length;
  if (lesson.mindMapAsset) light += lesson.mindMapAsset.sizeBytes || 0;
  if (lesson.infographicAsset) light += lesson.infographicAsset.sizeBytes || 0;
  const videoBytes = lesson.videoAsset ? lesson.videoAsset.sizeBytes || 0 : 0;
  return { lightSizeBytes: light, fullSizeBytes: light + videoBytes };
}

function toLessonSummary(lesson: Lesson, isPremiumActive: boolean): PublicLessonSummary {
  const { lightSizeBytes, fullSizeBytes } = computeLessonSizes(lesson);
  return {
    id: lesson.id,
    chapterId: lesson.chapterId,
    subjectId: lesson.subjectId,
    title: lesson.title,
    summary: lesson.summary,
    estimatedMinutes: lesson.estimatedMinutes,
    isFree: lesson.isFree,
    isPublished: lesson.isPublished,
    sortOrder: lesson.sortOrder,
    isExample: lesson.isExample,
    hasVideo: Boolean(lesson.videoAsset),
    hasMindMap: Boolean(
      lesson.mindMapAsset || (lesson.mindMapBranches && lesson.mindMapBranches.length > 0)
    ),
    hasInfographic: Boolean(
      lesson.infographicAsset || (lesson.infographicBlocks && lesson.infographicBlocks.length > 0)
    ),
    flashcardsCount: lesson.flashcards?.length || 0,
    quizCount: lesson.quizQuestions?.length || 0,
    videoDurationSec: lesson.videoDurationSec || lesson.videoAsset?.durationSec || 0,
    lightSizeBytes,
    fullSizeBytes,
    isLockedForUser: !lesson.isFree && !isPremiumActive,
  };
}

function bumpStreak(student: StoredStudent): void {
  const today = new Date().toISOString().slice(0, 10);
  if (student.lastStudyDate === today) return;
  if (student.lastStudyDate) {
    const prev = new Date(`${student.lastStudyDate}T00:00:00Z`).getTime();
    const curr = new Date(`${today}T00:00:00Z`).getTime();
    const diffDays = Math.round((curr - prev) / (24 * 60 * 60 * 1000));
    student.streakDays = diffDays === 1 ? (student.streakDays || 0) + 1 : 1;
  } else {
    student.streakDays = 1;
  }
  student.lastStudyDate = today;
}

function requireAdmin(): void {
  if (localAdminSessionActive) return;
  const user = auth.currentUser;
  if (user && isVerifiedOwnerEmail(user.email, user.emailVerified)) return;
  throw makeError('Accès réservé au propriétaire.', 'FORBIDDEN', 403);
}

export function isClientAdminAuthed(): boolean {
  if (localAdminSessionActive) return true;
  const user = auth.currentUser;
  return Boolean(user && isVerifiedOwnerEmail(user.email, user.emailVerified));
}

// -----------------------------------------------------------------------------
// Catalog (merges optional Cloud Firestore public updates with local catalog)
// -----------------------------------------------------------------------------
export async function clientLoadCatalog(): Promise<CatalogResponse> {
  const state = loadState();

  const remote = await loadPublicCatalogFromFirestore();
  if (remote) {
    if (remote.settings) {
      state.settings = {
        ...state.settings,
        monthlyPriceFcfa: Number(remote.settings.monthlyPriceFcfa ?? state.settings.monthlyPriceFcfa),
        passBepcPriceFcfa: Number(remote.settings.passBepcPriceFcfa ?? state.settings.passBepcPriceFcfa),
        examDateIso: String(remote.settings.examDateIso || state.settings.examDateIso),
        whatsappPhone: String(remote.settings.whatsappPhone || state.settings.whatsappPhone),
        mtnMomoNumber: String(remote.settings.mtnMomoNumber || state.settings.mtnMomoNumber),
        airtelMoneyNumber: String(remote.settings.airtelMoneyNumber || state.settings.airtelMoneyNumber),
        paymentAccountName: String(remote.settings.paymentAccountName || state.settings.paymentAccountName),
      };
    }

    if (remote.subjects.length > 0) {
      const mergedSubjects = new Map<string, Subject>();
      for (const s of state.subjects) mergedSubjects.set(s.id, s);
      for (const rs of remote.subjects) {
        if (!rs.id || !rs.name) continue;
        const prev = mergedSubjects.get(rs.id);
        mergedSubjects.set(
          rs.id,
          hydrateSubjectCover({
            id: rs.id,
            trackId: prev?.trackId || 'track-bepc-3e',
            slug: rs.slug || prev?.slug || rs.id,
            name: rs.name,
            shortDesc: rs.shortDesc ?? prev?.shortDesc ?? '',
            coverImage: prev?.coverImage || '',
            accentHex: prev?.accentHex || '#F5C451',
            sortOrder: Number(rs.sortOrder ?? prev?.sortOrder ?? 1),
            isExample: prev?.isExample ?? false,
          })
        );
      }
      state.subjects = Array.from(mergedSubjects.values());
    }

    if (remote.chapters.length > 0) {
      const mergedChapters = new Map<string, Chapter>();
      for (const c of state.chapters) mergedChapters.set(c.id, c);
      for (const rc of remote.chapters) {
        if (!rc.id || !rc.title || !rc.subjectId) continue;
        const prev = mergedChapters.get(rc.id);
        mergedChapters.set(rc.id, {
          id: rc.id,
          subjectId: rc.subjectId,
          title: rc.title,
          summary: rc.summary ?? prev?.summary ?? '',
          sortOrder: Number(rc.sortOrder ?? prev?.sortOrder ?? 1),
          isExample: prev?.isExample ?? false,
        });
      }
      state.chapters = Array.from(mergedChapters.values());
    }

    if (remote.lessons.length > 0) {
      const mergedLessons = new Map<string, Lesson>();
      for (const l of state.lessons) mergedLessons.set(l.id, l);
      for (const rl of remote.lessons) {
        if (!rl.id || !rl.title || !rl.subjectId || !rl.chapterId) continue;
        const prev = mergedLessons.get(rl.id);
        mergedLessons.set(rl.id, {
          ...(prev || {
            id: rl.id,
            sortOrder: 99,
            updatedAt: new Date().toISOString(),
            flashcards: [],
            quizQuestions: [],
          }),
          id: rl.id,
          subjectId: rl.subjectId,
          chapterId: rl.chapterId,
          title: rl.title,
          summary: rl.summary ?? prev?.summary ?? '',
          isFree: Boolean(rl.isFree),
          isPublished: Boolean(rl.isPublished),
          estimatedMinutes: Number(rl.estimatedMinutes ?? prev?.estimatedMinutes ?? 10),
        });
      }
      state.lessons = Array.from(mergedLessons.values());
    }
    saveState(state);
  }

  // Filter strictly to visible tracks (Terminale A/C/D stay hidden in V1)
  const visibleTrackIds = new Set(state.tracks.filter((t) => t.isVisibleInApp).map((t) => t.id));
  const subjects = state.subjects
    .filter((s) => visibleTrackIds.has(s.trackId))
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const subjectIds = new Set(subjects.map((s) => s.id));
  const chapters = state.chapters
    .filter((c) => subjectIds.has(c.subjectId))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  let isPremiumActive = false;
  if (activeStudentSession) {
    const found = state.students.find((s) => s.id === activeStudentSession?.studentId);
    if (found) {
      refreshPremiumStatus(found);
      isPremiumActive = found.premiumStatus === 'active';
    }
  }

  const lessons = state.lessons
    .filter((l) => l.isPublished && subjectIds.has(l.subjectId))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((l) => toLessonSummary(l, isPremiumActive));

  return {
    subjects,
    chapters,
    lessons,
    settings: state.settings,
  };
}

// -----------------------------------------------------------------------------
// Student Authentication (PBKDF2 salted hash, 5-attempt lock, 1 active device)
// -----------------------------------------------------------------------------
export async function clientRegisterStudent(payload: {
  fullName: string;
  className: string;
  phone: string;
  pin: string;
  isMinor: boolean;
  parentalConsent: boolean;
  privacyConsent: boolean;
  deviceLabel: string;
}): Promise<AuthStudentResponse> {
  const state = loadState();
  const fullName = payload.fullName.trim();
  const phone = normalizeCongoPhone(payload.phone);
  if (fullName.length < 2) {
    throw makeError('Indiquez votre nom complet (2 caractères minimum).');
  }
  if (!/^\d{7,15}$/.test(phone)) {
    throw makeError('Numéro de téléphone invalide.');
  }
  if (!/^\d{6}$/.test(payload.pin)) {
    throw makeError('Le code secret doit contenir exactement 6 chiffres.');
  }
  if (!payload.privacyConsent) {
    throw makeError('Veuillez accepter la politique de protection des données (Loi n° 29-2019).');
  }
  if (payload.isMinor && !payload.parentalConsent) {
    throw makeError('L’accord du parent ou tuteur légal est requis pour les mineurs.');
  }
  if (state.students.some((s) => s.phone === phone)) {
    throw makeError('Un compte existe déjà avec ce numéro. Utilisez « Se connecter ».', 'PHONE_EXISTS', 409);
  }

  const salt = randomHex(16);
  const hash = await hashSecretPbkdf2(payload.pin, salt);
  const deviceId = getDeviceId();
  const now = new Date().toISOString();
  const student: StoredStudent = {
    id: `stu-${randomHex(8)}`,
    fullName,
    className: payload.className || '3e',
    phone,
    isMinor: payload.isMinor,
    parentalConsentAt: payload.isMinor ? now : null,
    privacyConsentAt: now,
    memberCode: `MYL-${phone.slice(-4)}-${Math.floor(10 + Math.random() * 89)}`,
    premiumStatus: 'none',
    premiumPlan: null,
    premiumExpiresAt: null,
    streakDays: 1,
    lastStudyDate: now.slice(0, 10),
    lastLessonId: null,
    createdAt: now,
    activeDeviceLabel: payload.deviceLabel || 'Téléphone',
    pinHash: hash,
    pinSalt: salt,
    failedAttempts: 0,
    lockedUntil: null,
    activeDeviceId: deviceId,
    sessionVersion: 1,
  };

  state.students.push(student);
  state.progressByStudent[student.id] = [];
  state.examsByStudent[student.id] = [];
  saveState(state);

  activeStudentSession = {
    studentId: student.id,
    deviceId,
    sessionVersion: 1,
  };

  return {
    token: `local-session-${randomHex(12)}`,
    student: toPublicStudent(student),
    offlineEntitlementToken: `${student.phone}:${student.premiumStatus}:${student.premiumExpiresAt || ''}`,
    progress: [],
    chapterExams: [],
    payments: [],
  };
}

export async function clientLoginStudent(payload: {
  phone: string;
  pin: string;
  deviceLabel: string;
}): Promise<AuthStudentResponse> {
  const state = loadState();
  const phone = normalizeCongoPhone(payload.phone);
  const student = state.students.find((s) => s.phone === phone);
  if (!student) {
    throw makeError('Numéro ou code secret incorrect.', 'INVALID_CREDENTIALS', 401);
  }

  if (student.lockedUntil && new Date(student.lockedUntil).getTime() > Date.now()) {
    const mins = Math.ceil((new Date(student.lockedUntil).getTime() - Date.now()) / 60000);
    throw makeError(
      `Trop d’essais. Compte temporairement verrouillé (${mins} min). Contactez WhatsApp si vous avez oublié votre code.`,
      'LOCKED',
      429
    );
  }

  const computed = await hashSecretPbkdf2(payload.pin, student.pinSalt);
  if (!constantTimeEquals(computed, student.pinHash)) {
    student.failedAttempts = (student.failedAttempts || 0) + 1;
    if (student.failedAttempts >= MAX_LOGIN_ATTEMPTS) {
      student.lockedUntil = new Date(Date.now() + LOCK_DURATION_MS).toISOString();
      student.failedAttempts = 0;
      saveState(state);
      throw makeError(
        '5 essais incorrects : compte verrouillé 15 minutes par sécurité.',
        'LOCKED',
        429
      );
    }
    const left = MAX_LOGIN_ATTEMPTS - student.failedAttempts;
    saveState(state);
    throw makeError(
      `Code secret incorrect. Il vous reste ${left} essai(s) avant verrouillage.`,
      'INVALID_CREDENTIALS',
      401
    );
  }

  const deviceId = getDeviceId();
  student.failedAttempts = 0;
  student.lockedUntil = null;
  student.activeDeviceId = deviceId;
  student.activeDeviceLabel = payload.deviceLabel || 'Téléphone';
  student.sessionVersion = (student.sessionVersion || 0) + 1;
  refreshPremiumStatus(student);
  saveState(state);

  activeStudentSession = {
    studentId: student.id,
    deviceId,
    sessionVersion: student.sessionVersion,
  };

  return {
    token: `local-session-${randomHex(12)}`,
    student: toPublicStudent(student),
    offlineEntitlementToken: `${student.phone}:${student.premiumStatus}:${student.premiumExpiresAt || ''}`,
    progress: state.progressByStudent[student.id] || [],
    chapterExams: state.examsByStudent[student.id] || [],
    payments: state.payments.filter((p) => p.studentId === student.id),
  };
}

export function clientLogoutStudent(): void {
  activeStudentSession = null;
}

export function clientGetCurrentStudent(): Omit<AuthStudentResponse, 'token'> | null {
  if (!activeStudentSession) return null;
  const state = loadState();
  try {
    const student = requireActiveStudent(state);
    saveState(state);
    return {
      student: toPublicStudent(student),
      offlineEntitlementToken: `${student.phone}:${student.premiumStatus}:${student.premiumExpiresAt || ''}`,
      progress: state.progressByStudent[student.id] || [],
      chapterExams: state.examsByStudent[student.id] || [],
      payments: state.payments.filter((p) => p.studentId === student.id),
    };
  } catch {
    return null;
  }
}

export function hasActiveStudentSession(): boolean {
  return Boolean(activeStudentSession);
}

// -----------------------------------------------------------------------------
// Lessons & Media Resolution
// -----------------------------------------------------------------------------
export async function resolveLessonAssetsForDisplay(lesson: Lesson): Promise<{
  lesson: Lesson;
  mediaDataUrls: Record<string, string>;
}> {
  const mediaDataUrls: Record<string, string> = {};
  const assets = [lesson.videoAsset, lesson.mindMapAsset, lesson.infographicAsset];
  for (const asset of assets) {
    if (asset?.url?.startsWith('local-idb:')) {
      const id = asset.url.slice('local-idb:'.length);
      const dataUrl = await getLocalMediaDataUrl(id);
      if (dataUrl) {
        mediaDataUrls[asset.id] = dataUrl;
      }
    }
  }
  return { lesson, mediaDataUrls };
}

export async function clientOpenLesson(lessonId: string): Promise<{
  lesson: Lesson;
  mediaDataUrls: Record<string, string>;
}> {
  const state = loadState();
  const lesson = state.lessons.find((l) => l.id === lessonId && l.isPublished);
  if (!lesson) {
    throw makeError('Leçon introuvable.', 'NOT_FOUND', 404);
  }

  let isPremiumActive = false;
  if (activeStudentSession) {
    const student = state.students.find((s) => s.id === activeStudentSession?.studentId);
    if (student) {
      refreshPremiumStatus(student);
      isPremiumActive = student.premiumStatus === 'active';
      if (lesson.isFree || isPremiumActive) {
        student.lastLessonId = lesson.id;
        saveState(state);
      }
    }
  }

  if (!lesson.isFree && !isPremiumActive) {
    throw makeError('Cette leçon nécessite l’accès PRO PREMIUM.', 'PREMIUM_REQUIRED', 403);
  }

  const { lightSizeBytes, fullSizeBytes } = computeLessonSizes(lesson);
  const enriched: Lesson = {
    ...lesson,
    lightSizeBytes,
    fullSizeBytes,
    isLockedForUser: false,
  };
  return resolveLessonAssetsForDisplay(enriched);
}

// -----------------------------------------------------------------------------
// Progress & Chapter Exams (/20)
// -----------------------------------------------------------------------------
function upsertProgress(
  state: ClientStoreState,
  student: StoredStudent,
  lessonId: string,
  completedSteps: string[],
  quizPercent: number | null | undefined,
  weakTopics: string[]
): void {
  const lesson = state.lessons.find((l) => l.id === lessonId);
  if (!lesson) return;
  const list = state.progressByStudent[student.id] || [];
  let entry = list.find((p) => p.lessonId === lessonId);
  const now = new Date().toISOString();
  if (!entry) {
    entry = {
      lessonId,
      subjectId: lesson.subjectId,
      chapterId: lesson.chapterId,
      completedSteps: [],
      bestQuizPercent: null,
      validated: false,
      attemptsCount: 0,
      weakTopics: [],
      updatedAt: now,
    };
    list.push(entry);
  }
  const stepSet = new Set([...entry.completedSteps, ...completedSteps]);
  entry.completedSteps = Array.from(stepSet);
  if (typeof quizPercent === 'number') {
    entry.attemptsCount += 1;
    entry.bestQuizPercent =
      entry.bestQuizPercent === null ? quizPercent : Math.max(entry.bestQuizPercent, quizPercent);
    if (quizPercent >= 70) entry.validated = true;
    entry.weakTopics = weakTopics;
  }
  entry.updatedAt = now;
  state.progressByStudent[student.id] = list;
  student.lastLessonId = lessonId;
  bumpStreak(student);
}

export function clientSaveProgress(payload: {
  lessonId: string;
  completedSteps: string[];
  quizPercent?: number | null;
  weakTopics: string[];
}): { progress: LessonProgress[]; student: StudentProfile } {
  const state = loadState();
  const student = requireActiveStudent(state);
  upsertProgress(
    state,
    student,
    payload.lessonId,
    payload.completedSteps,
    payload.quizPercent,
    payload.weakTopics
  );
  saveState(state);
  return {
    progress: state.progressByStudent[student.id] || [],
    student: toPublicStudent(student),
  };
}

export function clientSyncProgressBatch(
  items: { lessonId: string; completedSteps: string[]; quizPercent: number | null; weakTopics: string[] }[]
): { progress: LessonProgress[]; student: StudentProfile; syncedCount: number } {
  const state = loadState();
  const student = requireActiveStudent(state);
  for (const item of items) {
    upsertProgress(state, student, item.lessonId, item.completedSteps, item.quizPercent, item.weakTopics);
  }
  saveState(state);
  return {
    progress: state.progressByStudent[student.id] || [],
    student: toPublicStudent(student),
    syncedCount: items.length,
  };
}

export function clientGetChapterExam(chapterId: string): {
  chapter: Chapter;
  questions: {
    id: string;
    lessonId: string;
    lessonTitle: string;
    question: string;
    options: string[];
    topicTag: string;
  }[];
  lockedLessonsCount: number;
} {
  const state = loadState();
  const student = requireActiveStudent(state);
  const chapter = state.chapters.find((c) => c.id === chapterId);
  if (!chapter) throw makeError('Chapitre introuvable.', 'NOT_FOUND', 404);

  const isPremium = student.premiumStatus === 'active';
  const chapterLessons = state.lessons.filter((l) => l.chapterId === chapterId && l.isPublished);
  const lockedLessonsCount = isPremium ? 0 : chapterLessons.filter((l) => !l.isFree).length;
  const accessibleLessons = chapterLessons.filter((l) => l.isFree || isPremium);

  const questions = accessibleLessons.flatMap((lesson) =>
    (lesson.quizQuestions || []).map((q) => ({
      id: `${lesson.id}::${q.id}`,
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      question: q.question,
      options: q.options,
      topicTag: q.topicTag,
    }))
  );

  if (questions.length === 0) {
    throw makeError('Aucune question accessible dans ce chapitre pour le moment.');
  }

  return { chapter, questions, lockedLessonsCount };
}

export function clientSubmitChapterExam(
  chapterId: string,
  answers: Record<string, number>
): {
  result: ChapterExamResult;
  chapterExams: ChapterExamResult[];
  student: StudentProfile;
} {
  const state = loadState();
  const student = requireActiveStudent(state);
  const chapter = state.chapters.find((c) => c.id === chapterId);
  if (!chapter) throw makeError('Chapitre introuvable.', 'NOT_FOUND', 404);

  const isPremium = student.premiumStatus === 'active';
  const accessibleLessons = state.lessons.filter(
    (l) => l.chapterId === chapterId && l.isPublished && (l.isFree || isPremium)
  );

  let total = 0;
  let correct = 0;
  const weakTopics = new Set<string>();
  const lessonsToReviewMap = new Map<string, { lessonId: string; title: string; reason: string }>();

  for (const lesson of accessibleLessons) {
    for (const q of lesson.quizQuestions || []) {
      const key = `${lesson.id}::${q.id}`;
      total += 1;
      if (answers[key] === q.correctIndex) {
        correct += 1;
      } else {
        weakTopics.add(q.topicTag);
        if (!lessonsToReviewMap.has(lesson.id)) {
          lessonsToReviewMap.set(lesson.id, {
            lessonId: lesson.id,
            title: lesson.title,
            reason: `Notion à renforcer : ${q.topicTag}`,
          });
        }
      }
    }
  }

  const scoreOn20 = total > 0 ? Math.round((correct / total) * 200) / 10 : 0;
  const result: ChapterExamResult = {
    id: `exam-${randomHex(6)}`,
    chapterId,
    subjectId: chapter.subjectId,
    scoreOn20,
    totalQuestions: total,
    correctCount: correct,
    weakTopics: Array.from(weakTopics),
    lessonsToReview: Array.from(lessonsToReviewMap.values()),
    takenAt: new Date().toISOString(),
  };

  const list = state.examsByStudent[student.id] || [];
  list.unshift(result);
  state.examsByStudent[student.id] = list;
  bumpStreak(student);
  saveState(state);

  return {
    result,
    chapterExams: list,
    student: toPublicStudent(student),
  };
}

// -----------------------------------------------------------------------------
// Payments & Deletion Request (Loi n° 29-2019)
// -----------------------------------------------------------------------------
export function clientCreatePayment(
  plan: PaymentPlan,
  method: PaymentMethod,
  referenceNote: string
): { payment: PaymentRequest; payments: PaymentRequest[] } {
  const state = loadState();
  const student = requireActiveStudent(state);
  const amountFcfa =
    plan === 'monthly' ? state.settings.monthlyPriceFcfa : state.settings.passBepcPriceFcfa;
  const payment: PaymentRequest = {
    id: `pay-${randomHex(6)}`,
    studentId: student.id,
    studentName: student.fullName,
    studentPhone: student.phone,
    plan,
    method,
    amountFcfa,
    referenceNote: referenceNote.trim().slice(0, 120),
    status: 'pending',
    createdAt: new Date().toISOString(),
    reviewedAt: null,
    reviewNote: null,
    grantedExpiresAt: null,
  };
  state.payments.unshift(payment);
  saveState(state);

  return {
    payment,
    payments: state.payments.filter((p) => p.studentId === student.id),
  };
}

export function clientRequestDeletion(reason: string): { message: string } {
  const state = loadState();
  const student = requireActiveStudent(state);
  if (!state.deletionRequests.some((d) => d.studentId === student.id && d.status === 'pending')) {
    state.deletionRequests.unshift({
      id: `del-${randomHex(6)}`,
      studentId: student.id,
      studentName: student.fullName,
      studentPhone: student.phone,
      reason: reason.trim().slice(0, 200),
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
    saveState(state);
  }
  return {
    message:
      'Votre demande de suppression (Loi n° 29-2019) est enregistrée et sera traitée par l’administrateur.',
  };
}

// -----------------------------------------------------------------------------
// Admin Authentication (Google Firebase Auth primary + optional local PBKDF2)
// -----------------------------------------------------------------------------
export function clientGetAdminAuthState(): AdminAuthState {
  const state = loadState();
  return {
    adminEmail: ADMIN_OWNER_EMAILS[0],
    configured: Boolean(state.localAdmin),
    usesEnvOverride: false,
  };
}

export async function clientBootstrapLocalAdmin(email: string, password: string): Promise<void> {
  const state = loadState();
  if (state.localAdmin) {
    throw makeError('Un mot de passe local est déjà configuré. Utilisez la connexion.');
  }
  const normalized = email.trim().toLowerCase();
  if (!ADMIN_OWNER_EMAILS.includes(normalized)) {
    throw makeError('Seul l’e-mail propriétaire autorisé peut initialiser cet espace.');
  }
  if (password.length < 8) {
    throw makeError('Le mot de passe doit contenir au moins 8 caractères.');
  }
  const salt = randomHex(16);
  const hash = await hashSecretPbkdf2(password, salt);
  state.localAdmin = {
    email: normalized,
    passwordHash: hash,
    passwordSalt: salt,
    configuredAt: new Date().toISOString(),
  };
  saveState(state);
  localAdminSessionActive = true;
}

export async function clientLoginLocalAdmin(email: string, password: string): Promise<void> {
  const state = loadState();
  if (!state.localAdmin) {
    throw makeError('Aucun mot de passe local configuré.');
  }
  const normalized = email.trim().toLowerCase();
  if (!ADMIN_OWNER_EMAILS.includes(normalized) && normalized !== state.localAdmin.email) {
    throw makeError('Identifiants incorrects.', 'UNAUTHORIZED', 401);
  }
  const hash = await hashSecretPbkdf2(password, state.localAdmin.passwordSalt);
  if (!constantTimeEquals(hash, state.localAdmin.passwordHash)) {
    throw makeError('Identifiants incorrects.', 'UNAUTHORIZED', 401);
  }
  localAdminSessionActive = true;
}

export async function clientLoginGoogleAdmin(): Promise<{ email: string }> {
  const user = await signInAdminWithGoogle();
  if (!isVerifiedOwnerEmail(user.email, user.emailVerified)) {
    await signOutFirebase();
    throw makeError(
      `Le compte ${user.email || 'inconnu'} n’est pas autorisé à administrer Mayélio.`,
      'FORBIDDEN',
      403
    );
  }
  return { email: user.email || '' };
}

export async function clientLogoutAdmin(): Promise<void> {
  localAdminSessionActive = false;
  if (auth.currentUser) {
    await signOutFirebase();
  }
}

// -----------------------------------------------------------------------------
// Admin CRUD (content, local media / external URL, payments, students, settings)
// -----------------------------------------------------------------------------
export interface ClientAdminOverview {
  subjects: Subject[];
  chapters: Chapter[];
  lessons: Lesson[];
  students: AdminStudentSummary[];
  payments: PaymentRequest[];
  deletionRequests: DeletionRequest[];
  settings: AppSettings;
}

export function clientGetAdminOverview(): ClientAdminOverview {
  requireAdmin();
  const state = loadState();
  const visibleTrackIds = new Set(state.tracks.filter((t) => t.isVisibleInApp).map((t) => t.id));
  const subjects = state.subjects
    .filter((s) => visibleTrackIds.has(s.trackId))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const students: AdminStudentSummary[] = state.students.map((s) => {
    const pub = toPublicStudent(s);
    const prog = state.progressByStudent[s.id] || [];
    const validatedCount = prog.filter((p) => p.validated).length;
    const quizScores = prog.map((p) => p.bestQuizPercent).filter((v): v is number => v !== null);
    const avg =
      quizScores.length > 0
        ? Math.round(quizScores.reduce((a, b) => a + b, 0) / quizScores.length)
        : null;
    const deletionRequested = state.deletionRequests.some(
      (d) => d.studentId === s.id && d.status === 'pending'
    );
    return {
      ...pub,
      completedLessonsCount: validatedCount,
      averageQuizPercent: avg,
      deletionRequested,
    };
  });

  return {
    subjects,
    chapters: [...state.chapters].sort((a, b) => a.sortOrder - b.sortOrder),
    lessons: [...state.lessons].sort((a, b) => a.sortOrder - b.sortOrder),
    students,
    payments: [...state.payments],
    deletionRequests: [...state.deletionRequests],
    settings: { ...state.settings },
  };
}

export function clientCreateSubject(name: string): Subject {
  requireAdmin();
  const state = loadState();
  const clean = name.trim();
  if (clean.length < 2) throw makeError('Nom de matière trop court.');
  const slug =
    clean
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `matiere-${Date.now()}`;
  const subj: Subject = hydrateSubjectCover({
    id: `subj-${randomHex(4)}`,
    trackId: 'track-bepc-3e',
    slug,
    name: clean,
    shortDesc: 'Matière du programme BEPC (3e).',
    coverImage: '',
    accentHex: '#F5C451',
    sortOrder: state.subjects.length + 1,
    isExample: false,
  });
  state.subjects.push(subj);
  saveState(state);
  return subj;
}

export function clientCreateChapter(subjectId: string, title: string): Chapter {
  requireAdmin();
  const state = loadState();
  const clean = title.trim();
  if (!subjectId || clean.length < 2) throw makeError('Choisissez une matière et un titre de chapitre.');
  const count = state.chapters.filter((c) => c.subjectId === subjectId).length;
  const ch: Chapter = {
    id: `ch-${randomHex(4)}`,
    subjectId,
    title: clean,
    summary: '',
    sortOrder: count + 1,
    isExample: false,
  };
  state.chapters.push(ch);
  saveState(state);
  return ch;
}

export function clientSaveLesson(
  editingId: string | null,
  payload: {
    subjectId: string;
    chapterId: string;
    title: string;
    summary: string;
    estimatedMinutes: number;
    isFree: boolean;
    isPublished: boolean;
    flashcards: Flashcard[];
    quizQuestions: QuizQuestion[];
  }
): Lesson {
  requireAdmin();
  const state = loadState();
  const now = new Date().toISOString();

  if (editingId) {
    const idx = state.lessons.findIndex((l) => l.id === editingId);
    if (idx < 0) throw makeError('Leçon introuvable.', 'NOT_FOUND', 404);
    const updated: Lesson = {
      ...state.lessons[idx],
      subjectId: payload.subjectId,
      chapterId: payload.chapterId,
      title: payload.title.trim(),
      summary: payload.summary.trim(),
      estimatedMinutes: Math.max(1, Math.min(180, Math.round(payload.estimatedMinutes || 10))),
      isFree: payload.isFree,
      isPublished: payload.isPublished,
      flashcards: payload.flashcards,
      quizQuestions: payload.quizQuestions,
      updatedAt: now,
    };
    state.lessons[idx] = updated;
    saveState(state);
    return updated;
  }

  const lesson: Lesson = {
    id: `les-${randomHex(5)}`,
    subjectId: payload.subjectId,
    chapterId: payload.chapterId,
    title: payload.title.trim(),
    summary: payload.summary.trim(),
    estimatedMinutes: Math.max(1, Math.min(180, Math.round(payload.estimatedMinutes || 10))),
    isFree: payload.isFree,
    isPublished: payload.isPublished,
    sortOrder: state.lessons.length + 1,
    isExample: false,
    updatedAt: now,
    videoAsset: null,
    videoDurationSec: 0,
    mindMapAsset: null,
    infographicAsset: null,
    flashcards: payload.flashcards,
    quizQuestions: payload.quizQuestions,
  };
  state.lessons.push(lesson);
  saveState(state);
  return lesson;
}

export async function clientDeleteLesson(lessonId: string): Promise<void> {
  requireAdmin();
  const state = loadState();
  const target = state.lessons.find((l) => l.id === lessonId);
  if (target) {
    for (const a of [target.videoAsset, target.mindMapAsset, target.infographicAsset]) {
      if (a?.url?.startsWith('local-idb:')) {
        await deleteLocalMediaBlob(a.url.slice('local-idb:'.length));
      }
    }
  }
  state.lessons = state.lessons.filter((l) => l.id !== lessonId);
  saveState(state);
}

export async function clientUploadLessonAsset(
  lessonId: string,
  kind: 'video' | 'mindmap' | 'infographic',
  file: File,
  durationSec?: number
): Promise<Lesson> {
  requireAdmin();
  const state = loadState();
  const lesson = state.lessons.find((l) => l.id === lessonId);
  if (!lesson) throw makeError('Leçon introuvable.', 'NOT_FOUND', 404);

  // Friendly browser safety cap for modest Android devices
  if (file.size > 25 * 1024 * 1024) {
    throw makeError(
      'Fichier supérieur à 25 Mo. Utilisez un lien HTTPS direct (ex. Cloudflare R2 / YouTube / Drive) ou compressez la vidéo.'
    );
  }

  const assetId = `asset-${randomHex(6)}`;
  await saveLocalMediaBlob(assetId, file, file.type || 'application/octet-stream');

  let type: LessonAssetType = 'infographic_img';
  if (kind === 'video') type = 'video_mp4';
  else if (kind === 'mindmap') type = file.type === 'application/pdf' ? 'mindmap_pdf' : 'mindmap_img';
  else type = file.type === 'application/pdf' ? 'infographic_pdf' : 'infographic_img';

  const asset: LessonAsset = {
    id: assetId,
    lessonId,
    type,
    fileName: file.name,
    mimeType: file.type || 'application/octet-stream',
    sizeBytes: file.size,
    url: `local-idb:${assetId}`,
    durationSec: kind === 'video' ? Math.min(360, Math.max(1, durationSec || 180)) : undefined,
    isUploadedFile: true,
    storageKey: assetId,
  };

  if (kind === 'video') {
    if (lesson.videoAsset?.url?.startsWith('local-idb:')) {
      await deleteLocalMediaBlob(lesson.videoAsset.url.slice('local-idb:'.length));
    }
    lesson.videoAsset = asset;
    lesson.videoDurationSec = asset.durationSec || 0;
  } else if (kind === 'mindmap') {
    if (lesson.mindMapAsset?.url?.startsWith('local-idb:')) {
      await deleteLocalMediaBlob(lesson.mindMapAsset.url.slice('local-idb:'.length));
    }
    lesson.mindMapAsset = asset;
  } else {
    if (lesson.infographicAsset?.url?.startsWith('local-idb:')) {
      await deleteLocalMediaBlob(lesson.infographicAsset.url.slice('local-idb:'.length));
    }
    lesson.infographicAsset = asset;
  }

  lesson.updatedAt = new Date().toISOString();
  saveState(state);
  return lesson;
}

export function clientSetLessonAssetUrl(
  lessonId: string,
  kind: 'video' | 'mindmap' | 'infographic',
  externalUrl: string,
  durationSec?: number
): Lesson {
  requireAdmin();
  const cleanUrl = externalUrl.trim();
  if (!isSafeMediaUrl(cleanUrl) || (!cleanUrl.startsWith('https://') && !cleanUrl.startsWith('http://'))) {
    throw makeError('Entrez une adresse HTTPS valide commençant par https://');
  }
  const state = loadState();
  const lesson = state.lessons.find((l) => l.id === lessonId);
  if (!lesson) throw makeError('Leçon introuvable.', 'NOT_FOUND', 404);

  const isPdf = cleanUrl.toLowerCase().split('?')[0].endsWith('.pdf');
  const asset: LessonAsset = {
    id: `ext-${randomHex(6)}`,
    lessonId,
    type:
      kind === 'video'
        ? 'video_mp4'
        : kind === 'mindmap'
        ? isPdf
          ? 'mindmap_pdf'
          : 'mindmap_img'
        : isPdf
        ? 'infographic_pdf'
        : 'infographic_img',
    fileName: cleanUrl.split('/').pop()?.split('?')[0] || 'lien-externe',
    mimeType: kind === 'video' ? 'video/mp4' : isPdf ? 'application/pdf' : 'image/jpeg',
    sizeBytes: 0,
    url: cleanUrl,
    durationSec: kind === 'video' ? Math.min(360, Math.max(1, durationSec || 180)) : undefined,
    isUploadedFile: false,
  };

  if (kind === 'video') {
    lesson.videoAsset = asset;
    lesson.videoDurationSec = asset.durationSec || 0;
  } else if (kind === 'mindmap') {
    lesson.mindMapAsset = asset;
  } else {
    lesson.infographicAsset = asset;
  }
  lesson.updatedAt = new Date().toISOString();
  saveState(state);
  return lesson;
}

export async function clientDeleteLessonAsset(
  lessonId: string,
  kind: 'video' | 'mindmap' | 'infographic'
): Promise<void> {
  requireAdmin();
  const state = loadState();
  const lesson = state.lessons.find((l) => l.id === lessonId);
  if (!lesson) throw makeError('Leçon introuvable.', 'NOT_FOUND', 404);

  if (kind === 'video') {
    if (lesson.videoAsset?.url?.startsWith('local-idb:')) {
      await deleteLocalMediaBlob(lesson.videoAsset.url.slice('local-idb:'.length));
    }
    lesson.videoAsset = null;
    lesson.videoDurationSec = 0;
  } else if (kind === 'mindmap') {
    if (lesson.mindMapAsset?.url?.startsWith('local-idb:')) {
      await deleteLocalMediaBlob(lesson.mindMapAsset.url.slice('local-idb:'.length));
    }
    lesson.mindMapAsset = null;
    lesson.mindMapBranches = [];
  } else {
    if (lesson.infographicAsset?.url?.startsWith('local-idb:')) {
      await deleteLocalMediaBlob(lesson.infographicAsset.url.slice('local-idb:'.length));
    }
    lesson.infographicAsset = null;
    lesson.infographicBlocks = [];
  }
  lesson.updatedAt = new Date().toISOString();
  saveState(state);
}

export function clientReviewPayment(paymentId: string, decision: 'approved' | 'rejected'): void {
  requireAdmin();
  const state = loadState();
  const payment = state.payments.find((p) => p.id === paymentId);
  if (!payment) throw makeError('Paiement introuvable.', 'NOT_FOUND', 404);
  if (payment.status !== 'pending') {
    throw makeError('Ce paiement a déjà été traité.');
  }

  payment.status = decision;
  payment.reviewedAt = new Date().toISOString();

  if (decision === 'approved') {
    const student = state.students.find((s) => s.id === payment.studentId);
    let expiresAt: string;
    if (payment.plan === 'monthly') {
      const base =
        student?.premiumExpiresAt && new Date(student.premiumExpiresAt).getTime() > Date.now()
          ? new Date(student.premiumExpiresAt).getTime()
          : Date.now();
      expiresAt = new Date(base + 30 * 24 * 60 * 60 * 1000).toISOString();
    } else {
      expiresAt = new Date(`${state.settings.examDateIso}T23:59:59Z`).toISOString();
    }
    payment.grantedExpiresAt = expiresAt;
    if (student) {
      student.premiumStatus = 'active';
      student.premiumPlan = payment.plan;
      student.premiumExpiresAt = expiresAt;
    }
  }
  saveState(state);
}

export async function clientResetStudentPin(
  studentId: string
): Promise<{ temporaryPin: string; studentPhone: string; studentName: string }> {
  requireAdmin();
  const state = loadState();
  const student = state.students.find((s) => s.id === studentId);
  if (!student) throw makeError('Élève introuvable.', 'NOT_FOUND', 404);

  const temporaryPin = randomSixDigitPin();
  const salt = randomHex(16);
  const hash = await hashSecretPbkdf2(temporaryPin, salt);
  student.pinSalt = salt;
  student.pinHash = hash;
  student.failedAttempts = 0;
  student.lockedUntil = null;
  student.sessionVersion = (student.sessionVersion || 0) + 1;
  saveState(state);

  return {
    temporaryPin,
    studentPhone: student.phone,
    studentName: student.fullName,
  };
}

export function clientDeleteStudent(studentId: string): void {
  requireAdmin();
  const state = loadState();
  state.students = state.students.filter((s) => s.id !== studentId);
  delete state.progressByStudent[studentId];
  delete state.examsByStudent[studentId];
  state.payments = state.payments.filter((p) => p.studentId !== studentId);
  state.deletionRequests = state.deletionRequests.filter((d) => d.studentId !== studentId);
  if (activeStudentSession?.studentId === studentId) {
    activeStudentSession = null;
  }
  saveState(state);
}

export function clientUpdateSettings(patch: Partial<AppSettings>): AppSettings {
  requireAdmin();
  const state = loadState();
  state.settings = {
    ...state.settings,
    monthlyPriceFcfa: Math.max(100, Math.round(patch.monthlyPriceFcfa ?? state.settings.monthlyPriceFcfa)),
    passBepcPriceFcfa: Math.max(100, Math.round(patch.passBepcPriceFcfa ?? state.settings.passBepcPriceFcfa)),
    examDateIso: patch.examDateIso || state.settings.examDateIso,
    whatsappPhone: (patch.whatsappPhone || state.settings.whatsappPhone).trim(),
    mtnMomoNumber: (patch.mtnMomoNumber || state.settings.mtnMomoNumber).trim(),
    airtelMoneyNumber: (patch.airtelMoneyNumber || state.settings.airtelMoneyNumber).trim(),
    paymentAccountName: (patch.paymentAccountName || state.settings.paymentAccountName).trim(),
    contactEmail: (patch.contactEmail || state.settings.contactEmail).trim(),
    updatedAt: new Date().toISOString(),
  };
  saveState(state);
  return state.settings;
}
