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

// Hide a result from inference until the options are known. Inferring the
// options from an annotated variable or return type instead makes TypeScript
// expand every possible option and give up with "union type too complex".
type Settled<Result, O> = [Result][O extends unknown ? 0 : never];

type SameType<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
// Two types are identical when `Same<A>` is assignable to `Same<B>`. Unlike a
// plain `extends`, the comparison also resolves for matching types that are
// still generic. Compare with several candidates at once, as a union: checks
// made one after the other stay unresolved in generic code once the first fails.
type Same<T> = <G>() => G extends T ? 1 : 2;

// If H is still generic, inspecting H & Query<...> in a conditional type
// defers the entire lookup. Let lean() and paginate() infer these parameters
// from a type-only property instead. Keep H separate from the query state
// so the next query can expose the same helpers with a new state.
declare const receiver: unique symbol;
declare const queryParts: unique symbol;
interface QueryReceiver<Q> { [receiver]?: Q }
interface ModelHelpers<Helpers, Schema, Doc> {
  [queryModel]: { raw: Schema; doc(): Doc; helpers: Helpers };
}
interface QueryInfo<Result = unknown, Doc = unknown, Helpers = unknown, Raw = unknown, Op = unknown, Schema = unknown> {
  [queryParts]: { doc: Doc; helpers: ModelHelpers<Helpers, Schema, Doc>; raw: Raw; op: Op };
  exec(): Promise<Result>;
}
type QueryInput = AnyQuery | QueryInfo;

// For native queries, $where forwards the helpers, operation and projection
// and is unaffected by any of the overloads below.
type QueryParts<Q> = Q extends QueryInfo ? Q[typeof queryParts]
  : Q extends Pick<Query<unknown, infer Doc, infer Helpers, infer Raw, infer Op>, '$where'>
    ? { doc: Doc; helpers: Helpers; raw: Raw; op: Op }
    : never;

type QueryItem<Result> = Result extends (infer Item)[] ? Item : NonNullable<Result>;
type QueryResult<Q> = Q extends { exec(): Promise<infer Result> } ? Result : never;

// Same result as NonNullable, which is `T & {}`. Intersecting a named document
// again drops the name that keeps it portable in emitted declarations, so an
// object is returned as it is.
type WithoutNull<T> = T extends null | undefined ? never : T extends object ? T : T & {};

type DocumentResult<Op, Result> = Op extends 'find' | 'findOne'
  ? QueryItem<Result>
  : Op extends QueryOpThatReturnsDocument
    ? Result extends ModifyResult<infer Doc> ? Doc : NonNullable<Result>
    : never;

type ModelRaw<Raw, Hydrated> = QueryParts<
  ReturnType<Model<Raw, {}, {}, {}, Hydrated>['estimatedDocumentCount']>
>['raw'];

// Structural equality alone also accepts a selection missing an optional
// field. Compare both the type and its keys in one step so that the check
// still resolves inside generic repositories.
type OwnRaw<Q, Raw, Hydrated, Shape = QueryParts<Q>['raw'], Own = ModelRaw<Raw, Hydrated>> =
  Same<[Shape, keyof Shape]> extends Same<[Own, keyof Own]> | Same<[Raw, keyof Raw]> ? true : false;

// A query read from emitted declarations carries the raw type of the Mongoose
// version that produced them. Recent versions add `_id` and `__v` to the
// model's raw type and no longer to the lean result, so a raw type written by
// an older version would lose both. For selections and populated paths,
// supply only missing metadata from the installed model. Restoring the
// entire model here would also restore excluded fields and replace refs.
// The query's projection still runs after the native lean mapping.
// Look up each key with a conditional of its own. While Raw is a type
// parameter the keys of Own are unknown, and one mapped type over those keys
// would hide the selected fields from Mongoose's lean mapping.
type LeanRaw<Q, Raw, Hydrated, Shape = QueryParts<Q>['raw'], Own = ModelRaw<Raw, Hydrated>> =
  OwnRaw<Q, Raw, Hydrated, Shape> extends true ? Own
  : Shape & LeanMetadata<Shape, Own, '_id'> & LeanMetadata<Shape, Own, '__v'>;
export type LeanMetadata<Shape, Own, Key extends PropertyKey> =
  Key extends keyof Shape ? unknown : Key extends keyof Own ? Pick<Own, Key> : unknown;

type NativeMode<Q, Op = QueryParts<Q>['op'], Doc = QueryParts<Q>['doc'], Result = QueryResult<Q>> =
  Op extends QueryOpThatReturnsDocument
    ? Same<Result> extends Same<Doc[]> | Same<Doc | null> | Same<Doc> ? undefined
      : DocumentResult<Op, Result> extends Omit<Document, '_id'> ? undefined : true
    : undefined;

