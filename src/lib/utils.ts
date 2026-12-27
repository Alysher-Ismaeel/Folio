import type { Timestamp } from 'firebase/firestore';
import type { Attachment, Folder, HeadingItem, Note, Notebook, Tag } from '../types';

export function generateId(prefix = 'id'): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 14) + Date.now().toString(36);
  return `${prefix}_${random}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

export function stripHtml(html: string): string {
  if (!html) return '';
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  }
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function computeNoteMetrics(title: string, html: string) {
  const contentText = stripHtml(html).slice(0, 200000);
  const combined = contentText || title.trim();
  const words = combined ? combined.split(/\s+/).filter(Boolean).length : 0;
  const charCount = contentText.length;
  const readingTimeMin = words === 0 ? 0 : Math.max(1, Math.ceil(words / 220));
  const excerpt = contentText.slice(0, 260);
  return {
    contentText,
    excerpt,
    wordCount: words,
    charCount,
    readingTimeMin,
  };
}

export function extractLinkedNoteIds(html: string, allNotes: Note[]): string[] {
  const ids = new Set<string>();
  const dataLinkRegex = /data-note-id=["']([a-zA-Z0-9_-]+)["']/g;
  let match: RegExpExecArray | null;
  while ((match = dataLinkRegex.exec(html)) !== null) {
    ids.add(match[1]);
  }

  const wikiRegex = /\[\[([^\[\]]{1,120})\]\]/g;
  const titleMap = new Map(allNotes.map((n) => [n.title.trim().toLowerCase(), n.id]));
  const plain = stripHtml(html);
  while ((match = wikiRegex.exec(plain)) !== null) {
    const found = titleMap.get(match[1].trim().toLowerCase());
    if (found) ids.add(found);
  }

  return Array.from(ids).slice(0, 40);
}

export function extractHeadings(html: string): HeadingItem[] {
  if (!html || typeof DOMParser === 'undefined') return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const els = doc.querySelectorAll('h1, h2, h3');
  const items: HeadingItem[] = [];
  els.forEach((el, index) => {
    const text = (el.textContent || '').trim();
    if (text) {
      items.push({
        id: `heading-${index}-${text.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}`,
        level: Number(el.tagName.replace('H', '')),
        text,
      });
    }
  });
  return items;
}

export function timestampToMillis(ts?: Timestamp | null | number | string): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') return Date.parse(ts) || 0;
  if (typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return 0;
}

export function formatRelativeDate(ts?: Timestamp | null | number | string): string {
  const ms = timestampToMillis(ts);
  if (!ms) return 'Just now';
  const diff = Date.now() - ms;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return new Date(ms).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: new Date(ms).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

export function formatFullDate(ts?: Timestamp | null | number | string): string {
  const ms = timestampToMillis(ts);
  if (!ms) return '—';
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getGreeting(name?: string | null): string {
  const hour = new Date().getHours();
  const prefix =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const first = name?.trim().split(/\s+/)[0];
  return first ? `${prefix}, ${first}` : prefix;
}

export interface ParsedSearchQuery {
  rawText: string;
  terms: string[];
  tags: string[];
  notebooks: string[];
  isPinned?: boolean;
  isFavorite?: boolean;
}

export function parseSearchQuery(input: string): ParsedSearchQuery {
  const tags: string[] = [];
  const notebooks: string[] = [];
  let isPinned: boolean | undefined;
  let isFavorite: boolean | undefined;
  const remaining: string[] = [];

  const tokens = input.trim().match(/(?:[^\s"]+|"[^"]*")+/g) || [];
  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (lower.startsWith('tag:')) {
      tags.push(lower.slice(4).replace(/^"|"$/g, ''));
    } else if (lower.startsWith('in:')) {
      notebooks.push(lower.slice(3).replace(/^"|"$/g, ''));
    } else if (lower === 'is:pinned') {
      isPinned = true;
    } else if (lower === 'is:favorite' || lower === 'is:fav') {
      isFavorite = true;
    } else {
      remaining.push(lower.replace(/^"|"$/g, ''));
    }
  }

  return {
    rawText: remaining.join(' '),
    terms: remaining,
    tags,
    notebooks,
    isPinned,
    isFavorite,
  };
}

export function scoreNotesForSearch(
  queryStr: string,
  notes: Note[],
  notebooks: Notebook[],
  folders: Folder[],
  tags: Tag[],
  attachments: Attachment[],
) {
  const parsed = parseSearchQuery(queryStr);
  const nbMap = new Map(notebooks.map((n) => [n.id, n]));
  const folderMap = new Map(folders.map((f) => [f.id, f]));
  const tagMap = new Map(tags.map((t) => [t.id, t]));
  const attByNote = new Map<string, Attachment[]>();
  attachments.forEach((a) => {
    const list = attByNote.get(a.noteId) || [];
    list.push(a);
    attByNote.set(a.noteId, list);
  });

  const results: Array<{ note: Note; score: number; snippet: string; matchedAttachment?: string }> = [];

  for (const note of notes) {
    if (note.isTrashed) continue;
    if (parsed.isPinned && !note.isPinned) continue;
    if (parsed.isFavorite && !note.isFavorite) continue;

    const noteTags = note.tagIds.map((id) => tagMap.get(id)?.name.toLowerCase() || '').filter(Boolean);
    const nbName = (note.notebookId ? nbMap.get(note.notebookId)?.title : '')?.toLowerCase() || '';
    const folderName = (note.folderId ? folderMap.get(note.folderId)?.name : '')?.toLowerCase() || '';

    if (parsed.tags.length > 0 && !parsed.tags.every((t) => noteTags.some((nt) => nt.includes(t)))) {
      continue;
    }
    if (
      parsed.notebooks.length > 0 &&
      !parsed.notebooks.every((nb) => nbName.includes(nb) || folderName.includes(nb))
    ) {
      continue;
    }

    const noteAtts = attByNote.get(note.id) || [];
    const titleLower = (note.title || '').toLowerCase();
    const textLower = (note.contentText || '').toLowerCase();

    let score = 0;
    let matchedAttachment: string | undefined;

    if (parsed.terms.length === 0) {
      score = (note.isPinned ? 5 : 0) + (note.isFavorite ? 3 : 0) + 1;
    } else {
      let allMatched = true;
      for (const term of parsed.terms) {
        let termScore = 0;
        if (titleLower.includes(term)) termScore += titleLower === term ? 25 : 12;
        if (noteTags.some((nt) => nt.includes(term))) termScore += 6;
        if (nbName.includes(term) || folderName.includes(term)) termScore += 4;
        if (textLower.includes(term)) termScore += 3;
        for (const att of noteAtts) {
          if (
            att.name.toLowerCase().includes(term) ||
            (att.description || '').toLowerCase().includes(term) ||
            (att.extractedText || '').toLowerCase().includes(term)
          ) {
            termScore += 3;
            matchedAttachment = att.name;
          }
        }
        if (termScore === 0) {
          allMatched = false;
          break;
        }
        score += termScore;
      }
      if (!allMatched) continue;
    }

    // Build focused snippet around first matching term
    let snippet = note.excerpt || note.contentText.slice(0, 160);
    if (parsed.terms.length > 0) {
      const idx = textLower.indexOf(parsed.terms[0]);
      if (idx >= 0) {
        const start = Math.max(0, idx - 48);
        const end = Math.min(note.contentText.length, idx + 115);
        snippet = (start > 0 ? '…' : '') + note.contentText.slice(start, end) + (end < note.contentText.length ? '…' : '');
      }
    }

    results.push({ note, score, snippet, matchedAttachment });
  }

  return results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return timestampToMillis(b.note.updatedAt) - timestampToMillis(a.note.updatedAt);
  });
}

export function retrieveContextForAi(
  question: string,
  notes: Note[],
  attachments: Attachment[],
  limitCount = 8,
) {
  const stopWords = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'from', 'what', 'when', 'where', 'have', 'about', 'into', 'your', 'does', 'did', 'can', 'are', 'was', 'were', 'how', 'why', 'who']);
  const tokens = question
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w));

  const activeNotes = notes.filter((n) => !n.isTrashed);
  const attTextByNote = new Map<string, string>();
  attachments.forEach((a) => {
    if (a.extractedText) {
      attTextByNote.set(a.noteId, `${attTextByNote.get(a.noteId) || ''}\n[Attachment: ${a.name}] ${a.extractedText.slice(0, 1200)}`);
    }
  });

  const scored = activeNotes.map((note) => {
    const title = (note.title || '').toLowerCase();
    const body = `${note.contentText || ''}\n${attTextByNote.get(note.id) || ''}`.toLowerCase();
    let score = 0;
    for (const t of tokens) {
      if (title.includes(t)) score += 8;
      if (body.includes(t)) score += 2;
    }
    return { note, score };
  });

  const matching = scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limitCount)
    .map((s) => s.note);

  const chosen = matching.length > 0 ? matching : activeNotes.slice(0, Math.min(limitCount, 6));
  return chosen.map((n) => ({
    id: n.id,
    title: n.title || 'Untitled Note',
    updatedAt: formatRelativeDate(n.updatedAt),
    excerpt: `${n.contentText || ''}${attTextByNote.get(n.id) || ''}`.slice(0, 3200),
  }));
}

export function htmlToSimpleMarkdown(html: string): string {
  if (!html) return '';
  return html
    .replace(/<h1[^>]*>(.*?)<\/h1>/gi, '# $1\n\n')
    .replace(/<h2[^>]*>(.*?)<\/h2>/gi, '## $1\n\n')
    .replace(/<h3[^>]*>(.*?)<\/h3>/gi, '### $1\n\n')
    .replace(/<strong[^>]*>(.*?)<\/strong>/gi, '**$1**')
    .replace(/<em[^>]*>(.*?)<\/em>/gi, '*$1*')
    .replace(/<s[^>]*>(.*?)<\/s>/gi, '~~$1~~')
    .replace(/<code[^>]*>(.*?)<\/code>/gi, '`$1`')
    .replace(/<blockquote[^>]*>(.*?)<\/blockquote>/gi, '> $1\n\n')
    .replace(/<hr\s*\/?>/gi, '\n---\n\n')
    .replace(/<li[^>]*data-checked="true"[^>]*>.*?<p[^>]*>(.*?)<\/p>.*?<\/li>/gi, '- [x] $1\n')
    .replace(/<li[^>]*data-checked="false"[^>]*>.*?<p[^>]*>(.*?)<\/p>.*?<\/li>/gi, '- [ ] $1\n')
    .replace(/<li[^>]*>(.*?)<\/li>/gi, '- $1\n')
    .replace(/<p[^>]*>(.*?)<\/p>/gi, '$1\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function simpleMarkdownToHtml(md: string): string {
  if (!md.trim()) return '<p></p>';
  const escape = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inList = false;
  let inTask = false;
  let inCode = false;
  let codeBuf: string[] = [];

  const closeLists = () => {
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
    if (inTask) {
      out.push('</ul>');
      inTask = false;
    }
  };

  const inline = (s: string) =>
    escape(s)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      if (inCode) {
        out.push(`<pre><code>${escape(codeBuf.join('\n'))}</code></pre>`);
        codeBuf = [];
        inCode = false;
      } else {
        closeLists();
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }
    if (/^###\s+/.test(line)) {
      closeLists();
      out.push(`<h3>${inline(line.replace(/^###\s+/, ''))}</h3>`);
    } else if (/^##\s+/.test(line)) {
      closeLists();
      out.push(`<h2>${inline(line.replace(/^##\s+/, ''))}</h2>`);
    } else if (/^#\s+/.test(line)) {
      closeLists();
      out.push(`<h1>${inline(line.replace(/^#\s+/, ''))}</h1>`);
    } else if (/^-\s+\[([ xX])\]\s+/.test(line)) {
      if (inList) {
        out.push('</ul>');
        inList = false;
      }
      if (!inTask) {
        out.push('<ul data-type="taskList">');
        inTask = true;
      }
      const checked = /^-\s+\[[xX]\]/.test(line);
      const text = line.replace(/^-\s+\[[ xX]\]\s+/, '');
      out.push(
        `<li data-type="taskItem" data-checked="${checked}"><label><input type="checkbox"${checked ? ' checked' : ''}><span></span></label><div><p>${inline(text)}</p></div></li>`,
      );
    } else if (/^[-*]\s+/.test(line)) {
      if (inTask) {
        out.push('</ul>');
        inTask = false;
      }
      if (!inList) {
        out.push('<ul>');
        inList = true;
      }
      out.push(`<li><p>${inline(line.replace(/^[-*]\s+/, ''))}</p></li>`);
    } else if (/^>\s+/.test(line)) {
      closeLists();
      out.push(`<blockquote><p>${inline(line.replace(/^>\s+/, ''))}</p></blockquote>`);
    } else if (/^---+$/.test(line.trim())) {
      closeLists();
      out.push('<hr>');
    } else if (!line.trim()) {
      closeLists();
    } else {
      closeLists();
      out.push(`<p>${inline(line)}</p>`);
    }
  }
  closeLists();
  if (inCode) {
    out.push(`<pre><code>${escape(codeBuf.join('\n'))}</code></pre>`);
  }
  return out.join('') || '<p></p>';
}

export async function compressImageToDataUrl(file: File, maxBytes = 320000): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const result = String(reader.result || '');
      if (result.length <= maxBytes) {
        resolve(result);
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode image file.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.72);
        if (compressed.length > 430000) {
          resolve(canvas.toDataURL('image/jpeg', 0.52).slice(0, 445000));
        } else {
          resolve(compressed);
        }
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export function saveLocalDraft(noteId: string, draft: { title: string; contentHtml: string; updatedAt: number }) {
  try {
    localStorage.setItem(`folio_draft_${noteId}`, JSON.stringify(draft));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalDraft(noteId: string): { title: string; contentHtml: string; updatedAt: number } | null {
  try {
    const raw = localStorage.getItem(`folio_draft_${noteId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearLocalDraft(noteId: string) {
  try {
    localStorage.removeItem(`folio_draft_${noteId}`);
  } catch {
    // Ignore
  }
}
