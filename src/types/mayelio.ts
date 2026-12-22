export type TrackCode = 'bepc-3e' | 'terminale-a' | 'terminale-c' | 'terminale-d';

export interface Track {
  id: string;
  code: TrackCode;
  label: string;
  levelLabel: string;
  isVisibleInApp: boolean;
  sortOrder: number;
}

export interface Subject {
  id: string;
  trackId: string;
  slug: string;
  name: string;
  shortDesc: string;
  coverImage: string;
  accentHex: string;
  sortOrder: number;
  isExample?: boolean;
}

export interface Chapter {
  id: string;
  subjectId: string;
  title: string;
  summary: string;
  sortOrder: number;
  isExample?: boolean;
}

export type LessonAssetType = 'video_mp4' | 'mindmap_pdf' | 'mindmap_img' | 'infographic_img' | 'infographic_pdf';

export interface LessonAsset {
  id: string;
  lessonId: string;
  type: LessonAssetType;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  durationSec?: number;
  isUploadedFile?: boolean;
  storageKey?: string;
}

export interface MindMapBranch {
  title: string;
  points: string[];
}

export interface InfographicBlock {
  label: string;
  value: string;
  detail: string;
}

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  topicTag?: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topicTag: string;
}

export interface Lesson {
  id: string;
  chapterId: string;
  subjectId: string;
  title: string;
  summary: string;
  estimatedMinutes: number;
  isFree: boolean;
  isPublished: boolean;
  sortOrder: number;
  isExample?: boolean;
  updatedAt: string;
  // Optional steps: if neither file asset nor structured content is present, step is hidden
  videoAsset?: LessonAsset | null;
  videoDurationSec?: number;
  videoKeyPoints?: string[];
  mindMapAsset?: LessonAsset | null;
  mindMapCenter?: string;
  mindMapBranches?: MindMapBranch[];
  infographicAsset?: LessonAsset | null;
  infographicTitle?: string;
  infographicBlocks?: InfographicBlock[];
  flashcards: Flashcard[];
  quizQuestions: QuizQuestion[];
  // Server-computed fields for client display
  lightSizeBytes?: number;
  fullSizeBytes?: number;
  isLockedForUser?: boolean;
}

export interface PublicLessonSummary {
  id: string;
  chapterId: string;
  subjectId: string;
  title: string;
  summary: string;
  estimatedMinutes: number;
  isFree: boolean;
  isPublished: boolean;
  sortOrder: number;
  isExample?: boolean;
  hasVideo: boolean;
  hasMindMap: boolean;
  hasInfographic: boolean;
  flashcardsCount: number;
  quizCount: number;
  videoDurationSec: number;
  lightSizeBytes: number;
  fullSizeBytes: number;
  isLockedForUser: boolean;
}

export interface StudentProfile {
  id: string;
  fullName: string;
  className: string;
  phone: string;
  isMinor: boolean;
  parentalConsentAt: string | null;
  privacyConsentAt: string;
  memberCode: string;
  premiumStatus: 'none' | 'active' | 'expired';
  premiumPlan: 'monthly' | 'pass_bepc' | null;
  premiumExpiresAt: string | null;
  streakDays: number;
  lastStudyDate: string | null;
  lastLessonId: string | null;
  createdAt: string;
  activeDeviceLabel?: string;
}

export interface LessonProgress {
  lessonId: string;
  subjectId: string;
  chapterId: string;
  completedSteps: string[];
  bestQuizPercent: number | null;
  validated: boolean;
  attemptsCount: number;
  weakTopics: string[];
  updatedAt: string;
}

export interface ChapterExamResult {
  id: string;
  chapterId: string;
  subjectId: string;
  scoreOn20: number;
  totalQuestions: number;
  correctCount: number;
  weakTopics: string[];
  lessonsToReview: { lessonId: string; title: string; reason: string }[];
  takenAt: string;
}

export type PaymentPlan = 'monthly' | 'pass_bepc';
export type PaymentMethod = 'mtn_momo' | 'airtel_money';
export type PaymentStatus = 'pending' | 'approved' | 'rejected';

export interface PaymentRequest {
  id: string;
  studentId: string;
  studentName: string;
  studentPhone: string;
  plan: PaymentPlan;
  method: PaymentMethod;
  amountFcfa: number;
  referenceNote: string;
  status: PaymentStatus;
  createdAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
  grantedExpiresAt: string | null;
}

export interface AppSettings {
  monthlyPriceFcfa: number;
  passBepcPriceFcfa: number;
  examDateIso: string;
  whatsappPhone: string;
  mtnMomoNumber: string;
  airtelMoneyNumber: string;
  paymentAccountName: string;
  contactEmail: string;
  legalEntityName: string;
  updatedAt: string;
}

export interface DeletionRequest {
  id: string;
  studentId: string;
  studentName: string;
  studentPhone: string;
  reason: string;
  status: 'pending' | 'completed';
  createdAt: string;
}

export interface AdminStudentSummary extends StudentProfile {
  completedLessonsCount: number;
  averageQuizPercent: number | null;
  deletionRequested: boolean;
}

export interface AuthStudentResponse {
  token: string;
  student: StudentProfile;
  offlineEntitlementToken: string;
  progress: LessonProgress[];
  chapterExams: ChapterExamResult[];
  payments: PaymentRequest[];
}

export interface AdminAuthState {
  adminEmail: string;
  configured: boolean;
  usesEnvOverride: boolean;
}

export interface CatalogResponse {
  subjects: Subject[];
  chapters: Chapter[];
  lessons: PublicLessonSummary[];
  settings: AppSettings;
}

export interface OfflineLessonPack {
  lesson: Lesson;
  mode: 'light' | 'full';
  downloadedAt: string;
  sizeBytes: number;
  expiresAt: string | null;
  isFree: boolean;
  entitlementPhone: string;
  mediaDataUrls?: Record<string, string>;
}

export type AppTab = 'boutique' | 'progres' | 'abonnement' | 'parametres';
export type LegalPageKey = 'conditions' | 'confidentialite' | 'remboursement' | 'contact';
