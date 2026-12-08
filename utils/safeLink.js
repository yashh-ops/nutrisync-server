// A link is a path on this site ("/foods") or a full https address. Never javascript:, data:, http: or "//host".
export function isSafeLink(value) {
  if (typeof value !== 'string') return false;
  if (/^\/(?!\/)[A-Za-z0-9\-._~!$&'()*+,;=:@%/?#]*$/.test(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname) && !/\s/.test(value);
  } catch {
    return false;
  }
}
