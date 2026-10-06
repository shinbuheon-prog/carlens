// Vehicle hub "영상" section (00 F10 · roadmap V2): YouTube links an ADMIN checked and listed. Plain links that open
// YouTube in a new tab (no embed, no thumbnail images — photos on browse surfaces come from D-83 sources only).
// Order: 국내 → 해외, then title; not a ranking. Nothing renders when there are no listed videos.
import type { HubVideo } from '@/lib/public/videos';

export function HubVideos({ videos }: { videos: HubVideo[] }) {
  if (!videos.length) return null;
  return (
    <section aria-labelledby="videos-h" className="flex flex-col gap-3" data-hub-videos>
      <h2 id="videos-h" className="text-lg font-semibold">영상</h2>
      <ul className="grid gap-2 sm:grid-cols-2">
        {videos.map((v) => (
          <li key={v.video_url} className="rounded-xl border border-[var(--cl-line)] bg-white p-3" data-hub-video>
            <a href={v.video_url} target="_blank" rel="noopener noreferrer" className="font-medium underline-offset-2 hover:underline">{v.title} ↗</a>
            <p className="mt-1 text-xs text-[var(--cl-ink-2)]">{v.channel_name} · {v.source_country === 'KR' ? '국내' : '해외'} · YouTube</p>
          </li>
        ))}
      </ul>
      <p className="text-xs text-[var(--cl-muted)]">YouTube로 연결됩니다. 영상 속 가격·제원은 촬영 시점 기준일 수 있으니 이 페이지의 공식 가격·제원과 함께 확인하세요.</p>
    </section>
  );
}
