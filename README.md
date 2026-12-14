# mongoose-paginate-plugin

Modern, zero-dependency pagination plugin for **Mongoose 8 & 9** with clean dual **ESM + CJS** exports and native TypeScript types (including `checkJs: true` + JSDoc projects) — without global `mongoose` module augmentation conflicts.

Designed as a clean, drop-in replacement for `mongoose-paginate-v2`.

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

## Installation

```bash
npm install mongoose-paginate-plugin
```

## Usage

### TypeScript (ESM)

```ts
import mongoose, { Schema } from 'mongoose';
import paginate, {
  type PaginateModel,
  type PaginateQueryHelpers,
} from 'mongoose-paginate-plugin';

interface IOrder {
  code: string;
  total: number;
  status: 'open' | 'paid';
}

type OrderModel = PaginateModel<IOrder>;

const orderSchema = new Schema<IOrder, OrderModel, {}, PaginateQueryHelpers<IOrder>>({
  code: { type: String, required: true },
  total: { type: Number, required: true },
  status: { type: String, enum: ['open', 'paid'], required: true },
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
| `pagination` | `boolean` | `true` | Set to `false` to return all matching documents without `skip`/`limit`. |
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
| `useEstimatedCount` | `boolean` | `false` | Uses `estimatedDocumentCount()` for faster total counts outside transactions (automatically falls back to `countDocuments()` inside active transactions). |
| `useCustomCountFn` | `() => number \| Promise<number>` | `undefined` | Custom count function overriding built-in counting. |
| `customFind` | `string` | `'find'` | Custom static method name on the model to execute instead of `find`. |
| `customLabels` | `CustomLabels` | default labels | Rename or omit (`false`) result keys, or wrap metadata under `meta: 'keyName'`. |

### Global & Per-Schema Defaults

Precedence order (highest wins): per-call `options` > chained query options > per-schema plugin options > `paginate.options` > built-in defaults. Explicit `undefined` values in call options do not clobber lower-level defaults.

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

## Development

```bash
npm run build
npm run check:exports
npm run typecheck
npm run typecheck:types
npm run typecheck:mongoose8
npm run typecheck:mongoose9
npm run test:unit
MONGODB_URI="mongodb://127.0.0.1:27017/?directConnection=true" npm run test:integration
```

## License

MIT © 3D Print
