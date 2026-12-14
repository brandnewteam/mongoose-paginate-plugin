import type {
  ClientSession,
  FlattenMaps,
  HydratedDocument,
  Model,
  PopulateOptions,
  ProjectionType,
  Query,
  QueryOptions,
  QueryWithHelpers,
  Require_id,
  Schema,
  SortOrder,
} from 'mongoose';

/**
 * Filter type compatible with both Mongoose 8 (`FilterQuery<T>`) and Mongoose 9 (`QueryFilter<T>`),
 * derived without referencing either version-specific type name directly.
 */
export type PaginateFilter<T = any> = ReturnType<Query<unknown, T, {}, T>['getFilter']>;

/**
 * Collation options derived from Mongoose `QueryOptions` (avoids direct `mongodb` type imports).
 */
export type PaginateCollationOptions = NonNullable<QueryOptions['collation']>;

/**
 * Read preference mode derived from Mongoose `QueryOptions`.
 */
export type PaginateReadPreference = NonNullable<QueryOptions['readPreference']>;

export interface ReadOptions {
  pref: PaginateReadPreference;
  tags?: Record<string, string>[];
}

export type PaginateSort =
  | string
  | Record<string, SortOrder | { $meta: any }>
  | [string, SortOrder][];

export type PaginateSelect =
  | string
  | string[]
  | Record<string, number | boolean | object>;

export type PaginatePopulate =
  | string
  | PopulateOptions
  | (string | PopulateOptions)[];

export type PaginateLeanOptions = boolean | Record<string, unknown>;

export type PaginateQueryExecutionOptions = QueryOptions & {
  session?: ClientSession | null;
};

export interface CustomLabels {
  totalDocs?: string | false;
  docs?: string | false;
  limit?: string | false;
  page?: string | false;
  nextPage?: string | false;
  prevPage?: string | false;
  hasNextPage?: string | false;
  hasPrevPage?: string | false;
  totalPages?: string | false;
  pagingCounter?: string | false;
  offset?: string | false;
  meta?: string | false | null;
}

export interface DefaultCustomLabels {
  totalDocs: string | false;
  docs: string | false;
  limit: string | false;
  page: string | false;
  nextPage: string | false;
  prevPage: string | false;
  hasNextPage: string | false;
  hasPrevPage: string | false;
  totalPages: string | false;
  pagingCounter: string | false;
  offset: string | false;
  meta: string | false | null;
}

export interface PaginateOptions<T = any> {
  select?: PaginateSelect;
  projection?: ProjectionType<T>;
  collation?: PaginateCollationOptions;
  sort?: PaginateSort;
  populate?: PaginatePopulate;
  lean?: PaginateLeanOptions;
  leanWithId?: boolean;
  leanWithVirtuals?: boolean;
  offset?: number | string;
  page?: number | string;
  limit?: number | string;
  pagination?: boolean;
  customLabels?: CustomLabels;
  allowDiskUse?: boolean;
  read?: ReadOptions | PaginateReadPreference;
  options?: PaginateQueryExecutionOptions;
  useEstimatedCount?: boolean;
  /**
   * Replaces the built-in count. Receives the filter being paginated.
   * Not called when `pagination` is `false`, where the total is the number of returned documents.
   */
  useCustomCountFn?: (query: PaginateFilter<T>) => number | Promise<number>;
  customFind?: string;
}

export type PaginatePluginOptions<T = any> = PaginateOptions<T>;

