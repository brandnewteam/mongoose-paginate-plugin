import type {
  CustomLabels,
  DefaultCustomLabels,
  PaginateCollationOptions,
  PaginateLeanOptions,
  PaginateOptions,
  PaginatePopulate,
  PaginateQueryExecutionOptions,
  PaginateReadPreference,
  PaginateSelect,
  PaginateSort,
  ReadOptions,
} from './types.js';

export const DEFAULT_LIMIT = 10;
export const DEFAULT_PAGE = 1;

export const DEFAULT_CUSTOM_LABELS: Readonly<DefaultCustomLabels> = Object.freeze({
  totalDocs: 'totalDocs',
  docs: 'docs',
  limit: 'limit',
  page: 'page',
  nextPage: 'nextPage',
  prevPage: 'prevPage',
  hasNextPage: 'hasNextPage',
  hasPrevPage: 'hasPrevPage',
  totalPages: 'totalPages',
  pagingCounter: 'pagingCounter',
  offset: 'offset',
  meta: null,
});

export interface NormalizedPaginateOptions {
  select?: PaginateSelect;
  projection?: unknown;
  collation?: PaginateCollationOptions;
  sort?: PaginateSort;
  populate?: PaginatePopulate;
  lean?: PaginateLeanOptions;
  leanWithId: boolean;
  leanWithVirtuals: boolean;
  pagination: boolean;
  limit: number;
  page: number;
  offset: number;
  useOffset: boolean;
  skip: number;
  customLabels: DefaultCustomLabels;
  allowDiskUse?: boolean;
  read?: ReadOptions;
  options?: PaginateQueryExecutionOptions;
  useEstimatedCount: boolean;
  useCustomCountFn?: (query: Record<string, unknown>) => number | Promise<number>;
  customFind: string;
}

export function parseNonNegativeInt(value: number | string | undefined, fallback: number): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? Math.trunc(value) : fallback;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') {
      return fallback;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.trunc(parsed) : fallback;
  }

  return fallback;
}

export function parsePositiveInt(value: number | string | undefined, fallback: number): number {
  const parsed = parseNonNegativeInt(value, fallback);
  return parsed >= 1 ? parsed : fallback;
}

function mergeDefined<T extends Record<string, any>>(
  layers: Array<T | undefined>,
): Partial<T> {
  const result: Record<string, any> = {};

  for (const layer of layers) {
    if (!layer || typeof layer !== 'object') {
      continue;
    }
    for (const [key, value] of Object.entries(layer)) {
      if (value !== undefined) {
        result[key] = value;
      }
    }
  }

  return result as Partial<T>;
}

function mergeExecutionOptions(
  layers: Array<PaginateQueryExecutionOptions | undefined>,
): PaginateQueryExecutionOptions | undefined {
  let hasAny = false;
  const result: Record<string, any> = {};

  for (const layer of layers) {
    if (!layer || typeof layer !== 'object') {
      continue;
    }
    for (const key of Object.keys(layer)) {
      const value = (layer as Record<string, unknown>)[key];
      // Preserve explicit `session: null` / `session: undefined` opt-outs
      if (key === 'session' || value !== undefined) {
        result[key] = value;
        hasAny = true;
      }
    }
  }

  return hasAny ? (result as PaginateQueryExecutionOptions) : undefined;
}

function normalizeReadOption(
  read: ReadOptions | PaginateReadPreference | undefined,
): ReadOptions | undefined {
  if (read === undefined) {
    return undefined;
  }

  if (typeof read === 'string') {
    return { pref: read };
  }

  if (typeof read === 'object' && read !== null && typeof read.pref === 'string') {
    return read.tags !== undefined ? { pref: read.pref, tags: read.tags } : { pref: read.pref };
  }

  return undefined;
}

export function normalizeCustomLabels(
  layers: Array<CustomLabels | undefined>,
): DefaultCustomLabels {
  const merged = mergeDefined<CustomLabels>(layers);
  return {
    ...DEFAULT_CUSTOM_LABELS,
    ...merged,
  };
}

export function normalizeOptions(
  layers: Array<PaginateOptions | undefined>,
): NormalizedPaginateOptions {
  const merged = mergeDefined<PaginateOptions>(layers);

  const customLabels = normalizeCustomLabels(layers.map((layer) => layer?.customLabels));
  const executionOptions = mergeExecutionOptions(layers.map((layer) => layer?.options));

  const pagination = merged.pagination !== false;
  const limit = parseNonNegativeInt(merged.limit, DEFAULT_LIMIT);
  const page = parsePositiveInt(merged.page, DEFAULT_PAGE);

  const hasOffset = merged.offset !== undefined && merged.offset !== null;
  const offset = hasOffset ? parseNonNegativeInt(merged.offset, 0) : 0;
  const skip = hasOffset ? offset : (page - 1) * limit;

  const leanWithId = merged.leanWithId ?? true;
  const leanWithVirtuals = merged.leanWithVirtuals ?? false;
  const useEstimatedCount = merged.useEstimatedCount === true;
  const customFind =
    typeof merged.customFind === 'string' && merged.customFind.trim() !== ''
      ? merged.customFind
      : 'find';

  const normalized: NormalizedPaginateOptions = {
    // An omitted option leaves Mongoose's schema default intact. Explicit false overrides it.
    lean: merged.lean,
    leanWithId,
    leanWithVirtuals,
    pagination,
    limit,
    page,
    offset,
    useOffset: hasOffset,
    skip,
    customLabels,
    useEstimatedCount,
    customFind,
  };

  if (merged.select !== undefined) {
    normalized.select = merged.select;
  }
  if (merged.projection !== undefined) {
    normalized.projection = merged.projection;
  }
  if (merged.collation !== undefined) {
    normalized.collation = merged.collation;
  }
  if (merged.sort !== undefined) {
    normalized.sort = merged.sort;
  }
  if (merged.populate !== undefined) {
    normalized.populate = merged.populate;
  }
  if (merged.allowDiskUse !== undefined) {
    normalized.allowDiskUse = merged.allowDiskUse;
  }

  const read = normalizeReadOption(merged.read);
  if (read !== undefined) {
    normalized.read = read;
  }
  if (executionOptions !== undefined) {
    if (!pagination) {
      delete executionOptions.skip;
      delete executionOptions.limit;
    }
    normalized.options = executionOptions;
  }
  if (typeof merged.useCustomCountFn === 'function') {
    normalized.useCustomCountFn = merged.useCustomCountFn;
  }

  return normalized;
}