// Mongoose carries helpers across operations that replace the query result.
// Only inspect the native document on entry. A subsequent transform, count
// or distinct cannot tell us whether the separate find should be lean.
declare const queryState: unique symbol;
export interface QueryState<Flag, Shape, HiddenId, Mapped, PathFlags = {}, Projection = undefined> {
  [queryState]: { flag: Flag; shape: Shape; hiddenId: HiddenId; mapped: Mapped; pathFlags: PathFlags; projection: Projection };
}

// Reassigning lean(false) to a hydrated query is safe. Enabling lean must
// change the type even when the direct result is still e.g. string[].
type Boxed<Flag> = [Flag] extends [undefined] ? { lean?: false } : { lean: Flag };
type Unboxed<Box> = Box extends { lean: infer Flag } ? Flag : undefined;

// Keep an explicit false distinguishable from the unset mode after a
// reassignment. It takes precedence over nested execution options. Named
// interfaces let consumers emit declarations for their exported queries.
declare const disabled: unique symbol;
export interface LeanDisabled { [disabled]: true }
export interface LeanUnset { [disabled]?: never }

// Keep overloads with a polymorphic `this` together. Otherwise TypeScript
// combines the overloads of each union member and drops explicit generics
// such as lean<Result>() or populate<Paths>().
type Overloaded = 'lean' | 'populate' | 'select' | 'distinct' | 'transform';
type QueryOverloads<Base> = Pick<Base, keyof Base & Overloaded>;

// Leave the unset branch unmarked so both branches can infer a common
// receiver. A reassignment to lean(false) still narrows to LeanDisabled.
type QueryContext<Result, Doc, Helpers, Raw, Op, Marker, S, Schema> = [S] extends [never] ? {}
  : QueryReceiver<QueryInfo<Result, Doc, Helpers, Raw, Op, Schema> & S &
      (Marker extends LeanDisabled ? LeanDisabled : {})>;
type WithState<Helpers, S> = [S] extends [never] ? Helpers : Helpers & S;
type LeanMarker<Flag> = [Flag] extends [false] ? LeanDisabled : {};

// Name each intersection separately. A method returning `this` (e.g. sort)
// can distribute the union again. A name on the union alone would then
// expose the producer's full Query signature, whose arity varies by version.
type QueryBody<Result, Doc, Helpers, Raw, Op> = Helpers & Query<Result, Doc, Helpers, Raw, Op>;
export type DefaultPaginateQuery<Result, Doc, Helpers, Raw, Op, Marker, S = never, Schema = Raw> =
  QueryOverloads<QueryBody<Result, Doc, WithState<Helpers, S>, Raw, Op>> &
  QueryBody<Result, Doc, WithState<Helpers, S>, Raw, Op> & Marker &
  QueryContext<Result, Doc, Helpers, Raw, Op, Marker, S, Schema>;

export type PaginateQuery<Result, Doc, Helpers, Raw, Op, Flag, S = never, Schema = Raw> =
  QueryBody<Result, Doc, WithState<Helpers, S>, Raw, Op> & LeanMarker<Flag> &
  QueryContext<Result, Doc, Helpers, Raw, Op, LeanMarker<Flag>, S, Schema>;

type Tracked<Result, Doc, Helpers, Raw, Op, Flag, S = never, Schema = Raw> = [Flag] extends [undefined]
  ? DefaultPaginateQuery<Result, Doc, Helpers, Raw, Op, LeanUnset, S, Schema>
    | DefaultPaginateQuery<Result, Doc, Helpers, Raw, Op, LeanDisabled, S, Schema>
  : PaginateQuery<Result, Doc, Helpers, Raw, Op, Flag, S, Schema>;

type State<Q, Doc = QueryItem<QueryResult<Q>>> =
  Q extends QueryState<unknown, unknown, unknown, unknown, unknown, unknown> ? Q[typeof queryState] : {
    flag: Boxed<NativeMode<Q>>;
    shape: never;
    hiddenId: NativeHiddenId<Doc>;
    mapped: false;
    pathFlags: {};
    projection: undefined;
  };
// Recent Mongoose versions drop `_id` from the result of a typed projection.
// The first check is boxed so that it also resolves in generic code, where
// the hydrated document is still a deferred type but is known to have `_id`.
type NativeHiddenId<Doc> = { doc: Doc } extends { doc: { _id: unknown } } ? never
  : Doc extends Omit<Document, '_id'> ? '_id' extends keyof Doc ? never : '_id' : never;
type Mode<Q> = [Q] extends [LeanDisabled] ? false : Unboxed<State<Q>['flag']>;
type LeanShape<Q> = State<Q>['shape'];

// Remove only the previous state. Omit would also bind polymorphic 'this'
// in the remaining query helpers.
type WithoutState<H> = H extends QueryState<infer F, infer S, infer I, infer M, infer P, infer S0>
  ? H extends infer Rest & QueryState<F, S, I, M, P, S0> ? Rest : H
  : H;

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
  P = State<Q>['projection'],
  HiddenId = State<Q>['hiddenId'],
  S = QueryState<Boxed<Flag>, Shape, HiddenId, Mapped, PathFlags, P>,
  H = QueryParts<Q>['helpers'],
