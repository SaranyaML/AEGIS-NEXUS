import { useMemo } from 'react';
import { usePreferences } from '../context/PreferencesContext.jsx';

const read = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/**
 * Resolved chart colours for the active theme.
 * Recharts writes SVG attributes, which do not reliably resolve CSS variables, so we read them here.
 */
export function useChartTheme() {
  const { theme } = usePreferences();
  return useMemo(
    () => ({
      series1: read('--series-1'),
      series2: read('--series-2'),
      series3: read('--series-3'),
      grid: read('--chart-grid'),
      axis: read('--chart-axis'),
      ref: read('--chart-ref'),
      text: read('--text'),
      surface: read('--surface-solid'),
      levels: {
        low: read('--success'),
        moderate: read('--info'),
        high: read('--warning'),
        severe: read('--critical'),
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [theme]
  );
}
