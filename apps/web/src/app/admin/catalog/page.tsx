// Catalog desk (Phase 2, 00 D-83·D-88): which generations the browse surfaces show (ADMIN lists), and which photos are
// public (an editor checks each one against its Commons / OEM page). Reads on the server; writes via /api/v1/admin/catalog.
import { userClient, currentEditor } from '@/lib/db/user';
import { serviceClient } from '@/lib/db/server';
import { BulkListing, CatalogActions, MirrorPending, PhotoCheck } from './actions';
import { BlurEditor } from './blur-editor';

type Gen = { id: string; slug: string; code: string; listed_at: string | null; vehicles: { model_name: string; model_name_ko: string | null; tier: string; brands: { name: string; name_ko: string | null } | null } | null };

export default async function CatalogPage({ searchParams }: { searchParams: Promise<{ gen?: string }> }) {
  const { gen } = await searchParams;
  const editor = await currentEditor(await userClient());
  const svc = serviceClient();
  const [{ data: gens }, { data: trims }, { data: imgs }, { data: edges }] = await Promise.all([
    svc.from('generations').select('id,slug,code,listed_at,vehicles(model_name,model_name_ko,tier,brands(name,name_ko))').order('slug'),
    svc.from('trims').select('generation_id,verified_at,trim_price_history(valid_to)').eq('market_code', 'KR').eq('active', true),
    svc.from('vehicle_images').select('id,generation_id,image_url,storage_path,source_page_url,license,author,human_checked,sort_order,blur_regions').order('sort_order'),
    svc.from('discovery_edges').select('from_generation_id,to_generation_id,edge_type,active'),
  ]);
  const list = (gens ?? []) as unknown as Gen[];
  const stat = (id: string) => {
    const t = (trims ?? []).filter((x) => x.generation_id === id) as { verified_at: string | null; trim_price_history: { valid_to: string | null }[] }[];
    const i = (imgs ?? []).filter((x) => x.generation_id === id);
    return {
      trims: t.length,
      verified: t.filter((x) => x.verified_at).length,
      priced: t.filter((x) => x.verified_at && x.trim_price_history.some((p) => !p.valid_to)).length,
      photos: i.length,
      checked: i.filter((x) => x.human_checked).length,
      edges: (edges ?? []).filter((e) => e.from_generation_id === id && e.active).length,
    };
  };
  const sel = list.find((g) => g.slug === gen) ?? null;
  const selImgs = sel ? (imgs ?? []).filter((x) => x.generation_id === sel.id) : [];
  const name = (g: Gen) => `${g.vehicles?.brands?.name_ko ?? g.vehicles?.brands?.name ?? ''} ${g.vehicles?.model_name_ko ?? g.vehicles?.model_name ?? ''}`;
  return (
    <main className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold">Catalog</h1>
        <p className="mt-1 text-sm text-neutral-600">구경 화면(/discover·허브 상단·Garage)에는 ADMIN이 공개한 세대만 나옵니다. 가격은 확인(verified)된 국내 트림만, 사진은 편집자가 출처·라이선스를 확인한 것만 공개됩니다.</p>
      </div>
      {sel ? (
        <section id="photos" aria-labelledby="ph-h" className="flex scroll-mt-4 flex-col gap-3 rounded border-2 border-emerald-700/40 bg-emerald-50/40 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="ph-h" className="font-semibold">{name(sel)} {sel.code} · 사진 확인</h2><a className="text-xs underline" href="/admin/catalog">닫기</a></div>
          <p className="text-xs text-neutral-600">출처 페이지를 열어 라이선스·작성자가 맞는지, 차종·세대가 맞는지 확인한 뒤 "확인함"을 누르세요. 확인한 사람으로 기록됩니다.</p>
          {selImgs.length ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {selImgs.map((im) => (
                <div key={im.id} className="rounded border bg-white" data-photo={im.id}>
                  {im.image_url ? <img src={im.image_url as string} alt="" className="aspect-video w-full object-cover" loading="lazy" /> : <div className="aspect-video bg-neutral-100" />}
                  <div className="flex flex-col gap-1 p-2 text-xs">
                    <span>{im.author ?? '작성자 미표기'} · {im.license}</span>
                    <a className="truncate text-blue-700 underline" href={im.source_page_url as string} target="_blank" rel="noopener noreferrer">{im.source_page_url as string}</a>
                    <PhotoCheck id={im.id as string} checked={!!im.human_checked} />
                    <BlurEditor id={im.id as string} src={(im.image_url as string | null)?.replace(/([?&])width=\d+/, '$1width=960') ?? null} regions={(im.blur_regions as { x: number; y: number; w: number; h: number }[]) ?? []} />
                  </div>
                </div>
              ))}
            </div>
          ) : <p className="text-sm text-neutral-500">사진 후보가 없습니다. supabase/seed/vehicle_images.csv로 넣습니다.</p>}
        </section>
      ) : null}
      <a href="/admin/catalog/review" className="self-start rounded bg-emerald-700 px-3 py-2 text-sm text-white" data-review-link>
        사진 검수 시트 열기 · 공개 세대 대기 {(imgs ?? []).filter((x) => !x.human_checked && list.find((g) => g.id === x.generation_id)?.listed_at).length}장
      </a>
      <MirrorPending pending={(imgs ?? []).filter((x) => x.human_checked && !x.storage_path).length} />
      {editor?.role === 'ADMIN' ? <BulkListing slugs={list.filter((g) => !g.listed_at && stat(g.id).priced > 0).map((g) => g.slug)} /> : null}
      <div className="overflow-x-auto rounded border bg-white">
        <table className="w-full min-w-[820px] text-sm" data-catalog>
          <thead className="bg-neutral-100 text-left text-xs text-neutral-600"><tr><th className="p-2">차종 · 세대</th><th className="p-2">티어</th><th className="p-2">국내 트림 (확인/전체 · 가격)</th><th className="p-2">사진 (확인/전체)</th><th className="p-2">다음 차</th><th className="p-2">공개</th></tr></thead>
          <tbody>
            {list.map((g) => {
              const s = stat(g.id);
              return (
                <tr key={g.id} className="border-t" data-gen={g.slug}>
                  <td className="p-2"><a className="underline" href={`/admin/catalog?gen=${g.slug}#photos`}>{name(g)}</a> <span className="text-neutral-500">{g.code}</span></td>
                  <td className="p-2">{g.vehicles?.tier === 'TIER_A' ? '리뷰 분석' : '구경'}</td>
                  <td className="p-2 tabular-nums">{s.verified}/{s.trims} · 가격 {s.priced}</td>
                  <td className="p-2 tabular-nums">{s.photos ? <a className={`underline ${s.checked < s.photos ? 'font-semibold text-emerald-800' : ''}`} href={`/admin/catalog?gen=${g.slug}#photos`}>{s.checked}/{s.photos}</a> : '0/0'}</td>
                  <td className="p-2 tabular-nums">{s.edges}</td>
                  <td className="p-2"><CatalogActions slug={g.slug} listed={!!g.listed_at} canList={editor?.role === 'ADMIN'} ready={s.priced > 0} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}
