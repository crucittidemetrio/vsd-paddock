import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import TrainingCharts from './TrainingCharts';

const sessions = [
  { id: 'a', session_date: '2026-12-09', best_ms: 105514, median5_ms: 106405, stdev10_ms: 817, valid_pct: '62.50', laps_ms: [107088, 106405, 107221, 105514, 105533] },
  { id: 'b', session_date: '2026-12-11', best_ms: 105200, median5_ms: 105600, stdev10_ms: 400, valid_pct: 90, laps_ms: [105900, 105200, 105600] },
];
describe('TrainingCharts render', () => {
  it('renders with reference', () => {
    const html = renderToString(<TrainingCharts sessions={sessions} reference={{ ref_best_ms: 103493, own_best_ms: 105334, ref_driver_name: 'Andrea A.' }} targetPct={0.9} />);
    expect(html).toContain('Andrea A.');
    expect(html).toContain('1:45.200');
    expect(html).toContain('Gap dal record');
  });
  it('renders without reference and single session', () => {
    const html = renderToString(<TrainingCharts sessions={[sessions[0]]} reference={null} targetPct={null} />);
    expect(html).toContain('Nessun record squadra');
    expect(html).not.toContain('Gap dal record squadra (%)');
  });
});
