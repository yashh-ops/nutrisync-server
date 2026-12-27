import { describe, expect, it } from 'vitest';
import { parseYoutubeId } from '../utils/youtube.js';

describe('parseYoutubeId', () => {
  const id = 'dQw4w9WgXcQ';
  it('accepts a bare ID and the common link shapes', () => {
    for (const input of [id, `https://www.youtube.com/watch?v=${id}`, `https://youtu.be/${id}?t=10`, `https://www.youtube.com/embed/${id}`, `https://youtube.com/shorts/${id}`, `youtube.com/watch?v=${id}&list=x`, `https://www.youtube-nocookie.com/embed/${id}`, `https://m.youtube.com/watch?v=${id}`]) {
      expect(parseYoutubeId(input)).toBe(id);
    }
  });
  it('rejects other hosts, markup and malformed values', () => {
    for (const input of ['', '   ', 'https://evil.example.com/watch?v=dQw4w9WgXcQ', '<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>', 'javascript:alert(1)', 'https://www.youtube.com/watch?v=short', 'https://www.youtube.com/', 42, null]) {
      expect(parseYoutubeId(input)).toBeNull();
    }
  });
});
