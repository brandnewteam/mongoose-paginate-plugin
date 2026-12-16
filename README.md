# mongoose-paginate-plugin

Modern, zero-dependency pagination plugin for **Mongoose 8 & 9** with clean dual **ESM + CJS** exports and native TypeScript types (including `checkJs: true` + JSDoc projects) — without global `mongoose` module augmentation conflicts.

Designed as a replacement for `mongoose-paginate-v2`: the same `Model.paginate(query, options)` call, options, and result shape, with a short list of [intentional differences](#migrating-from-mongoose-paginate-v2).

## Features

- **Mongoose 8 & 9 compatible** (`peerDependencies: "^8.0.0 || ^9.0.0"`), tested against both majors (`FilterQuery` in v8 and `QueryFilter` in v9, plus async pre-hooks without `next`).
- **Dual ESM + CJS** (`import` and `require()` both return the callable plugin directly) with `.d.ts` and `.d.cts` declarations verified via `publint` and `@arethetypeswrong/cli`.
- **Zero module augmentation**: all types (`PaginateModel`, `PaginateOptions`, `PaginateResult`, `PaginateQueryHelpers`, `CustomLabels`, `PaginateFilter`) are exported directly from `mongoose-paginate-plugin`.
- **Promise-only API**: registers `Model.paginate(query?, options?)` and schema-scoped query helper `Model.find(...).paginate(options?)` (`schema.query.paginate`).
- **Transaction-safe**: automatically detects active MongoDB transactions via explicit `options.options.session` or Mongoose's `transactionAsyncLocalStorage`, serializing `count` + `find` and falling back from `estimatedDocumentCount()` to `countDocuments()`. Outside transactions, `count` and `find` run in parallel.
- **Zero runtime dependencies**.

## Requirements

- Node.js `>= 20.19.0`
- Mongoose `^8.0.0 || ^9.0.0`

Two releases have known issues when TypeScript checks dependency declarations. Mongoose 8.3.0 references missing `kareem` types and 9.2.0 declares `UUIDToJSON` twice. Use a newer patch if you encounter either error. Automatic transaction context propagation requires Mongoose 8.4 or later. Earlier 8.x releases support explicit sessions.

## Installation

```bash
npm install mongoose-paginate-plugin
```

## Usage

### TypeScript (ESM)

```ts
import mongoose, { Schema, type Types } from 'mongoose';
import paginate, {
  type PaginateModel,
  type PaginateOptions,
  type PaginateQueryHelpers,
} from 'mongoose-paginate-plugin';

interface IOrder {
  code: string;
  total: number;
  status: 'open' | 'paid';
  customer: Types.ObjectId;
}

type OrderModel = PaginateModel<IOrder>;

const orderSchema = new Schema<IOrder, OrderModel, {}, PaginateQueryHelpers<IOrder>>({
  code: { type: String, required: true },
  total: { type: Number, required: true },
  status: { type: String, enum: ['open', 'paid'], required: true },
  customer: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
});

orderSchema.plugin(paginate);

const Order = mongoose.model<IOrder, OrderModel>('Order', orderSchema);

// Model.paginate(query?, options?)
const page = await Order.paginate(
  { status: 'open' },
  { page: 1, limit: 20, sort: { total: -1 } },
);

// Lean result (automatically typed as plain objects with `id?: string`)
const leanPage = await Order.paginate(
  { status: 'open' },
  { page: 1, limit: 20, lean: true },
);

// Chainable query helper (`schema.query.paginate`)
const chained = await Order.find({ status: 'open' })
  .sort({ total: -1 })
  .populate('customer')
  .paginate({ page: 2, limit: 10 });
```

When `lean` is only known at runtime, either in the options or in `.lean(value)`, TypeScript allows both hydrated and plain documents. The same applies to options annotated as `PaginateOptions<IOrder>`.

- Check `'save' in doc` before calling `doc.save()`.
- Use `const options = { lean: false } satisfies PaginateOptions<IOrder>` to validate fixed options and preserve the literal value of `lean`.
- An explicit type argument such as `Order.paginate<PaginateHydratedDocument<IOrder>>(filter, options)` overrides inference. TypeScript trusts this type without checking it against the options.

The per-call `lean` option takes precedence over the chained query's setting, including `.setOptions({ lean })`. Both take precedence over `options.lean`. An omitted or `undefined` value preserves the preceding setting. In the absence of a known setting, TypeScript assumes hydrated documents. If global or schema defaults enable lean mode, pass `lean` explicitly to keep the types in sync.

On a native `Model<T, PaginateQueryHelpers<T>>`, some Mongoose versions give `find()` and `find().lean(false)` identical types. If you also pass `options: { lean: true }` to `paginate()`, TypeScript can infer plain objects even though the chained `false` returns hydrated documents. Use `PaginateModel<T>` or pass `lean: false` at the top level of the pagination options.

The query helper preserves paths typed with `.populate<Paths>()`. A populated reference can have its own lean setting. For example, `.lean().populate('customer').lean(false)` returns a hydrated parent with a plain customer. Passing `populate` to `paginate()` replaces the chained list. Literal paths requested again retain their declared types. Pass `populate: []` to clear all paths. If the list is only known at runtime, narrow a reference before using its populated fields.

The helper also preserves an explicit `.lean<T>()` shape on document queries when lean stays enabled. Pagination runs a new `find`, so `.transform()` and `.orFail()` only affect the original query.

After `.distinct('code')`, `paginate()` returns matching documents, including those with duplicate codes. Await the original query directly to get the unique codes. Likewise, paginating a count or write query returns matching documents without executing the original operation.

The last `.lean()` setting applies even across `distinct()`. For example, `Order.find().lean().distinct('code').lean(false).paginate()` returns hydrated orders. An explicit `lean` option passed to `paginate()` still takes precedence.

Calling `.lean()` enables lean mode. Passing an explicit `undefined` lets the defaults apply. If the argument is `true | undefined`, narrow the result before calling document methods. When a step can change the type of the page, use the returned query directly or store it in a new variable. For example, `const plain = codes.lean()` keeps the lean setting even when awaiting `codes` and `plain` would both return strings. Mongoose mutates the query, so avoid using an earlier alias after changing its mode.

### Generic query helpers

In a repository that accepts `PaginateModel<IOrder, H>`, `model.find().lean().paginate()` infers plain orders even while `H` is generic. If you also chain a custom helper, TypeScript can resolve its `this` return type to `H` alone. For a helper that returns the same query, declare the receiver explicitly to keep the whole chain typed.

```ts
interface OrderHelpers {
  forCustomer<Q>(this: Q, id: string): Q;
}

function list<H extends OrderHelpers>(model: PaginateModel<IOrder, H>, id: string) {
  return model.find().lean().forCustomer(id).paginate();
}
```

### Projections

Pagination preserves typed selections and literal projections passed to `.setOptions()`. Use `.select<Pick<IOrder, 'code'>>('code')` for a chained selection that works across Mongoose 8 and 9. A per-call `select` or `projection` replaces the query selection. When both are supplied, the plugin applies `select` after the projection. A projection in `options` replaces the initial projection before that step.

- A typed selection such as `.select<Pick<IOrder, 'code'>>('code -_id')` excludes `_id` from lean results and pages, even if `code` is the only schema field. Selecting `['code']` keeps the identifier.
- With a `string[]` or a choice between `['code']` and `['code', '-_id']`, the identifier is optional. Use `doc._id?.toHexString()` for an ObjectId. The plugin recognizes explicit exclusions in the first or last four positions of an array literal. For longer lists, use a string or object literal to make an exclusion in the middle explicit to TypeScript.
- An inclusive typed selection drops `__v`. Include `__v` in the selection and its type if you need the version key. A literal that only excludes fields, such as `.select<Omit<IOrder, 'total'>>('-total')`, keeps it on documents and pages when the installed Mongoose types expose it.
- Literal fields and explicit exclusions such as `_id: 0` are tracked in generic repositories too. Selecting `'address.city'` keeps `address.city` and omits its siblings. The same rule applies to fields inside arrays.
- With `select: 'code +secret'`, `secret` is optional. Mongoose uses `+` to include a path marked `select: false` in the schema. An ordinary field may still be missing.
- Use literal projection values such as `0` or `1` for precise types. A dynamic value that can switch between inclusion and exclusion makes affected fields optional. Operators such as `$slice` preserve explicit exclusions.
- TypeScript cannot determine every field for arbitrary string paths, index signatures or untyped models. Inference for other projections passed directly to `find()` depends on the Mongoose version.

### Exporting pages and queries from a library

TypeScript can infer the return type of `() => Order.paginate()` or `() => Order.paginate({}, { select: 'code' })` and emit declarations that use the consumer's Mongoose types. Pages and queries tracked by the plugin may reference `mongoose-paginate-plugin/types`. This entry point is available only for type imports. Import the plugin from `mongoose-paginate-plugin`.

For an exported wrapper, a `const` type parameter preserves the caller's literal `lean` and `select` values. Default it to `{}` so `listOrders()` infers hydrated documents. Without that default, TypeScript falls back to the constraint when the argument is omitted, which also allows lean results.

```ts
type ListOptions = PaginateOptions<IOrder> & { customLabels?: never };

export function listOrders<const O extends ListOptions = {}>(options?: O) {
  return Order.paginate({}, Object.assign({ limit: 10 }, options));
}
```

If your repository takes a generic schema `T`, Mongoose 8.7.2 and 8.8.4 can lose the type of a selected field such as `code: string` after `lean()`. Read the field after supplying a concrete schema. On Mongoose 8.24.14, exporting a generic function that returns a projected lean page can also exceed TypeScript's declaration size limit (TS7056). In that case, keep the generic helper internal and export a function that calls it with a concrete model.

Native Mongoose overloads can still expose version-specific types. For example, exporting `Order.findById(id)` directly can include a `QueryWithHelpers` signature with more type parameters than older releases support. If your library only needs to expose the page, exporting `() => Order.findById(id).paginate()` keeps that native query out of the declaration.

The same limit applies to a query built on a native `Model<T, PaginateQueryHelpers<T>>`, even after a plugin helper such as `lean()` is called on it, because the query keeps Mongoose's own document type. Export the page instead, as in `() => Order.find().lean().paginate()`, or type the model as `PaginateModel`.

### JavaScript CommonJS (`checkJs: true` + JSDoc)

```js
// @ts-check
const mongoose = require('mongoose');
const paginate = require('mongoose-paginate-plugin');

/**
 * @typedef {Object} OrderDoc
 * @property {string} code
 * @property {number} total
 */

const orderSchema = new mongoose.Schema({
  code: { type: String, required: true },
  total: { type: Number, required: true },
});

orderSchema.plugin(paginate);

/** @type {import('mongoose-paginate-plugin').PaginateModel<OrderDoc>} */
const Order = /** @type {any} */ (mongoose.model('Order', orderSchema));

async function listOrders(req) {
  return Order.paginate(
    { total: { $gte: 10 } },
    { page: req.query.page, limit: req.query.limit, sort: { _id: -1 }, lean: true },
  );
}
```

## Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `page` | `number \| string` | `1` | 1-based page number (accepts numeric strings such as `req.query.page`; invalid/non-positive values fall back to `1`). |
| `limit` | `number \| string` | `10` | Maximum docs per page (accepts numeric strings; `limit: 0` returns `docs: []` with metadata). |
| `offset` | `number \| string` | `undefined` | Explicit skip offset; when provided, takes precedence over `page` and includes `offset` in the result. |
| `pagination` | `boolean` | `true` | Set to `false` to return all matching documents without `skip`/`limit`. No count runs: `totalDocs` is the number of documents returned, so `useEstimatedCount` and `useCustomCountFn` are not used. |
| `sort` | `string \| object \| array` | `undefined` | Mongoose sort specification. |
| `select` | `string \| string[] \| object` | `undefined` | Fields to include/exclude (`.select(...)`). |
| `projection` | `ProjectionType<T>` | `undefined` | Projection passed directly to `Model.find(query, projection)`. |
| `populate` | `string \| PopulateOptions \| Array` | `undefined` | Paths or populate options passed to `.populate(...)`. |
| `collation` | `CollationOptions` | `undefined` | Collation applied to both `find` and `countDocuments`. |
| `lean` | `boolean \| object` | `false` | Return plain JavaScript objects instead of Mongoose Documents. |
| `leanWithId` | `boolean` | `true` | When `lean` is enabled, adds `id = String(_id)` if `_id` exists and `id` is undefined. |
| `leanWithVirtuals` | `boolean` | `false` | When `lean` is enabled, passes `{ virtuals: true }` to `.lean(...)` (requires `mongoose-lean-virtuals` registered on the schema). |
| `allowDiskUse` | `boolean` | `undefined` | Enables `allowDiskUse` on the find query. |
| `read` | `{ pref, tags? } \| string` | `undefined` | Read preference applied to count and find queries. |
| `options` | `QueryOptions` | `undefined` | Extra Mongoose query execution options (e.g., `{ session, maxTimeMS, comment }`). |
| `useEstimatedCount` | `boolean` | `false` | Uses `estimatedDocumentCount()` for faster total counts. The estimate covers the whole collection and ignores the filter, so use it only with an empty filter. Inside an active transaction it falls back to `countDocuments()`, which does apply the filter. |
| `useCustomCountFn` | `(query) => number \| Promise<number>` | `undefined` | Custom count function overriding built-in counting. Receives the filter being paginated. |
| `customFind` | `string` | `'find'` | Custom static method name on the model to execute instead of `find`. It is called with `(filter, projection)` and must return a `find` query; anything else (for example `deleteMany`) is rejected with a `TypeError` before it runs. |
| `customLabels` | `CustomLabels` | default labels | Rename or omit (`false`) result keys, or wrap metadata under `meta: 'keyName'`. |

### Global & Per-Schema Defaults

Precedence order (highest wins): per-call `options` > chained query options > per-schema plugin options > `paginate.options` > built-in defaults. Explicit `undefined` values in call options do not clobber lower-level defaults.

The chained helper carries over the query's filter, projection, sort, collation, `skip`/`limit`, `lean`, `populate`, and execution options (session, read preference, `maxTimeMS`, `hint`, …). `.transform()` and `.orFail()` are not applied to the paginated result.

It also carries over Mongoose's query safeguards: `sanitizeFilter`, `sanitizeProjection`, `schemaLevelProjections`, `strictQuery` and `translateAliases`. Each one works as far as the installed Mongoose supports it. `sanitizeProjection` needs Mongoose 8.5 and `schemaLevelProjections` needs 8.8. A count-only page (`limit: 0`) applies `sanitizeFilter` from Mongoose 8.24.3 and 9.9.2, the releases where `countDocuments()` started to honour it. Pages that fetch documents sanitize the filter on every supported version.

```ts
// Global defaults
paginate.options = {
  limit: 25,
  lean: true,
  customLabels: {
    docs: 'items',
    totalDocs: 'total',
    meta: 'paginator',
  },
};

// Per-schema defaults
orderSchema.plugin(paginate, { limit: 50 });
```

The ESM and CommonJS builds are separate module instances, so `paginate.options` set through `import` is not seen by code that loads the plugin with `require()`, and vice versa.

## Return Shape

```ts
{
  docs: T[],
  totalDocs: number,
  limit: number,
  totalPages: number,
  page: number,
  pagingCounter: number,
  hasPrevPage: boolean,
  hasNextPage: boolean,
  prevPage: number | null,
  nextPage: number | null,
  offset?: number, // present when `offset` option is used
}
```

## Transactions & Sessions

MongoDB transactions do not support concurrent operations on the same `ClientSession` or `estimatedDocumentCount()`. When an active transaction is detected — either via `options: { session }` (or `.session(session)` on a chained query) or via `mongoose.set('transactionAsyncLocalStorage', true)` — `mongoose-paginate-plugin`:

1. Serializes `count` and `find` sequentially.
2. Automatically falls back from `estimatedDocumentCount()` to `countDocuments()`.

Outside an active transaction, `count` and `find` execute concurrently with `Promise.all`. Passing `{ options: { session: null } }` explicitly opts out of an active `transactionAsyncLocalStorage` transaction, matching Mongoose's native behavior.

## Migrating from `mongoose-paginate-v2`

- **Promise-only**: callback arguments are not supported; use `async`/`await` or `.then()`.
- **No module augmentation**: import `PaginateModel`, `PaginateOptions`, `PaginateResult`, etc. from `'mongoose-paginate-plugin'` instead of `'mongoose'`.
- **Omitted legacy utilities**: `paginateSubDocs` and `PaginationParameters` are intentionally not included (validate/sanitize HTTP query params in your controller layer; numeric strings for `page`, `limit`, and `offset` are parsed automatically).
- **`forceCountFn` is not supported** and is ignored.
- **Document types follow `lean`**. If you annotate options as `PaginateOptions<T>`, narrow the document type before using instance methods or preserve the literal option with `satisfies`. See the [TypeScript example](#typescript-esm).

### Behavior differences

Results match `mongoose-paginate-v2` for ordinary `page`/`limit` calls. These cases differ:

| Case | `mongoose-paginate-v2` | `mongoose-paginate-plugin` |
| --- | --- | --- |
| Empty filter (`{}`) | May count with `estimatedDocumentCount()` (skipping `countDocuments` middleware) depending on version/options. | Always counts with `countDocuments()` unless `useEstimatedCount: true` is explicitly set, so middleware such as soft-delete filters applies. |
| Chained `Model.find(...).paginate()` | Uses only the filter; chained `.sort()`, `.select()`, `.limit()`, `.lean()`, etc. are dropped. | Chained options are applied (see precedence above). |
| `offset` in the result | Present whenever `page` is not passed (`offset: 0` by default). | Present only when the `offset` option is passed. |
| `pagingCounter` with `offset` | `(page - 1) * limit + 1` | `offset + 1` |
| `hasNextPage` with `offset` | `page < totalPages` | `offset + limit < totalDocs` |
| `limit: 0` with `page: 3` | `page: 1` | `page: 3` |
| Negative or `null` `limit` | Treated as `0` (no documents). | Falls back to the default limit. |
| Partly numeric strings (`page: '2abc'`) | Parsed with `parseInt` (`2`). | Rejected; falls back to the default. |
| `customLabels: { docs: false }` | Documents returned under a literal `"false"` key. | The documents key is omitted. |
| `customFind` returning a non-`find` query | Executed. | Rejected with a `TypeError`. |

## Development

```bash
npm run build
npm run check:exports
npm run typecheck
npm run typecheck:types
npm run typecheck:mongoose8
npm run typecheck:mongoose8:strict
npm run typecheck:mongoose9
npm run typecheck:declarations
npm run test:unit
MONGODB_URI="mongodb://127.0.0.1:27017/?directConnection=true" npm run test:integration
```

After building, `npm run typecheck:declarations` installs the minimum and regression versions of Mongoose 8 and 9 with Node 22 types in temporary projects. It emits ESM and CommonJS declarations and type-checks consumers of each version's output against every other version and itself.

## License

MIT © 3D Print
