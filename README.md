# Folio

A calm, warm-editorial intelligent notebook workspace built with React, Vite, Tailwind CSS, Tiptap, Firebase, and Express. Designed for capturing ideas, organizing nested knowledge, managing tasks, and working with contextual AI assistance.

## Features

### Writing & Editing
- **Rich-text visual editor** powered by Tiptap v3 with Markdown shortcuts, headings, highlights, tables, checklists, syntax-highlighted code blocks (`lowlight`), and KaTeX math support.
- **Slash commands (`/`)** for inserting blocks and invoking inline AI actions.
- **Bi-directional note linking (`[[`)** with backlinks and related note connections.
- **Starter templates** including Blank Page, Meeting Notes, Weekly Plan, Literature Note, Project Brief, and Daily Journal.
- **Focus mode** and warm-paper light / dark theme toggle.

### Organization & Hierarchy
- Structured hierarchy: `Workspace → Notebooks → Folders → Subfolders → Notes` (notes can live inside notebooks or nested folders).
- **Notebook management** with custom icons, colors, covers, descriptions, reordering, favorites, archiving, and safe cascade delete confirmations.
- **Drag-and-drop** notes onto notebooks or folders, reparent folders with cycle protection, and reorder notebooks.
- **Multi-select bulk actions** (Shift-click range selection) for moving, pinning, archiving, trashing, restoring, or permanently deleting notes.

### Navigation & Discovery
- **Back / Forward navigation** with browser history synchronization (`window.location.hash` routing), scroll position restoration, and highlighted active item tracking.
- **Clickable breadcrumbs** across notebooks, nested folders, notes, and workspace views, collapsing middle segments gracefully on deep paths and narrow viewports.
- **Adjacent note switching** (`Prev` / `Next` note navigation within the active context).
- **Global search modal & inline collection search** with scope switching (`All`, active notebook, active folder), date/tag/favorites/archived filters, sorting, recent search history, and direct notebook/folder switching.
- **Recently viewed** history tracked locally in `localStorage` per user.

### Tasks & Reminders
- Dedicated **Tasks** and **Reminders** views alongside inline checklist items inside notes.
- AI-powered action item extraction with priority levels (`low`, `medium`, `high`).

### Contextual AI Assistance
All AI requests run through server-side Express proxy endpoints using `@google/genai` (no API keys are exposed to the client):
- **Writing transformations** (`summarize`, `rewrite`, `grammar`, `explain`, `key_points`, `title`, `extract_tasks`, `checklist`, `translate`, `questions`, `organize`, `continue`, `custom`).
- **Ask Notes Q&A** grounded strictly in your workspace notes with source citations and verbatim quotes.
- **Connection suggestions** recommending conceptually related notes with short explanations.

### Cloud Sync & Security
- **Firebase Authentication** (Google Sign-In) and **Cloud Firestore** persistence defined in `firebase-blueprint.json` and protected by `firestore.rules`.
- Strict owner-scoped rules and field allowlists for notebooks, folders, notes, tags, and tasks.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide icons
- **Editor:** Tiptap v3, lowlight, KaTeX, DOMPurify
- **Backend:** Express 4 (`tsx server.ts`) with `@google/genai`
- **Auth & Persistence:** Firebase Auth, Cloud Firestore

## Getting Started

### Prerequisites
- Node.js 20+ (or compatible runtime)
- A Gemini API key for AI features
- A Firebase project configured for Auth and Firestore (with `firebase-applet-config.json`)

### Environment Variables
Create a `.env` file based on `.env.example`:

```bash
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
```

- `GEMINI_API_KEY` — Required for server-side `/api/ai/*` routes.
- `APP_URL` — Base URL where the app is hosted (optional for local dev; injected automatically in hosted environments).

### Install & Run

```bash
npm install
npm run dev
```

The server starts on `http://localhost:3000` (with Vite middleware in development mode).

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run the Express + Vite development server (`tsx server.ts`) |
| `npm run build` | Build the production frontend bundle into `dist/` |
| `npm run start` | Run the production server (`node --import tsx server.ts`) |
| `npm run preview` | Preview the built frontend locally |
| `npm run lint` | Run TypeScript type-checking (`tsc --noEmit`) |
| `npm run clean` | Remove build artifacts (`dist`, `server.js`) |

## Server API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Basic server health check (`{ status: "ok" }`) |
| `POST` | `/api/ai/transform` | Run editorial writing transformations or extract tasks |
| `POST` | `/api/ai/ask-notes` | Answer questions grounded in provided note excerpts with citations |
| `POST` | `/api/ai/suggest-connections` | Suggest up to 4 related notes from candidate excerpts |

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `⌘/Ctrl + K` | Open global search & command palette |
| `⌘/Ctrl + N` | Create a new note in current location |
| `⌘/Ctrl + Shift + N` | Quick capture overlay |
| `Alt + ← / →` | Navigate Back / Forward in history |
| `Alt + ↑ / ↓` | Open previous / next note in current list |
| `⌘/Ctrl + \` | Toggle left sidebar |
| `⌘/Ctrl + Shift + I` | Toggle right inspector panel |
| `⌘/Ctrl + Shift + F` | Toggle distraction-free focus mode |
| `/` | Open inline editor slash command menu |
| `[[` | Link to another note in your workspace |
| `⌘/Ctrl + S` | Force immediate cloud save |
| `Esc` | Close menus, overlays, or exit focus mode |

## Project Structure

```text
.
├── server.ts                  # Express server, Vite middleware, Gemini API routes
├── firebase-applet-config.json# Firebase client configuration
├── firebase-blueprint.json    # Firestore data schema blueprint
├── firestore.rules            # Firestore security rules
├── .env.example               # Environment variable template
├── index.html                 # HTML entry point
├── metadata.json              # App metadata & capabilities
└── src/
    ├── App.tsx                # Root workspace shell, routing, history & modals
    ├── types.ts               # Shared TypeScript interfaces
    ├── index.css              # Tailwind CSS entry & theme tokens
    ├── main.tsx               # React entry point
    ├── assets/                # Editorial cover and hero imagery
    ├── components/
    │   ├── Breadcrumbs.tsx
    │   ├── DashboardView.tsx
    │   ├── ErrorBoundary.tsx
    │   ├── HierarchyModals.tsx
    │   ├── NotebookIcon.tsx
    │   ├── NotesCollectionView.tsx
    │   ├── QuickCaptureModal.tsx
    │   ├── RichEditor.tsx
    │   ├── RightPanel.tsx
    │   ├── SearchModal.tsx
    │   ├── SettingsView.tsx
    │   ├── Sidebar.tsx
    │   ├── SignInView.tsx
    │   ├── TasksView.tsx
    │   └── ui.tsx
    └── lib/
        ├── aiClient.ts        # Frontend client for /api/ai/* routes
        ├── constants.ts       # Templates, icons, palettes, keyboard shortcuts
        ├── dataService.ts     # Firestore CRUD, batch & cascade operations
        ├── firebase.ts        # Firebase initialization
        ├── mathExtension.ts   # KaTeX Tiptap extension
        ├── navigation.ts      # Hash routing, hierarchy helpers & local history
        └── utils.ts           # Shared helpers
```

## Security Notes

- Keep `GEMINI_API_KEY` server-side only; never commit `.env` files or expose secrets in client variables.
- Review and validate `firestore.rules` before deploying or sharing the application broadly. You can lint rules locally with ESLint (`@firebase/eslint-plugin-security-rules`).
