import { describe, expect, it } from 'vitest';
import { getFoodTruckAdaptersForSchool } from '../src/food-trucks/adapters.js';

describe('food truck adapters', () => {
  it('fetches UC Davis dated food truck windows', async () => {
    const adapter = getFoodTruckAdaptersForSchool('uc-davis')[0];
    const result = await fetchFirstNonEmptyWindow(adapter, 'uc-davis');

    expect(result.state).toBe('adapter_ready');
    if (result.state !== 'adapter_ready') return;

    expect(result.serviceWindows.length).toBeGreaterThan(0);
    expect(result.serviceWindows[0].vendor?.name).toBeTruthy();
    expect(result.serviceWindows[0].startTime).toMatch(/^\d{2}:\d{2}$/);
    expect(result.serviceWindows[0].endTime).toMatch(/^\d{2}:\d{2}$/);
    expect(result.serviceWindows[0].location.type).toBe('food_truck');
  }, 15000);

  it('fetches MIT recurring Wednesday food truck windows', async () => {
    const adapter = getFoodTruckAdaptersForSchool('mit')[0];
    const result = await adapter.fetch('2026-07-01', 'mit');

    expect(result.state).toBe('adapter_ready');
    if (result.state !== 'adapter_ready') return;

    expect(result.serviceWindows.map((window) => window.vendor?.name)).toEqual([
      'Jamaica Mi Hungry',
      'Tandoor and Curry',
      'Zaaki',
    ]);
  }, 15000);

  it('fetches Boston.gov explicit campus food truck windows for Northeastern', async () => {
    const adapter = getFoodTruckAdaptersForSchool('northeastern')[0];
    const result = await adapter.fetch('2026-06-30', 'northeastern');

    expect(result.state).toBe('adapter_ready');
    if (result.state !== 'adapter_ready') return;

    expect(result.serviceWindows).toHaveLength(1);
    expect(result.serviceWindows[0].vendor?.name).toBe('Matilda');
    expect(result.serviceWindows[0].location.name).toContain('Northeastern University');
  }, 15000);
});

async function fetchFirstNonEmptyWindow(
  adapter: ReturnType<typeof getFoodTruckAdaptersForSchool>[number],
  schoolId: string
) {
  const today = new Date();
  let lastResult = await adapter.fetch(today.toISOString().slice(0, 10), schoolId);

  for (let offset = 0; offset <= 7; offset += 1) {
    const date = new Date(today);
    date.setUTCDate(today.getUTCDate() + offset);
    const result = await adapter.fetch(date.toISOString().slice(0, 10), schoolId);
    lastResult = result;
    if (result.state === 'adapter_ready' && result.serviceWindows.length > 0) {
      return result;
    }
  }

  return lastResult;
}