> = H extends ModelHelpers<infer Helpers, infer Schema, unknown>
  ? Tracked<Result, QueryParts<Q>['doc'], Helpers, Raw, Op, Flag, S, Schema>
  : Tracked<Result, QueryParts<Q>['doc'], WithoutState<H> & S, Raw, Op, Flag>;

// Instantiate the native distinct method to preserve its version-specific
// handling of arrays, nested keys and unknown fields. Only take its values,
// then rebuild the query with the same portable types as other operations.
type DistinctArgs<T> = Parameters<Query<unknown, T, {}, T>['distinct']>;
type DistinctOptions<Args> = '2' extends keyof Args ? Args['2'] : never;
type DistinctValues<Doc, Key extends string, Value> = Awaited<ReturnType<(
  query: Query<unknown, Doc>,
) => ReturnType<typeof query.distinct<Key, Value>>>>;
type DistinctQuery<Q, Key extends string, Value, Options> = QueryWithResult<Q,
  DistinctValues<QueryParts<Q>['doc'], Key, Value>,
  LeanFlag<Option<Options, 'lean'>, Mode<Q>>, never, QueryParts<Q>['raw'], 'distinct', false>;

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
  : Exclude<keyof Raw, Fields<Shape> | '_id'>;

type SelectKeys<S> = S extends readonly (infer Item)[] ? SelectKeys<Item>
  : S extends `${infer Head} ${infer Tail}` ? Head | SelectKeys<Tail> : S;

// Normalize the two syntaxes before combining a projection with select().
// A '+' only forces a schema-excluded path. On a normal path it has no
// effect, so it cannot make that key mandatory in an inclusive selection.
type Selection<S> = S extends string | readonly string[] ? StringSelection<SelectKeys<S>>
  : S extends object ? S : {};

type StringSelection<Keys> = string extends Keys ? {} : {
  [K in Extract<Keys, string> as K extends `${'+' | '-'}${infer Name}` ? Name : K extends '' ? never : K]:
    K extends `-${string}` ? 0 : K extends `+${string}` ? '+' : 1
};

type WithSelection<P, O> = O extends { select: infer S }
  ? P extends undefined ? S : Selection<P> & Selection<S>
  : P;

// executePaginate calls find(filter, projection), setOptions(options), then
// select(). A projection in setOptions replaces the initial one.
type Projection<O, Execution = Option<O, 'options'>> = WithSelection<WithSelection<
  Execution extends { projection: infer P } ? P : O extends { projection: infer P } ? P : undefined,
  Execution
>, O>;

// $slice and $meta by themselves leave other fields in place. A wide number
// or boolean may instead select just that field, or exclude it.
type ProjectionKind<V> = [V] extends [0 | false] ? 'exclude'
  : [V] extends [1 | true | { $elemMatch: unknown }] ? 'include'
  : [V] extends [{ $slice: unknown } | { $meta: unknown }] ? 'operator'
  : [V] extends ['+'] ? 'force' : 'unknown';

type ObjectKeys<P, Kind> = {
  [K in keyof P]-?: ProjectionKind<P[K]> extends Kind ? K : never
}[keyof P];

type TopKey<K> = K extends `${infer Head}.${string}` ? Head : K;
type DirectKey<K> = K extends `${string}.${string}` ? never : K;
type Subpaths<Paths, K> = K extends string ? Paths extends `${K}.${infer Tail}` ? Tail : never : never;

// Apply a dotted selection at the level where each field lives. A mapped
// array preserves its element type, including nulls and optional properties.
type Nested<Doc, Paths, Include extends boolean> =
  [Paths] extends [never] ? Doc
  : Doc extends readonly unknown[] ? { [I in keyof Doc]: Nested<Doc[I], Paths, Include> }
  : Doc extends object ? NestedFields<Doc, Paths, Include>
  : Doc;

// A projected document has to keep a name that consumers can refer to. When
// they emit declarations for an exported query or page, TypeScript writes
// `NestedFields<...>` or `IncludedFields<...>` through the `/types` entry
// point. An anonymous or unexported type is written out member by member
// instead, and a hydrated document is too large for that (TS7056).
export type NestedFields<Doc, Paths, Include extends boolean> = {
  [K in keyof Doc as Include extends true ? K extends TopKey<Paths> ? K : never
    : K extends Paths ? never : K]: Nested<Doc[K], Subpaths<Paths, K>, Include>
};

type PickFields<Doc, K> = Pick<Doc, K & keyof Doc>;

// Map over `keyof Doc` directly. Unlike Omit, this still shows the selected
// fields of a lean document whose schema is a type parameter. The export
// lets emitted declarations refer to the type by name (see NestedFields).
export type OptionalId<Doc, Missing extends PropertyKey = never> =
  { [K in keyof Doc as Exclude<K, Missing | '_id'>]: Doc[K] } &
  { [K in keyof Doc as Extract<K, Exclude<'_id', Missing>>]?: Doc[K] };

