import type {
  ClientSession,
  Document,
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

// `Record<string, any>` also accepts option objects typed as an interface or class.
export type PaginateLeanOptions = boolean | Record<string, any>;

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
export type LeanPaginateDocument<T> = FlattenMaps<Require_id<T>> & LeanId<T>;

type LeanId<T> = 'id' extends keyof T ? unknown : { id?: string };

type LeanOptions<T> = PaginateOptions<T> & { lean: Exclude<PaginateLeanOptions, false> };
type NonLeanOptions<T> = PaginateOptions<T> & { lean?: false | undefined };

type PaginatePromise<T> = Promise<PaginateResult<T>>;

// `QueryWithHelpers<any, any, any, any>` collapses to `any` and constrains nothing.
// A real query type keeps an explicit result type such as `Record<string, any>` from binding `TQuery`.
type AnyQuery = Query<any, any, any, any, any>;

// `any` satisfies every constraint, so an explicit `paginate<any>()` has to be passed through here.
type QueryPaginatePromise<TQuery, TDoc> = PaginatePromise<0 extends 1 & TQuery ? any : TDoc>;

type SameType<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

// Mongoose 8.0 needs the helper and operation parameters to infer RawDocType.
// Newer versions infer the document types more precisely in isolation.
type QueryParts<Q> = Q extends Query<any, any, infer Helpers, infer Raw8, infer Op>
  ? Q extends Query<any, infer Doc, any, infer Raw, any>
    ? { doc: Doc; helpers: Helpers; raw: unknown extends Raw ? Raw8 : Raw; op: Op }
    : never
  : never;

// Pagination runs a separate find. Remember the input to transform() in the
// helpers so the original query still resolves to its mapped result. A later
// lean() can replace the mapped type, in which case its result takes priority.
declare const beforeTransform: unique symbol;
export interface TransformInput<Input, Output> {
  // Intersections of function signatures infer the last transformation.
  [beforeTransform]: (mapped: Output) => Input;
}

type QueryResult<Q> = Q extends TransformInput<infer Input, infer Output>
  ? SameType<NonNullable<Awaited<Q>>, NonNullable<Awaited<Output>>> extends true
    ? Input
    : Awaited<Q>
  : Awaited<Q>;

type QueryWithResult<Q, Result, Extra = {}> = QueryWithHelpers<
  Result,
  QueryParts<Q>['doc'],
  QueryParts<Q>['helpers'] & Extra,
  QueryParts<Q>['raw'],
  QueryParts<Q>['op']
>;

type QueryItem<Result> = unknown extends Result
  ? unknown
  : Result extends Array<infer Item>
    ? Item
    : Result extends object ? Result : never;

// orFail() removes null from a single-document query without changing lean.
type QueryDocType<Q> = [QueryItem<QueryResult<Q>>] extends [never]
  ? unknown
  : QueryItem<QueryResult<Q>>;

// Paths that populate<Paths>() typed: the ones that no longer match the schema's raw type.
// Keys Mongoose adds to the raw type itself (`_id`, `__v`) are checked against the hydrated document.
type PopulatedPaths<TPopulatedRaw, TRaw, THydrated> = {
  [K in keyof TPopulatedRaw as K extends keyof TRaw
    ? SameType<TPopulatedRaw[K], TRaw[K]> extends true
      ? never
      : K
    : K extends keyof THydrated
      ? SameType<TPopulatedRaw[K], THydrated[K]> extends true
        ? never
        : K
      : K]: TPopulatedRaw[K];
};

type QueryPopulatedPaths<TQuery, TRawDocType, THydrated> = PopulatedPaths<
  QueryParts<TQuery>['raw'],
  TRawDocType,
  THydrated
>;

type WithPopulatedPaths<TDoc, TPaths> = [keyof TPaths] extends [never]
  ? TDoc
  : Omit<TDoc, keyof TPaths> & TPaths;

// Mongoose propagates lean to populated documents, including arrays of refs.
// Earlier Mongoose 8 declarations don't always expose the underlying raw type.
type DocumentFields<T> = {
  [K in keyof T as K extends Exclude<keyof Document, '_id'>
    ? never
    : T[K] extends Function ? never : K]: T[K];
};

type PlainRef<T> = T extends Document<any, any, infer Raw>
  ? FlattenMaps<unknown extends Raw ? DocumentFields<T> : Require_id<Raw>>
  : T extends readonly unknown[]
    ? { [K in keyof T]: PlainRef<T[K]> }
    : T;

type PlainPaths<Paths> = { [K in keyof Paths]: PlainRef<Paths[K]> };

/**
 * Hydrated document for a query. A hydrated query keeps its own (possibly populated) type;
 * a lean one is rebuilt from the model's hydrated type plus the paths typed by populate.
 */
type HydratedQueryDocType<
  Q,
  Raw,
  Hydrated,
  Paths = QueryPopulatedPaths<Q, Raw, Hydrated>,
> = QueryDocType<Q> extends Document<any>
  ? QueryDocType<Q>
  // A populate registered after lean() can already carry its own lean option.
  : WithPopulatedPaths<Hydrated, Paths | PlainPaths<Paths>>;

/**
 * Plain document for a query. A lean query keeps its own shape (`lean<T>()`, populated paths);
 * a hydrated one becomes the plain form of the raw type plus the paths typed by populate.
 */
type LeanQueryDocType<Q, Raw, Hydrated, Doc = QueryDocType<Q>> = WithPopulatedPaths<
  unknown extends Doc
    ? LeanPaginateDocument<Raw>
    : Doc extends Document<any> ? LeanPaginateDocument<Raw> : Doc & LeanId<Doc>,
  PlainPaths<QueryPopulatedPaths<Q, Raw, Hydrated>>
>;

type InheritedDoc<Q, Raw, Hydrated, Doc = QueryDocType<Q>> = unknown extends Doc
  ? Hydrated
  : Doc extends Document<any> ? Doc : LeanQueryDocType<Q, Raw, Hydrated, Doc>;

type DynamicDoc<Q, Raw, Hydrated> =
  | HydratedQueryDocType<Q, Raw, Hydrated>
  | LeanQueryDocType<Q, Raw, Hydrated>;

type FindResult<Q, Doc> = QueryParts<Q>['op'] extends 'find'
  ? Doc[]
  : QueryParts<Q>['op'] extends 'findOne'
    ? Doc | Extract<Awaited<Q>, null>
    : Awaited<Q>;

type WithoutPopulation<Doc, Raw, Hydrated, Keys extends PropertyKey> = [Keys] extends [never]
  ? Doc
  : Doc extends Document<any>
    ? Hydrated
    : Omit<Doc, Keys> & Pick<Raw, Extract<Keys, keyof Raw>>;

type ReplacedPopulation<Q, Raw, Hydrated, Lean> = WithoutPopulation<
  Lean extends undefined ? InheritedDoc<Q, Raw, Hydrated>
    : Lean extends false ? Hydrated : LeanQueryDocType<Q, Raw, Hydrated>,
  Raw,
  Hydrated,
  keyof QueryPopulatedPaths<Q, Raw, Hydrated>
>;

/**
 * Schema query helpers registered by the plugin (`schema.query.paginate`).
 */
export interface PaginateQueryHelpers<
  TRawDocType = any,
  THydratedDocumentType = HydratedDocument<TRawDocType>,
> {
  // A literal parameter gives these overloads priority over Query's generic
  // methods in QueryWithHelpers. No extra argument is required at runtime.
  transform<Mapped, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q,
    fn: (docs: Awaited<Q>) => Mapped,
    _?: null,
  ): QueryWithResult<Q, Mapped, TransformInput<QueryResult<Q>, Mapped>>;

  // Early Mongoose 8 types treat even literal false as a lean request.
  lean<Q extends AnyQuery>(
    this: Q,
    value: false,
  ): QueryWithResult<Q, FindResult<Q, HydratedQueryDocType<Q, TRawDocType, THydratedDocumentType>>>;

  lean<Q extends AnyQuery, Flag extends boolean>(
    this: Q,
    value: Flag & (boolean extends Flag ? unknown : never),
    _?: null,
  ): QueryWithResult<Q, FindResult<Q, DynamicDoc<Q, TRawDocType, THydratedDocumentType>>>;

  paginate<TCustomResult = Record<string, any>>(
    this: QueryWithHelpers<any, any, any, any>,
    options: Omit<PaginateOptions<TRawDocType>, 'customLabels'> & {
      customLabels: CustomLabels;
    },
  ): Promise<TCustomResult>;

  // An explicit populate (even []) replaces the query's populated paths.
  paginate<TQuery extends AnyQuery, Lean extends PaginateLeanOptions | undefined = undefined>(
    this: TQuery,
    options: PaginateOptions<TRawDocType> & { populate: PaginatePopulate; lean?: Lean },
  ): QueryPaginatePromise<TQuery, ReplacedPopulation<TQuery, TRawDocType, THydratedDocumentType, Lean>>;

  // Lean per call: a lean query keeps its own shape, a hydrated one becomes plain.
  paginate<TQuery extends AnyQuery>(
    this: TQuery,
    options: LeanOptions<TRawDocType>,
  ): QueryPaginatePromise<TQuery, LeanQueryDocType<TQuery, TRawDocType, THydratedDocumentType>>;

  // Explicit false cancels .lean() and keeps the paths typed by populate.
  paginate<TQuery extends AnyQuery>(
    this: TQuery,
    options: PaginateOptions<TRawDocType> & { lean: false },
  ): QueryPaginatePromise<
    TQuery,
    HydratedQueryDocType<TQuery, TRawDocType, THydratedDocumentType>
  >;

  // Without a per-call override, preserve the query's inferred result (including .lean()).
  paginate<TQuery extends AnyQuery>(
    this: TQuery,
    options?: PaginateOptions<TRawDocType> & { lean?: undefined },
  ): QueryPaginatePromise<TQuery, InheritedDoc<TQuery, TRawDocType, THydratedDocumentType>>;

  // An optional false may leave .lean() in effect or switch it off.
  paginate<TQuery extends AnyQuery>(
    this: TQuery,
    options?: NonLeanOptions<TRawDocType>,
  ): QueryPaginatePromise<
    TQuery,
    | InheritedDoc<TQuery, TRawDocType, THydratedDocumentType>
    | HydratedQueryDocType<TQuery, TRawDocType, THydratedDocumentType>
  >;

  // Lean is only known at runtime: every arm still follows the query's own typing.
  paginate<TQuery extends AnyQuery>(
    this: TQuery,
    options?: PaginateOptions<TRawDocType>,
  ): QueryPaginatePromise<TQuery, DynamicDoc<TQuery, TRawDocType, THydratedDocumentType>>;

  // Explicit result overrides come last so a contextual return type cannot narrow the union.
  paginate<TResult>(options?: PaginateOptions<TRawDocType>): PaginatePromise<TResult>;
  paginate<TQuery extends AnyQuery, TResult>(
    this: TQuery,
    options?: PaginateOptions<TRawDocType>,
  ): PaginatePromise<TResult>;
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

  paginate(
    query: PaginateFilter<TRawDocType> | undefined,
    options: LeanOptions<TRawDocType>,
  ): PaginatePromise<LeanPaginateDocument<TRawDocType>>;

  paginate(
    query?: PaginateFilter<TRawDocType>,
    options?: NonLeanOptions<TRawDocType>,
  ): PaginatePromise<THydratedDocumentType>;

  paginate(
    query?: PaginateFilter<TRawDocType>,
    options?: PaginateOptions<TRawDocType>,
  ): PaginatePromise<THydratedDocumentType | LeanPaginateDocument<TRawDocType>>;

  // As on the query helper, only explicit type arguments should override inference.
  paginate<TResult>(
    query?: PaginateFilter<TRawDocType>,
    options?: PaginateOptions<TRawDocType>,
  ): PaginatePromise<TResult>;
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
