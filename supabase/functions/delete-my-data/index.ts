// "Delete my data": deletes the signed-in user's photos, then their account.
// Deleting the account deletes their pins, dog log and problem reports with it
// (those tables are linked to the account with "on delete cascade").
import { createClient } from 'npm:@supabase/supabase-js@2';
import { listFolder, removeFiles } from '../_shared/storage.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Use POST', { status: 405 });
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return new Response('Not signed in', { status: 401 });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  // Only ever the caller's own data: the user comes from their own sign-in token.
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return new Response('Not signed in', { status: 401 });
  const userId = data.user.id;

  try {
    const photos = await listFolder(admin, userId);
    await removeFiles(admin, photos.map((p) => p.path));
    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) throw deleteError;
    return Response.json({ deleted: true, photos: photos.length });
  } catch (e) {
    console.error('delete-my-data failed', e);
    return new Response('Delete failed', { status: 500 });
  }
});
