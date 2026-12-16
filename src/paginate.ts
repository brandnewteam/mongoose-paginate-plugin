import type { Model, Query } from 'mongoose';
import {
  normalizeOptions,
  type NormalizedPaginateOptions,
} from './options.js';
import { isSessionInTransaction, resolveActiveSession } from './session.js';
import type {
  DefaultCustomLabels,
  PaginateLeanOptions,
  PaginateOptions,
  PaginateQueryExecutionOptions,
  PaginateResult,
  ReadOptions,
} from './types.js';

// Schema.options is available at runtime but absent from early Mongoose 8
// declarations. Only the optional lean default is read by the plugin.
type BaseModel = Model<any, any, any, any, any, any>;
export type RuntimeModel = BaseModel & {
  schema: BaseModel['schema'] & { options?: { lean?: PaginateLeanOptions } };
};

export interface PaginationMetadata {
  totalDocs: number;
  limit: number;
  totalPages: number;
  page: number;
  pagingCounter: number;
  hasPrevPage: boolean;
  hasNextPage: boolean;
  prevPage: number | null;
  nextPage: number | null;
  offset?: number;
}

const FIND_ONLY_OPTION_KEYS = new Set([
  'limit',
  'skip',
  'sort',
  'lean',
  'populate',
  'projection',
  'select',
  'allowDiskUse',
]);

const ESTIMATED_COUNT_OPTION_KEYS = new Set([
  'maxTimeMS',
  'comment',
  'readPreference',
  'session',
]);

function pickCountOptions(
  executionOptions: PaginateQueryExecutionOptions | undefined,
): Record<string, unknown> | undefined {
  if (!executionOptions) {
    return undefined;
  }

  const countOptions: Record<string, unknown> = {};
  let hasAny = false;

  for (const [key, value] of Object.entries(executionOptions)) {
    if (!FIND_ONLY_OPTION_KEYS.has(key)) {
      countOptions[key] = value;
      hasAny = true;
    }
  }

  return hasAny ? countOptions : undefined;
}

function pickEstimatedCountOptions(
  executionOptions: PaginateQueryExecutionOptions | undefined,
): Record<string, unknown> | undefined {
  if (!executionOptions) {
    return undefined;
  }

  const estOptions: Record<string, unknown> = {};
  let hasAny = false;

  for (const [key, value] of Object.entries(executionOptions)) {
    // Mongoose checks for an own session key, even when its value is null or undefined.
    if (ESTIMATED_COUNT_OPTION_KEYS.has(key)) {
      estOptions[key] = value;
      hasAny = true;
    }
  }

  return hasAny ? estOptions : undefined;
}

function applyReadPreference(query: Query<any, any>, read: ReadOptions): void {
  if (read.tags !== undefined) {
    query.read(read.pref, read.tags);
  } else {
    query.read(read.pref);
  }
}

function buildLeanOption(options: NormalizedPaginateOptions): boolean | Record<string, unknown> {
  if (!options.lean) {
    return false;
  }

  if (options.leanWithVirtuals) {
    if (typeof options.lean === 'object' && options.lean !== null) {
      return { ...options.lean, virtuals: true };
    }
    return { virtuals: true };
  }

  return options.lean;
}

function applyLeanWithId(docs: unknown[]): void {
  for (const doc of docs) {
    if (doc !== null && typeof doc === 'object' && '_id' in doc) {
      const record = doc as Record<string, unknown>;
      if (record._id !== undefined && record._id !== null && record.id === undefined) {
        record.id = String(record._id);
      }
    }
  }
}

