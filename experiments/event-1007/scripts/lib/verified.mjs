// data/verified_sources.json entries (filled by the user only):
//   "https://..."            a source URL checked against the original
//   3                        a source number printed by validate-reviews
//   { "url": "https://...", "summary_tool": "LilysAI", "summary_note_url": "https://..." }
//                            the same, plus how the summary was made (D-73). Both extra fields are optional.
import { sourceList } from './reviews.mjs';

// Returns [{ url, summary_tool, summary_note_url }] or throws with a message naming the bad entry.
export function parseVerified(list, draft = []) {
  if (!Array.isArray(list)) throw new Error('sources file must be a JSON array of source URLs or numbers');
  const numbered = sourceList(draft);
  return list.map((v) => {
    if (typeof v === 'number' && Number.isInteger(v)) {
      const s = numbered.find((x) => x.no === v);
      return { ref: String(v), url: s ? s.url : null, summary_tool: null, summary_note_url: null };
    }
    if (typeof v === 'string' && v.trim()) return { ref: v.trim(), url: v.trim(), summary_tool: null, summary_note_url: null };
    if (v && typeof v === 'object' && !Array.isArray(v) && typeof v.url === 'string' && v.url.trim()) {
      if (v.summary_tool != null && !(typeof v.summary_tool === 'string' && v.summary_tool.trim() && v.summary_tool.length <= 40)) {
        throw new Error(`summary_tool must be a short name: ${JSON.stringify(v)}`);
      }
      if (v.summary_note_url != null && !(typeof v.summary_note_url === 'string' && /^https:\/\/[^\s"<>]+$/.test(v.summary_note_url))) {
        throw new Error(`summary_note_url must be an https URL: ${JSON.stringify(v)}`);
      }
      return { ref: v.url.trim(), url: v.url.trim(), summary_tool: v.summary_tool || null, summary_note_url: v.summary_note_url || null };
    }
    throw new Error(`sources file entry must be a URL string or an integer (or {url, summary_tool?, summary_note_url?}): ${JSON.stringify(v)}`);
  });
}
