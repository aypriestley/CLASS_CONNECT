// POST { key, type, size, name, visibility, threadUser?, groupId?, contentBase64 }
import { MAX_BYTES, allowedType, assertUploadAllowed, env, getProfile, guard, objectPath, provider, readJson, safeFileName, saveFileMetadata, send, verifyUser, githubUpload } from './_lib.js';

export const config = { api: { bodyParser: { sizeLimit: '4mb' } } };
export default async function handler(req, res) {
  if (!guard(req, res, { max: 12 })) return;
  if (provider() !== 'github') return send(res, 503, { error: 'GitHub storage is not enabled. Set STORAGE_PROVIDER=github.' });
  const user = await verifyUser(req);
  if (!user) return send(res, 401, { error: 'Sign in with a valid Supabase session first.' });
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
    const profile = await assertUploadAllowed(user, { visibility, threadUser: input.threadUser || null, groupId: input.groupId || null });
    const name = safeFileName(input.name, object.kind === 'pdf' ? 'document.pdf' : 'voice-note');
    const extension = object.kind === 'pdf' ? 'pdf' : (String(input.type).toLowerCase().includes('ogg') ? 'ogg' : String(input.type).toLowerCase().includes('mp4') ? 'm4a' : 'webm');
    const path = `uploads/${profile.community_id}/${user.id}/${object.kind}/${object.id}.${extension}`;
    await githubUpload({ path, contentBase64: input.contentBase64, message: `CLASS CONNECT ${object.kind} upload`, contentType: input.type });
    try {
      await saveFileMetadata({
        key: input.key, community_id: profile.community_id, owner_id: user.id,
        visibility, thread_user: input.threadUser || null, group_id: input.groupId || null,
        file_kind: object.kind, file_name: name, content_type: String(input.type).split(';')[0],
        byte_size: input.size, repo_path: path,
      });
    } catch (dbError) {
      // The GitHub object is an orphan if metadata insertion fails. Do not expose its path or imply success.
      throw new Error(`The file reached GitHub but its access record could not be saved. Contact an administrator before retrying. (${dbError.message})`);
    }
    return send(res, 201, { key: input.key, name, size: input.size });
  } catch (error) {
    return send(res, 400, { error: error.message || 'The file could not be saved.' });
  }
}
