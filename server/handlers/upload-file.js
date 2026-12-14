// POST { key, type, size, name, visibility, threadUser?, groupId?, contentBase64 }
import { MAX_BYTES, allowedType, assertUploadAllowed, env, getProfile, guard, objectPath, provider, readJson, safeFileName, saveFileMetadata, send, verifyUser, uploadStoredFile } from './_lib.js';

export const config = { api: { bodyParser: { sizeLimit: '4mb' } } };
export default async function handler(req, res) {
  if (!guard(req, res, { max: 12 })) return;
  if (provider() !== 'supabase') return send(res, 503, { error: 'Private file storage is not available.' });
  const user = await verifyUser(req);
  if (!user) return send(res, 401, { error: 'Sign in first.' });
  let input;
  try { input = await readJson(req, 4 * 1024 * 1024); } catch (error) { return send(res, 413, { error: error.message }); }
  const object = objectPath(input.key);
  if (!object) return send(res, 400, { error: 'Invalid file identifier.' });
  if (!allowedType(object.kind, input.type)) return send(res, 415, { error: 'Only PDF documents and supported audio files are accepted.' });
  if (!Number.isSafeInteger(input.size) || input.size < 1 || input.size > MAX_BYTES[object.kind]) return send(res, 413, { error: `Files must be no larger than ${MAX_BYTES[object.kind] / 1048576} MB.` });
  if (typeof input.contentBase64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(input.contentBase64)) return send(res, 400, { error: 'Invalid file content.' });
  const estimatedBytes = Math.floor(input.contentBase64.length * 3 / 4) - (input.contentBase64.endsWith('==') ? 2 : input.contentBase64.endsWith('=') ? 1 : 0);
  if (estimatedBytes !== input.size || estimatedBytes > MAX_BYTES[object.kind]) return send(res, 413, { error: 'The encoded file size does not match the selected file.' });
  try {
    const visibility = input.visibility || 'community';
    if (user.isAdmin && /^[a-f0-9-]{8,64}$/i.test(String(input.communityId || ''))) user.communityId = String(input.communityId);
    const profile = await assertUploadAllowed(user, { visibility, threadUser: input.threadUser || null, groupId: input.groupId || null });
    const name = safeFileName(input.name, object.kind === 'pdf' ? 'document.pdf' : 'voice-note');
    const mime = String(input.type).toLowerCase();
    const extension = object.kind === 'pdf' ? 'pdf' : mime.includes('ogg') ? 'ogg' : mime.includes('mp4') ? 'm4a' : mime.includes('mpeg') || mime.includes('mp3') ? 'mp3' : mime.includes('wav') ? 'wav' : mime.includes('aac') ? 'aac' : 'webm';
    const storedName = /\.[a-z0-9]{2,5}$/i.test(name) ? name : `${name}.${extension}`;
    const path = `uploads/${profile.community_id}/${user.id}/${object.kind}/${object.id}-${storedName}`;
    await uploadStoredFile(path, input.contentBase64, input.type);
    try {
      await saveFileMetadata({
        key: input.key, community_id: profile.community_id, owner_id: user.id,
        visibility, thread_user: input.threadUser || null, group_id: input.groupId || null,
        file_kind: object.kind, file_name: name, content_type: String(input.type).split(';')[0],
        byte_size: input.size, storage_path: path,
      });
    } catch (dbError) {
      // The Storage object is orphaned if metadata insertion fails; do not expose its path.
      throw new Error(`The file reached private Storage but its access record could not be saved. Contact an administrator before retrying. (${dbError.message})`);
    }
    return send(res, 201, { key: input.key, name, size: input.size });
  } catch (error) {
    return send(res, 400, { error: error.message || 'The file could not be saved.' });
  }
}
