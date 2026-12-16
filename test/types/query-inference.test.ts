import type { HydratedDocument, Model, Query, QueryOptions, Types } from 'mongoose';
import type {
  PaginateHydratedDocument,
  PaginateModel,
  PaginateOptions,
  PaginateResult,
} from 'mongoose-paginate-plugin';

interface Order {
  code: string;
  total: number;
  customer: Types.ObjectId;
  reviewer: Types.ObjectId;
}

interface OrderHelpers {
  active(): this;
  forCustomer<Q>(this: Q, id: string): Q;
}

async function genericHelpers<H extends OrderHelpers>(
  model: PaginateModel<Order, H, { format(): string }>,
  flag: boolean,
) {
  const page = await model.find().lean().paginate();
  page.docs[0]?.code.toUpperCase();
  page.docs[0]?._id.toHexString();
  // @ts-expect-error Plain objects have no instance methods.
  page.docs[0]?.format();
  // @ts-expect-error Lean pages do not contain hydrated documents.
  page.docs[0]?.save();

  const query = model.find().sort('code').lean(true);
  query.active();
  // @ts-expect-error Rebuilding the query must preserve the helper's parameter.
  query.forCustomer(42);
  const projected = await query.forCustomer('A').paginate({ select: 'code -_id' });
  projected.docs[0]?.code.toUpperCase();
  // @ts-expect-error The selection excludes total.
  projected.docs[0]?.total;
  // @ts-expect-error The selection explicitly excludes _id.
  projected.docs[0]?._id;

  const restored = await model.find().forCustomer('A').lean().paginate({ lean: false });
  restored.docs[0]?.format().toUpperCase();
  await restored.docs[0]?.save();
  const dynamic = await model.find().lean(flag).paginate();
  dynamic.docs[0]?.code.toUpperCase();
  // @ts-expect-error The page may be lean.
  dynamic.docs[0]?.save();
}

void genericHelpers;

type Customer = HydratedDocument<{ name: string }>;
type Paths = { customer: Customer; reviewer: Customer };
type CodeOnly = Pick<Order, 'code'>;
declare const Orders: PaginateModel<Order, {}, { format(): string }>;
interface Note { code: string; text?: string }
declare const Notes: PaginateModel<Note>;
declare const Invoices: PaginateModel<{ _id: string; code: string; memo?: string }>;

// Check the body before a caller supplies concrete options. An emitted
// declaration can specialize correctly even if the body sees every field.
async function constrainedSelection<O extends { select: 'code'; lean: true }>(options: O) {
  const page = await Orders.paginate({}, options);
  page.docs[0]?.code.toUpperCase();
  // @ts-expect-error The generic constraint selects only code.
  page.docs[0]?.total;
  // @ts-expect-error The constraint also enables lean.
  page.docs[0]?.save();

  const query = await Orders.find().paginate(options);
  // @ts-expect-error The query helper must preserve the same exclusion.
  query.docs[0]?.total;
}

// Mongoose 8.7.2 declares __v as optional. Match the installed document
// type while still rejecting a selection that drops the key completely.
declare function checkVersion(row: Pick<HydratedDocument<Order>, '__v'> | undefined): void;

// Consumer declarations must be able to name the state carried by the query.
export const ordersQuery = Orders.find();
export const codesQuery = Orders.find().lean().distinct('code').orFail().lean(false);
export const projectedQuery = Orders.find().setOptions({ lean: true, projection: { code: 1, _id: 0 } });

