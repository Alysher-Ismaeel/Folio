import type { NoteTemplate } from '../types';

export const EDITORIAL_IMAGES = {
  heroDesk: '/src/assets/images/hero_desk_editorial_1798353447786.jpg',
  coverLinen: '/src/assets/images/cover_notebook_linen_1798353448194.jpg',
  coverStone: '/src/assets/images/cover_notebook_stone_1798353448509.jpg',
} as const;

export const TAG_PALETTE = [
  '#235347',
  '#3B5B82',
  '#8C5A2B',
  '#6B4D7A',
  '#2F6F6D',
  '#9A3E3E',
  '#5A6B3F',
  '#5E6472',
];

export const NOTEBOOK_COVERS = [
  { label: 'No cover', value: '' },
  { label: 'Linen & Sage', value: EDITORIAL_IMAGES.coverLinen },
  { label: 'Travertine Arches', value: EDITORIAL_IMAGES.coverStone },
];

export const NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: 'blank',
    name: 'Blank Page',
    description: 'Clean canvas for freeform writing.',
    title: 'Untitled Note',
    contentHtml: '<p></p>',
  },
  {
    id: 'meeting',
    name: 'Meeting Notes',
    description: 'Agenda, discussion points, decisions, and action items.',
    title: 'Meeting Notes — ',
    contentHtml:
      '<h2>Details</h2><p><strong>Date:</strong> </p><p><strong>Attendees:</strong> </p><h2>Agenda</h2><ul><li><p>Topic 1</p></li><li><p>Topic 2</p></li></ul><h2>Key Decisions</h2><ul><li><p>Decision recorded here</p></li></ul><h2>Action Items</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Follow-up task and owner</p></div></li></ul>',
  },
  {
    id: 'weekly',
    name: 'Weekly Plan',
    description: 'Priorities, schedule focus, and end-of-week reflection.',
    title: 'Weekly Plan — ',
    contentHtml:
      '<h2>Top Three Priorities</h2><ol><li><p>Primary focus</p></li><li><p>Second milestone</p></li><li><p>Key commitment</p></li></ol><h2>Checklist</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Review open tasks</p></div></li><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Block deep-work sessions</p></div></li></ul><h2>Notes & Reflection</h2><p>What worked well this week, and what deserves more attention next week?</p>',
  },
  {
    id: 'literature',
    name: 'Literature Note',
    description: 'Source summary, notable quotes, and connected ideas.',
    title: 'Reading Note — ',
    contentHtml:
      '<h2>Source</h2><p><strong>Author:</strong> </p><p><strong>Published:</strong> </p><h2>Summary</h2><p>Write the central thesis in your own words.</p><h2>Key Passages</h2><blockquote><p>Paste a memorable excerpt here.</p></blockquote><h2>Connections</h2><p>Link related thoughts using <code>[[Note Title]]</code>.</p>',
  },
  {
    id: 'brief',
    name: 'Project Brief',
    description: 'Objective, scope, milestones, and open questions.',
    title: 'Project Brief — ',
    contentHtml:
      '<h2>Objective</h2><p>State the problem and desired outcome in two concise sentences.</p><h2>Scope</h2><table><thead><tr><th>Area</th><th>In Scope</th><th>Notes</th></tr></thead><tbody><tr><td>Phase 1</td><td>Core deliverable</td><td>Initial launch</td></tr></tbody></table><h2>Open Questions</h2><ul><li><p>What assumption needs validating first?</p></li></ul>',
  },
  {
    id: 'journal',
    name: 'Daily Journal',
    description: 'Morning intention, quick captures, and evening check-in.',
    title: 'Journal — ',
    contentHtml:
      '<h2>Morning Intention</h2><p>What would make today feel calm and meaningful?</p><h2>Highlights & Captures</h2><ul><li><p></p></li></ul><h2>Evening Review</h2><p>One thing learned today:</p>',
  },
];

export const NOTEBOOK_ICONS = [
  { id: 'book', label: 'Book' },
  { id: 'briefcase', label: 'Work' },
  { id: 'lightbulb', label: 'Ideas' },
  { id: 'compass', label: 'Projects' },
  { id: 'layers', label: 'Systems' },
  { id: 'feather', label: 'Journal' },
  { id: 'flask', label: 'Research' },
  { id: 'heart', label: 'Personal' },
  { id: 'bookmark', label: 'Reading' },
  { id: 'folder', label: 'Archive' },
] as const;

export const KEYBOARD_SHORTCUTS = [
  { keys: '⌘/Ctrl + K', label: 'Open global search & command palette' },
  { keys: '⌘/Ctrl + N', label: 'Create a new note in current location' },
  { keys: '⌘/Ctrl + Shift + N', label: 'Quick capture overlay' },
  { keys: 'Alt + ← / →', label: 'Navigate Back / Forward in history' },
  { keys: 'Alt + ↑ / ↓', label: 'Open previous / next note in current list' },
  { keys: '⌘/Ctrl + \\', label: 'Toggle left sidebar' },
  { keys: '⌘/Ctrl + Shift + I', label: 'Toggle right inspector panel' },
  { keys: '⌘/Ctrl + Shift + F', label: 'Toggle distraction-free focus mode' },
  { keys: '/', label: 'Open inline editor slash command menu' },
  { keys: '[[', label: 'Link to another note in your workspace' },
  { keys: '⌘/Ctrl + S', label: 'Force immediate cloud save' },
  { keys: 'Esc', label: 'Close menus, overlays, or exit focus mode' },
];
