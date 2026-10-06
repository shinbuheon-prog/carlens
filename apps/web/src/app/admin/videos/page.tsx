// /admin/videos (00 F10 · roadmap V2): YouTube links per generation from supabase/seed/vehicle_videos.csv. An ADMIN
// opens each video and lists it; the hub shows listed videos of listed generations only (v_vehicle_videos). Editors read.
import { currentEditor, userClient } from '@/lib/db/user';
import { serviceClient } from '@/lib/db/server';
import { VideoToggle } from './video-toggle';

type Video = { id: string; video_url: string; title: string; channel_name: string; source_country: 'KR' | 'INT'; checked_at: string | null; listed_at: string | null; generations: { slug: string; listed_at: string | null } | null };

export default async function VideosAdmin() {
  const editor = await currentEditor(await userClient());
  if (!editor) return <main><p className="text-sm">편집자 로그인이 필요합니다.</p></main>;
  const { data } = await serviceClient().from('vehicle_videos').select('id,video_url,title,channel_name,source_country,checked_at,listed_at,generations(slug,listed_at)').order('created_at', { ascending: false });
  const rows = (data ?? []) as unknown as Video[];
  const admin = editor.role === 'ADMIN';
  return (
    <main className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold">Videos</h1>
        <p className="mt-1 max-w-3xl text-sm text-neutral-600">차종 허브에 붙는 YouTube 영상·채널 링크입니다. 행은 시드 CSV(supabase/seed/vehicle_videos.csv)로 들어오고, ADMIN이 영상을 직접 열어 본 뒤 공개합니다(확인한 사람과 시각이 함께 기록됨). 차종이 공개된 경우에만 허브에 보입니다.</p>
        {!admin ? <p className="mt-2 text-sm text-amber-800">편집자는 보기만 할 수 있습니다. 공개는 ADMIN만 합니다.</p> : null}
      </div>
      <div className="overflow-x-auto rounded border bg-white">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-neutral-100 text-left text-xs text-neutral-600"><tr><th className="p-2">차종</th><th className="p-2">영상</th><th className="p-2">채널 · 국가</th><th className="p-2">상태</th><th className="p-2">공개</th></tr></thead>
          <tbody>
            {rows.map((v) => {
              const st = v.listed_at ? (v.generations?.listed_at ? '공개 중' : '공개(차종 비공개라 숨김)') : v.checked_at ? '확인함 · 비공개' : '확인 전';
              return (
                <tr key={v.id} className="border-t" data-admin-video={v.id} data-status={st}>
                  <td className="p-2 font-mono text-xs">{v.generations?.slug}</td>
                  <td className="p-2">{v.title}<div className="truncate text-xs text-neutral-500"><a className="underline" href={v.video_url} target="_blank" rel="noopener noreferrer">{v.video_url}</a></div></td>
                  <td className="p-2">{v.channel_name} · {v.source_country === 'KR' ? '국내' : '해외'}</td>
                  <td className="p-2">{st}</td>
                  <td className="p-2">{admin ? <VideoToggle id={v.id} listed={!!v.listed_at} /> : (v.listed_at ? '공개' : '비공개')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length ? <p className="p-4 text-sm text-neutral-500">등록된 영상이 없습니다. vehicle_videos.csv에 넣고 시드를 실행하세요.</p> : null}
      </div>
    </main>
  );
}