// A runtime field list may include '-_id'. Carry that uncertainty separately
// from known exclusions so that only the identifier needs narrowing.
type Project<Doc, Missing extends PropertyKey, HiddenId = never> =
  [Missing | HiddenId] extends [never] ? Doc
  : Doc extends unknown
    ? 'optional' extends HiddenId
      ? OptionalId<Doc, Missing>
      : Omit<Doc, Missing | Extract<HiddenId, '_id'>>
    : never;

// Pick the known fields directly. Computing only the complement of keyof T
// would hide these fields and Mongoose methods inside a generic repository.
export type IncludedFields<Doc, Raw, Keys extends PropertyKey, Excluded extends PropertyKey, Optional extends PropertyKey,
  Paths = Extract<Keys, `${string}.${string}`>,
> =
  PickFields<Doc, DirectKey<Keys> | Exclude<'_id', Excluded>> &
  PickFields<Doc, Exclude<keyof Document, '_id'>> &
  Omit<Doc, keyof Raw | '_id' | '__v' | Excluded | Optional | TopKey<Keys>> &
  Nested<PickFields<Doc, TopKey<Paths>>, Paths, true> &
  Partial<PickFields<Doc, Exclude<Optional, Keys | Excluded>>>;

type ProjectFields<Doc, Raw, P,
  In extends PropertyKey = ObjectKeys<P, 'include'>,
  Out extends PropertyKey = ObjectKeys<P, 'exclude'>,
  Unknown extends PropertyKey = ObjectKeys<P, 'unknown'>,
> = string extends keyof P ? Doc
  : [In] extends [never]
    ? [Unknown] extends [never] ? Nested<Doc, Out, false>
      : Nested<Omit<Doc, keyof Raw> & Partial<PickFields<Doc, keyof Raw>>, Out, false>
    : IncludedFields<Doc, Raw, In | ObjectKeys<P, 'operator'>, Out, TopKey<Unknown | ObjectKeys<P, 'force'>>>;

// Distribute both a conditional selection and a possible lean/hydrated
// union. Wait for the projection before trying to infer the result.
type ApplyProjection<Doc, Raw, P> = P extends undefined ? Doc
  : Settled<Doc extends unknown ? ProjectFields<Doc, Raw, Selection<P>> : never, P>;

type Row<Raw, Hydrated, Lean, Shape = never> = Lean extends true
  ? [Shape] extends [never] ? LeanPaginateDocument<Raw> : Shape & LeanId<Shape>
  : Hydrated;

// Keep the native version key on lean pages. Mapping the entire
// generic document via GetLeanResultType loses scalar fields in 8.7–8.8.
type QueryShape<Q, Raw, Hydrated, Native = GetLeanResultType<LeanRaw<Q, Raw, Hydrated>, unknown, 'find'>> =
  [LeanShape<Q>] extends [never]
    ? LeanPaginateDocument<Raw> & Pick<Native, Extract<'__v', keyof Native>>
    : LeanShape<Q>;

type PopulatedRow<Q, Raw, Hydrated, Lean, P, Paths = QueryPopulatedPaths<Q, Raw, Hydrated>> =
  Lean extends unknown
    ? PopulateDoc<Row<Raw, Hydrated, Lean, QueryShape<Q, Raw, Hydrated>>, ActivePaths<Paths, P, Lean, State<Q>['pathFlags']>>
    : never;

// The paginated documents come from the model. Only projection, population,
// lean and an explicitly typed lean shape can change their type.
type QueryRow<Q, Raw, Hydrated, O = {}, Lean = PageMode<O, Mode<Q>>, P = Projection<O>,
  HiddenId = P extends undefined ? State<Q>['hiddenId'] : never,
> =
  ApplyProjection<OwnRaw<Q, Raw, Hydrated> extends true
    ? Project<Row<Raw, Hydrated, Lean, QueryShape<Q, Raw, Hydrated>>, never, HiddenId>
    : Project<PopulatedRow<Q, Raw, Hydrated, Lean, Option<O, 'populate'>>,
        P extends undefined ? QueryExclusions<Q, Raw> : never, HiddenId>,
    Raw, P extends undefined ? State<Q>['projection'] : P>;

type FindResult<Q, Doc, Op = QueryParts<Q>['op'], Result = QueryResult<Q>> =
  State<Q>['mapped'] extends true ? Result
  : Op extends 'find' ? Doc[]
  : Op extends 'findOne' ? Doc | Extract<Result, null>
  : Op extends QueryOpThatReturnsDocument
    ? Result extends ModifyResult<unknown> ? ModifyResult<Doc> : Doc | Extract<Result, null>
    : Result;

// Emitting an inline schema or methods object creates a separate type for
// each union member. Read the model from the receiver so lean() and paginate()
// still have a common inferred return signature after declaration emit.
declare const queryModel: unique symbol;
type QueryModel<Q extends QueryInput> = NonNullable<QueryParts<Q>['helpers'][typeof queryModel]>;

