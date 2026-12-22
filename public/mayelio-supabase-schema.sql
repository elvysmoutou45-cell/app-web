-- =============================================================================
-- Mayélio V1 — Schéma PostgreSQL complet avec RLS exportable vers Supabase
-- Conçu pour le BEPC (3e) au Congo-Brazzaville
-- Prévu pour l'extension future vers Terminale (A, C, D) sans reconstruction
-- Conformité : Loi n° 29-2019 (données minimales, consentement, suppression)
-- =============================================================================

create extension if not exists "pgcrypto";

-- 1. Filières / Niveaux (Terminale A, C, D créées mais is_visible_in_app = false)
create table if not exists public.tracks (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  label text not null,
  level_label text not null,
  is_visible_in_app boolean not null default false,
  sort_order integer not null default 1
);

insert into public.tracks (code, label, level_label, is_visible_in_app, sort_order) values
  ('bepc-3e', 'BEPC (3e)', 'Premier cycle — Classe de 3e', true, 1),
  ('terminale-a', 'Terminale A', 'Second cycle — Série littéraire', false, 2),
  ('terminale-c', 'Terminale C', 'Second cycle — Sciences exactes', false, 3),
  ('terminale-d', 'Terminale D', 'Second cycle — Sciences naturelles', false, 4)
on conflict (code) do nothing;

-- 2. Matières
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references public.tracks(id) on delete cascade,
  slug text unique not null,
  name text not null,
  short_desc text not null,
  cover_image text,
  accent_hex text not null default '#F5C451',
  sort_order integer not null default 1,
  created_at timestamptz not null default now()
);

-- 3. Chapitres
create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  title text not null,
  summary text not null default '',
  sort_order integer not null default 1,
  created_at timestamptz not null default now()
);

-- 4. Leçons (2 gratuites par matière gérées via is_free = true)
create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  title text not null,
  summary text not null default '',
  estimated_minutes integer not null default 10,
  is_free boolean not null default false,
  is_published boolean not null default false,
  sort_order integer not null default 1,
  mind_map_center text,
  mind_map_branches jsonb default '[]'::jsonb,
  infographic_title text,
  infographic_blocks jsonb default '[]'::jsonb,
  video_duration_sec integer check (video_duration_sec is null or video_duration_sec <= 360),
  updated_at timestamptz not null default now()
);

-- 5. Fichiers pédagogiques privés (Stockage Supabase bucket privé: "mayelio-media")
create table if not exists public.lesson_assets (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  asset_type text not null check (asset_type in ('video_mp4', 'mindmap_pdf', 'mindmap_img', 'infographic_img', 'infographic_pdf')),
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes >= 0),
  storage_path text not null,
  duration_sec integer,
  created_at timestamptz not null default now()
);

-- 6. Cartes de révision (Flashcards importables en CSV)
create table if not exists public.flashcards (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  front text not null,
  back text not null,
  topic_tag text,
  sort_order integer not null default 1
);

-- 7. Questions de quiz (importables en CSV, seuil de validation 70%)
create table if not exists public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  question text not null,
  options jsonb not null,
  correct_index integer not null check (correct_index >= 0),
  explanation text not null default '',
  topic_tag text not null default 'Général',
  sort_order integer not null default 1
);

-- 8. Comptes élèves (aucun e-mail, code 6 chiffres JAMAIS en clair)
create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  class_name text not null default '3e',
  phone text unique not null,
  pin_hash text not null,
  pin_salt text not null,
  is_minor boolean not null default true,
  parental_consent_at timestamptz,
  privacy_consent_at timestamptz not null default now(),
  member_code text unique not null,
  premium_status text not null default 'none' check (premium_status in ('none', 'active', 'expired')),
  premium_plan text check (premium_plan in ('monthly', 'pass_bepc')),
  premium_expires_at timestamptz,
  active_device_id text,
  session_version integer not null default 1,
  failed_login_count integer not null default 0,
  locked_until timestamptz,
  streak_days integer not null default 0,
  last_study_date date,
  last_lesson_id uuid references public.lessons(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 9. Rôles administrateurs vérifiés côté serveur (elvysmoutou6@gmail.com)
create table if not exists public.admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  role text not null check (role = 'owner'),
  created_at timestamptz not null default now()
);

-- 10. Demandes de paiement Mobile Money (rien ne s'ouvre avant validation admin)
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  plan text not null check (plan in ('monthly', 'pass_bepc')),
  method text not null check (method in ('mtn_momo', 'airtel_money')),
  amount_fcfa integer not null check (amount_fcfa > 0),
  reference_note text default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  granted_expires_at timestamptz,
  created_at timestamptz not null default now()
);

