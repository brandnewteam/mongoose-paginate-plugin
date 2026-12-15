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
  ReturnsNewDoc,
  Schema,
  SortOrder,
  UnpackedIntersection,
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

type PaginatePromise<T> = Promise<PaginateResult<T>>;

// A real Query constraint prevents an explicit paginate<Record<string, ...>>()
// from binding the query type parameter. Preserve explicit paginate<any>() too.
type AnyQuery = Query<any, any, any, any, any>;
type QueryPaginatePromise<Q, Doc> = PaginatePromise<0 extends 1 & Q ? any : Doc>;

type SameType<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Identical<A, B> = (<G>() => G extends A ? 1 : 2) extends <G>() => G extends B ? 1 : 2 ? true : false;

// Read the five parameters shared by every supported Query version through
// one native method. $where forwards the helpers, operation and projection
// and is unaffected by any of the overloads below.
type QueryParts<Q> = Q extends Pick<
  Query<unknown, infer Doc, infer Helpers, infer Raw, infer Op>,
  '$where'
>
  ? { doc: Doc; helpers: Helpers; raw: Raw; op: Op }
  : never;

type QueryItem<Result> = Result extends (infer Item)[] ? Item : NonNullable<Result>;
type QueryResult<Q> = Q extends { exec(): Promise<infer Result> } ? Result : never;

type DocumentResult<Op, Result> = Op extends 'find' | 'findOne'
  ? QueryItem<Result>
  : Op extends QueryOpThatReturnsDocument
    ? Result extends ModifyResult<infer Doc> ? Doc : NonNullable<Result>
    : never;

// Match the model's own queries before inspecting individual keys. This
// also resolves inside generic repositories where T is still unknown.
type ModelRaw<Raw, Hydrated> = QueryParts<
  ReturnType<Model<Raw, {}, {}, {}, Hydrated>['estimatedDocumentCount']>
>['raw'];

type OwnRaw<Q, Raw, Hydrated, Shape = QueryParts<Q>['raw']> =
  Identical<Shape, ModelRaw<Raw, Hydrated>> extends true ? true : Identical<Shape, Raw>;

type NativeMode<Q, Op = QueryParts<Q>['op'], Doc = QueryParts<Q>['doc'], Result = QueryResult<Q>> =
  Op extends QueryOpThatReturnsDocument
    ? Identical<Result, Doc[]> extends true ? undefined
      : Identical<Result, Doc | null> extends true ? undefined
      : Identical<Result, Doc> extends true ? undefined
      : DocumentResult<Op, Result> extends Omit<Document, '_id'> ? undefined : true
    : undefined;

// Mongoose carries helpers across operations that replace the query result.
// Only inspect the native document on entry. A subsequent transform, count
// or distinct cannot tell us whether the separate find should be lean.
declare const queryState: unique symbol;
export interface QueryState<Flag, Shape, HiddenId, Mapped, PathFlags = {}> {
  [queryState]: { flag: Flag; shape: Shape; hiddenId: HiddenId; mapped: Mapped; pathFlags: PathFlags };
}

type State<Q, Doc = QueryItem<QueryResult<Q>>> =
  Q extends QueryState<unknown, unknown, unknown, unknown, unknown> ? Q[typeof queryState] : {
    flag: NativeMode<Q>;
    shape: never;
    hiddenId: Doc extends Omit<Document, '_id'> ? '_id' extends keyof Doc ? never : '_id' : never;
    mapped: false;
    pathFlags: {};
  };
type Mode<Q> = State<Q>['flag'];
type LeanShape<Q> = State<Q>['shape'];

// Remove only the previous state. Omit would also bind polymorphic 'this'
// in the remaining query helpers.
type WithoutState<H> = H extends QueryState<infer F, infer S, infer I, infer M, infer P>
  ? H extends infer Rest & QueryState<F, S, I, M, P> ? Rest : H
  : H;

type UpdatedHelpers<Q, Flag, Shape, Mapped, PathFlags = State<Q>['pathFlags']> =
  WithoutState<QueryParts<Q>['helpers']> & QueryState<Flag, Shape, State<Q>['hiddenId'], Mapped, PathFlags>;