async function projection(hideId: boolean) {
  const query = Orders.find({}, { code: 1, _id: 0 });
  const page = await query.paginate({ lean: true });
  page.docs[0]?.code.toUpperCase();
  // @ts-expect-error Removing _id from a projection cannot restore document methods.
  page.docs[0]?.save();
  // @ts-expect-error _id was explicitly excluded.
  page.docs[0]?._id;
  // @ts-expect-error The direct query has the same projection.
  (await query)[0]?._id;
  // @ts-expect-error The selected document only contains code.
  page.docs[0]?.total;
  const single = await Orders.findOne({}, { _id: 0 }).paginate({ lean: true });
  single.docs[0]?.total.toFixed();
  // @ts-expect-error A projection can exclude just _id.
  single.docs[0]?._id;
  // @ts-expect-error The same applies to a single-document query.
  single.docs[0]?.format();
  const original = await Orders.paginate({}, { projection: { total: 1, _id: false }, lean: true });
  original.docs[0]?.total.toFixed();
  // @ts-expect-error Static calls respect the selected fields too.
  original.docs[0]?.code;
  // @ts-expect-error The projection removes _id.
  original.docs[0]?._id;

  const selected = Orders.find().select<CodeOnly>('code');
  (await selected.lean().paginate()).docs[0]?._id.toHexString();
  const allFields = Orders.find().select<Order>('code total -_id customer reviewer');
  (await allFields)[0]?.format();
  const direct = (await allFields.lean())[0];
  direct?.total.toFixed();
  // @ts-expect-error Selecting every schema field still excludes _id here.
  direct?._id;
  // @ts-expect-error The inclusive selection did not request the version key.
  direct?.__v;
  const explicit = await Orders.find().select<CodeOnly & { _id: Types.ObjectId; __v: number }>('code __v').lean();
  explicit[0]?._id.toHexString();
  explicit[0]?.__v.toFixed();
  const byName = Orders.find().select<CodeOnly>(['code']);
  (await byName.paginate()).docs[0]?._id.toHexString();
  const byList = Orders.find().select<Order>(['code', '-_id', 'total', 'customer', 'reviewer']);
  // @ts-expect-error The exclusion can appear in the middle of an array.
  (await byList.lean())[0]?._id;
  // A runtime list may contain '-_id'. Keep the other fields and methods precise.
  const names: string[] = ['code'];
  const dynamicFields = Orders.find().select<CodeOnly>(names);
  const row = (await dynamicFields.paginate()).docs[0];
  row?._id?.toHexString();
  row?.format();
  // @ts-expect-error The identifier is not guaranteed.
  row?._id.toHexString();
  // @ts-expect-error Optional metadata must not restore excluded fields.
  row?.total;
  const leanRow = (await dynamicFields.lean().sort('code').paginate()).docs[0];
  leanRow?.code.toUpperCase();
  leanRow?._id?.toHexString();
  // @ts-expect-error The sorted page still uses the dynamic projection.
  leanRow?._id.toHexString();
  // @ts-expect-error Hydrating the same query cannot guarantee the identifier.
  (await dynamicFields.lean().lean(false))[0]?._id.toHexString();
  const replaced = dynamicFields.setOptions({ projection: { code: 1 } });
  (await replaced.lean())[0]?._id.toHexString();
  const exclusions = Orders.find().select<Omit<Order, 'total'>>(hideId ? ['-total', '-_id'] : ['-total']);
  checkVersion((await exclusions)[0]);
  (await exclusions)[0]?._id?.toHexString();
  // @ts-expect-error Both branches exclude total, but only one also excludes _id.
  (await exclusions.lean().paginate()).docs[0]?._id.toHexString();
  const version = Orders.find().select<Order>(hideId ? ['-__v', '-_id'] : ['-__v']);
  // @ts-expect-error An explicit version exclusion does not guarantee _id.
  (await version)[0]?._id.toHexString();
  // @ts-expect-error Both branches exclude the version key.
  (await version)[0]?.__v;
  (await Orders.find().select<CodeOnly>(['code', 'customer.name']))[0]?._id.toHexString();
  (await Orders.find().select<CodeOnly>(['code', '+total']).lean().paginate()).docs[0]?._id.toHexString();
  (await Orders.find().select<Omit<Order, 'total'>>(['-total']))[0]?._id.toHexString();
  checkVersion((await Orders.find().select<Order>(['-customer.name']))[0]);
  const lastInList = await Orders.find().select<CodeOnly>(['code', 'customer.name', '-_id']);
  // @ts-expect-error The exclusion follows a nested path.
  lastInList[0]?._id;

  // A selection that only excludes fields returns the version key.
  const withoutTotal = Orders.find().select<Omit<Order, 'total'>>('-total');
  checkVersion((await withoutTotal)[0]);
  checkVersion((await withoutTotal.paginate()).docs[0]);
  // @ts-expect-error The selection excluded total.
  (await withoutTotal)[0]?.total;
  checkVersion((await Orders.find().select<Omit<Order, 'total'>>({ total: 0 }))[0]);
  checkVersion((await Orders.find().select<Omit<Order, 'total'>>(['-total', '-customer.name']))[0]);
  const withoutId = await Orders.find().select<Order>('-_id');
  checkVersion(withoutId[0]);
  // @ts-expect-error Excluding _id alone still removes it.
  withoutId[0]?._id;
  const withoutVersion = await Orders.find().select<Omit<Order, 'total'>>('-total -__v');
  withoutVersion[0]?._id.toHexString();
  // @ts-expect-error The exclusive selection names the version key.
  withoutVersion[0]?.__v;
  const idFirst = await Orders.find().select<CodeOnly>('-_id code');
  // @ts-expect-error Excluding _id first does not make the selection exclusive.
  idFirst[0]?.__v;

  const notes = Notes.find().select<Omit<Note, 'text'>>({ text: 0 });
  const withoutText = (await notes.lean())[0];
  withoutText?.code.toUpperCase();
  withoutText?._id.toHexString();
  // @ts-expect-error Leaving out an optional field is still a selection.
  withoutText?.text;
  const notePage = await notes.lean().paginate();
  notePage.docs[0]?._id.toHexString();
  // @ts-expect-error Rebuilding the page does not restore the optional field.
  notePage.docs[0]?.text;
  const restoredNote = (await notes.lean().paginate({ select: 'text' })).docs[0];
  restoredNote?.text?.toUpperCase();
  const invoice = (await Invoices.find().select<{ code: string }>('code').lean())[0];
  invoice?._id.toUpperCase();
  // @ts-expect-error The schema supplies a string identifier.
  invoice?._id.toHexString();

  const cleared = await selected.paginate({ populate: [], lean: false });
  cleared.docs[0]?.save();
  cleared.docs[0]?.format();
  // @ts-expect-error Removing population must preserve the projection.
  cleared.docs[0]?.total.toFixed();

  const changed = await selected.lean().paginate({ select: 'total' });
  changed.docs[0]?.total.toFixed();
  // @ts-expect-error Per-call select replaces the query projection.
  changed.docs[0]?.code.toUpperCase();
  const replacement = await selected.paginate({ projection: { total: 1, _id: 0 } });
  replacement.docs[0]?.total.toFixed();
  replacement.docs[0]?.save();
  // @ts-expect-error Explicitly excluded from the new projection.
  replacement.docs[0]?._id;
  // @ts-expect-error The old selection does not apply.
  replacement.docs[0]?.code;

  const reversed = await Orders.find().lean().select<CodeOnly>('code').paginate();
  reversed.docs[0]?.code.toUpperCase();
  // @ts-expect-error A typed select cannot disable lean.
  reversed.docs[0]?.save();
  const counted = await selected.lean().countDocuments().paginate();
  // @ts-expect-error Count results cannot reset the original lean flag.
  counted.docs[0]?.save();
  // @ts-expect-error Count results cannot undo the projection either.
  counted.docs[0]?.total;
  const one = await Orders.find().lean().findOne().paginate();
  // @ts-expect-error findOne preserves lean.
  one.docs[0]?.save();
  const toggled = await Orders.find().lean().select<CodeOnly>('code').lean(false).paginate();
  toggled.docs[0]?.save();
  // @ts-expect-error The projection remains in effect when hydration changes.
  toggled.docs[0]?.total;
}

