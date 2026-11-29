import type { SourceType } from '@second-order/shared';

export interface RawCollectedItem {
  id: string;
  urlHash: string;
  sourceType: SourceType;
  sourceName: string;
  url: string;
  title: string;
  snippet: string;
  publishedAt: string;
}

export interface CollectorInputItem {
  sourceType: SourceType;
  sourceName: string;
  url: string;
  title: string;
  snippet: string;
  publishedAt: string;
}

export interface CollectorOutput {
  items: CollectorInputItem[];
  errors: string[];
}
