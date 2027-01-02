import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type { StoredPhoto } from './orphans.ts';

export const PHOTO_BUCKET = 'pin-photos';
const PAGE = 1000;

/** Every file in one folder of the photo bucket. */
export async function listFolder(admin: SupabaseClient, folder: string): Promise<StoredPhoto[]> {
  const files: StoredPhoto[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await admin.storage.from(PHOTO_BUCKET).list(folder, { limit: PAGE, offset });
    if (error) throw error;
    for (const f of data ?? []) {
      // Folders come back with no id; photos are files inside user folders.
      if (!f.id) continue;
      files.push({ path: `${folder}/${f.name}`, createdAt: Date.parse(f.created_at ?? '') || 0 });
    }
    if (!data || data.length < PAGE) return files;
  }
}

/** The top-level folders (one per user). */
export async function listUserFolders(admin: SupabaseClient): Promise<string[]> {
  const folders: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await admin.storage.from(PHOTO_BUCKET).list('', { limit: PAGE, offset });
    if (error) throw error;
    for (const f of data ?? []) if (!f.id) folders.push(f.name);
    if (!data || data.length < PAGE) return folders;
  }
}

/** Deletes files in batches; returns how many went. */
export async function removeFiles(admin: SupabaseClient, paths: string[]): Promise<number> {
  let removed = 0;
  for (let i = 0; i < paths.length; i += 100) {
    const batch = paths.slice(i, i + 100);
    const { error } = await admin.storage.from(PHOTO_BUCKET).remove(batch);
    if (error) throw error;
    removed += batch.length;
  }
  return removed;
}