export interface PaginateResult<T = any> {
  docs: T[];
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

/**
 * Plain document shape returned when `lean: true` is enabled.
 */
export type LeanPaginateDocument<T> = FlattenMaps<Require_id<T>> &
  ('id' extends keyof T ? unknown : { id?: string });

/**
 * Extracts the document item type from a Mongoose Query (`Query<Doc[], ...>`).
 */
type ExtractQueryDocType<TQuery, TFallback> = Awaited<TQuery> extends Array<infer TItem>
  ? unknown extends TItem
    ? TFallback
    : TItem
  : TFallback;

/**
 * Schema query helpers registered by the plugin (`schema.query.paginate`).
 */
export interface PaginateQueryHelpers<
  TRawDocType = any,
  THydratedDocumentType = HydratedDocument<TRawDocType>,
> {
  paginate<TCustomResult = Record<string, any>>(
    this: QueryWithHelpers<any, any, any, any>,
    options: Omit<PaginateOptions<TRawDocType>, 'customLabels'> & {
      customLabels: CustomLabels;
    },
  ): Promise<TCustomResult>;

  paginate<TResult = LeanPaginateDocument<TRawDocType>>(
    this: QueryWithHelpers<any, any, any, any>,
    options: Omit<PaginateOptions<TRawDocType>, 'lean' | 'customLabels'> & {
      lean: true | Record<string, unknown>;
      customLabels?: undefined;
    },
  ): Promise<PaginateResult<TResult>>;

  paginate<
    TQuery extends QueryWithHelpers<any, any, any, any>,
    TResult = ExtractQueryDocType<TQuery, THydratedDocumentType>,
  >(
    this: TQuery,
    options?: PaginateOptions<TRawDocType>,
  ): Promise<PaginateResult<TResult>>;
}

// Let the installed Mongoose version supply its own HydratedDocument signature.
// Early 8.x versions accept only three type arguments, newer versions also track virtuals.
export type PaginateHydratedDocument<
  TRawDocType = any,
  TQueryHelpers = {},
  TInstanceMethods = {},
  TVirtuals = {},
> = InstanceType<
  Model<
    TRawDocType,
    TQueryHelpers & PaginateQueryHelpers<TRawDocType>,
    TInstanceMethods,
    TVirtuals
  >
>;

/**
 * Mongoose Model interface extended with `paginate()` static method and `paginate()` query helper.
 * Exported directly from `mongoose-paginate-plugin` without mutating/augmenting `mongoose`.
 */
export interface PaginateModel<
  TRawDocType = any,
  TQueryHelpers = {},
  TInstanceMethods = {},
  TVirtuals = {},
  THydratedDocumentType = PaginateHydratedDocument<
    TRawDocType,
    TQueryHelpers,
    TInstanceMethods,
    TVirtuals
  >,
  TSchema = any,
> extends Model<
    TRawDocType,
    TQueryHelpers & PaginateQueryHelpers<TRawDocType, THydratedDocumentType>,
    TInstanceMethods,
    TVirtuals,
    THydratedDocumentType,
    TSchema
  > {
  paginate<TCustomResult = Record<string, any>>(
    query: PaginateFilter<TRawDocType> | undefined,
    options: Omit<PaginateOptions<TRawDocType>, 'customLabels'> & {
      customLabels: CustomLabels;
    },
  ): Promise<TCustomResult>;

  paginate<TResult = LeanPaginateDocument<TRawDocType>>(
    query: PaginateFilter<TRawDocType> | undefined,
    options: Omit<PaginateOptions<TRawDocType>, 'lean' | 'customLabels'> & {
      lean: true | Record<string, unknown>;
      customLabels?: undefined;
    },
  ): Promise<PaginateResult<TResult>>;

  paginate<TResult = THydratedDocumentType>(
    query?: PaginateFilter<TRawDocType>,
    options?: PaginateOptions<TRawDocType>,
  ): Promise<PaginateResult<TResult>>;
}

export interface PaginatePlugin {
  <
    RawDocType = any,
    TModelType = any,
    TInstanceMethods = any,
    TQueryHelpers = any,
    TVirtuals = any,
    TStaticMethods = any,
  >(
    schema: Schema<
      RawDocType,
      TModelType,
      TInstanceMethods,
      TQueryHelpers,
      TVirtuals,
      TStaticMethods
    >,
    options?: PaginatePluginOptions<RawDocType>,
  ): void;

  /**
   * Global default options applied to every paginated query unless overridden per schema or per call.
   */
  options?: PaginateOptions;
}