// Infer the entire options object. Inferring just "lean?: Flag" discards
// undefined for an optional false, which must keep the previous setting.
type Option<O, Key extends PropertyKey> = O extends unknown
  ? Key extends keyof O ? O[Key] : undefined
  : never;

type WithLean<O> = O & ('lean' extends keyof O ? unknown : never);
type LeanFlag<Value, Fallback> = Value extends undefined ? Fallback : Value extends false ? false : true;

// setOptions() runs first. An explicit chained or top-level lean is applied
// later by the plugin, in that order.
type PageMode<O, Inherited = undefined> = LeanFlag<Option<O, 'lean'>,
  LeanFlag<Inherited, LeanFlag<Option<Option<O, 'options'>, 'lean'>, false>>
>;

type QueryWithResult<
  Q,
  Result,
  Flag = Mode<Q>,
  Shape = LeanShape<Q>,
  Raw = QueryParts<Q>['raw'],
  Op = QueryParts<Q>['op'],
  Mapped = State<Q>['mapped'],
  PathFlags = State<Q>['pathFlags'],
  Helpers = UpdatedHelpers<Q, Flag, Shape, Mapped, PathFlags>,
> = Helpers & Query<Result, QueryParts<Q>['doc'], Helpers, Raw, Op>;

// Instantiate the native distinct method to preserve its version-specific
// handling of arrays, nested keys and unknown fields.
type DistinctArgs<T> = Parameters<Query<unknown, T, {}, T>['distinct']>;
type DistinctOptions<Args> = '2' extends keyof Args ? Args['2'] : never;
type DistinctQuery<
  Q,
  Key extends string,
  Value,
  Options,
  Helpers = UpdatedHelpers<Q, LeanFlag<Option<Options, 'lean'>, Mode<Q>>, never, false>,
