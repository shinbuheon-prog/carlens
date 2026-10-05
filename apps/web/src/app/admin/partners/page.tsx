// /admin/partners (00 D-104): dealer channels and ad slots — who is listed, contract or run period, and where each
// slot shows (hub_footer · brand_footer · partners, D-98). ADMIN acts; editors read. Expired rows show as 기간 만료
// and are out of the public views by date whether or not they are listed. Rows come from the seed CSVs.
import { currentEditor, userClient } from '@/lib/db/user';
import { serviceClient } from '@/lib/db/server';
import { PartnerToggle, SlotEditor } from './partner-controls';

type Dealer = { id: string; dealer_name: string; channel_url: string; contract_start: string; contract_end: string; listed_at: string | null; brands: { slug: string; name: string; name_ko: string | null } | null };
type Slot = { id: string; slot_key: string; page_scope: string; partner_name: string; target_url: string; starts_on: string | null; ends_on: string | null; listed_at: string | null; brands: { slug: string } | null };

export default async function PartnersAdmin() {
  const editor = await currentEditor(await userClient());
  if (!editor) return <main><p className="text-sm">편집자 로그인이 필요합니다.</p></main>;
  const svc = serviceClient();
  const today = new Date().toISOString().slice(0, 10);
  const [{ data: dealers }, { data: slots }, { data: brands }] = await Promise.all([
    svc.from('dealer_channels').select('id,dealer_name,channel_url,contract_start,contract_end,listed_at,brands(slug,name,name_ko)').order('contract_start'),
    svc.from('ad_slots').select('id,slot_key,page_scope,partner_name,target_url,starts_on,ends_on,listed_at,brands(slug)').order('slot_key'),
    svc.from('brands').select('slug,name_ko,name').order('slug'),
  ]);
  const admin = editor.role === 'ADMIN';
  const status = (listed: string | null, start: string | null, end: string | null) =>
    end && end < today ? '기간 만료' : start && start > today ? '시작 전' : listed ? '공개 중' : '비공개';
  const brandList = ((brands ?? []) as { slug: string; name_ko: string | null; name: string }[]).map((b) => ({ slug: b.slug, name: b.name_ko ?? b.name }));
  return (
    <main className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold">Partners</h1>
        <p className="mt-1 max-w-3xl text-sm text-neutral-600">공식 딜러 채널과 배너 광고입니다. 행은 시드 CSV(supabase/seed/dealer_channels.csv · ad_slots.csv)로 들어오고, 공개는 ADMIN이 켭니다. 계약·노출 기간이 지나면 공개 화면에서 자동으로 빠집니다. 광고는 리뷰 합의·근거·비교·리포트에 나오지 않습니다(D-98).</p>
        {!admin ? <p className="mt-2 text-sm text-amber-800">편집자는 보기만 할 수 있습니다. 공개·배정은 ADMIN만 합니다.</p> : null}
      </div>
      <section aria-labelledby="dealers-h" className="flex flex-col gap-2">
        <h2 id="dealers-h" className="font-semibold">딜러 채널 ({(dealers ?? []).length})</h2>
        <div className="overflow-x-auto rounded border bg-white">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-neutral-100 text-left text-xs text-neutral-600"><tr><th className="p-2">브랜드</th><th className="p-2">딜러</th><th className="p-2">계약 기간</th><th className="p-2">상태</th><th className="p-2">공개</th></tr></thead>
            <tbody>
              {((dealers ?? []) as unknown as Dealer[]).map((d) => {
                const st = status(d.listed_at, d.contract_start, d.contract_end);
                return (
                  <tr key={d.id} className="border-t" data-admin-dealer={d.id} data-status={st}>
                    <td className="p-2">{d.brands?.name_ko ?? d.brands?.name}</td>
                    <td className="p-2">{d.dealer_name}<div className="truncate text-xs text-neutral-500"><a className="underline" href={d.channel_url} target="_blank" rel="noopener noreferrer">{d.channel_url}</a></div></td>
                    <td className="p-2 tabular-nums">{d.contract_start} ~ {d.contract_end}</td>
                    <td className="p-2">{st}</td>
                    <td className="p-2">{admin ? <PartnerToggle id={d.id} listed={!!d.listed_at} /> : (d.listed_at ? '공개' : '비공개')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!(dealers ?? []).length ? <p className="p-4 text-sm text-neutral-500">등록된 딜러 채널이 없습니다. dealer_channels.csv에 넣고 시드를 실행하세요.</p> : null}
        </div>
      </section>
      <section aria-labelledby="slots-h" className="flex flex-col gap-2">
        <h2 id="slots-h" className="font-semibold">배너 슬롯 ({(slots ?? []).length})</h2>
        <div className="overflow-x-auto rounded border bg-white">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-neutral-100 text-left text-xs text-neutral-600"><tr><th className="p-2">슬롯</th><th className="p-2">광고주</th><th className="p-2">기간</th><th className="p-2">상태</th><th className="p-2">위치 · 브랜드 · 공개</th></tr></thead>
            <tbody>
              {((slots ?? []) as unknown as Slot[]).map((a) => {
                const st = status(a.listed_at, a.starts_on, a.ends_on);
                return (
                  <tr key={a.id} className="border-t align-top" data-admin-slot={a.slot_key} data-status={st}>
                    <td className="p-2 font-mono text-xs">{a.slot_key}</td>
                    <td className="p-2">{a.partner_name}</td>
                    <td className="p-2 tabular-nums text-xs">{a.starts_on ?? '—'} ~ {a.ends_on ?? '—'}</td>
                    <td className="p-2">{st}</td>
                    <td className="p-2">{admin ? <SlotEditor id={a.id} scope={a.page_scope} brand={a.brands?.slug ?? ''} listed={!!a.listed_at} brands={brandList} /> : `${a.page_scope} · ${a.brands?.slug ?? '전체'} · ${a.listed_at ? '공개' : '비공개'}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!(slots ?? []).length ? <p className="p-4 text-sm text-neutral-500">등록된 배너 슬롯이 없습니다. ad_slots.csv에 넣고 시드를 실행하세요.</p> : null}
        </div>
      </section>
    </main>
  );
}
