import type { Model, Query, Schema } from 'mongoose';
import { executePaginate } from './paginate.js';
import type {
  PaginateOptions,
  PaginatePlugin,
  PaginatePluginOptions,
  PaginateQueryExecutionOptions,
} from './types.js';

interface InternalQueryLike extends Query<any, any> {
  model: Model<any, any, any, any, any, any>;
}

const QUERY_GUARD_KEYS = [
  'sanitizeFilter',
  'sanitizeProjection',
  'schemaLevelProjections',
  'strictQuery',
  'translateAliases',
] as const;

function extractOptionsFromQuery(
  query: InternalQueryLike,
  callOptions?: PaginateOptions,
): PaginateOptions {
  const derived: PaginateOptions = {};
  const queryOpts = (query.getOptions() ?? {}) as Record<string, unknown>;
  const projection = query.projection();

  if (
    projection &&
    typeof projection === 'object' &&
    Object.keys(projection).length > 0 &&
    callOptions?.select === undefined &&
    callOptions?.projection === undefined
  ) {
    derived.projection = projection;
  }

  if (queryOpts.sort !== undefined) {
    derived.sort = queryOpts.sort as PaginateOptions['sort'];
  }
  if (queryOpts.collation !== undefined) {
    derived.collation = queryOpts.collation as PaginateOptions['collation'];
  }
  if (queryOpts.allowDiskUse !== undefined) {
    derived.allowDiskUse = Boolean(queryOpts.allowDiskUse);
  }
  if (queryOpts.limit !== undefined && typeof queryOpts.limit === 'number') {
    derived.limit = queryOpts.limit;
  }
  if (
    queryOpts.skip !== undefined &&
    typeof queryOpts.skip === 'number' &&
    callOptions?.page === undefined
  ) {
    derived.offset = queryOpts.skip;
  }

  const mongooseOpts = query.mongooseOptions();
  const schemaLean = query.model?.schema?.options?.lean;
  if (mongooseOpts.lean !== undefined && mongooseOpts.lean !== schemaLean) {
    derived.lean = mongooseOpts.lean;
  }
  if (mongooseOpts.populate && typeof mongooseOpts.populate === 'object') {
    const populateValues = Object.values(mongooseOpts.populate);
    if (populateValues.length > 0) {
      derived.populate = populateValues;
    }
  }

  const executionOptions: Record<string, unknown> = {};
  const handledKeys = new Set(['sort', 'collation', 'allowDiskUse', 'limit', 'skip']);

  for (const key of Object.keys(queryOpts)) {
    if (handledKeys.has(key)) {
      continue;
    }
    const value = queryOpts[key];
    if (key === 'session' || value !== undefined) {
      executionOptions[key] = value;
    }
  }

  // Mongoose keeps query safeguards separate from the driver options in getOptions().
  for (const key of QUERY_GUARD_KEYS) {
    if (mongooseOpts[key] !== undefined) {
      executionOptions[key] = mongooseOpts[key];
    }
  }

  if (Object.keys(executionOptions).length > 0) {
    derived.options = executionOptions as PaginateQueryExecutionOptions;
  }

  return derived;
}

export const paginate: PaginatePlugin = function paginatePlugin(
  schema: Schema<any, any, any, any, any, any>,
  pluginOptions?: PaginatePluginOptions,
): void {
  schema.statics.paginate = function paginateStatic(
    this: Model<any, any, any, any, any, any>,
    query?: Record<string, unknown>,
    options?: PaginateOptions,
  ) {
    return executePaginate(this, query, [paginate.options, pluginOptions, options]);
  };

  schema.query.paginate = function paginateQueryHelper(
    this: InternalQueryLike,
    options?: PaginateOptions,
  ) {
    const filter = this.getFilter() as Record<string, unknown>;
    const queryDerivedOptions = extractOptionsFromQuery(this, options);
    return executePaginate(this.model, filter, [
      paginate.options,
      pluginOptions,
      queryDerivedOptions,
      options,
    ]);
  };
} as PaginatePlugin;