// Keep a named row in emitted declarations while the options or selection
// are generic. Expanding the unresolved projection hits TS5088 and TS7056.
// The tuple only defers evaluation. Keep Projection<O> itself in the result:
// inferring a fresh P loses exclusions inside a generic function's body.
export type ModelPageRow<Raw, Hydrated, O> = [Projection<O>] extends [unknown]
  ? ApplyProjection<Row<Raw, Hydrated, PageMode<O>>, Raw, Projection<O>>
  : never;

// Pass only the model and query state to the deferred row. Capturing the
// receiver would expose the producer's version of QueryWithHelpers.
type InferredQueryRow<Q extends QueryInput, O> = QueryPageRow<
  QueryModel<Q>['raw'], ReturnType<QueryModel<Q>['doc']>, O, QueryParts<Q>['raw'], Mode<Q>, State<Q>
>;
export type QueryPageRow<Raw, Hydrated, O, Shape, Flag, S> = [Projection<O>] extends [unknown]
  ? QueryRow<QueryInfo<unknown, Hydrated, {}, Shape> & { [queryState]: S }, Raw, Hydrated, O, PageMode<O, Flag>>
  : never;

type NativeLeanResult<
  Q extends QueryInput,
  Raw = QueryParts<Q>['raw'],
  Flags = State<Q>['pathFlags'],
  Paths = Pick<Raw, Extract<keyof Flags, keyof Raw>>,
  Doc = [LeanShape<Q>] extends [never]
    ? GetLeanResultType<LeanRaw<Q, QueryModel<Q>['raw'], QueryParts<Q>['doc']>, unknown, 'find'>
    : LeanShape<Q>,
> = FindResult<Q, Project<
  ApplyProjection<WithPopulatedPaths<Doc, ActivePaths<Paths, undefined, true, Flags>>, Raw, State<Q>['projection']>,
  never, State<Q>['hiddenId']
>>;

// Keep the inherited query out of contextual inference when the caller
// annotates the direct result or assigns lean(false) back to the query.
type ChangedLean<Q, Raw, Hydrated, Value, Shape = never> = Settled<QueryWithResult<Q,
  FindResult<Q, QueryRow<Q, Raw, Hydrated, {}, LeanFlag<Value, false>>>,
  LeanFlag<Value, undefined>, Shape>, Q>;

// Without typed paths nothing changes, so return the query itself, as Mongoose
// does. This also keeps `query = query.populate(path)` and generic code working.
type PopulatedQuery<
  Q, Paths, Flag = Mode<Q>, Flags = RegisteredFlags<Q, Paths, Flag>,
  Refs = { [K in keyof Paths]: PopulatedRef<Paths[K], Option<Flags, K>> },
> = [keyof Paths] extends [never] ? Q : QueryWithResult<Q,
  State<Q>['mapped'] extends true ? QueryResult<Q>
    : QueryParts<Q>['op'] extends QueryOpThatReturnsDocument ? UnpackedIntersection<QueryResult<Q>, Refs>
    : QueryResult<Q>,
  Mode<Q>, LeanShape<Q>, UnpackedIntersection<QueryParts<Q>['raw'], Paths>,
  QueryParts<Q>['op'], State<Q>['mapped'], Flags>;

// Mongoose replaces the options for a path when it is populated again,
// even if the second call does not declare its own document type.
type RepopulatedQuery<
  Q, P, Raw = QueryParts<Q>['raw'], Flags = State<Q>['pathFlags'],
  Keys extends keyof Raw = Extract<keyof Flags, keyof Raw & PopulationKeys<P>>,
> = [Keys] extends [never] ? Q : PopulatedQuery<Q, Pick<Raw, Keys>, Mode<Q>,
  Omit<Flags, Keys> & { [K in Keys]: LeanFlag<PathLean<P, K>, Mode<Q>> }>;

type SelectArgument<Raw> = Parameters<Query<unknown, Raw>['select']>[0];
type SelectFields<Raw> = { [K in keyof Raw]?: unknown };

// Once the caller supplies Fields, TypeScript cannot infer a second type
// argument for the literal selection. The select() overloads recognize the
// literals below instead. Arrays with unknown contents may exclude _id.
type Token<T extends string> = `${'' | `${string} `}${T}${'' | ` ${string}`}`;

// A tuple type has room for a single rest element, so `T` cannot be matched
// at any position. Look up to four items away from either end of the array.
type Listed<T extends string, Before extends string[] = []> = Before['length'] extends 4 ? never
  : readonly [...Before, T, ...string[]] | readonly [...string[], T, ...Before] | Listed<T, [...Before, string]>;

type Excludes<Key extends string, Items extends string = string> =
  Token<`-${Key}`> | (Listed<`-${Key}`> & readonly Items[]) | { [K in Key]: 0 | false };