async function replacement(flag: boolean, opts: { populate: string[]; lean?: false }) {
  const optional = await Orders.find().lean().paginate(opts);
  // @ts-expect-error Missing lean inherits the original query mode.
  optional.docs[0]?.save();
  const conditional = await Orders.find().lean().paginate({
    populate: [],
    lean: flag ? false : undefined,
  });
  // @ts-expect-error undefined is ignored when merging options.
  conditional.docs[0]?.save();
  for (const doc of conditional.docs) {
    if ('save' in doc) doc.format();
  }

  const query = Orders.find().populate<Paths>(['customer', 'reviewer']);
  const direct = (await query.lean())[0];
  direct?.customer.name.toUpperCase();
  // @ts-expect-error The original query also propagates lean to its references.
  direct?.customer.save();
  const repeated = await query.paginate({ populate: 'customer', lean: false });
  repeated.docs[0]?.customer.name.toUpperCase();
  repeated.docs[0]?.customer.save();
  repeated.docs[0]?.reviewer.toHexString();
  // @ts-expect-error This reference was populated again.
  repeated.docs[0]?.customer.toHexString();
  const partial = await query.paginate({ populate: [{ path: 'reviewer' }], lean: true });
  partial.docs[0]?.customer.toHexString();
  partial.docs[0]?.reviewer.name.toUpperCase();
  // @ts-expect-error The retained reference is plain.
  partial.docs[0]?.reviewer.save();
  const capturedQuery = Orders.find().lean().populate<Pick<Paths, 'customer'>>('customer');
  const captured = await capturedQuery.lean(false).paginate();
  captured.docs[0]?.save();
  // @ts-expect-error populate captured the previous lean setting for the customer.
  captured.docs[0]?.customer.save();
  const repopulated = await capturedQuery.paginate({ lean: false, populate: 'customer' });
  repopulated.docs[0]?.customer.save();
  const updated = Orders.find().populate<Paths>(['customer', 'reviewer'])
    .populate({ path: 'customer', options: { lean: true } });
  const refreshed = await updated.paginate();
  refreshed.docs[0]?.save();
  refreshed.docs[0]?.customer.name.toUpperCase();
  refreshed.docs[0]?.reviewer.save();
  // @ts-expect-error The second populate replaces the customer's original options.
  refreshed.docs[0]?.customer.save();
  // @ts-expect-error The direct query uses the same replacement.
  (await updated)[0]?.customer.save();
  const restored = await updated.populate({ path: 'customer', options: { lean: false } }).paginate({ lean: true });
  restored.docs[0]?.customer.save();
  // @ts-expect-error Only the customer opted out of lean.
  restored.docs[0]?.reviewer.save();
  const separate = await query.paginate({
    lean: false,
    populate: [{ path: 'customer', options: { lean: true } }, 'reviewer'],
  });
  separate.docs[0]?.reviewer.save();
  // @ts-expect-error Only the customer was populated as a plain object.
  separate.docs[0]?.customer.save();
  const explicit = await Orders.find().populate<Pick<Paths, 'customer'>>({
    path: 'customer', options: { lean: false },
  }).paginate({ lean: true });
  explicit.docs[0]?.customer.save();
  // @ts-expect-error The parent is still lean.
  explicit.docs[0]?.save();
  const broad: PaginateOptions<Order> = { populate: [] };
  const maybeCleared = await query.paginate(broad);
  // @ts-expect-error An optional population can reset this reference to an ObjectId.
  maybeCleared.docs[0]?.customer.name.toUpperCase();
  for (const doc of maybeCleared.docs) {
    if ('name' in doc.customer) doc.customer.name.toUpperCase();
    else doc.customer.toHexString();
  }
}

