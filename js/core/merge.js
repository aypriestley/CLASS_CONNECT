// Three-way merge for shared class snapshots after a GitHub SHA conflict.
// Remote values win for concurrent scalar edits; keyed records from both sides are retained.
const clone = (value) => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const objectLike = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export function mergeThreeWay(base, local, remote) {
  return mergeValue(base, local, remote, '');
}

function mergeValue(base, local, remote, path) {
  if (same(local, base)) return clone(remote);
  if (same(remote, base)) return clone(local);
  if (same(local, remote)) return clone(local);

  if (Array.isArray(base) || Array.isArray(local) || Array.isArray(remote)) {
    const arrays = [base, local, remote].filter(Array.isArray);
    if (arrays.every((array) => array.every((item) => objectLike(item) && item.id != null))) {
      return mergeKeyedArrays(Array.isArray(base) ? base : [], Array.isArray(local) ? local : [], Array.isArray(remote) ? remote : [], path);
    }
    return clone(remote ?? local);
  }

  if (objectLike(base) || objectLike(local) || objectLike(remote)) {
    if (local === undefined || remote === undefined) return clone(remote ?? local);
    const b = objectLike(base) ? base : {};
    const l = objectLike(local) ? local : {};
    const r = objectLike(remote) ? remote : {};
    const out = {};
    for (const key of new Set([...Object.keys(b), ...Object.keys(l), ...Object.keys(r)])) {
      const value = mergeValue(b[key], l[key], r[key], path ? `${path}.${key}` : key);
      if (value !== undefined) out[key] = value;
    }
    return out;
  }

  // Both sides changed a scalar differently. Keep the latest server value.
  return clone(remote);
}

function mergeKeyedArrays(base, local, remote, path) {
  const byId = (items) => new Map(items.map((item) => [String(item.id), item]));
  const b = byId(base), l = byId(local), r = byId(remote);
  const order = [...new Set([...remote.map((x) => String(x.id)), ...local.map((x) => String(x.id)), ...base.map((x) => String(x.id))])];
  const merged = [];
  for (const id of order) {
    const value = mergeValue(b.get(id), l.get(id), r.get(id), `${path}[${id}]`);
    if (value !== undefined) merged.push(value);
  }
  const isMessageList = /(^|\.)(chat|leaderChat|messages)$/.test(path) || /\.dms\.[^.]+$/.test(path);
  if (isMessageList) merged.sort((a, b) => Number(a.ts || 0) - Number(b.ts || 0));
  return merged;
}
