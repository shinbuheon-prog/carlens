'use client';
// Copies the media-kit lines as plain text (the owner pastes them into a proposal; nothing is sent from here).
import { useState } from 'react';

export function CopyLines({ text }: { text: string }) {
  const [done, setDone] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" className="min-h-9 rounded border px-3 text-sm" data-copy-media-kit
        onClick={() => navigator.clipboard.writeText(text).then(() => setDone('복사했습니다'), () => setDone('복사하지 못했습니다. 글을 직접 선택하세요.'))}>텍스트 복사</button>
      {done ? <span role="status" className="text-xs text-neutral-600">{done}</span> : null}
    </span>
  );
}