async function transformations() {
  const custom = Orders.find().lean<CodeOnly[]>().lean();
  (await custom)[0]?.code.toUpperCase();
  // @ts-expect-error Reapplying lean does not undo the explicit document type.
  (await custom)[0]?.total;
  const lean = Orders.find().lean();
  const page = await lean.paginate();
  type Versioned<T> = '__v' extends keyof T ? true : false;
  const sameVersionKey: Versioned<Awaited<typeof lean>[number]> extends Versioned<typeof page.docs[number]> ? true : false = true;
  void sameVersionKey;
  const codes = Orders.find().transform(rows => rows.map(row => row.code));
  (await codes.lean())[0]?.toUpperCase();
  const transformed = Orders.findOne().transform(async row => row?.code ?? '').orFail();
  const resolved: Promise<string> = transformed.exec();
  transformed.then(code => {
    code.toUpperCase();
    // @ts-expect-error The callback receives the resolved string.
    code.then();
  });
  // @ts-expect-error exec() does not wrap the transform's promise twice.
  const nested: Promise<Promise<string>> = transformed.exec();
  void [resolved, nested];
  const distinct = codes.distinct('code').lean();
  (await distinct)[0]?.toUpperCase();
  const same = await distinct.paginate();
  same.docs[0]?.code.toUpperCase();
  // @ts-expect-error transform and distinct both return string[] but the page is lean.
  same.docs[0]?.save();
  const count = await Orders.find().transform(rows => rows.length).countDocuments().lean().paginate();
  // @ts-expect-error transform and countDocuments both return number but the page is lean.
  count.docs[0]?.save();
  const populated = await codes.populate<Paths>(['customer', 'reviewer']).paginate({ lean: true });
  populated.docs[0]?.code.toUpperCase();
  populated.docs[0]?.customer.name.toUpperCase();
  // @ts-expect-error A populated page comes from a new find without the transformation.
  populated.docs[0]?.toUpperCase();
}

async function operations(flag: boolean) {
  const update = Orders.findOneAndUpdate({}, { total: 1 }).lean(flag);
  const updated = await update.paginate();
  updated.docs[0]?.total.toFixed();
  // @ts-expect-error The flag can enable lean for the page.
  updated.docs[0]?.save();
  // @ts-expect-error The original operation can also return plain objects.
  (await update)?.save();
  const restored = await Orders.findOneAndUpdate({}, { total: 1 }).lean().lean(false).paginate();
  restored.docs[0]?.save();
  const wrapped = Orders.findOneAndUpdate({}, { total: 1 }, { includeResultMetadata: true });
  (await wrapped.lean(flag)).value?.code.toUpperCase();
  // @ts-expect-error The metadata envelope stays, but the document can be lean.
  (await wrapped.lean(flag)).value?.save();
  (await wrapped.lean().lean(false)).value?.save();
  const remove = await Orders.findOneAndDelete({}).lean(flag).paginate();
  // @ts-expect-error The flag can enable lean.
  remove.docs[0]?.format();
  const replace = await Orders.findOneAndReplace({}, { total: 2 }).lean(flag).paginate();
  // @ts-expect-error Replacements use the same rule.
  replace.docs[0]?.save();
  const fromOptions = Orders.findOneAndUpdate({}, { total: 1 }, { lean: flag, includeResultMetadata: true });
  (await fromOptions).value?.code.toUpperCase();
  // @ts-expect-error The metadata value can be lean.
  (await fromOptions).value?.format();
  // @ts-expect-error The original options also apply to the page.
  (await fromOptions.paginate()).docs[0]?.save();
  const created = await Orders.findOneAndUpdate({}, { total: 1 }, { upsert: true, new: true, lean: false });
  created.format();

  const native = await Orders.find().lean().distinct('code').orFail().lean(false);
  native[0]?.toUpperCase();
  // @ts-expect-error Executing the original query still returns strings.
  native[0]?.save();
  const count: number = await Orders.find().lean().countDocuments().lean(false);
  const nativeCount: number = await Orders.countDocuments().lean(false);
  const nativeCodes: string[] = await Orders.distinct('code').lean(false);
  void [count, nativeCount, nativeCodes];
}