-- 11. Progression par leçon
create table if not exists public.lesson_progress (
  student_id uuid not null references public.students(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  completed_steps jsonb not null default '[]'::jsonb,
  best_quiz_percent integer,
  validated boolean not null default false,
  attempts_count integer not null default 0,
  weak_topics jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (student_id, lesson_id)
);

-- 12. Évaluations de fin de chapitre (/20)
create table if not exists public.chapter_exams (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  score_on_20 numeric(4,1) not null check (score_on_20 >= 0 and score_on_20 <= 20),
  total_questions integer not null,
  correct_count integer not null,
  weak_topics jsonb not null default '[]'::jsonb,
  lessons_to_review jsonb not null default '[]'::jsonb,
  taken_at timestamptz not null default now()
);

-- 13. Paramètres éditables par l'admin (prix, numéro WhatsApp / Mobile Money)
create table if not exists public.app_settings (
  id integer primary key default 1 check (id = 1),
  monthly_price_fcfa integer not null default 1000,
  pass_bepc_price_fcfa integer not null default 5000,
  exam_date date not null default '2027-07-02',
  whatsapp_phone text not null default '069806121',
  mtn_momo_number text not null default '069806121',
  airtel_money_number text not null default '055000000',
  payment_account_name text not null default 'Mayélio Éditions Congo',
  contact_email text not null default 'elvysmoutou6@gmail.com',
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id) values (1) on conflict (id) do nothing;

-- 14. Demandes de suppression de compte (Loi n° 29-2019)
create table if not exists public.deletion_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references public.students(id) on delete set null,
  student_name text not null,
  student_phone text not null,
  reason text not null default '',
  status text not null default 'pending' check (status in ('pending', 'completed')),
  created_at timestamptz not null default now()
);

-- =============================================================================
-- POLITIQUES ROW LEVEL SECURITY (RLS)
-- =============================================================================
alter table public.tracks enable row level security;
alter table public.subjects enable row level security;
alter table public.chapters enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_assets enable row level security;
alter table public.flashcards enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.students enable row level security;
alter table public.admin_roles enable row level security;
alter table public.payments enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.chapter_exams enable row level security;
alter table public.app_settings enable row level security;
alter table public.deletion_requests enable row level security;

create or replace function public.is_mayelio_owner()
returns boolean
language sql stable security definer as $$
  select exists (
    select 1 from public.admin_roles
    where user_id = auth.uid() and role = 'owner'
  );
$$;

-- Vitrine publique : seules les filières visibles, matières, chapitres et leçons publiées
create policy "tracks_public_visible" on public.tracks
  for select using (is_visible_in_app = true or public.is_mayelio_owner());

create policy "subjects_public_read" on public.subjects
  for select using (true);

create policy "chapters_public_read" on public.chapters
  for select using (true);

create policy "lessons_published_read" on public.lessons
  for select using (is_published = true or public.is_mayelio_owner());

create policy "settings_public_read" on public.app_settings
  for select using (true);

-- Contenus réservés : uniquement leçons gratuites, admin ou abonné Premium actif
-- Note : l'authentification téléphone + code 6 chiffres passe par Edge Functions / API serveur (service_role)
create policy "assets_owner_all" on public.lesson_assets
  for all using (public.is_mayelio_owner()) with check (public.is_mayelio_owner());

create policy "flashcards_owner_all" on public.flashcards
  for all using (public.is_mayelio_owner()) with check (public.is_mayelio_owner());

create policy "quiz_owner_all" on public.quiz_questions
  for all using (public.is_mayelio_owner()) with check (public.is_mayelio_owner());

create policy "lessons_owner_write" on public.lessons
  for all using (public.is_mayelio_owner()) with check (public.is_mayelio_owner());

create policy "settings_owner_write" on public.app_settings
  for update using (public.is_mayelio_owner()) with check (public.is_mayelio_owner());

create policy "students_owner_only" on public.students
  for all using (public.is_mayelio_owner()) with check (public.is_mayelio_owner());

create policy "payments_owner_only" on public.payments
  for all using (public.is_mayelio_owner()) with check (public.is_mayelio_owner());

create policy "progress_owner_only" on public.lesson_progress
  for all using (public.is_mayelio_owner()) with check (public.is_mayelio_owner());

create policy "exams_owner_only" on public.chapter_exams
  for all using (public.is_mayelio_owner()) with check (public.is_mayelio_owner());

create policy "deletion_owner_only" on public.deletion_requests
  for all using (public.is_mayelio_owner()) with check (public.is_mayelio_owner());

create policy "admin_roles_self_read" on public.admin_roles
  for select using (user_id = auth.uid());

-- Bucket Supabase Storage privé :
-- 1. Créer un bucket nommé "mayelio-media" avec Public = OFF.
-- 2. Générer des URL signées courtes (ex. 120s) depuis votre Edge Function / Worker Cloudflare
--    uniquement après vérification de lesson.is_free = true ou student.premium_expires_at > now().
