import fs from 'node:fs';
import {
  hasHistoricalMarketTimeline,
  registerHistoricalMarketTimeline,
} from './market-timeline-core.js';
import type { YearlyMarketData } from './types.js';

if (!hasHistoricalMarketTimeline()) {
  const dataUrl = new URL('../../../public/data/investor-life/market-timeline.json', import.meta.url);
  const parsed = JSON.parse(fs.readFileSync(dataUrl, 'utf-8')) as Record<string, YearlyMarketData>;
  registerHistoricalMarketTimeline(parsed);
}

export {
  FUTURE_MAX_YEAR,
  getAllHistoricalYears,
  getHistoricalMarketYear,
  getRegionalHomePriceMan,
  hasHistoricalMarketTimeline,
  HISTORICAL_END_YEAR,
  HISTORICAL_START_YEAR,
  registerHistoricalMarketTimeline,
  resolveMarketYear,
} from './market-timeline-core.js';