// Strip the string index signature one key at a time. This keeps declared
// paths such as 'code' visible in generic constraints without treating
// arbitrary strings (including '-_id') as known fields.
type SchemaKey<Raw> = keyof { [K in keyof Raw as string extends K ? never : K]: Raw[K] } & string;
type IncludedPath<Raw> = SchemaKey<Raw> | '_id' | '__v' | `+${string}` | `${SchemaKey<Raw>}.${string}`;
type ExcludedPath<Raw> = `-${Exclude<SchemaKey<Raw>, '_id' | '__v'>}` | `-${string}.${string}`;

// MongoDB rejects a projection that mixes included and excluded fields, with
// the exception of `_id`. A selection that starts with another exclusion can
// therefore only exclude, and returns every other field including `__v`.
type Exclusive<Raw> = `-${string}` | readonly ExcludedPath<Raw>[] | { [path: string]: 0 | false };
type ExclusiveWithoutId =
  | '-_id' | `-_id -${string}` | `-${string} -_id${'' | ` ${string}`}`
  | (readonly `-${string}`[] & Listed<'-_id'>)
  | { [path: string]: 0 | false; _id: 0 | false };

// An inclusive selection only returns `__v` when it lists the version key.
type Unlisted<Fields> = Exclude<'__v', keyof Fields>;

// A typed selection can contain every schema field and still omit metadata.
// Keep those exclusions in the projection so neither ModelRaw nor
// GetLeanResultType can add the keys back when lean() runs in another project.
type SelectedQuery<Q, Raw, Fields, Hidden extends PropertyKey, HiddenId = State<Q>['hiddenId']> =
  [keyof Fields] extends [never] ? Q
  : QueryWithResult<Q,
      FindResult<Q, Project<QueryItem<QueryResult<Q>>, Exclude<keyof Raw, keyof Fields | '_id'> | Hidden, HiddenId>>,
      Mode<Q>, LeanShape<Q>, Fields, QueryParts<Q>['op'], State<Q>['mapped'],
      State<Q>['pathFlags'], Omit<Selection<State<Q>['projection']>, Hidden> & Record<Hidden, 0>, HiddenId>;

type ChainedFind<Q, Raw, Hydrated, Op, O, Flag = LeanFlag<Option<O, 'lean'>, Mode<Q>>,
  Doc = QueryRow<Q, Raw, Hydrated, {}, LeanFlag<Flag, false>>> =
  QueryWithResult<Q, Op extends 'find' ? Doc[] : Doc | null, Flag, LeanShape<Q>, QueryParts<Q>['raw'], Op, false>;

// Carry only the fields that affect the document. Capturing all QueryOptions
// makes comparisons during query reassignment too complex for TypeScript.
type OptionsQuery<Q, Raw, Hydrated, O,
  Flag = LeanFlag<Option<O, 'lean'>, Mode<Q>>,
  P = Projection<O>,
> = QueryWithResult<Q, FindResult<Q, QueryRow<Q, Raw, Hydrated, {}, LeanFlag<Flag, false>, P>>,
  Flag, LeanShape<Q>, QueryParts<Q>['raw'], QueryParts<Q>['op'], State<Q>['mapped'],
  State<Q>['pathFlags'], P extends undefined ? State<Q>['projection'] : P,
  P extends undefined ? State<Q>['hiddenId'] : never>;

// A standalone helper on a native Model uses Mongoose's own default document.
// Give it a serializable name just like PaginateHydratedDocument below.
export type QueryHelperDocument<Raw> = HydratedDocument<Raw> & {};

/** Schema query helpers registered by the plugin. */
export interface PaginateQueryHelpers<
  TRawDocType = any,
  THydratedDocumentType = QueryHelperDocument<TRawDocType>,
