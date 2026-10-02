import { userClient } from '@/lib/db/user';

const STATUSES = ['NEW', 'RIGHTS_CHECK', 'INGESTED', 'EXTRACTED', 'ARCHIVED'] as const;

export default async function AdminHome() {
  const db = await userClient();
  const counts = await Promise.all(STATUSES.map(async (s) => {
    const { count } = await db.from('sources').select('id', { count: 'exact', head: true }).eq('status', s);
    return [s, count ?? 0] as const;
  }));
  const failed = await db.from('sources').select('id', { count: 'exact', head: true }).not('fetch_error', 'is', null);
  return (
    <main>
      <h1 className="text-xl font-bold">관리자</h1>
      <section aria-labelledby="src-h" className="mt-6">
        <h2 id="src-h" className="text-sm font-semibold text-neutral-600">소스 상태</h2>
        <table className="mt-2 border-collapse text-sm">
          <tbody>
            {counts.map(([s, n]) => (
              <tr key={s} className="border-b">
                <th scope="row" className="py-1 pr-6 text-left font-mono text-xs">{s}</th>
                <td className="py-1 text-right tabular-nums"><a className="underline" href={`/admin/sources?status=${s}`}>{n}</a></td>
              </tr>
            ))}
            <tr>
              <th scope="row" className="py-1 pr-6 text-left text-xs">수집 실패(fetch_error)</th>
              <td className="py-1 text-right tabular-nums">{failed.count ?? 0}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-4 text-sm"><a className="underline" href="/admin/sources">Source Inbox로 가기</a></p>
      </section>
    </main>
  );
}
