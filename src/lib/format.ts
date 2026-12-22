import type { Flashcard, QuizQuestion } from '../types/mayelio';

export function formatFcfa(amount: number): string {
  return `${new Intl.NumberFormat('fr-FR').format(amount)} FCFA`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

export function formatDateFr(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

export function formatShortDateFr(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function normalizeCongoPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('242') && digits.length >= 11) {
    return digits.slice(3);
  }
  return digits;
}

export function buildWhatsAppHref(rawPhone: string, message: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  const international = digits.startsWith('242') ? digits : `242${digits}`;
  return `https://wa.me/${international}?text=${encodeURIComponent(message)}`;
}

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Téléphone mobile';
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return 'Android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'iPhone / iPad';
  if (/windows/i.test(ua)) return 'PC Windows';
  if (/macintosh/i.test(ua)) return 'Mac';
  return 'Navigateur web';
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseFlashcardsCsv(csvText: string): { items: Flashcard[]; error?: string } {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { items: [], error: 'Le fichier CSV est vide.' };

  const delimiter = lines[0].includes(';') ? ';' : ',';
  const firstCols = splitCsvLine(lines[0].toLowerCase(), delimiter);
  const startIdx = firstCols[0].includes('recto') || firstCols[0].includes('front') || firstCols[0].includes('question') ? 1 : 0;

  const items: Flashcard[] = [];
  for (let i = startIdx; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i], delimiter);
    if (cols.length >= 2 && cols[0] && cols[1]) {
      items.push({
        id: `fc-csv-${i}-${Date.now()}`,
        front: cols[0],
        back: cols[1],
        topicTag: cols[2] || 'Révision',
      });
    }
  }
  if (items.length === 0) {
    return { items: [], error: 'Format attendu : recto;verso;theme (ou virgules).' };
  }
  return { items };
}

export function parseQuizCsv(csvText: string): { items: QuizQuestion[]; error?: string } {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { items: [], error: 'Le fichier CSV est vide.' };

  const delimiter = lines[0].includes(';') ? ';' : ',';
  const firstCols = splitCsvLine(lines[0].toLowerCase(), delimiter);
  const startIdx = firstCols[0].includes('question') ? 1 : 0;

  const items: QuizQuestion[] = [];
  for (let i = startIdx; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i], delimiter);
    // Expected: question;opt1;opt2;opt3;opt4;correctIndex(0-3 ou 1-4);explication;theme
    if (cols.length >= 4 && cols[0]) {
      const hasFourOpts = cols.length >= 6;
      const options = hasFourOpts
        ? [cols[1], cols[2], cols[3], cols[4]].filter(Boolean)
        : [cols[1], cols[2]].filter(Boolean);
      const rawIdx = Number(hasFourOpts ? cols[5] : cols[3]);
      let correctIndex = Number.isFinite(rawIdx) ? Math.floor(rawIdx) : 0;
      // Accept 1-based indexing if value equals options.length
      if (correctIndex >= options.length && correctIndex - 1 >= 0 && correctIndex - 1 < options.length) {
        correctIndex -= 1;
      }
      if (correctIndex < 0 || correctIndex >= options.length) correctIndex = 0;

      items.push({
        id: `q-csv-${i}-${Date.now()}`,
        question: cols[0],
        options,
        correctIndex,
        explanation: (hasFourOpts ? cols[6] : cols[4]) || '',
        topicTag: (hasFourOpts ? cols[7] : cols[5]) || 'Général',
      });
    }
  }
  if (items.length === 0) {
    return {
      items: [],
      error: 'Format attendu : question;choix1;choix2;choix3;choix4;index_bonne_reponse(0-3);explication;theme',
    };
  }
  return { items };
}