// Earlier 8.x declarations have a two-argument distinct method. The same
// test checks inheritance there and the third-argument override elsewhere.
type SupportsOptions = '2' extends keyof Parameters<Query<unknown, Order>['distinct']> ? true : false;
async function distinctOptions(...args: SupportsOptions extends true ? [{ lean: true }] : []) {
  const chained = Orders.find().distinct('code', {}, ...args);
  const direct = Orders.distinct('code', {}, ...args);
  const values: string[] = await chained;
  const page = await chained.paginate();
  const other = await direct.paginate();
  page.docs[0]?.code.toUpperCase();
  other.docs[0]?.code.toUpperCase();
  type IsPlain<T> = 'save' extends keyof T ? false : true;
  const queryUsesOptions: IsPlain<typeof page.docs[number]> extends SupportsOptions ? true : false = true;
  const modelUsesOptions: IsPlain<typeof other.docs[number]> extends SupportsOptions ? true : false = true;
  void [values, queryUsesOptions, modelUsesOptions];
}

async function repository<T extends { code: string; total: number }>(model: PaginateModel<T>, flag: boolean) {
  const one = await model.findOne().paginate();
  one.docs[0]?.code.toUpperCase();
  one.docs[0]?.save();
  const dynamic = await model.find().lean(flag).paginate();
  dynamic.docs[0]?.code.toUpperCase();
  // @ts-expect-error An unknown flag still requires narrowing in generic code.
  dynamic.docs[0]?.save();
  const distinct = await model.find().distinct('code').paginate({ lean: true });
  distinct.docs[0]?.code.toUpperCase();
  // @ts-expect-error A lean page has no save method.
  distinct.docs[0]?.save();

  // Named projections also work when T is still a type parameter.
  const selected = await model.paginate({}, { select: 'code' });
  selected.docs[0]?.code.toUpperCase();
  selected.docs[0]?.save();
  // @ts-expect-error Even a known field in the constraint can be excluded.
  selected.docs[0]?.total.toFixed();
  const chained = await model.find().paginate({ select: 'code', lean: true });
  chained.docs[0]?.code.toUpperCase();
  // @ts-expect-error A projected lean document has no save method.
  chained.docs[0]?.save();
  // @ts-expect-error Only code was requested.
  chained.docs[0]?.total.toFixed();
  const filtered = await model.findOne({}, { code: 1, _id: 0 }).paginate();
  filtered.docs[0]?.code.toUpperCase();
  filtered.docs[0]?.save();
  // @ts-expect-error The projection explicitly excludes _id.
  filtered.docs[0]?._id;
  // @ts-expect-error The projection omits total.
  filtered.docs[0]?.total;
  const populated = await model.find().populate('customer').paginate();
  populated.docs[0]?.code.toUpperCase();
  populated.docs[0]?.save();
  const byId = await model.findById('id').paginate();
  byId.docs[0]?.code.toUpperCase();
  byId.docs[0]?.save();
  const where = await model.where('code').equals('x').paginate({ lean: flag });
  where.docs[0]?.code.toUpperCase();
  // @ts-expect-error The flag can enable lean on a query created by where().
  where.docs[0]?.save();
}

