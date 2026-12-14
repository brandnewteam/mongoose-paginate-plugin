import { paginate as paginatePlugin } from './plugin.js';
import type * as Types from './types.js';

type PaginateCjsExport = Types.PaginatePlugin & {
  paginate: Types.PaginatePlugin;
  default: Types.PaginatePlugin;
};

const paginate = paginatePlugin as PaginateCjsExport;
paginate.paginate = paginatePlugin;
paginate.default = paginatePlugin;

namespace paginate {
  export type CustomLabels = Types.CustomLabels;
  export type DefaultCustomLabels = Types.DefaultCustomLabels;
  export type LeanPaginateDocument<T> = Types.LeanPaginateDocument<T>;
  export type PaginateCollationOptions = Types.PaginateCollationOptions;
  export type PaginateFilter<T = any> = Types.PaginateFilter<T>;
  export type PaginateHydratedDocument<
    TRawDocType = any,
    TQueryHelpers = {},
    TInstanceMethods = {},
    TVirtuals = {},
  > = Types.PaginateHydratedDocument<TRawDocType, TQueryHelpers, TInstanceMethods, TVirtuals>;
  export type PaginateLeanOptions = Types.PaginateLeanOptions;
  export type PaginateModel<
    TRawDocType = any,
    TQueryHelpers = {},
    TInstanceMethods = {},
    TVirtuals = {},
    THydratedDocumentType = Types.PaginateHydratedDocument<
      TRawDocType,
      TQueryHelpers,
      TInstanceMethods,
      TVirtuals
    >,
    TSchema = any,
  > = Types.PaginateModel<
    TRawDocType,
    TQueryHelpers,
    TInstanceMethods,
    TVirtuals,
    THydratedDocumentType,
    TSchema
  >;
  export type PaginateOptions<T = any> = Types.PaginateOptions<T>;
  export type PaginatePlugin = Types.PaginatePlugin;
  export type PaginatePluginOptions<T = any> = Types.PaginatePluginOptions<T>;
  export type PaginatePopulate = Types.PaginatePopulate;
  export type PaginateQueryExecutionOptions = Types.PaginateQueryExecutionOptions;
  export type PaginateQueryHelpers<
    TRawDocType = any,
    THydratedDocumentType = import('mongoose').HydratedDocument<TRawDocType>,
  > = Types.PaginateQueryHelpers<TRawDocType, THydratedDocumentType>;
  export type PaginateReadPreference = Types.PaginateReadPreference;
  export type PaginateResult<T = any> = Types.PaginateResult<T>;
  export type PaginateSelect = Types.PaginateSelect;
  export type PaginateSort = Types.PaginateSort;
  export type ReadOptions = Types.ReadOptions;
}

export = paginate;
