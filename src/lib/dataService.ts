import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { EDITORIAL_IMAGES } from './constants';
import { computeNoteMetrics, generateId, getTodayIsoDate } from './utils';
import type {
  Attachment,
  Folder,
  Note,
  Notebook,
  Tag,
  TaskItem,
  TaskPriority,
  UserProfile,
} from '../types';

const userPath = (uid: string) => `users/${uid}`;
const subCol = (uid: string, name: string) => collection(db, 'users', uid, name);

export async function ensureUserProfile(user: {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}): Promise<UserProfile> {
  const path = userPath(user.uid);
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profile: UserProfile = {
      displayName: (user.displayName || 'Writer').slice(0, 120),
      email: (user.email || '').slice(0, 254),
      photoURL: user.photoURL ? user.photoURL.slice(0, 1000) : null,
      theme: 'light',
      defaultView: 'list',
      editorWidth: 'normal',
      editorFontSize: 'md',
      sidebarCollapsed: false,
      rightPanelCollapsed: false,
      starterKitLoaded: false,
      recentSearches: [],
    };
    await setDoc(ref, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  patch: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'photoURL'
      | 'theme'
      | 'defaultView'
      | 'editorWidth'
      | 'editorFontSize'
      | 'sidebarCollapsed'
      | 'rightPanelCollapsed'
      | 'starterKitLoaded'
      | 'recentSearches'
    >
  >,
) {
  const path = userPath(uid);
  try {
    const cleanPatch: Record<string, unknown> = { ...patch, updatedAt: serverTimestamp() };
    if (Array.isArray(patch.recentSearches)) {
      cleanPatch.recentSearches = patch.recentSearches.slice(0, 10);
    }
    await updateDoc(doc(db, 'users', uid), cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadWorkspaceData(uid: string) {
  try {
    const [nbSnap, folderSnap, tagSnap, noteSnap, taskSnap, attSnap] = await Promise.all([
      getDocs(query(subCol(uid, 'notebooks'), limit(100))),
      getDocs(query(subCol(uid, 'folders'), limit(250))),
      getDocs(query(subCol(uid, 'tags'), limit(100))),
      getDocs(query(subCol(uid, 'notes'), limit(400))),
      getDocs(query(subCol(uid, 'tasks'), limit(300))),
      getDocs(query(subCol(uid, 'attachments'), limit(200))),
    ]);

    return {
      notebooks: nbSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Notebook, 'id'>) })),
      folders: folderSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Folder, 'id'>) })),
      tags: tagSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Tag, 'id'>) })),
      notes: noteSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Note, 'id'>) })),
      tasks: taskSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TaskItem, 'id'>) })),
      attachments: attSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Attachment, 'id'>) })),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, userPath(uid));
  }
}

