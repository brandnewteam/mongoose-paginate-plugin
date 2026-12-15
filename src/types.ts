import type {
  ClientSession,
  Document,
  FlattenMaps,
  GetLeanResultType,
  HydratedDocument,
  Model,
  ModifyResult,
  PopulateOptions,
  ProjectionType,
  Query,
  QueryOpThatReturnsDocument,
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

// Inside generic code (a repository over PaginateModel<T>) a conditional type
// on the document stays deferred, and a deferred type has no usable members.
// Two identical types still compare as such there. Identity, unlike mutual
// assignability, also tells `any` apart from the types it is assignable to.
type Identical<A, B> = (<G>() => G extends A ? 1 : 2) extends <G>() => G extends B ? 1 : 2 ? true : false;

// Infer through a single native method so our overloads cannot contribute
// conflicting types. orFail forwards the operation, helpers and projection
// on both majors, including Mongoose 9's separate lean result parameter.
// The sixth parameter carries the instance methods and virtuals that
// Mongoose 8's populate<Paths>() needs to rebuild hydrated documents.
type QueryParts<Q> = Q extends Pick<
  Query<unknown, infer Doc, infer Helpers, infer Raw, infer Op, infer Overrides>,
  'orFail'
>
  ? { doc: Doc; helpers: Helpers; raw: Raw; op: Op; overrides: Overrides }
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

// Put the helper overloads first. Recent Mongoose versions type lean(false)
// as DocType even on distinct and forward the old helpers unchanged.
type QueryWithResult<Q, Result, Extra = {}, Helpers = UpdatedHelpers<Q, Extra>> = Helpers & Query<
  Result,
  QueryParts<Q>['doc'],
  Helpers,
  QueryParts<Q>['raw'],
  QueryParts<Q>['op'],
  QueryParts<Q>['overrides']
>;

// A list of distinct values or a write receipt carries no hydration information.
// Mongoose forwards the helpers even when a chained operation replaces ResultType.
declare const queryLean: unique symbol;
export interface QueryLean<Flag extends boolean> {
  [queryLean]: () => Flag;
}

// Remove just the previous flag. A mapped type like Omit would also bind
// polymorphic `this` in the remaining helpers (including transform<T>).
type WithoutLean<H> = H extends QueryLean<infer Flag>
  ? H extends infer Rest & QueryLean<Flag> ? Rest : H
  : H;

type UpdatedHelpers<Q, Extra> = Extra extends QueryLean<boolean>
  ? WithoutLean<QueryParts<Q>['helpers']> & Extra
  : QueryParts<Q>['helpers'] & Extra;

// The raw type alone cannot reproduce a projected query's native lean result.
// Let Mongoose resolve its own overloads for these specialized document shapes.
// A find that still returns its own documents is recognized as a whole, which
// also resolves in generic code where the key comparison would be deferred.
type UnprojectedQuery<Q> = QueryParts<Q>['op'] extends QueryOpThatReturnsDocument
  ? (unknown extends Awaited<Q> ? false : Identical<Awaited<Q>, QueryParts<Q>['doc'][]>) extends true
    ? Q
    : keyof QueryParts<Q>['doc'] extends keyof QueryDocType<Q> ? Q : never
  : Q;

type NativeLeanResult<Q> = GetLeanResultType<
  QueryParts<Q>['raw'],
  Awaited<Q>,
  QueryParts<Q>['op']
> | Extract<Awaited<Q>, null>;

// Instantiate Mongoose's own lean<T> on a query carrying the flag. This keeps
// the version-specific result parameters, including Mongoose 9's lean projection.
type ExplicitLeanQuery<Q, T, Helpers = UpdatedHelpers<Q, QueryLean<true>>> = Helpers & ReturnType<(
  query: Query<
    Awaited<Q>,
    QueryParts<Q>['doc'],
    Helpers,
    QueryParts<Q>['raw'],
    QueryParts<Q>['op'],
    QueryParts<Q>['overrides']
  >,
) => ReturnType<typeof query.lean<T>>>;

type QueryItem<Result> = unknown extends Result
  ? unknown
  : Result extends Array<infer Item>
    ? Item
    : Result extends object ? Result : never;

// Only document operations describe the rows of the new find. A distinct()
// field can itself contain objects, so inspecting the array element is insufficient.
// findOneAnd* may wrap its document in metadata when includeResultMetadata is set.
type DocumentResult<Op, Result> = Op extends 'find' | 'findOne'
  ? Result
  : Op extends QueryOpThatReturnsDocument
    ? Result extends Document
      ? Result
      : Result extends ModifyResult<infer Doc> ? ModifyResult<Doc>['value'] : Result
    : unknown;

// orFail() removes null from a single-document query without changing lean.
type QueryDocType<Q, Item = QueryItem<DocumentResult<QueryParts<Q>['op'], QueryResult<Q>>>> =
  [Item] extends [never] ? unknown : Item;

// A native method such as orFail() can put Mongoose's lean(false) ahead of
// the helper again. That overload restores the query's exact DocType, even
// for an operation that normally returns a count or distinct field values.
type InferredLean<Q, Doc = QueryDocType<Q>> = unknown extends Doc
  ? SameType<QueryItem<QueryResult<Q>>, QueryParts<Q>['doc']> extends true
    ? false
    : Q extends QueryLean<infer Flag> ? Flag : false
  : Doc extends Omit<Document, '_id'> ? false : true;

// Earlier Mongoose 8 versions only accept the field and filter.
type DistinctArgs<T> = Parameters<Query<unknown, T, {}, T>['distinct']>;
type DistinctOptions<Args> = '2' extends keyof Args ? Args['2'] : never;

// Capture the mode before distinct replaces the documents with field values.
// Mongoose still infers the native array element, including for nested paths.
type DistinctQuery<
  Q,
  Key extends string,
  Value,
  Helpers = UpdatedHelpers<Q, QueryLean<InferredLean<Q>>>,
> = Helpers & ReturnType<(
  query: Query<
    Awaited<Q>,
    QueryParts<Q>['doc'],
    Helpers,
    QueryParts<Q>['raw'],
    QueryParts<Q>['op'],
    QueryParts<Q>['overrides']
  >,
) => ReturnType<typeof query.distinct<Key, Value>>>;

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

// A field is excluded only if it is absent from every inferred shape.
// In particular, a lean<T>() override alone is not a database projection.
type Fields<T> = T extends unknown ? keyof T : never;
type Projected<
  Q,
  Raw,
  Result,
  Shape = QueryParts<Q>['raw'],
  Missing extends PropertyKey = unknown extends Shape ? never : Exclude<keyof Raw, Fields<Shape>>,
> = [Missing] extends [never] ? Result : Omit<Result, Missing>;

// The raw type of a query the model has just created, before populate or a
// projection narrows it. estimatedDocumentCount has one non-generic signature
// that carries the same type as find() on both majors.
type ModelRaw<Raw, Hydrated> = QueryParts<
  ReturnType<Model<Raw, {}, {}, {}, Hydrated>['estimatedDocumentCount']>
>['raw'];

// Recognize the queries that return the model's own documents, hydrated or
// lean, so those can be answered without inspecting the document type.
// In generic code only a match resolves, a mismatch stays deferred. The flag
// set by lean() is not generic, so it picks the comparison that can match.
type OwnDocs<
  Q,
  Raw,
  Hydrated,
  QueryRaw = QueryParts<Q>['raw'],
  Result = QueryResult<Q>,
  LeanRows = GetLeanResultType<QueryRaw, Hydrated[], 'find'>,
> = (Identical<QueryRaw, ModelRaw<Raw, Hydrated>> extends true ? true : Identical<QueryRaw, Raw>) extends true
  ? Q extends QueryLean<true>
    ? Identical<Result, LeanRows> extends true ? 'lean' : 'other'
    : Identical<Result, Hydrated[]> extends true
      ? 'hydrated'
      : Identical<Result, LeanRows> extends true ? 'lean' : 'other'
  : 'other';

type OwnLeanDoc<Q> = QueryResult<Q> extends (infer Doc)[] ? Doc & LeanId<Doc> : never;

/**
 * Hydrated document for a query. A hydrated query keeps its own (possibly populated) type;
 * a lean one is rebuilt from the model's hydrated type plus the paths typed by populate.
 */
type HydratedQueryDocType<
  Q,
  Raw,
  Hydrated,
  Paths = QueryPopulatedPaths<Q, Raw, Hydrated>,
> = OwnDocs<Q, Raw, Hydrated> extends 'hydrated' | 'lean'
  ? Hydrated
  : QueryDocType<Q> extends Document<any>
    ? QueryDocType<Q>
    // A populate registered after lean() can already carry its own lean option.
    : Projected<Q, Raw, WithPopulatedPaths<Hydrated, Paths | PlainPaths<Paths>>>;

/**
 * Plain document for a query. A lean query keeps its own shape (`lean<T>()`, populated paths);
 * a hydrated one becomes the plain form of the raw type plus the paths typed by populate.
 */
type LeanQueryDocType<
  Q,
  Raw,
  Hydrated,
  Doc = QueryDocType<Q>,
  Own = OwnDocs<Q, Raw, Hydrated>,
> = Own extends 'hydrated'
  ? LeanPaginateDocument<Raw>
  : Own extends 'lean'
    ? OwnLeanDoc<Q>
    : WithPopulatedPaths<
        unknown extends Doc
          ? Projected<Q, Raw, LeanPaginateDocument<Raw>>
          : Doc extends Document<any> ? Projected<Q, Raw, LeanPaginateDocument<Raw>> : Doc & LeanId<Doc>,
        PlainPaths<QueryPopulatedPaths<Q, Raw, Hydrated>>
      >;

type FallbackDoc<Q, Raw, Hydrated, Lean = InferredLean<Q>> =
  Lean extends true ? LeanQueryDocType<Q, Raw, Hydrated> : HydratedQueryDocType<Q, Raw, Hydrated>;

type InheritedDoc<
  Q,
  Raw,
  Hydrated,
  Doc = QueryDocType<Q>,
  Own = OwnDocs<Q, Raw, Hydrated>,
> = Own extends 'hydrated'
  ? Hydrated
  : Own extends 'lean'
    ? OwnLeanDoc<Q>
    : unknown extends Doc
      ? FallbackDoc<Q, Raw, Hydrated>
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

type PerCallDoc<Q, Raw, Hydrated, Lean> = Lean extends undefined
  ? InheritedDoc<Q, Raw, Hydrated>
  : Lean extends false ? Hydrated : LeanQueryDocType<Q, Raw, Hydrated>;

type ReplacedPopulation<Q, Raw, Hydrated, Lean> = OwnDocs<Q, Raw, Hydrated> extends 'hydrated' | 'lean'
  // The model's own query has no populated paths to take back.
  ? PerCallDoc<Q, Raw, Hydrated, Lean>
  : WithoutPopulation<
      PerCallDoc<Q, Raw, Hydrated, Lean>,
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

  distinct<Key extends string, Value = unknown, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q,
    field: Key,
    filter?: PaginateFilter<TRawDocType> | DistinctArgs<TRawDocType>[1],
    options?: DistinctOptions<DistinctArgs<TRawDocType>>,
    _?: null,
  ): DistinctQuery<Q, Key, Value>;

  // Prefer the native result over one inferred from an assignment context.
  lean<Q extends AnyQuery>(
    this: Q & UnprojectedQuery<Q>,
    value?: true | Extract<QueryOptions['lean'], object>,
    _?: null,
  ): QueryWithResult<Q, NativeLeanResult<Q>, QueryLean<true>>;

  lean<Result, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q & UnprojectedQuery<Q>,
    value?: true | Extract<QueryOptions['lean'], object>,
    _?: null,
  ): ExplicitLeanQuery<Q, Result>;

  // Early Mongoose 8 types treat even literal false as a lean request.
  lean<Q extends AnyQuery>(
    this: Q,
    value: false,
  ): QueryWithResult<
    Q,
    FindResult<Q, HydratedQueryDocType<Q, TRawDocType, THydratedDocumentType>>,
    QueryLean<false>
  >;

  lean<Q extends AnyQuery, Flag extends boolean>(
    this: Q,
    value: Flag & (boolean extends Flag ? unknown : never),
    _?: null,
  ): QueryWithResult<
    Q,
    FindResult<Q, DynamicDoc<Q, TRawDocType, THydratedDocumentType>>,
    QueryLean<boolean>
  >;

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