export function computePaginationMetadata(
  totalDocs: number,
  options: Pick<NormalizedPaginateOptions, 'pagination' | 'limit' | 'page' | 'offset' | 'useOffset'>,
): PaginationMetadata {
  if (!options.pagination) {
    const meta: PaginationMetadata = {
      totalDocs,
      limit: totalDocs,
      totalPages: 1,
      page: 1,
      pagingCounter: 1,
      hasPrevPage: false,
      hasNextPage: false,
      prevPage: null,
      nextPage: null,
    };
    if (options.useOffset) {
      meta.offset = options.offset;
    }
    return meta;
  }

  if (options.limit === 0) {
    const meta: PaginationMetadata = {
      totalDocs,
      limit: 0,
      totalPages: 1,
      page: options.useOffset ? 1 : options.page,
      pagingCounter: options.useOffset ? options.offset + 1 : 1,
      hasPrevPage: false,
      hasNextPage: false,
      prevPage: null,
      nextPage: null,
    };
    if (options.useOffset) {
      meta.offset = options.offset;
    }
    return meta;
  }

  const totalPages = Math.ceil(totalDocs / options.limit) || 1;

  if (options.useOffset) {
    const page = Math.ceil((options.offset + 1) / options.limit);
    const hasPrevPage = options.offset > 0;
    const hasNextPage = options.offset + options.limit < totalDocs;

    return {
      totalDocs,
      limit: options.limit,
      totalPages,
      page,
      pagingCounter: options.offset + 1,
      hasPrevPage,
      hasNextPage,
      prevPage: hasPrevPage ? Math.max(1, page - 1) : null,
      nextPage: hasNextPage ? page + 1 : null,
      offset: options.offset,
    };
  }

  const hasPrevPage = options.page > 1;
  const hasNextPage = options.page < totalPages;

  return {
    totalDocs,
    limit: options.limit,
    totalPages,
    page: options.page,
    pagingCounter: (options.page - 1) * options.limit + 1,
    hasPrevPage,
    hasNextPage,
    prevPage: hasPrevPage ? options.page - 1 : null,
    nextPage: hasNextPage ? options.page + 1 : null,
  };
}

function isEnabledLabel(label: string | false | null | undefined): label is string {
  return typeof label === 'string' && label.length > 0;
}

export function formatPaginateResult<T>(
  docs: T[],
  meta: PaginationMetadata,
  labels: DefaultCustomLabels,
): PaginateResult<T> | Record<string, unknown> {
  const metaFields: Record<string, unknown> = {};

  if (isEnabledLabel(labels.totalDocs)) {
    metaFields[labels.totalDocs] = meta.totalDocs;
  }
  if (isEnabledLabel(labels.limit)) {
    metaFields[labels.limit] = meta.limit;
  }
  if (isEnabledLabel(labels.totalPages)) {
    metaFields[labels.totalPages] = meta.totalPages;
  }
  if (isEnabledLabel(labels.page)) {
    metaFields[labels.page] = meta.page;
  }
  if (isEnabledLabel(labels.pagingCounter)) {
    metaFields[labels.pagingCounter] = meta.pagingCounter;
  }
  if (isEnabledLabel(labels.hasPrevPage)) {
    metaFields[labels.hasPrevPage] = meta.hasPrevPage;
  }
  if (isEnabledLabel(labels.hasNextPage)) {
    metaFields[labels.hasNextPage] = meta.hasNextPage;
  }
  if (isEnabledLabel(labels.prevPage)) {
    metaFields[labels.prevPage] = meta.prevPage;
  }
  if (isEnabledLabel(labels.nextPage)) {
    metaFields[labels.nextPage] = meta.nextPage;
  }
  if (meta.offset !== undefined && isEnabledLabel(labels.offset)) {
    metaFields[labels.offset] = meta.offset;
  }

  if (isEnabledLabel(labels.meta)) {
    const result: Record<string, unknown> = {};
    if (isEnabledLabel(labels.docs)) {
      result[labels.docs] = docs;
    }
    result[labels.meta] = metaFields;
    return result;
  }

  const result: Record<string, unknown> = {};
  if (isEnabledLabel(labels.docs)) {
    result[labels.docs] = docs;
  }
  Object.assign(result, metaFields);
  return result;
}

