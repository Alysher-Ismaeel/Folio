import type { AiCitation, AiConnectionSuggestion, TaskPriority } from '../types';

export type AiTransformAction =
  | 'summarize'
  | 'rewrite'
  | 'grammar'
  | 'explain'
  | 'key_points'
  | 'title'
  | 'extract_tasks'
  | 'checklist'
  | 'translate'
  | 'questions'
  | 'organize'
  | 'continue'
  | 'custom';

export async function runAiTransform(params: {
  action: AiTransformAction;
  text: string;
  noteTitle?: string;
  targetLanguage?: string;
  customPrompt?: string;
}): Promise<{ result?: string; tasks?: Array<{ title: string; priority: TaskPriority }> }> {
  const res = await fetch('/api/ai/transform', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'AI transform failed.');
  }
  return data;
}

export async function askMyNotes(params: {
  question: string;
  notes: Array<{ id: string; title: string; updatedAt?: string; excerpt: string }>;
}): Promise<{ answer: string; citations: AiCitation[] }> {
  const res = await fetch('/api/ai/ask-notes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not answer your question.');
  }
  return data;
}

export async function fetchConnectionSuggestions(params: {
  currentNote: { id: string; title: string; excerpt: string };
  candidates: Array<{ id: string; title: string; excerpt: string }>;
}): Promise<{ suggestions: AiConnectionSuggestion[] }> {
  const res = await fetch('/api/ai/suggest-connections', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not find related notes.');
  }
  return data;
}