async function executionOptions(flag: boolean, options: QueryOptions<Order>) {
  const staticPage = await Orders.paginate({}, { options: { lean: true } });
  // @ts-expect-error The execution options can set lean on the new find.
  staticPage.docs[0]?.save();
  const queryPage = await Orders.find().paginate({ options: { lean: true } });
  // @ts-expect-error The query helper passes execution options to setOptions too.
  queryPage.docs[0]?.format();
  const explicit = await Orders.find().setOptions({ lean: true }).paginate();
  // @ts-expect-error The plugin inherits lean from mongooseOptions().
  explicit.docs[0]?.save();
  const dynamic = await Orders.find().setOptions({ lean: flag }).paginate();
  // @ts-expect-error The flag may enable lean.
  dynamic.docs[0]?.save();
  const override = await Orders.find().lean().paginate({ lean: false, options: { lean: true } });
  override.docs[0]?.format();
  const inherited = await Orders.find().lean().paginate({ options: { lean: false } });
  // @ts-expect-error The inherited setting is applied after setOptions.
  inherited.docs[0]?.save();
  const disabled = await Orders.find().lean(false).paginate({ options: { lean: true } });
  disabled.docs[0]?.save();
  const broad = await Orders.find().setOptions(options).paginate();
  // @ts-expect-error QueryOptions permits lean.
  broad.docs[0]?.save();
  const fromFind = await Orders.find({}, null, { lean: flag }).paginate();
  // @ts-expect-error A dynamic flag in the initial query can enable lean too.
  fromFind.docs[0]?.save();
  const projected = await Orders.findOne({}, { code: 1, _id: 0 }, { lean: flag }).paginate();
  projected.docs[0]?.code.toUpperCase();
  // @ts-expect-error A projection does not make the flag constant.
  projected.docs[0]?.save();
  // @ts-expect-error Both branches omit _id.
  projected.docs[0]?._id;

  const setter = Orders.find().setOptions({ lean: true, projection: { code: 1, _id: 0 } });
  const direct = (await setter)[0];
  direct?.code.toUpperCase();
  // @ts-expect-error The original query omits total.
  direct?.total;
  // @ts-expect-error The original query explicitly excludes _id.
  direct?._id;
  // @ts-expect-error The original query is lean.
  direct?.save();
  const rebuilt = await setter.paginate();
  rebuilt.docs[0]?.code.toUpperCase();
  // @ts-expect-error The projection also applies to the new find.
  rebuilt.docs[0]?.total;
  // @ts-expect-error The new find also excludes _id.
  rebuilt.docs[0]?._id;
  // @ts-expect-error An inclusive projection also omits the native version key.
  rebuilt.docs[0]?.__v;
  const nested = await Orders.paginate({}, {
    projection: { total: 1 }, options: { projection: { code: 1, _id: 0 } }, lean: true,
  });
  nested.docs[0]?.code.toUpperCase();
  // @ts-expect-error setOptions replaces the initial projection.
  nested.docs[0]?.total;
  // @ts-expect-error The execution options also exclude _id.
  nested.docs[0]?._id;
  const hydrated = await setter.lean(false).paginate();
  hydrated.docs[0]?.format();
  // @ts-expect-error Reverting to hydrated documents preserves the projection.
  hydrated.docs[0]?.total;
  const changed = await setter.paginate({ select: 'total' });
  changed.docs[0]?.total.toFixed();
  changed.docs[0]?._id.toHexString();
  // @ts-expect-error A per-call selection replaces the projection.
  changed.docs[0]?.code;
  const onlyProjection = Orders.find().setOptions({ projection: { total: 0 } });
  (await onlyProjection)[0]?.save();
  // @ts-expect-error No lean flag is required to apply the projection.
  (await onlyProjection.lean().paginate()).docs[0]?.total;
}

interface Shipment {
  code: string;
  total: number;
  secret: string;
  address: { city: string; zip: string };
  items: { sku: string; price: number }[];
  customer: Types.ObjectId;
}
type ShipmentMethods = { format(): string };
type ShipmentDoc = PaginateHydratedDocument<Shipment, {}, ShipmentMethods>;
declare const Shipments: PaginateModel<Shipment, {}, ShipmentMethods>;
declare const Customers: Model<{ name: string }>;

// A query is often built step by step in one variable. Every step that keeps
// the result type has to stay assignable to it.
async function reassignment(flag: boolean): Promise<PaginateResult<ShipmentDoc>> {
  let query = Shipments.find();
  query = query.sort({ code: 1 });
  query = query.populate('customer');
  query = query.populate({ path: 'customer', select: 'name' });
  query = query.populate('customer', 'name', Customers);
  query = query.find({ code: 'x' });
  query = query.select('code');
  query = query.orFail();
  query = query.setOptions({ maxTimeMS: 5 });
  if (flag) query = query.lean(false);
  const docs: ShipmentDoc[] = await query;
  void docs;

  let single = Shipments.findOne();
  single = single.populate('customer');
  single = single.findOne({ code: 'x' });
  let plain = Shipments.find().lean();
  plain = plain.populate('customer');
  plain = plain.find({});
  plain = plain.lean();
  let native = Shipments.where('code').equals('x');
  native = native.populate('customer');
  void [single, plain, native];

  // An annotation on the page must not be used to infer the options.
  const page: PaginateResult<ShipmentDoc> = await query.paginate();
  const withOptions: PaginateResult<ShipmentDoc> = await Shipments.find().paginate({ page: 1, limit: 5 });
  void [page, withOptions];
  // @ts-expect-error The annotation cannot turn a lean page into documents.
  const lean: PaginateResult<ShipmentDoc> = await Shipments.find().lean().paginate();
  void lean;
  return Shipments.find().sort('code').paginate();
}

