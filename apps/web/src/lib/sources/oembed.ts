// S14: title and channel of a YouTube video from YouTube's public oEmbed endpoint (no key, no download, no thumbnail
// stored — D-55). A failure is not an error: the editor types the title and channel by hand.
export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
export type OEmbed = { title: string; channel: string };
const ENDPOINT = 'https://www.youtube.com/oembed';

export async function youtubeOEmbed(watchUrl: string, fetcher: Fetcher = fetch): Promise<OEmbed | null> {
  try {
    const res = await fetcher(`${ENDPOINT}?url=${encodeURIComponent(watchUrl)}&format=json`, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const j = (await res.json()) as { title?: unknown; author_name?: unknown };
    if (typeof j.title !== 'string' || typeof j.author_name !== 'string') return null;
    return { title: j.title.slice(0, 300), channel: j.author_name.slice(0, 200) };
  } catch {
    return null;
  }
}
