import type { ImagineModel } from './adapters/imagineart-sdk.ts';

export interface PublicRate {
  provider: string;
  unit: string;
  resolution: string;
  mode: string;
  usd: number;
  source: string;
  date: string;
  model?: string;
  link?: string;
  expires?: string;
  note?: string;
  approximate?: boolean;
}
export type PublicRateModel = ImagineModel & { unit: string | null; providers: PublicRate[] };
export interface PublicCatalog {
  models: ImagineModel[];
  costs: Record<string, Record<string, ImagineModel['cost']>>;
  usdPerCredit: number;
  date: string;
}

export function usd(amount: number): string;
export function quote(catalog: Pick<PublicCatalog, 'costs' | 'usdPerCredit'>, model: ImagineModel,
  input?: Record<string, unknown>, measures?: Record<string, number>): { credits: number; usd: number };
export function fetchCatalog(fetchFn?: typeof fetch): Promise<Omit<PublicCatalog, 'models'> & { models: unknown[] }>;
export function withRates(catalog: PublicCatalog, comparisons: PublicRate[]): Omit<PublicCatalog, 'models'> & { models: PublicRateModel[] };
