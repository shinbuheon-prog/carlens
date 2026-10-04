import { describe, expect, it } from 'vitest';
import { specSummary } from './spec-summary';

// SYNTHETIC trims
describe('specSummary (Garage side by side)', () => {
  it('shows ranges as stated, keeps one value when all trims agree, and leaves out what no trim states', () => {
    const s = specSummary([
      { fuel: 'gasoline', drivetrain: 'RWD', specs: { length_mm: 5060, power_ps: 190, fuel_economy_kmpl: 12.1 } },
      { fuel: 'phev', drivetrain: 'AWD', specs: { length_mm: 5060, power_ps: 299, ev_range_km: 66 } },
      { fuel: 'gasoline', drivetrain: 'AWD', specs: null },
    ]);
    expect(s.specs.length_mm).toBe('5,060 mm');
    expect(s.specs.power_ps).toBe('190~299 마력');
    expect(s.specs.fuel_economy_kmpl).toBe('12.1 km/L');
    expect(s.specs.ev_range_km).toBe('66 km');
    expect(s.specs.trunk_l).toBeUndefined();
    expect(s.fuels).toEqual(['가솔린', 'PHEV']);
    expect(s.drivetrains).toEqual(['AWD', 'RWD']);
  });
});
