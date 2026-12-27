// Turns what an admin pastes (a YouTube link or a bare video ID) into the 11-character video ID, or null.
// Only the ID is ever stored, and the player address is built from that ID alone (youtube-nocookie.com/embed/<id>), so
// arbitrary iframe HTML or other addresses can never reach a page.
const ID = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com', 'youtu.be', 'www.youtu.be']);

export function parseYoutubeId(input) {
  if (typeof input !== 'string') return null;
  const value = input.trim();
  if (!value) return null;
  if (ID.test(value)) return value;
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase();
  if (!HOSTS.has(host)) return null;
  const parts = url.pathname.split('/').filter(Boolean);
  let candidate = null;
  if (host.endsWith('youtu.be')) candidate = parts[0];
  else if (parts[0] === 'watch') candidate = url.searchParams.get('v');
  else if (['embed', 'shorts', 'live', 'v'].includes(parts[0])) candidate = parts[1];
  return candidate && ID.test(candidate) ? candidate : null;
}

export const VIDEO_ID_PATTERN = ID;
