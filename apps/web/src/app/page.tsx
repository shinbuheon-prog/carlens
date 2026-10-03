// / -> /discover: the browse entrance is the home page (Phase 2).
import { redirect } from 'next/navigation';

export default function Home() {
  redirect('/discover');
}