> {
  // Keep the helper's portable document alias even on a native Model.
  // If custom helpers already extend PaginateQueryHelpers, ReturnType picks
  // the model's last overload. Intersecting the documents instead would
  // expand both aliases into version-specific Mongoose Document types.
  [queryModel]?: { raw: TRawDocType; doc(): THydratedDocumentType };

  // A literal parameter gives these overloads priority over Query's generic
  // methods in QueryWithHelpers. No extra argument is required at runtime.
  transform<Mapped, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q,
    fn: (docs: Awaited<Q>) => Mapped,
    _?: null,
  ): QueryWithResult<Q, Mapped, Mode<Q>, LeanShape<Q>, QueryParts<Q>['raw'], QueryParts<Q>['op'], true>;

  // Only a transform can return a promise that needs unwrapping here.
  // Awaited on an untransformed generic lean document hides its fields.
  orFail<Q extends AnyQuery>(
    this: Q,
    err?: Parameters<Query<unknown, TRawDocType>['orFail']>[0],
    _?: null,
  ): QueryWithResult<Q, WithoutNull<State<Q>['mapped'] extends true ? Awaited<Q> : QueryResult<Q>>>;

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

  // Without a typed selection the query type does not change. A separate
  // overload keeps `Selection` from being inferred from an assignment target.
  select<Q extends AnyQuery>(
    this: Q,
    selection: SelectArgument<TRawDocType>,
    _?: null,
  ): Q;

  // MongoDB returns _id unless the selection excludes it, and __v unless an
  // inclusive selection leaves it out. The overloads are tried in order, so
  // each one may assume that the ones before it did not match. An argument
  // typed `any` matches the first: an array of plain fields, which keeps _id.
  select<Fields extends SelectFields<TRawDocType>, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q,
    selection: SelectArgument<TRawDocType> & readonly IncludedPath<TRawDocType>[],
    _?: null,
  ): SelectedQuery<Q, TRawDocType, Fields, Unlisted<Fields>>;

  select<Fields extends SelectFields<TRawDocType>, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q,
    selection: SelectArgument<TRawDocType> & Excludes<'_id'> & Excludes<'__v'>,
    _?: null,
  ): SelectedQuery<Q, TRawDocType, Fields, '_id' | '__v'>;

  select<Fields extends SelectFields<TRawDocType>, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q,
    selection: SelectArgument<TRawDocType> & ExclusiveWithoutId,
    _?: null,
  ): SelectedQuery<Q, TRawDocType, Fields, '_id'>;

  select<Fields extends SelectFields<TRawDocType>, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q,
    selection: SelectArgument<TRawDocType> & Excludes<'_id'>,
    _?: null,
  ): SelectedQuery<Q, TRawDocType, Fields, '_id' | Unlisted<Fields>>;

  select<Fields extends SelectFields<TRawDocType>, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q,
    selection: SelectArgument<TRawDocType> & Excludes<'__v', ExcludedPath<TRawDocType> | '-__v'>,
    _?: null,
  ): SelectedQuery<Q, TRawDocType, Fields, '__v'>;

  select<Fields extends SelectFields<TRawDocType>, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q,
    selection: SelectArgument<TRawDocType> & Exclusive<TRawDocType>,
    _?: null,
  ): SelectedQuery<Q, TRawDocType, Fields, never>;

  // Both branches may be exclusive even when only one excludes _id.
  select<Fields extends SelectFields<TRawDocType>, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q,
    selection: SelectArgument<TRawDocType> & readonly (ExcludedPath<TRawDocType> | '-_id')[],
    _?: null,
  ): SelectedQuery<Q, TRawDocType, Fields, never, 'optional'>;

  select<Fields extends SelectFields<TRawDocType>, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q,
    selection: SelectArgument<TRawDocType> & readonly string[],
    _?: null,
  ): SelectedQuery<Q, TRawDocType, Fields, Unlisted<Fields>, 'optional'>;

  select<Fields extends SelectFields<TRawDocType> = {}, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q,
    selection: SelectArgument<TRawDocType>,
    _?: null,
  ): SelectedQuery<Q, TRawDocType, Fields, Unlisted<Fields>>;

  // An untyped populate only needs to update previously typed paths.
  populate<Q extends AnyQuery, const P extends PaginatePopulate>(
    this: Q,
    path: P,
    select?: unknown,
    model?: string | Model<any, any, any, any, any, any>,
    match?: unknown,
    _?: null,
  ): RepopulatedQuery<Q, P>;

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
    model?: string | Model<any, any, any, any, any, any>,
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

  lean<Q extends QueryInput>(
    this: Q | QueryReceiver<Q>,
    value: undefined,
    _?: null,
  ): ChangedLean<Q, TRawDocType, THydratedDocumentType, undefined>;

  lean<Q extends QueryInput>(
    this: Q | QueryReceiver<Q>,
    _?: null,
  ): QueryWithResult<Q, NativeLeanResult<Q>, true>;

  lean<Q extends QueryInput>(
    this: Q | QueryReceiver<Q>,
    value: true | Extract<QueryOptions['lean'], object>,
    _?: null,
  ): QueryWithResult<Q, NativeLeanResult<Q>, true>;

  lean<Result, Q extends AnyQuery = Extract<this, AnyQuery>>(
    this: Q,
    ...args: [] | [true | Extract<QueryOptions['lean'], object>]
  ): QueryWithResult<Q, Result | Extract<Awaited<Q>, null>, true, QueryItem<Result>>;

  lean<Q extends QueryInput>(
    this: Q | QueryReceiver<Q>,
    value: false,
  ): ChangedLean<Q, TRawDocType, THydratedDocumentType, false>;

  // Any other value, such as `options | false` or an optional flag, may or
  // may not enable lean. Without this overload the native method would be
  // chosen and the tracked setting would go stale.
  lean<Q extends QueryInput, const Value extends QueryOptions['lean']>(
    this: Q | QueryReceiver<Q>,
    value: Value,
    _?: null,
  ): ChangedLean<Q, TRawDocType, THydratedDocumentType, Value, LeanShape<Q>>;

  setOptions<Q extends AnyQuery, const O extends QueryOptions<TRawDocType>>(
    this: Q,
    options: O & (Extract<'lean' | 'projection' | 'select', keyof O> extends never ? never : unknown),
    overwrite?: boolean,
    _?: null,
  ): OptionsQuery<Q, TRawDocType, THydratedDocumentType, O>;

  paginate<TCustomResult = Record<string, any>>(
    this: QueryWithHelpers<any, any, any, any>,
    options: Omit<PaginateOptions<TRawDocType>, 'customLabels'> & {
      customLabels: CustomLabels;
    },
  ): Promise<TCustomResult>;

  paginate<TQuery extends QueryInput, const O extends PaginateOptions<TRawDocType> | undefined = undefined>(
    this: TQuery | QueryReceiver<TQuery>,
    options?: O,
  ): QueryPaginatePromise<TQuery, Settled<InferredQueryRow<TQuery, O>, O>>;

  // Explicit result overrides come last so a contextual return type cannot narrow the union.
  paginate<TResult>(options?: PaginateOptions<TRawDocType>): PaginatePromise<TResult>;
  paginate<TQuery extends AnyQuery, TResult>(
    this: TQuery,
    options?: PaginateOptions<TRawDocType>,
  ): PaginatePromise<TResult>;
}