// Notebooks
export async function createNotebook(
  uid: string,
  input: {
    title: string;
    description?: string;
    coverImage?: string;
    accentColor?: string;
    icon?: string | null;
    sortOrder?: number;
  },
): Promise<Notebook> {
  const id = generateId('nb');
  const path = `${userPath(uid)}/notebooks/${id}`;
  const data = {
    title: input.title.trim().slice(0, 120) || 'Untitled Notebook',
    description: (input.description || '').slice(0, 400),
    coverImage: (input.coverImage || '').slice(0, 500),
    accentColor: input.accentColor && /^#[0-9a-fA-F]{6}$/.test(input.accentColor) ? input.accentColor : '#235347',
    icon: input.icon ? input.icon.slice(0, 32) : 'book',
    isFavorite: false,
    isArchived: false,
    sortOrder: typeof input.sortOrder === 'number' ? Math.max(0, Math.min(1000000, input.sortOrder)) : Date.now() % 100000,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'notebooks', id), data);
    return {
      id,
      title: data.title,
      description: data.description,
      coverImage: data.coverImage,
      accentColor: data.accentColor,
      icon: data.icon,
      isFavorite: false,
      isArchived: false,
      sortOrder: data.sortOrder,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateNotebook(
  uid: string,
  notebookId: string,
  patch: Partial<
    Pick<
      Notebook,
      'title' | 'description' | 'coverImage' | 'accentColor' | 'icon' | 'isFavorite' | 'isArchived' | 'sortOrder'
    >
  >,
) {
  const path = `${userPath(uid)}/notebooks/${notebookId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.title !== undefined) clean.title = patch.title.trim().slice(0, 120) || 'Untitled Notebook';
    if (patch.description !== undefined) clean.description = (patch.description || '').slice(0, 400);
    if (patch.coverImage !== undefined) clean.coverImage = (patch.coverImage || '').slice(0, 500);
    if (patch.accentColor !== undefined && (!patch.accentColor || /^#[0-9a-fA-F]{6}$/.test(patch.accentColor))) {
      clean.accentColor = patch.accentColor || null;
    }
    if (patch.icon !== undefined) clean.icon = patch.icon ? patch.icon.slice(0, 32) : null;
    if (patch.isFavorite !== undefined) clean.isFavorite = patch.isFavorite;
    if (patch.isArchived !== undefined) clean.isArchived = patch.isArchived;
    if (patch.sortOrder !== undefined) clean.sortOrder = Math.max(0, Math.min(1000000, patch.sortOrder));
    await updateDoc(doc(db, 'users', uid, 'notebooks', notebookId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reorderNotebooks(uid: string, orderedNotebookIds: string[]) {
  const path = `${userPath(uid)}/notebooks`;
  try {
    const batch = writeBatch(db);
    orderedNotebookIds.forEach((id, idx) => {
      batch.update(doc(db, 'users', uid, 'notebooks', id), {
        sortOrder: (idx + 1) * 10,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNotebook(uid: string, notebookId: string) {
  const path = `${userPath(uid)}/notebooks/${notebookId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notebooks', notebookId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Folders
export async function createFolder(
  uid: string,
  input: { name: string; notebookId: string; parentFolderId?: string | null; sortOrder?: number },
): Promise<Folder> {
  const id = generateId('fld');
  const path = `${userPath(uid)}/folders/${id}`;
  const data = {
    name: input.name.trim().slice(0, 120) || 'New Folder',
    notebookId: input.notebookId,
    parentFolderId: input.parentFolderId || null,
    sortOrder: typeof input.sortOrder === 'number' ? input.sortOrder : Date.now() % 100000,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'folders', id), data);
    return { id, name: data.name, notebookId: data.notebookId, parentFolderId: data.parentFolderId, sortOrder: data.sortOrder };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFolder(
  uid: string,
  folderId: string,
  patch: Partial<Pick<Folder, 'name' | 'notebookId' | 'parentFolderId' | 'sortOrder'>>,
) {
  const path = `${userPath(uid)}/folders/${folderId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.name !== undefined) clean.name = patch.name.trim().slice(0, 120);
    if (patch.notebookId !== undefined) clean.notebookId = patch.notebookId;
    if (patch.parentFolderId !== undefined) clean.parentFolderId = patch.parentFolderId || null;
    if (patch.sortOrder !== undefined) clean.sortOrder = patch.sortOrder;
    await updateDoc(doc(db, 'users', uid, 'folders', folderId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFolder(uid: string, folderId: string) {
  const path = `${userPath(uid)}/folders/${folderId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'folders', folderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Tags
export async function createTag(uid: string, input: { name: string; color: string }): Promise<Tag> {
  const id = generateId('tag');
  const path = `${userPath(uid)}/tags/${id}`;
  const validColor = /^#[0-9a-fA-F]{6}$/.test(input.color) ? input.color : '#235347';
  const name = input.name.trim().slice(0, 60) || 'tag';
  try {
    await setDoc(doc(db, 'users', uid, 'tags', id), {
      name,
      color: validColor,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, name, color: validColor };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTag(uid: string, tagId: string, patch: Partial<Pick<Tag, 'name' | 'color'>>) {
  const path = `${userPath(uid)}/tags/${tagId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.name !== undefined) clean.name = patch.name.trim().slice(0, 60);
    if (patch.color !== undefined && /^#[0-9a-fA-F]{6}$/.test(patch.color)) clean.color = patch.color;
    await updateDoc(doc(db, 'users', uid, 'tags', tagId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTag(uid: string, tagId: string) {
  const path = `${userPath(uid)}/tags/${tagId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tags', tagId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Notes
export async function createNote(
  uid: string,
  input: {
    title?: string;
    contentHtml?: string;
    notebookId?: string | null;
    folderId?: string | null;
    tagIds?: string[];
    linkedNoteIds?: string[];
    isPinned?: boolean;
    isFavorite?: boolean;
  },
): Promise<Note> {
  const id = generateId('note');
  const path = `${userPath(uid)}/notes/${id}`;
  const title = (input.title ?? 'Untitled Note').slice(0, 240);
  const contentHtml = (input.contentHtml ?? '<p></p>').slice(0, 350000);
  const metrics = computeNoteMetrics(title, contentHtml);
  const tagIds = (input.tagIds || []).slice(0, 20);
  const linkedNoteIds = (input.linkedNoteIds || []).slice(0, 40);
  const sortOrder = Date.now() % 100000;

  try {
    await setDoc(doc(db, 'users', uid, 'notes', id), {
      title,
      contentHtml,
      contentText: metrics.contentText,
      excerpt: metrics.excerpt,
      notebookId: input.notebookId || null,
      folderId: input.folderId || null,
      tagIds,
      linkedNoteIds,
      isPinned: Boolean(input.isPinned),
      isFavorite: Boolean(input.isFavorite),
      isArchived: false,
      isTrashed: false,
      trashedAt: null,
      sortOrder,
      wordCount: metrics.wordCount,
      charCount: metrics.charCount,
      readingTimeMin: metrics.readingTimeMin,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      title,
      contentHtml,
      contentText: metrics.contentText,
      excerpt: metrics.excerpt,
      notebookId: input.notebookId || null,
      folderId: input.folderId || null,
      tagIds,
      linkedNoteIds,
      isPinned: Boolean(input.isPinned),
      isFavorite: Boolean(input.isFavorite),
      isTrashed: false,
      trashedAt: null,
      sortOrder,
      wordCount: metrics.wordCount,
      charCount: metrics.charCount,
      readingTimeMin: metrics.readingTimeMin,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateNote(
  uid: string,
  noteId: string,
  patch: Partial<
    Pick<
      Note,
      | 'title'
      | 'contentHtml'
      | 'contentText'
      | 'excerpt'
      | 'notebookId'
      | 'folderId'
      | 'tagIds'
      | 'linkedNoteIds'
      | 'isPinned'
      | 'isFavorite'
      | 'isArchived'
      | 'isTrashed'
      | 'sortOrder'
      | 'wordCount'
      | 'charCount'
      | 'readingTimeMin'
    >
  >,
) {
  const path = `${userPath(uid)}/notes/${noteId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.title !== undefined) clean.title = patch.title.slice(0, 240);
    if (patch.contentHtml !== undefined) clean.contentHtml = patch.contentHtml.slice(0, 350000);
    if (patch.contentText !== undefined) clean.contentText = patch.contentText.slice(0, 200000);
    if (patch.excerpt !== undefined) clean.excerpt = patch.excerpt.slice(0, 320);
    if (patch.notebookId !== undefined) clean.notebookId = patch.notebookId || null;
    if (patch.folderId !== undefined) clean.folderId = patch.folderId || null;
    if (patch.tagIds !== undefined) clean.tagIds = patch.tagIds.slice(0, 20);
    if (patch.linkedNoteIds !== undefined) clean.linkedNoteIds = patch.linkedNoteIds.slice(0, 40);
    if (patch.isPinned !== undefined) clean.isPinned = patch.isPinned;
    if (patch.isFavorite !== undefined) clean.isFavorite = patch.isFavorite;
    if (patch.isArchived !== undefined) clean.isArchived = patch.isArchived;
    if (patch.isTrashed !== undefined) {
      clean.isTrashed = patch.isTrashed;
      clean.trashedAt = patch.isTrashed ? serverTimestamp() : null;
    }
    if (patch.sortOrder !== undefined) clean.sortOrder = Math.max(0, Math.min(1000000, patch.sortOrder));
    if (patch.wordCount !== undefined) clean.wordCount = Math.max(0, Math.min(500000, patch.wordCount));
    if (patch.charCount !== undefined) clean.charCount = Math.max(0, Math.min(350000, patch.charCount));
    if (patch.readingTimeMin !== undefined) clean.readingTimeMin = Math.max(0, Math.min(1000, patch.readingTimeMin));

    await updateDoc(doc(db, 'users', uid, 'notes', noteId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNotePermanently(uid: string, noteId: string) {
  const path = `${userPath(uid)}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function batchUpdateNotes(
  uid: string,
  noteIds: string[],
  patch: Partial<Pick<Note, 'notebookId' | 'folderId' | 'isPinned' | 'isFavorite' | 'isArchived' | 'isTrashed'>>,
) {
  if (noteIds.length === 0) return;
  const path = `${userPath(uid)}/notes`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.notebookId !== undefined) clean.notebookId = patch.notebookId || null;
    if (patch.folderId !== undefined) clean.folderId = patch.folderId || null;
    if (patch.isPinned !== undefined) clean.isPinned = patch.isPinned;
    if (patch.isFavorite !== undefined) clean.isFavorite = patch.isFavorite;
    if (patch.isArchived !== undefined) clean.isArchived = patch.isArchived;
    if (patch.isTrashed !== undefined) {
      clean.isTrashed = patch.isTrashed;
      clean.trashedAt = patch.isTrashed ? serverTimestamp() : null;
      if (patch.isTrashed) clean.isPinned = false;
    }

    for (let i = 0; i < noteIds.length; i += 400) {
      const batch = writeBatch(db);
      noteIds.slice(i, i + 400).forEach((id) => {
        batch.update(doc(db, 'users', uid, 'notes', id), clean);
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function batchDeleteNotesForever(uid: string, noteIds: string[]) {
  if (noteIds.length === 0) return;
  const path = `${userPath(uid)}/notes`;
  try {
    for (let i = 0; i < noteIds.length; i += 400) {
      const batch = writeBatch(db);
      noteIds.slice(i, i + 400).forEach((id) => {
        batch.delete(doc(db, 'users', uid, 'notes', id));
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function moveFolderCascade(
  uid: string,
  folderId: string,
  targetNotebookId: string,
  targetParentFolderId: string | null,
  descendantFolderIds: string[],
  affectedNoteIds: string[],
) {
  const path = `${userPath(uid)}/folders/${folderId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid, 'folders', folderId), {
      notebookId: targetNotebookId,
      parentFolderId: targetParentFolderId || null,
      updatedAt: serverTimestamp(),
    });
    descendantFolderIds.forEach((id) => {
      batch.update(doc(db, 'users', uid, 'folders', id), {
        notebookId: targetNotebookId,
        updatedAt: serverTimestamp(),
      });
    });
    affectedNoteIds.forEach((id) => {
      batch.update(doc(db, 'users', uid, 'notes', id), {
        notebookId: targetNotebookId,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFolderCascade(
  uid: string,
  folderId: string,
  targetParentFolderId: string | null,
  directChildFolderIds: string[],
  descendantFolderIds: string[],
  directNoteIds: string[],
  allSubtreeNoteIds: string[],
  strategy: 'move-to-parent' | 'trash-notes',
) {
  const path = `${userPath(uid)}/folders/${folderId}`;
  try {
    const batch = writeBatch(db);
    if (strategy === 'move-to-parent') {
      directChildFolderIds.forEach((id) => {
        batch.update(doc(db, 'users', uid, 'folders', id), {
          parentFolderId: targetParentFolderId || null,
          updatedAt: serverTimestamp(),
        });
      });
      directNoteIds.forEach((id) => {
        batch.update(doc(db, 'users', uid, 'notes', id), {
          folderId: targetParentFolderId || null,
          updatedAt: serverTimestamp(),
        });
      });
      batch.delete(doc(db, 'users', uid, 'folders', folderId));
    } else {
      allSubtreeNoteIds.forEach((id) => {
        batch.update(doc(db, 'users', uid, 'notes', id), {
          folderId: null,
          isTrashed: true,
          isPinned: false,
          trashedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      descendantFolderIds.forEach((id) => {
        batch.delete(doc(db, 'users', uid, 'folders', id));
      });
      batch.delete(doc(db, 'users', uid, 'folders', folderId));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteNotebookCascade(
  uid: string,
  notebookId: string,
  folderIds: string[],
  noteIds: string[],
  strategy: 'unassign' | 'trash-notes',
) {
  const path = `${userPath(uid)}/notebooks/${notebookId}`;
  try {
    const batch = writeBatch(db);
    noteIds.forEach((id) => {
      if (strategy === 'unassign') {
        batch.update(doc(db, 'users', uid, 'notes', id), {
          notebookId: null,
          folderId: null,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(doc(db, 'users', uid, 'notes', id), {
          notebookId: null,
          folderId: null,
          isTrashed: true,
          isPinned: false,
          trashedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
    folderIds.forEach((id) => {
      batch.delete(doc(db, 'users', uid, 'folders', id));
    });
    batch.delete(doc(db, 'users', uid, 'notebooks', notebookId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Tasks
export async function createTask(
  uid: string,
  input: {
    title: string;
    noteId?: string | null;
    dueDate?: string | null;
    reminderAt?: string | null;
    priority?: TaskPriority;
  },
): Promise<TaskItem> {
  const id = generateId('tsk');
  const path = `${userPath(uid)}/tasks/${id}`;
  const title = input.title.trim().slice(0, 280) || 'Untitled task';
  const priority: TaskPriority = input.priority || 'medium';
  try {
    await setDoc(doc(db, 'users', uid, 'tasks', id), {
      title,
      noteId: input.noteId || null,
      dueDate: input.dueDate ? input.dueDate.slice(0, 32) : null,
      reminderAt: input.reminderAt ? input.reminderAt.slice(0, 40) : null,
      priority,
      isCompleted: false,
      completedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      title,
      noteId: input.noteId || null,
      dueDate: input.dueDate || null,
      reminderAt: input.reminderAt || null,
      priority,
      isCompleted: false,
      completedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTask(
  uid: string,
  taskId: string,
  patch: Partial<Pick<TaskItem, 'title' | 'noteId' | 'dueDate' | 'reminderAt' | 'priority' | 'isCompleted'>>,
) {
  const path = `${userPath(uid)}/tasks/${taskId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.title !== undefined) clean.title = patch.title.trim().slice(0, 280);
    if (patch.noteId !== undefined) clean.noteId = patch.noteId || null;
    if (patch.dueDate !== undefined) clean.dueDate = patch.dueDate ? patch.dueDate.slice(0, 32) : null;
    if (patch.reminderAt !== undefined) clean.reminderAt = patch.reminderAt ? patch.reminderAt.slice(0, 40) : null;
    if (patch.priority !== undefined) clean.priority = patch.priority;
    if (patch.isCompleted !== undefined) {
      clean.isCompleted = patch.isCompleted;
      clean.completedAt = patch.isCompleted ? serverTimestamp() : null;
    }
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTask(uid: string, taskId: string) {
  const path = `${userPath(uid)}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Attachments
export async function createAttachment(
  uid: string,
  input: {
    noteId: string;
    name: string;
    mimeType: string;
    size: number;
    description?: string;
    dataUrl?: string | null;
    extractedText?: string | null;
  },
): Promise<Attachment> {
  const id = generateId('att');
  const path = `${userPath(uid)}/attachments/${id}`;
  const data = {
    noteId: input.noteId,
    name: input.name.trim().slice(0, 200) || 'attachment',
    mimeType: (input.mimeType || 'application/octet-stream').slice(0, 120),
    size: Math.min(5000000, Math.max(0, input.size)),
    description: (input.description || '').slice(0, 500),
    dataUrl: input.dataUrl ? input.dataUrl.slice(0, 450000) : null,
    extractedText: input.extractedText ? input.extractedText.slice(0, 100000) : null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'attachments', id), data);
    return {
      id,
      noteId: data.noteId,
      name: data.name,
      mimeType: data.mimeType,
      size: data.size,
      description: data.description,
      dataUrl: data.dataUrl,
      extractedText: data.extractedText,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAttachment(
  uid: string,
  attachmentId: string,
  patch: { description?: string; extractedText?: string | null },
) {
  const path = `${userPath(uid)}/attachments/${attachmentId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.description !== undefined) clean.description = patch.description.slice(0, 500);
    if (patch.extractedText !== undefined) clean.extractedText = patch.extractedText ? patch.extractedText.slice(0, 100000) : null;
    await updateDoc(doc(db, 'users', uid, 'attachments', attachmentId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAttachment(uid: string, attachmentId: string) {
  const path = `${userPath(uid)}/attachments/${attachmentId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'attachments', attachmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Explicit user-triggered Starter Kit (<= 10 docs total)
export async function loadStarterKit(uid: string) {
  const path = userPath(uid);
  try {
    const batch = writeBatch(db);
    const nbResearchId = generateId('nb');
    const nbPersonalId = generateId('nb');
    const folderId = generateId('fld');
    const subfolderId = generateId('fld');
    const tagIdeasId = generateId('tag');
    const tagFocusId = generateId('tag');
    const noteWelcomeId = generateId('note');
    const noteReadingId = generateId('note');
    const notePlanId = generateId('note');
    const taskId = generateId('tsk');

    batch.set(doc(db, 'users', uid, 'notebooks', nbResearchId), {
      title: 'Research & Projects',
      description: 'Structured notes, specs, and connected reading.',
      coverImage: EDITORIAL_IMAGES.coverStone,
      accentColor: '#235347',
      icon: 'flask',
      isFavorite: true,
      isArchived: false,
      sortOrder: 10,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'notebooks', nbPersonalId), {
      title: 'Personal Journal',
      description: 'Daily reflections, ideas, and reading highlights.',
      coverImage: EDITORIAL_IMAGES.coverLinen,
      accentColor: '#6B4D7A',
      icon: 'feather',
      isFavorite: true,
      isArchived: false,
      sortOrder: 20,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'folders', folderId), {
      name: 'Reading Notes',
      notebookId: nbResearchId,
      parentFolderId: null,
      sortOrder: 10,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'folders', subfolderId), {
      name: 'Design Systems',
      notebookId: nbResearchId,
      parentFolderId: folderId,
      sortOrder: 10,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'tags', tagIdeasId), {
      name: 'ideas',
      color: '#235347',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'tags', tagFocusId), {
      name: 'focus',
      color: '#3B5B82',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const welcomeHtml =
      '<h1>Welcome to Folio</h1><p>This is your calm digital notebook for long-form writing, connected thinking, and lightweight task tracking. Everything saves automatically to your private cloud workspace.</p><h2>Quick things to try</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Type <strong>/</strong> anywhere on a blank line to insert headings, checklists, tables, or AI commands.</p></div></li><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Select any sentence to open the inline formatting and AI assistant bar.</p></div></li><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Press <strong>Cmd/Ctrl + K</strong> to search notes, tags, folders, and attachment text instantly.</p></div></li></ul><blockquote><p>Good note systems stay out of the way while you think, and surface the right idea the moment you need it.</p></blockquote><h2>Connected Notes</h2><p>Link related thoughts directly using <a class="folio-wiki-link" data-note-id="' +
      noteReadingId +
      '">[[Designing Calm Tools]]</a> so backlinks appear automatically in the right inspector.</p>';
    const welcomeMetrics = computeNoteMetrics('Welcome to Folio', welcomeHtml);

    batch.set(doc(db, 'users', uid, 'notes', noteWelcomeId), {
      title: 'Welcome to Folio',
      contentHtml: welcomeHtml,
      contentText: welcomeMetrics.contentText,
      excerpt: welcomeMetrics.excerpt,
      notebookId: nbResearchId,
      folderId: null,
      tagIds: [tagFocusId],
      linkedNoteIds: [noteReadingId],
      isPinned: true,
      isFavorite: true,
      isTrashed: false,
      trashedAt: null,
      sortOrder: 1,
      wordCount: welcomeMetrics.wordCount,
      charCount: welcomeMetrics.charCount,
      readingTimeMin: welcomeMetrics.readingTimeMin,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const readingHtml =
      '<h2>Core Thesis</h2><p>Tools for thought succeed when they reduce friction between noticing an idea and revisiting it later. Calm hierarchy, legible typography, and fast keyboard navigation matter more than visual ornamentation.</p><h2>Key Takeaways</h2><ul><li><p>Favor generous margins and readable line length (65–72 characters).</p></li><li><p>Connect notes bidirectionally so research compounds over time.</p></li><li><p>Keep AI assistance contextual — ready on request, never intrusive.</p></li></ul>';
    const readingMetrics = computeNoteMetrics('Designing Calm Tools', readingHtml);

    batch.set(doc(db, 'users', uid, 'notes', noteReadingId), {
      title: 'Designing Calm Tools',
      contentHtml: readingHtml,
      contentText: readingMetrics.contentText,
      excerpt: readingMetrics.excerpt,
      notebookId: nbResearchId,
      folderId,
      tagIds: [tagIdeasId],
      linkedNoteIds: [],
      isPinned: false,
      isFavorite: false,
      isTrashed: false,
      trashedAt: null,
      sortOrder: 2,
      wordCount: readingMetrics.wordCount,
      charCount: readingMetrics.charCount,
      readingTimeMin: readingMetrics.readingTimeMin,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const planHtml =
      '<h2>Priorities</h2><ol><li><p>Outline the upcoming quarterly research memo.</p></li><li><p>Review book notes inside Reading Notes folder.</p></li></ol><h2>Notes</h2><p>Use the <strong>Ask Notes</strong> tab in the right panel to ask questions across your whole notebook with source citations.</p>';
    const planMetrics = computeNoteMetrics('Weekly Focus', planHtml);

    batch.set(doc(db, 'users', uid, 'notes', notePlanId), {
      title: 'Weekly Focus',
      contentHtml: planHtml,
      contentText: planMetrics.contentText,
      excerpt: planMetrics.excerpt,
      notebookId: nbPersonalId,
      folderId: null,
      tagIds: [tagFocusId, tagIdeasId],
      linkedNoteIds: [noteWelcomeId],
      isPinned: false,
      isFavorite: true,
      isTrashed: false,
      trashedAt: null,
      sortOrder: 3,
      wordCount: planMetrics.wordCount,
      charCount: planMetrics.charCount,
      readingTimeMin: planMetrics.readingTimeMin,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'tasks', taskId), {
      title: 'Explore the right-panel AI actions and Ask Notes tab',
      noteId: noteWelcomeId,
      dueDate: getTodayIsoDate(),
      reminderAt: null,
      priority: 'medium',
      isCompleted: false,
      completedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'users', uid), {
      starterKitLoaded: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