async function changedMode(flag: boolean) {
  let hydrated = Orders.find();
  hydrated = hydrated.lean(false);
  (await hydrated.paginate({ options: { lean: true } })).docs[0]?.save();

  let distinct = Orders.find().distinct('code');
  distinct = distinct.lean(false);
  (await distinct.paginate({ options: { lean: true } })).docs[0]?.format();
  let counted = Orders.find().countDocuments();
  counted = counted.lean(false);
  (await counted.paginate({ options: { lean: true } })).docs[0]?.save();
  let transformedCount = Orders.find().transform(rows => rows.length);
  transformedCount = transformedCount.lean(false);
  (await transformedCount.paginate({ options: { lean: true } })).docs[0]?.save();

  let codes = Orders.distinct('code');
  const plain = codes.lean();
  const values: string[] = await plain;
  (await plain.paginate()).docs[0]?.code.toUpperCase();
  // @ts-expect-error Enabling lean changes the page even when the direct result is still string[].
  codes = plain;
  // @ts-expect-error The lean page has no save method.
  (await plain.paginate()).docs[0]?.save();

  let count = Orders.find().countDocuments();
  const enabled = count.setOptions({ lean: true });
  const total: number = await enabled;
  // @ts-expect-error The original query variable only represents hydrated pages.
  count = enabled;
  // @ts-expect-error The new query now produces lean pages.
  (await enabled.paginate()).docs[0]?.save();

  let mapped = Orders.find().transform(rows => rows.map(row => row.code));
  const conditional = mapped.lean(flag);
  const transformed: string[] = await conditional;
  // @ts-expect-error A boolean flag can also enable lean.
  mapped = conditional;
  // @ts-expect-error The page may be lean even though the transformation returns strings.
  (await conditional.paginate()).docs[0]?.save();
  void [values, total, transformed];
}

async function projectionForms(flag: boolean) {
  // Values that are not literals cannot tell an inclusion from an exclusion.
  const hidden = { secret: 0 };
  const fromVariable = await Shipments.paginate({}, { projection: hidden });
  fromVariable.docs[0]?.code?.toUpperCase();
  fromVariable.docs[0]?.format();
  // @ts-expect-error A number is too wide to guarantee the exclusion of secret.
  fromVariable.docs[0]?.secret.toUpperCase();
  const dynamic = await Shipments.find().paginate({ projection: { secret: flag ? 0 : 1 }, lean: true });
  dynamic.docs[0]?.code?.toUpperCase();
  // @ts-expect-error When secret is the only field included, code is missing.
  dynamic.docs[0]?.code.toUpperCase();
  const choice = await Shipments.paginate({}, { lean: true, select: flag ? 'code' : 'total' });
  // @ts-expect-error The selection may include only total.
  choice.docs[0]?.code.toUpperCase();
  for (const doc of choice.docs) {
    if ('code' in doc) doc.code.toUpperCase();
    else doc.total.toFixed();
  }
  const sliced = await Shipments.find().paginate({ projection: { items: { $slice: 5 } }, lean: true });
  sliced.docs[0]?.code.toUpperCase();
  const excluded = await Shipments.paginate({}, {
    lean: true, projection: { _id: 0, secret: 0, items: { $slice: 1 } },
  });
  excluded.docs[0]?.code.toUpperCase();
  excluded.docs[0]?.items[0]?.price.toFixed();
  // @ts-expect-error $slice leaves explicit exclusions in place.
  excluded.docs[0]?.secret;
  // @ts-expect-error This also applies to _id.
  excluded.docs[0]?._id;
  const scored = await Shipments.paginate({}, {
    projection: { score: { $meta: 'textScore' } },
    sort: { score: { $meta: 'textScore' } },
  });
  scored.docs[0]?.code.toUpperCase();

  // A nested path keeps its parent field.
  const nested = await Shipments.paginate({}, { select: 'address.city code', lean: true });
  nested.docs[0]?.address.city.toUpperCase();
  // @ts-expect-error A sibling of the selected field is not fetched.
  nested.docs[0]?.address.zip;
  // @ts-expect-error Other top-level fields are still removed.
  nested.docs[0]?.total;
  const nestedObject = await Shipments.find().paginate({ projection: { 'address.city': 1 } });
  nestedObject.docs[0]?.address.city.toUpperCase();
  nestedObject.docs[0]?.format();
  // @ts-expect-error Only the address was selected.
  nestedObject.docs[0]?.code;
  const nestedExclusion = await Shipments.paginate({}, { select: '-address.zip -secret', lean: true });
  nestedExclusion.docs[0]?.address.city.toUpperCase();
  // @ts-expect-error The path is excluded inside the parent.
  nestedExclusion.docs[0]?.address.zip;
  // @ts-expect-error A top-level exclusion still applies.
  nestedExclusion.docs[0]?.secret;
  const direct = await Shipments.find({}, { _id: 0, 'items.sku': 1 });
  direct[0]?.items[0]?.sku.toUpperCase();
  // @ts-expect-error The projection applies to each array element.
  direct[0]?.items[0]?.price;
  // @ts-expect-error The direct query follows the same projection.
  direct[0]?.code;
  const list = await Shipments.find().paginate({ lean: true, projection: { 'items.sku': 1 } });
  list.docs[0]?.items[0]?.sku.toUpperCase();
  // @ts-expect-error The lean array also contains only the requested field.
  list.docs[0]?.items[0]?.price;

  // "+" can add a schema-excluded field, but never starts an inclusion.
  const forced = await Shipments.paginate({}, { select: 'code +secret', lean: true });
  forced.docs[0]?.secret?.toUpperCase();
  // @ts-expect-error An ordinary field is not forced into the selection.
  forced.docs[0]?.secret.toUpperCase();
  // @ts-expect-error The selection is still inclusive.
  forced.docs[0]?.total;
  const onlyForced = await Shipments.paginate({}, { select: '+secret', lean: true });
  onlyForced.docs[0]?.total.toFixed();

  // The plugin applies both options to the new find.
  const both = await Shipments.paginate({}, { select: 'code', projection: { total: 1 } });
  both.docs[0]?.total.toFixed();
  both.docs[0]?.code.toUpperCase();
  // @ts-expect-error Both options contribute to an inclusive projection.
  both.docs[0]?.secret;
  const chained = await Shipments.find().paginate({ select: 'code', projection: { total: 1, _id: 0 }, lean: true });
  chained.docs[0]?.total.toFixed();
  chained.docs[0]?.code.toUpperCase();
  // @ts-expect-error The explicit _id exclusion survives the select.
  chained.docs[0]?._id;
  // @ts-expect-error No other fields are included.
  chained.docs[0]?.secret;
}

