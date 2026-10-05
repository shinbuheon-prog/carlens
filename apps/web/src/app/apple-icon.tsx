// Home-screen icon (180×180): the same lens mark as icon.svg, drawn without text so no font is needed.
import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: 180, height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#111214' }}>
        <svg width="132" height="132" viewBox="0 0 32 32"><circle cx="14.5" cy="14.5" r="7" fill="none" stroke="#f6f6f4" strokeWidth="3" /><path d="M19.6 19.6 25 25" stroke="#f6f6f4" strokeWidth="3" strokeLinecap="round" /></svg>
      </div>
    ),
    size,
  );
}
