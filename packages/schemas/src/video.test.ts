import { describe, expect, it } from 'vitest';
import { canonicalYouTube, fmtTs, parseTimestampNotes, timestampUrl, youtubeId } from './video';

const ID = 'SYNTHETIC01'; // 11 chars, SYNTHETIC

describe('YouTube URL normalisation (S14)', () => {
  it('watch, youtu.be and shorts give the same canonical URL; tracking parameters are dropped', () => {
    const want = `https://www.youtube.com/watch?v=${ID}`;
    expect(canonicalYouTube(`https://www.youtube.com/watch?v=${ID}&t=42s&si=abc&utm_source=x`)).toBe(want);
    expect(canonicalYouTube(`https://youtu.be/${ID}?si=xyz`)).toBe(want);
    expect(canonicalYouTube(`https://www.youtube.com/shorts/${ID}`)).toBe(want);
    expect(canonicalYouTube(`https://m.youtube.com/watch?feature=share&v=${ID}`)).toBe(want);
    expect(canonicalYouTube(`https://www.youtube-nocookie.com/embed/${ID}`)).toBe(want);
  });
  it('rejects non-YouTube hosts and malformed ids', () => {
    expect(youtubeId(`https://vimeo.com/${ID}`)).toBeNull();
    expect(youtubeId('https://www.youtube.com/watch?v=short')).toBeNull();
    expect(youtubeId('not a url')).toBeNull();
  });
  it('builds a timestamp link and formats times', () => {
    expect(timestampUrl(ID, 151)).toBe(`https://www.youtube.com/watch?v=${ID}&t=151s`);
    expect(fmtTs(151)).toBe('02:31');
    expect(fmtTs(3725)).toBe('1:02:05');
  });
});

describe('parseTimestampNotes', () => {
  it('reads mm:ss and h:mm:ss lines, brackets and separators', () => {
    const r = parseTimestampNotes('02:31 3열 무릎 공간이 넉넉하다\n[1:02:05] - 고속 풍절음이 작다\n\n00:05·실내 마감 좋음');
    expect(r.errors).toEqual([]);
    expect(r.lines.map((l) => [l.n, l.ts, l.t, l.text])).toEqual([
      [1, '02:31', 151, '3열 무릎 공간이 넉넉하다'],
      [2, '1:02:05', 3725, '고속 풍절음이 작다'],
      [3, '00:05', 5, '실내 마감 좋음'],
    ]);
  });
  it('reports broken times with their line number', () => {
    const r = parseTimestampNotes('02:31 좋음\n2:7 형식 오류\n05:75 초가 60 넘음\n03:10');
    expect(r.errors.map((e) => e.line)).toEqual([2, 3, 4]);
    expect(r.lines).toHaveLength(1);
  });
  it('keeps lines without a time (claims from them go to a person)', () => {
    const r = parseTimestampNotes('전반적으로 승차감이 부드럽다\n02:31 3열 넉넉');
    expect(r.errors).toEqual([]);
    expect(r.lines.map((l) => l.t)).toEqual([null, 151]);
  });
});