// Let the installed Mongoose version supply its own HydratedDocument signature.
// Early 8.x versions accept only three type arguments, newer versions also track virtuals.
// The intersection gives TypeScript a named result to emit. InstanceType
// alone expands to version-specific Document arguments and override types.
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
> & {};

// Start the same tracking when options are supplied to a model operation.
// Put the helpers first so lean(false) on a count or distinct query still
// returns a number or a list of field values when executed directly.
type ModelQuery<Raw, Helpers, Hydrated, O, Op, Result, P = undefined, Schema = Raw,
  Flag = LeanFlag<Option<O, 'lean'>, undefined>,
  S = QueryState<Boxed<Flag>, never, never, false, {}, P>,
> = Tracked<Result, Hydrated, Helpers, Raw, Op, Flag, S, Schema>;

// Keep native query results separate from the page (including metadata,
// nullability, and the absence of the plugin's optional id on direct reads).
type ReadDoc<Raw, Hydrated, Lean> = Lean extends true ? GetLeanResultType<Raw, unknown, 'find'> : Hydrated;
type ReadResult<Doc, Op, O> = Op extends 'find' ? Doc[]
  : Op extends 'findOne' ? Doc | null
  : O extends { includeResultMetadata: true } ? ModifyResult<Doc>
  : O extends { upsert: true } & ReturnsNewDoc ? Doc
  : Doc | null;

type ModelRead<Raw, Helpers, Hydrated, Op, O, P = Projection<O>,
  Shape = ModelRaw<Raw, Hydrated>,
  Doc = ApplyProjection<ReadDoc<Shape, Hydrated, LeanFlag<Option<O, 'lean'>, false>>, Raw, P>,
> = ModelQuery<Shape, Helpers, Hydrated, O, Op, ReadResult<Doc, Op, O>, P, Raw>;

type ModelDistinctValues<Raw, Key extends string> = Awaited<ReturnType<(
  model: Model<Raw>,
) => ReturnType<typeof model.distinct<Key>>>>;

// Older versions do not track _id exclusions in the native find result.
type WithoutId<Raw> = ProjectionType<Raw> & { _id: 0 | false };
// In Mongoose 8, {} need not satisfy the unresolved mapped filter of a
// generic repository. Accept an empty filter without relaxing named fields.
type ReadFilter<Raw> = PaginateFilter<Raw> | Record<string, never>;

type ModelOperations<Raw, Helpers, Methods, Virtuals, Hydrated, SchemaType> = {
  // When the caller supplies the schema type, let Mongoose infer its
  // schema-level lean default from the native overloads.
  find(
    this: 0 extends 1 & SchemaType ? unknown : never,
    filter?: PaginateFilter<Raw>,
  ): ModelQuery<ModelRaw<Raw, Hydrated>, Helpers, Hydrated, undefined, 'find', Hydrated[], undefined, Raw>;

  findOne(
    this: 0 extends 1 & SchemaType ? unknown : never,
    filter?: PaginateFilter<Raw>,
  ): ModelQuery<ModelRaw<Raw, Hydrated>, Helpers, Hydrated, undefined, 'findOne', Hydrated | null, undefined, Raw>;

  find<const P extends WithoutId<Raw>, const O extends QueryOptions<Raw> | undefined = undefined>(
    filter: ReadFilter<Raw>,
    projection: P,
    options?: O,
  ): ModelRead<Raw, Helpers, Hydrated, 'find', O, P>;

  findOne<const P extends WithoutId<Raw>, const O extends QueryOptions<Raw> | undefined = undefined>(
    filter: ReadFilter<Raw>,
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
    filter: ReadFilter<Raw>,
    projection: P,
    options: WithLean<O>,
  ): ModelRead<Raw, Helpers, Hydrated, 'find', O, P extends null | undefined ? Projection<O> : P>;

  findOne<const P extends ProjectionType<Raw> | null | undefined, const O extends QueryOptions<Raw>>(
    filter: ReadFilter<Raw>,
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
  ): PaginatePromise<ModelPageRow<TRawDocType, THydratedDocumentType, O>>;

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