> = Helpers & ReturnType<(
  query: Query<Awaited<Q>, QueryParts<Q>['doc'], Helpers, QueryParts<Q>['raw'], QueryParts<Q>['op']>,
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

// Mongoose copies lean to populate options when the path is registered.
// Cancelling lean on the parent later does not undo that copy.
type RegisteredFlags<Q, Paths, Flag> =
  Omit<State<Q>['pathFlags'], keyof Paths> & { [K in keyof Paths]: Flag };
type PopulatedRef<Ref, Lean> = Lean extends true ? PlainRef<Ref> : Ref;

// A per-call populate replaces the chained list. Retain the types of paths
// explicitly requested again. A broad list may also clear a reference.
type PopulationKeys<P> = P extends readonly (infer Item)[] ? PopulationKeys<Item>
  : P extends { path: infer Path } ? SelectKeys<Path> : SelectKeys<P>;

type PathLean<P, Key> = P extends readonly (infer Item)[] ? PathLean<Item, Key>
  : Key extends PopulationKeys<P> ? Option<Option<P, 'options'>, 'lean'> : never;

type ActivePaths<Paths, P, Lean, Flags, Keys = PopulationKeys<P>> =
  P extends undefined ? { [K in keyof Paths]: PopulatedRef<Paths[K], LeanFlag<Option<Flags, K>, Lean>> }
  : string extends Keys ? {} | { [K in keyof Paths]: PopulatedRef<Paths[K], boolean> }
  : { [K in keyof Paths as K extends Keys ? K : never]:
      PopulatedRef<Paths[K], LeanFlag<PathLean<P, K>, Lean>> };

type PopulateDoc<Doc, Paths> = Paths extends unknown ? WithPopulatedPaths<Doc, Paths> : never;

type Fields<T> = T extends unknown ? keyof T : never;
type QueryExclusions<Q, Raw, Shape = QueryParts<Q>['raw']> = unknown extends Shape ? never
  : Exclude<keyof Raw, Fields<Shape>> | Extract<State<Q>['hiddenId'], '_id'>;

type SelectKeys<S> = S extends readonly (infer Item)[] ? SelectKeys<Item>
  : S extends `${infer Head} ${infer Tail}` ? Head | SelectKeys<Tail> : S;
type ExcludedKeys<S> = S extends `-${infer Key}` ? Key : never;
type SelectedKeys<S> = S extends `-${string}` | `+${string}` | '' ? never : S;

type ObjectKeys<P, Excluded extends boolean> = {
  [K in keyof P]-?: (P[K] extends 0 | false ? true : false) extends Excluded ? K : never
}[keyof P];

type ProjectionExclusions<P, Raw, Keys = SelectKeys<P>> =
  P extends string | readonly string[]
    ? string extends Keys ? never
      : [SelectedKeys<Keys>] extends [never] ? ExcludedKeys<Keys>
      : Exclude<keyof Raw, SelectedKeys<Keys> | '_id'> | ExcludedKeys<Keys>
    : P extends object ? string extends keyof P ? never
      : [ObjectKeys<P, false>] extends [never] ? ObjectKeys<P, true>
      : Exclude<keyof Raw, ObjectKeys<P, false> | '_id'> | ObjectKeys<P, true>
    : never;

type Projection<O> = O extends { select: infer S } ? S : O extends { projection: infer P } ? P : undefined;
type Project<Doc, Missing extends PropertyKey> = [Missing] extends [never] ? Doc
  : Doc extends unknown ? Omit<Doc, Missing> : never;

type Row<Raw, Hydrated, Lean, Shape = never> = Lean extends true
  ? [Shape] extends [never] ? LeanPaginateDocument<Raw> : Shape & LeanId<Shape>
  : Hydrated;

// Keep the native version key when inheriting lean. Mapping the entire
// generic document via GetLeanResultType loses scalar fields in 8.7–8.8.
type QueryShape<Q, Raw, Native = GetLeanResultType<QueryParts<Q>['raw'], unknown, 'find'>> =
  [LeanShape<Q>] extends [never]
    ? Mode<Q> extends true ? LeanPaginateDocument<Raw> & Pick<Native, Extract<'__v', keyof Native>> : never
    : LeanShape<Q>;

type PopulatedRow<Q, Raw, Hydrated, Lean, P, Paths = QueryPopulatedPaths<Q, Raw, Hydrated>> =
  Lean extends unknown
    ? PopulateDoc<Row<Raw, Hydrated, Lean, LeanShape<Q>>, ActivePaths<Paths, P, Lean, State<Q>['pathFlags']>>
    : never;

// The paginated documents come from the model. Only projection, population,
// lean and an explicitly typed lean shape can change their type.
type QueryRow<Q, Raw, Hydrated, O = {}, Lean = PageMode<O, Mode<Q>>> =
  OwnRaw<Q, Raw, Hydrated> extends true
  ? Project<Row<Raw, Hydrated, Lean, QueryShape<Q, Raw>>,
      Projection<O> extends undefined ? Extract<State<Q>['hiddenId'], '_id'> : ProjectionExclusions<Projection<O>, Raw>>
  : Project<PopulatedRow<Q, Raw, Hydrated, Lean, Option<O, 'populate'>>,
      Projection<O> extends undefined ? QueryExclusions<Q, Raw> : ProjectionExclusions<Projection<O>, Raw>>;

type FindResult<Q, Doc, Op = QueryParts<Q>['op'], Result = QueryResult<Q>> =
  State<Q>['mapped'] extends true ? Result
  : Op extends 'find' ? Doc[]
  : Op extends 'findOne' ? Doc | Extract<Result, null>
  : Op extends QueryOpThatReturnsDocument
    ? Result extends ModifyResult<unknown> ? ModifyResult<Doc> : Doc | Extract<Result, null>
    : Result;

type NativeLeanResult<
  Q,
  Raw = QueryParts<Q>['raw'],
  Flags = State<Q>['pathFlags'],
  Paths = Pick<Raw, Extract<keyof Flags, keyof Raw>>,
  Doc = [LeanShape<Q>] extends [never] ? GetLeanResultType<Raw, unknown, 'find'> : LeanShape<Q>,
> = FindResult<Q, Project<
  WithPopulatedPaths<Doc, ActivePaths<Paths, undefined, true, Flags>>,
  Extract<State<Q>['hiddenId'], '_id'>
>>;

type PopulatedQuery<
  Q, Paths, Flag = Mode<Q>,
  Refs = { [K in keyof Paths]: PopulatedRef<Paths[K], Flag> },
> = QueryWithResult<Q,
  State<Q>['mapped'] extends true ? QueryResult<Q>
    : QueryParts<Q>['op'] extends QueryOpThatReturnsDocument ? UnpackedIntersection<QueryResult<Q>, Refs>
    : QueryResult<Q>,
  Mode<Q>, LeanShape<Q>, UnpackedIntersection<QueryParts<Q>['raw'], Paths>,
  QueryParts<Q>['op'], State<Q>['mapped'], RegisteredFlags<Q, Paths, Flag>>;

type SelectedQuery<Q, Raw, Selection> = [keyof Selection] extends [never] ? Q
  : QueryWithResult<Q,
      FindResult<Q, Project<QueryItem<QueryResult<Q>>, Exclude<keyof Raw, keyof Selection>>>,
      Mode<Q>, LeanShape<Q>, Selection>;

type ChainedFind<Q, Raw, Hydrated, Op, O, Flag = LeanFlag<Option<O, 'lean'>, Mode<Q>>,
  Doc = QueryRow<Q, Raw, Hydrated, {}, LeanFlag<Flag, false>>> =
  QueryWithResult<Q, Op extends 'find' ? Doc[] : Doc | null, Flag, LeanShape<Q>, QueryParts<Q>['raw'], Op, false>;

/** Schema query helpers registered by the plugin. */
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
  ): QueryWithResult<Q, Mapped, Mode<Q>, LeanShape<Q>, QueryParts<Q>['raw'], QueryParts<Q>['op'], true>;

  orFail<Q extends AnyQuery>(
    this: Q,
    err?: Parameters<Query<unknown, TRawDocType>['orFail']>[0],
    _?: null,
  ): QueryWithResult<Q, NonNullable<Awaited<Q>>>;

  countDocuments<Q extends AnyQuery, const O extends QueryOptions<TRawDocType> | undefined = undefined>(
    this: Q,
    filter?: PaginateFilter<TRawDocType>,
    options?: O,
    _?: null,
  ): QueryWithResult<Q, number, LeanFlag<Option<O, 'lean'>, Mode<Q>>, never, QueryParts<Q>['raw'], 'countDocuments', false>;

  // Changing operation must not reset ResultType to the model's full
  // hydrated document or discard a later lean(false).
  find<Q extends AnyQuery, const O extends QueryOptions<TRawDocType> | null | undefined = undefined>(
    this: Q,
    filter?: PaginateFilter<TRawDocType>,
    projection?: ProjectionType<TRawDocType> | null,
    options?: O,
    _?: null,
  ): ChainedFind<Q, TRawDocType, THydratedDocumentType, 'find', O>;

  findOne<Q extends AnyQuery, const O extends QueryOptions<TRawDocType> | null | undefined = undefined>(
    this: Q,
    filter?: PaginateFilter<TRawDocType>,
    projection?: ProjectionType<TRawDocType> | null,
    options?: O,
    _?: null,
  ): ChainedFind<Q, TRawDocType, THydratedDocumentType, 'findOne', O>;

  select<Selection extends { [K in keyof TRawDocType]?: unknown } = {}, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q,
    selection: Parameters<Query<unknown, TRawDocType>['select']>[0],
    _?: null,
  ): SelectedQuery<Q, TRawDocType, Selection>;

  // Preserve the actual instance methods when merging paths on a rebuilt
  // query. Mongoose 8.0 has no sixth Query parameter to pass them through.
  populate<Paths = {}, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q,
    options: PopulateOptions & { options: { lean: true | object } },
    _?: null,
  ): PopulatedQuery<Q, Paths, true>;

  populate<Paths = {}, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q,
    options: PopulateOptions & { options: { lean: false } },
    _?: null,
  ): PopulatedQuery<Q, Paths, false>;

  populate<Paths = {}, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q,
    options: PopulateOptions & { options: { lean: boolean } },
    _?: null,
  ): PopulatedQuery<Q, Paths, boolean>;

  populate<Paths = {}, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q,
    path: PaginatePopulate,
    select?: unknown,
    model?: string | Model<unknown>,
    match?: unknown,
    _?: null,
  ): PopulatedQuery<Q, Paths>;

  distinct<
    Key extends string,
    Value = unknown,
    Q extends AnyQuery = Extract<this, AnyQuery>,
    const Options extends DistinctOptions<DistinctArgs<TRawDocType>> | undefined = undefined,
  >(
    this: Q,
    field: Key,
    filter?: PaginateFilter<TRawDocType> | DistinctArgs<TRawDocType>[1],
    options?: Options,
    _?: null,
  ): DistinctQuery<Q, Key, Value, Options>;

  lean<Q extends AnyQuery>(
    this: Q,
    value: undefined,
    _?: null,
  ): QueryWithResult<Q, FindResult<Q, QueryRow<Q, TRawDocType, THydratedDocumentType, {}, false>>, undefined, never>;

  lean<Q extends AnyQuery>(
    this: Q,
    value?: true | Extract<QueryOptions['lean'], object>,
    _?: null,
  ): QueryWithResult<Q, NativeLeanResult<Q>, true>;

  lean<Result, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q,
    value?: true | Extract<QueryOptions['lean'], object>,
    _?: null,
  ): QueryWithResult<Q, Result | Extract<Awaited<Q>, null>, true, QueryItem<Result>>;

  lean<Q extends AnyQuery>(
    this: Q,
    value: false,
  ): QueryWithResult<Q, FindResult<Q, QueryRow<Q, TRawDocType, THydratedDocumentType, {}, false>>, false, never>;

  lean<Q extends AnyQuery, Flag extends boolean>(
    this: Q,
    value: Flag & (boolean extends Flag ? unknown : never),
    _?: null,
  ): QueryWithResult<Q, FindResult<Q, QueryRow<Q, TRawDocType, THydratedDocumentType, {}, boolean>>, boolean>;

  setOptions<Q extends AnyQuery, const O extends QueryOptions<TRawDocType>>(
    this: Q,
    options: WithLean<O>,
    overwrite?: boolean,
    _?: null,
  ): QueryWithResult<Q,
    FindResult<Q, QueryRow<Q, TRawDocType, THydratedDocumentType, O>>,
    LeanFlag<Option<O, 'lean'>, Mode<Q>>>;

  paginate<TCustomResult = Record<string, any>>(
    this: QueryWithHelpers<any, any, any, any>,
    options: Omit<PaginateOptions<TRawDocType>, 'customLabels'> & {
      customLabels: CustomLabels;
    },
  ): Promise<TCustomResult>;

  paginate<TQuery extends AnyQuery, const O extends PaginateOptions<TRawDocType> | undefined = undefined>(
    this: TQuery,
    options?: O,
  ): QueryPaginatePromise<TQuery, QueryRow<TQuery, TRawDocType, THydratedDocumentType, O>>;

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

