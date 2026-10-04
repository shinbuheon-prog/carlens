// Body-type silhouette for cards without a checked photo (00 D-83, 2026-10-04): a generic side profile per body type,
// drawn here (no brand, no real model's shape, no logo). It stands in for "photo coming", never for a specific car.
const BODY: Record<string, { path: string; window: string; wheels: [number, number]; r?: number }> = {
  SEDAN: {
    path: 'M18 74V61Q20 52 34 50L70 46Q86 30 104 28H146Q162 29 176 44L206 48Q222 51 224 62V74Z',
    window: 'M76 46Q90 33 106 32H124V46ZM130 32H144Q158 33 168 46H130Z',
    wheels: [62, 182],
  },
  SUV: {
    // taller body, high beltline, short near-vertical tailgate and bigger wheels: reads as an SUV, not a wagon
    path: 'M16 74V48Q18 41 30 39L62 37L80 16Q83 13 92 13H180Q188 13 190 20L194 38Q212 40 216 50V74Z',
    window: 'M68 37L84 18H122V37ZM128 18H176Q182 18 184 24L188 37H128Z',
    wheels: [58, 176],
    r: 17,
  },
  COUPE: {
    path: 'M18 74V62Q20 54 36 52L78 46Q100 28 124 27Q150 28 172 44L208 50Q222 53 224 64V74Z',
    window: 'M86 46Q102 32 122 31V46ZM128 31Q146 32 162 45H128Z',
    wheels: [62, 184],
  },
  CONVERTIBLE: {
    path: 'M18 74V62Q20 55 36 53L96 50L108 38H112L106 50L208 51Q222 54 224 64V74Z',
    window: '',
    wheels: [62, 184],
  },
  PICKUP: {
    path: 'M14 74V54Q16 48 28 46L62 44L80 24H136Q142 24 144 30L146 46H226V74Z',
    window: 'M70 44L84 28H108V44ZM114 28H134Q138 28 139 32L140 44H114Z',
    wheels: [56, 192],
  },
  WAGON: {
    path: 'M18 74V58Q20 51 34 49L70 45Q86 29 104 27H196Q206 28 210 40L222 50Q226 56 226 64V74Z',
    window: 'M76 45Q90 32 106 31H136V45ZM142 31H194Q200 32 203 40L205 45H142Z',
    wheels: [62, 186],
  },
  HATCH: {
    path: 'M30 74V58Q32 51 46 49L78 45Q92 28 110 27H168Q180 28 188 42L206 50Q214 54 214 64V74Z',
    window: 'M84 45Q96 32 112 31H136V45ZM142 31H166Q174 32 180 45H142Z',
    wheels: [72, 178],
  },
};

// colors default to the page tokens; the share-image renderer (next/og) takes no CSS variables, so it passes literals
type Palette = { line: string; sil: string; ink: string; bg: string; muted: string };
const TOKENS: Palette = { line: 'var(--cl-line)', sil: 'var(--cl-sil, #e7e8ea)', ink: 'var(--cl-ink-2)', bg: 'var(--cl-photo-bg)', muted: 'var(--cl-muted)' };

export function BodySilhouette({ body, className = '', palette = TOKENS, width }: { body: string | null | undefined; className?: string; palette?: Palette; width?: number }) {
  const b = BODY[body ?? ''] ?? BODY.SEDAN!;
  const c = palette;
  return (
    <svg viewBox="0 0 240 96" className={className} width={width} height={width ? (width * 96) / 240 : undefined} aria-hidden="true" focusable="false" data-silhouette={body ?? 'GENERIC'}>
      <line x1="6" y1="89" x2="234" y2="89" stroke={c.line} strokeWidth="1.5" strokeLinecap="round" />
      <path d={b.path} fill={c.sil} stroke={c.ink} strokeWidth="1.6" strokeLinejoin="round" />
      {b.window ? <path d={b.window} fill={c.bg} stroke={c.ink} strokeWidth="1.2" strokeLinejoin="round" opacity="0.9" /> : null}
      {b.wheels.map((x) => (
        <g key={x}>
          <circle cx={x} cy={89 - (b.r ?? 15)} r={b.r ?? 15} fill={c.bg} stroke={c.ink} strokeWidth="1.6" />
          <circle cx={x} cy={89 - (b.r ?? 15)} r="6" fill="none" stroke={c.muted} strokeWidth="1.2" />
        </g>
      ))}
    </svg>
  );
}