export async function executePaginate<T = any>(
  model: RuntimeModel,
  queryFilter: Record<string, unknown> | undefined,
  optionLayers: Array<PaginateOptions | undefined>,
): Promise<PaginateResult<T> | Record<string, unknown>> {
  const normalized = normalizeOptions(optionLayers);
  const filter = queryFilter ?? {};

  const activeSession = resolveActiveSession(
    model,
    normalized.options as Record<string, unknown> | undefined,
  );
  const inTransaction = isSessionInTransaction(activeSession);

  const runCount = async (): Promise<number> => {
    if (normalized.useCustomCountFn) {
      return Number(await normalized.useCustomCountFn(filter));
    }

    if (normalized.useEstimatedCount && !inTransaction) {
      const estOptions = pickEstimatedCountOptions(normalized.options);
      const estQuery = model.estimatedDocumentCount(estOptions);
      if (normalized.read) {
        applyReadPreference(estQuery, normalized.read);
      }
      return await estQuery.exec();
    }

    const countOptions = pickCountOptions(normalized.options);
    const countQuery = model.countDocuments(filter, countOptions);
    if (normalized.collation) {
      countQuery.collation(normalized.collation);
    }
    if (normalized.read) {
      applyReadPreference(countQuery, normalized.read);
    }
    return await countQuery.exec();
  };

  const runFind = async (): Promise<T[]> => {
    if (normalized.pagination && normalized.limit === 0) {
      return [];
    }

    const findFn = (model as unknown as Record<string, unknown>)[normalized.customFind];
    if (typeof findFn !== 'function') {
      throw new TypeError(
        `Custom find method "${normalized.customFind}" is not a function on model "${model.modelName}"`,
      );
    }

    const findQuery: Query<any, any> =
      normalized.projection !== undefined
        ? (findFn as (...args: any[]) => Query<any, any>).call(model, filter, normalized.projection)
        : (findFn as (...args: any[]) => Query<any, any>).call(model, filter);

    // Queries run lazily, so rejecting here keeps a write static such as deleteMany from executing.
    const op = (findQuery as { op?: unknown } | null | undefined)?.op;
    if (op !== 'find') {
      throw new TypeError(
        `Custom find method "${normalized.customFind}" on model "${model.modelName}" must return a find query`,
      );
    }

    if (normalized.options) {
      findQuery.setOptions(normalized.options);
    }
    if (normalized.select !== undefined) {
      findQuery.select(normalized.select);
    }
    if (normalized.sort !== undefined) {
      findQuery.sort(normalized.sort);
    }
    if (normalized.collation !== undefined) {
      findQuery.collation(normalized.collation);
    }
    if (normalized.allowDiskUse !== undefined) {
      findQuery.allowDiskUse(normalized.allowDiskUse);
    }
    if (normalized.read !== undefined) {
      applyReadPreference(findQuery, normalized.read);
    }
    if (normalized.pagination) {
      findQuery.skip(normalized.skip);
      findQuery.limit(normalized.limit);
    }
    if (normalized.populate !== undefined) {
      if (typeof normalized.populate === 'string') {
        findQuery.populate(normalized.populate);
      } else {
        findQuery.populate(normalized.populate);
      }
    }
    const schemaLean = model.schema?.options?.lean;
    const effectiveLean = normalized.lean !== undefined ? normalized.lean : schemaLean;

    if (normalized.lean !== undefined) {
      findQuery.lean(buildLeanOption(normalized));
    } else if (effectiveLean && normalized.leanWithVirtuals) {
      findQuery.lean(buildLeanOption({ ...normalized, lean: effectiveLean }));
    }

    const docs = (await findQuery.exec()) as T[];

    if (effectiveLean && normalized.leanWithId && Array.isArray(docs)) {
      applyLeanWithId(docs);
    }

    return docs;
  };

  let totalDocs: number;
  let docs: T[];

  if (!normalized.pagination) {
    // Every matching document is returned, so the page itself is the exact total.
    // A custom or estimated count could disagree with the documents in the result.
    docs = await runFind();
    totalDocs = docs.length;
  } else if (normalized.limit === 0) {
    totalDocs = await runCount();
    docs = [];
  } else if (inTransaction) {
    // MongoDB transactions do not support concurrent operations on the same ClientSession.
    totalDocs = await runCount();
    docs = await runFind();
  } else {
    [totalDocs, docs] = await Promise.all([runCount(), runFind()]);
  }

  const meta = computePaginationMetadata(totalDocs, normalized);
  return formatPaginateResult(docs, meta, normalized.customLabels);
}