// Start the same tracking when options are supplied to a model operation.
// Put the helpers first so lean(false) on a count or distinct query still
// returns a number or a list of field values when executed directly.
type ModelQuery<Raw, Helpers, Hydrated, O, Op, Result, HiddenId = never,
  H = Helpers & QueryState<LeanFlag<Option<O, 'lean'>, undefined>, never, HiddenId, false>> =
  H & Query<Result, Hydrated, H, Raw, Op>;

// Keep native query results separate from the page (including metadata,
// nullability, and the absence of the plugin's optional id on direct reads).
type ReadDoc<Raw, Hydrated, Lean> = Lean extends true ? GetLeanResultType<Raw, unknown, 'find'> : Hydrated;
type ReadResult<Doc, Op, O> = Op extends 'find' ? Doc[]
  : Op extends 'findOne' ? Doc | null
  : O extends { includeResultMetadata: true } ? ModifyResult<Doc>
  : O extends { upsert: true } & ReturnsNewDoc ? Doc
  : Doc | null;

type ModelRead<Raw, Helpers, Hydrated, Op, O, P = Projection<O>,
  Missing extends PropertyKey = ProjectionExclusions<P, Raw>,
  Shape = ModelRaw<Raw, Hydrated>,
  Doc = Project<ReadDoc<Shape, Hydrated, LeanFlag<Option<O, 'lean'>, false>>, Missing>,