interface Indexed {
  [key: string]: unknown;
  code: string;
}
declare const Untyped: PaginateModel;
declare const AnyModel: PaginateModel<any>;
declare const IndexedModel: PaginateModel<Indexed>;

// Fields cannot be removed by name from a loosely typed model.
async function looseModels() {
  (await Untyped.paginate({}, { select: 'code' })).docs[0]?.code.anything;
  (await AnyModel.paginate({}, { projection: { code: 1 }, lean: true })).docs[0]?.code;
  (await AnyModel.find().paginate({ select: 'code' })).docs[0]?.code.anything;
  (await AnyModel.find({}, { code: 1, _id: 0 }))[0]?.code.anything;
  (await IndexedModel.paginate({}, { select: 'code' })).docs[0]?.code.toUpperCase();
  const plain = await IndexedModel.find().paginate({ select: '-other', lean: true });
  plain.docs[0]?.code.toUpperCase();
  // @ts-expect-error Lean is still tracked for these models.
  plain.docs[0]?.save();
}

async function leanValues(options: boolean | Record<string, unknown>, optional?: boolean, off?: false, on?: true) {
  (await Shipments.find().lean(off))[0]?.format();
  (await Shipments.find().lean(off).paginate()).docs[0]?.save();
  (await Shipments.distinct('code').lean(off).paginate()).docs[0]?.format();
  const possible = await Shipments.find().lean(on).paginate();
  // @ts-expect-error A true flag enables lean.
  possible.docs[0]?.save();
  for (const doc of possible.docs) {
    if ('save' in doc) doc.save();
  }
  const explicit = await Shipments.find().lean(undefined).paginate();
  explicit.docs[0]?.save();
  // @ts-expect-error Calling lean without arguments enables lean.
  (await Shipments.find().lean().paginate()).docs[0]?.save();
  const page = await Shipments.find().lean(options).paginate();
  // @ts-expect-error An options object enables lean.
  page.docs[0]?.save();
  for (const doc of page.docs) {
    if ('save' in doc) doc.format();
  }
  const either = await Shipments.find().lean(optional ? { virtuals: true } : false).paginate();
  // @ts-expect-error One of the two values enables lean.
  either.docs[0]?.format();
  const unset = await Shipments.find().lean(optional).paginate();
  // @ts-expect-error The flag may be true.
  unset.docs[0]?.format();

  const withModel = await Shipments.find()
    .populate<{ customer: { name: string } }>('customer', 'name', Customers)
    .paginate();
  withModel.docs[0]?.customer.name.toUpperCase();
  withModel.docs[0]?.format();
}

// Exported so that the `declaration` option of this project serializes the
// return types, as a library or a composite project does. A projected
// hydrated document has to be written as a reference through `/types`.
// Written out member by member it exceeds what TypeScript can emit (TS7056).
export function declaredPages(page: number) {
  return {
    included: Shipments.paginate({}, { select: 'code total', page }),
    excluded: Shipments.paginate({}, { projection: { secret: 0 } }),
    nested: Shipments.find().paginate({ select: 'address.city code' }),
    chained: Shipments.find({ code: 'x' }).sort('code').paginate({ page, limit: 10, select: '-secret' }),
    fromOptions: Shipments.find().setOptions({ projection: { code: 1, _id: 0 } }).paginate(),
    plain: Shipments.find().paginate({ select: 'code', lean: true }),
  };
}

export function declaredQueries() {
  return {
    included: Shipments.find({}, { code: 1, _id: 0 }),
    single: Shipments.findOne({ code: 'x' }, { secret: 0, _id: 0 }),
  };
}

export class DeclaredRepository<T extends { code: string }> {
  constructor(private readonly model: PaginateModel<T>) {}

  list(page: number) {
    return this.model.find().paginate({ page, select: 'code' });
  }
}

void [projection, replacement, transformations, operations, distinctOptions, repository, executionOptions];
void [reassignment, changedMode, projectionForms, looseModels, leanValues];
