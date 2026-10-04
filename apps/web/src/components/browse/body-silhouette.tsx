// Body-type silhouette for cards without a checked photo (00 D-83, 2026-10-04): a generic side profile per body type,
// drawn here (no brand, no real model's shape, no logo). It stands in for "photo coming", never for a specific car.
const BODY: Record<string, { path: string; window: string; wheels: [number, number] }> = {
  SEDAN: {
    path: 'M18 74V61Q20 52 34 50L70 46Q86 30 104 28H146Q162 29 176 44L206 48Q222 51 224 62V74Z',
    window: 'M76 46Q90 33 106 32H124V46ZM130 32H144Q158 33 168 46H130Z',
    wheels: [62, 182],
  },
  SUV: {
    path: 'M16 74V53Q18 46 30 44L58 42L76 24Q80 20 90 20H176Q186 20 192 28L206 44Q224 47 226 58V74Z',
    window: 'M66 42L80 26H118V42ZM124 26H170Q178 26 182 32L190 42H124Z',
    wheels: [60, 184],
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

export function BodySilhouette({ body, className = '' }: { body: string | null | undefined; className?: string }) {
  const b = BODY[body ?? ''] ?? BODY.SEDAN!;
  return (
    <svg viewBox="0 0 240 96" className={className} aria-hidden="true" focusable="false" data-silhouette={body ?? 'GENERIC'}>
      <line x1="6" y1="89" x2="234" y2="89" stroke="var(--cl-line)" strokeWidth="1.5" strokeLinecap="round" />
      <path d={b.path} fill="var(--cl-sil, #e7e8ea)" stroke="var(--cl-ink-2)" strokeWidth="1.6" strokeLinejoin="round" />
      {b.window ? <path d={b.window} fill="var(--cl-photo-bg)" stroke="var(--cl-ink-2)" strokeWidth="1.2" strokeLinejoin="round" opacity="0.9" /> : null}
      {b.wheels.map((x) => (
        <g key={x}>
          <circle cx={x} cy="74" r="15" fill="var(--cl-photo-bg)" stroke="var(--cl-ink-2)" strokeWidth="1.6" />
          <circle cx={x} cy="74" r="6" fill="none" stroke="var(--cl-muted)" strokeWidth="1.2" />
        </g>
      ))}
    </svg>
  );
}