> = ModelQuery<Project<Shape, Missing>, Helpers, Hydrated, O, Op, ReadResult<Doc, Op, O>, Extract<Missing, '_id'>>;

type ModelDistinctValues<Raw, Key extends string> = Awaited<ReturnType<(
  model: Model<Raw>,
) => ReturnType<typeof model.distinct<Key>>>>;

// Older versions do not track _id exclusions in the native find result.
type WithoutId<Raw> = ProjectionType<Raw> & { _id: 0 | false };

type ModelOperations<Raw, Helpers, Methods, Virtuals, Hydrated, SchemaType> = {
  // When the caller supplies the schema type, let Mongoose infer its
  // schema-level lean default from the native overloads.
  find(
    this: 0 extends 1 & SchemaType ? unknown : never,
    filter?: PaginateFilter<Raw>,
  ): ModelQuery<ModelRaw<Raw, Hydrated>, Helpers, Hydrated, undefined, 'find', Hydrated[]>;

  findOne(
    this: 0 extends 1 & SchemaType ? unknown : never,
    filter?: PaginateFilter<Raw>,
  ): ModelQuery<ModelRaw<Raw, Hydrated>, Helpers, Hydrated, undefined, 'findOne', Hydrated | null>;

  find<const P extends WithoutId<Raw>, const O extends QueryOptions<Raw> | undefined = undefined>(
    filter: PaginateFilter<Raw>,
    projection: P,
    options?: O,
  ): ModelRead<Raw, Helpers, Hydrated, 'find', O, P>;

  findOne<const P extends WithoutId<Raw>, const O extends QueryOptions<Raw> | undefined = undefined>(
    filter: PaginateFilter<Raw>,
    projection: P,
    options?: O,
  ): ModelRead<Raw, Helpers, Hydrated, 'findOne', O, P>;

  distinct<Key extends string, const O extends DistinctOptions<Parameters<Model<Raw>['distinct']>> | undefined = undefined>(
    field: Key,
    filter?: PaginateFilter<Raw>,
    options?: O,
  ): ModelQuery<Raw, Helpers, Hydrated, O, 'distinct', ModelDistinctValues<Raw, Key>>;

  countDocuments<const O extends Parameters<Model<Raw>['countDocuments']>[1] = undefined>(
    filter?: PaginateFilter<Raw>,
    options?: O,
  ): ModelQuery<Raw, Helpers, Hydrated, O, 'countDocuments', number>;

  find<const P extends ProjectionType<Raw> | null | undefined, const O extends QueryOptions<Raw>>(
    filter: PaginateFilter<Raw>,
    projection: P,
    options: WithLean<O>,
  ): ModelRead<Raw, Helpers, Hydrated, 'find', O, P extends null | undefined ? Projection<O> : P>;

  findOne<const P extends ProjectionType<Raw> | null | undefined, const O extends QueryOptions<Raw>>(
    filter: PaginateFilter<Raw>,
    projection: P,
    options: WithLean<O>,
  ): ModelRead<Raw, Helpers, Hydrated, 'findOne', O, P extends null | undefined ? Projection<O> : P>;

  findOneAndUpdate<const O extends QueryOptions<Raw>>(
    filter: PaginateFilter<Raw>,
    update: Parameters<Model<Raw>['findOneAndUpdate']>[1],
    options: WithLean<O>,
  ): ModelRead<Raw, Helpers, Hydrated, 'findOneAndUpdate', O>;

  findOneAndReplace<const O extends QueryOptions<Raw>>(
    filter: PaginateFilter<Raw>,
    replacement: Parameters<Model<Raw>['findOneAndReplace']>[1],
    options: WithLean<O>,
  ): ModelRead<Raw, Helpers, Hydrated, 'findOneAndReplace', O>;

  findOneAndDelete<const O extends QueryOptions<Raw>>(
    filter: PaginateFilter<Raw>,
    options: WithLean<O>,
  ): ModelRead<Raw, Helpers, Hydrated, 'findOneAndDelete', O>;
} & Model<Raw, Helpers, Methods, Virtuals, Hydrated, SchemaType>;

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
> extends ModelOperations<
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
    query?: PaginateFilter<TRawDocType>,
  ): PaginatePromise<THydratedDocumentType>;

  paginate<
    Filter extends PaginateFilter<TRawDocType> | undefined,
    const O extends PaginateOptions<TRawDocType> | undefined,
  >(
    query: Filter,
    options: O,
  ): PaginatePromise<Project<
    Row<TRawDocType, THydratedDocumentType, PageMode<O>>,
    ProjectionExclusions<Projection<O>, TRawDocType>
  >>;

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
