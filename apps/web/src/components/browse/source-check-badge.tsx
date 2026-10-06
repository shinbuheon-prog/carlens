// 00 D-112 SOURCE_LINK_LIVENESS: shown next to a price / specs / photo whose source page failed the weekly check
// (scripts/ops/link-liveness.ts, outcome FAILED). The page makes no request itself; `failed` comes from
// v_source_link_status. UNVERIFIED (site refused an automated check) gets no badge.
export function SourceCheckBadge({ urls, failed }: { urls: (string | null | undefined)[]; failed: readonly string[] }) {
  if (!urls.some((u) => u && failed.includes(u))) return null;
  return (
    <span className="ml-1 inline-flex items-center rounded-full border border-[var(--cl-line)] px-2 py-0.5 text-[11px] font-normal text-[var(--cl-ink-2)]" title="최근 점검에서 출처 페이지가 열리지 않아 다시 확인하고 있습니다" data-source-checking>
      출처 확인 중
    </span>
  );
}
