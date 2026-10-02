// On-demand ISR hook (00 ISR_REVALIDATE): called after a publish / unpublish so the page and the sitemap refresh now
// instead of after the hourly fallback.
import { revalidatePath } from 'next/cache';

export function revalidateContent(canonicalPath: string): void {
  revalidatePath(canonicalPath);
  revalidatePath('/sitemap.xml');
}
