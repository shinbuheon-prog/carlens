// Photo review sheet (00 D-83): every unchecked photo of a listed generation on one screen, grouped by generation.
// The editor looks at each thumbnail with its author, license and source, unticks what is wrong, and marks the rest
// checked in one action — still a person's look per photo, recorded as that person.
import { currentEditor, userClient } from '@/lib/db/user';
import { serviceClient } from '@/lib/db/server';
import { ReviewSheet, type ReviewPhoto } from './review-sheet';
import { PHOTO_PICKS } from '@/lib/catalog/photo-picks';
import { plateDetectionMissing } from '@/lib/catalog/plates';
import { PlateSweep } from './plate-sweep';

type Img = { id: string; generation_id: string; image_url: string | null; source_page_url: string; license: string; author: string | null; alt_ko: string | null; sort_order: number; blur_regions: { x: number; y: number; w: number; h: number }[] };
type Gen = { id: string; slug: string; code: string; listed_at: string | null; vehicles: { model_name: string; model_name_ko: string | null; brands: { name: string; name_ko: string | null } | null } | null };

// Commons serves standard thumbnail widths from cache; 500 px keeps 100+ thumbnails from being rate-limited
const thumb = (u: string | null) => (u && u.includes('/wiki/Special:FilePath/') ? u.replace(/([?&])width=\d+/, '$1width=500') : u);

export default async function ReviewPage() {
  const editor = await currentEditor(await userClient());
  if (!editor) return <main><p className="text-sm">편집자 로그인이 필요합니다.</p></main>;
  const svc = serviceClient();
  const [{ data: imgs }, { data: gens }] = await Promise.all([
    svc.from('vehicle_images').select('id,generation_id,image_url,source_page_url,license,author,alt_ko,sort_order,blur_regions').eq('human_checked', false).order('sort_order'),
    svc.from('generations').select('id,slug,code,listed_at,vehicles(model_name,model_name_ko,brands(name,name_ko))').order('slug'),
  ]);
  const g = new Map(((gens ?? []) as unknown as Gen[]).map((x) => [x.id, x]));
  // D-97 fail-safe: checked photos whose plates were never handled (no boxes, no successful detection)
  const [{ data: checkedImgs }, { data: done }] = await Promise.all([
    svc.from('vehicle_images').select('id,blur_regions,storage_path').eq('human_checked', true),
    svc.from('workflow_runs').select('entity_id').eq('job_type', 'PLATE_DETECT').eq('status', 'SUCCEEDED'),
  ]);
  const doneIds = new Set(((done ?? []) as { entity_id: string }[]).map((d) => d.entity_id));
  const exposed = ((checkedImgs ?? []) as { id: string; blur_regions: unknown[] | null }[]).filter((i) => !(i.blur_regions ?? []).length && !doneIds.has(i.id)).map((i) => i.id);
  const missing = plateDetectionMissing();
  const recopy = ((checkedImgs ?? []) as { storage_path: string | null }[]).filter((i) => !i.storage_path).length;
  const photos: ReviewPhoto[] = ((imgs ?? []) as Img[])
    .filter((i) => g.get(i.generation_id)?.listed_at)
    .map((i) => {
      const x = g.get(i.generation_id)!;
      const brand = x.vehicles?.brands?.name_ko ?? x.vehicles?.brands?.name ?? '';
      const model = x.vehicles?.model_name_ko ?? x.vehicles?.model_name ?? '';
      return {
        id: i.id, thumb: thumb(i.image_url), source: i.source_page_url, license: i.license, author: i.author, alt: i.alt_ko, regions: i.blur_regions ?? [],
        group: `${brand} ${model}${x.code === '현행' ? '' : ` ${x.code}`}`.trim(), groupSlug: x.slug,
        pick: !!PHOTO_PICKS[i.source_page_url], pickNote: PHOTO_PICKS[i.source_page_url]?.note ?? null,
      };
    })
    .sort((a, b) => a.group.localeCompare(b.group, 'ko'));
  return (
    <main className="flex flex-col gap-4">
      <div>
        <a className="text-xs underline" href="/admin/catalog">← Catalog</a>
        <h1 className="mt-1 text-xl font-bold">사진 검수 시트</h1>
        <p className="mt-1 max-w-3xl text-sm text-neutral-600">
          공개 중인 세대의 확인 대기 사진 {photos.length}장입니다. 가장 빠른 방법은 위의 'AI 추천 대표 사진 모두 공개'입니다: Claude가 차종마다 카드에 쓸 사진 1장을 골라 두었고(초록 표시, 주의할 점은 'AI 점검'), 한 번 확인하면 내 이름으로 공개됩니다. 마음에 들지 않는 사진은 나중에 바꾸면 됩니다. 사진마다 차종·세대가 맞는지, 사람·워터마크가 크게 보이지 않는지 보고 아니면 체크를 해제하세요. 번호판은 확인할 때 자동으로 찾아 흐리게 처리합니다(미리 보려면 '번호판 자동 찾기', 상자가 틀리면 블러 편집에서 고치세요).
          라이선스·작성자·원본 크기는 Commons API로 미리 대조했습니다. 의심 항목은 docs/research/photos_commons_2026-10.md에 있습니다. 확인하면 내 이름으로 기록되고 우리 저장소로 복사됩니다.
        </p>
      </div>
      {missing.length && (exposed.length || photos.some((p) => !p.regions.length && !doneIds.has(p.id))) ? (
        <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800" data-plate-config-missing>
          번호판 자동 감지가 꺼져 있습니다: Vercel 환경변수 <b>{missing.join(', ')}</b>가 없습니다. 설정하기 전에는 블러 상자가 없는 사진을 확인(공개)할 수 없습니다.
        </p>
      ) : null}
      <PlateSweep ids={exposed} missing={missing} recopy={recopy} />
      <ReviewSheet photos={photos} />
    </main>
  );
}
