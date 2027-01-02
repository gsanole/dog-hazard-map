// Nightly cleanup (AC-S10): deletes stored photos whose pin is gone, deleted
// or cleared. Catches what the app can't: SQL wipes, lost phones, failed deletes.
// Runs on a schedule (Supabase Cron) and needs the CLEANUP_SECRET header.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { findOrphanPhotos, type PinPhotoRef } from '../_shared/orphans.ts';
import { listFolder, listUserFolders, removeFiles } from '../_shared/storage.ts';

Deno.serve(async (req) => {
  const secret = Deno.env.get('CLEANUP_SECRET');
  if (!secret || req.headers.get('x-cleanup-secret') !== secret) {
    return new Response('Not allowed', { status: 401 });
  }

  // The service key can see every user's data. It exists only here, on the server.
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  try {
    let checked = 0;
    let removed = 0;
    for (const folder of await listUserFolders(admin)) {
      const photos = await listFolder(admin, folder);
      if (photos.length === 0) continue;
      checked += photos.length;
      const { data: pins, error } = await admin
        .from('pins')
        .select('photo_path, deleted, state')
        .eq('user_id', folder)
        .not('photo_path', 'is', null);
      if (error) throw error;
      removed += await removeFiles(admin, findOrphanPhotos(photos, (pins ?? []) as PinPhotoRef[], Date.now()));
    }
    return Response.json({ checked, removed });
  } catch (e) {
    console.error('cleanup-photos failed', e);
    return new Response('Cleanup failed', { status: 500 });
  }
});
