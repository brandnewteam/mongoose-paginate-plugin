import type { HydratedDocument, Query, QueryOptions, Types } from 'mongoose';
import type { PaginateModel, PaginateOptions } from 'mongoose-paginate-plugin';

interface Order {
  code: string;
  total: number;
  customer: Types.ObjectId;
  reviewer: Types.ObjectId;
}

type Customer = HydratedDocument<{ name: string }>;
type Paths = { customer: Customer; reviewer: Customer };
type CodeOnly = Pick<Order, 'code'>;
declare const Orders: PaginateModel<Order, {}, { format(): string }>;

async function projection() {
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

async function repository<T extends { code: string }>(model: PaginateModel<T>, flag: boolean) {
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
}

void [projection, replacement, transformations, operations, distinctOptions, repository, executionOptions];
