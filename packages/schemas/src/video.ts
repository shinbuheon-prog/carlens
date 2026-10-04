// S14: YouTube video sources as timestamped viewing notes (05 §1: no download, no transcripts, no frames).
//   youtubeId / canonicalYouTube   watch · youtu.be · shorts · m. · embed  ->  https://www.youtube.com/watch?v=ID
//   parseTimestampNotes             "02:31 3열 무릎 공간이 넉넉하다" lines -> timed lines, untimed lines, errors (with line numbers)
//   timestampUrl / fmtTs            evidence link that opens the video at the noted second

const ID = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'www.youtube-nocookie.com', 'youtube-nocookie.com']);

export function youtubeId(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (!HOSTS.has(u.hostname.toLowerCase())) return null;
  let id: string | null = null;
  if (u.hostname.toLowerCase() === 'youtu.be') id = u.pathname.split('/')[1] ?? null;
  else if (u.pathname === '/watch') id = u.searchParams.get('v');
  else {
    const m = u.pathname.match(/^\/(shorts|embed|live|v)\/([^/?#]+)/);
    id = m?.[2] ?? null;
  }
  return id && ID.test(id) ? id : null;
}

export function canonicalYouTube(raw: string): string | null {
  const id = youtubeId(raw);
  return id ? `https://www.youtube.com/watch?v=${id}` : null;
}

export function timestampUrl(videoId: string, seconds: number): string {
  return `https://www.youtube.com/watch?v=${videoId}&t=${Math.max(0, Math.floor(seconds))}s`;
}

export function fmtTs(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(r)}` : `${p(m)}:${p(r)}`;
}

export type NoteLine = { n: number; text: string; t: number | null; ts: string | null };
export type NoteParse = { lines: NoteLine[]; errors: { line: number; message: string }[] };

// A line may start with mm:ss or h:mm:ss (optionally in brackets) followed by the note. Lines without a time are kept
// (claims from them go to a person: NEEDS_HUMAN) unless they look like a broken time, which is an error.
export function parseTimestampNotes(text: string): NoteParse {
  const lines: NoteLine[] = [];
  const errors: { line: number; message: string }[] = [];
  const src = text.replace(/\r\n?/g, '\n').split('\n');
  src.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const m = line.match(/^\[?(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?\]?\s*[-–·:]?\s*(.*)$/);
    if (m) {
      const [a, b, c] = [Number(m[1]), Number(m[2]), m[3] === undefined ? null : Number(m[3])];
      const [h, mm, ss] = c === null ? [0, a, b] : [a, b, c];
      const bad = (c === null ? m[2]!.length !== 2 : m[2]!.length !== 2 || m[3]!.length !== 2) || mm > 59 || ss > 59;
      const note = m[4]!.trim();
      if (bad) { errors.push({ line: i + 1, message: `시간 형식이 올바르지 않습니다: "${line.slice(0, 12)}" (mm:ss 또는 h:mm:ss)` }); return; }
      if (!note) { errors.push({ line: i + 1, message: '시간 뒤에 메모 내용이 없습니다' }); return; }
      const t = h * 3600 + mm * 60 + ss;
      lines.push({ n: lines.length + 1, text: note, t, ts: fmtTs(t) });
      return;
    }
    if (/^\[?\d{1,2}[:;.]\d/.test(line)) { errors.push({ line: i + 1, message: `시간 형식이 올바르지 않습니다: "${line.slice(0, 12)}" (mm:ss 또는 h:mm:ss)` }); return; }
    lines.push({ n: lines.length + 1, text: line, t: null, ts: null });
  });
  return { lines, errors };
}
