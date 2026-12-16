import './query-inference.test.js';
import mongoose, { Schema, type HydratedDocument, type Model } from 'mongoose';
import paginate, {
  paginate as namedPaginate,
  type CustomLabels,
  type LeanPaginateDocument,
  type PaginateFilter,
  type PaginateHydratedDocument,
  type PaginateModel,
  type PaginateOptions,
  type PaginateQueryHelpers,
  type PaginateResult,
} from 'mongoose-paginate-plugin';

interface IOrder {
  code: string;
  total: number;
  status: 'open' | 'paid';
}

interface IOrderMethods {
  formattedTotal(): string;
}

type OrderModel = PaginateModel<IOrder, {}, IOrderMethods>;

const orderSchema = new Schema<
  IOrder,
  OrderModel,
  IOrderMethods,
  PaginateQueryHelpers<IOrder>
>({
  code: { type: String, required: true },
  total: { type: Number, required: true },
  status: { type: String, enum: ['open', 'paid'], required: true },
});

orderSchema.method('formattedTotal', function () {
  return `${this.total.toFixed(2)} EUR`;
});

// Mongoose 8 & 9 compatible async pre-hook (no `next` callback)
orderSchema.pre('find', async function () {
  this.where({ status: 'open' });
});

// Plugin registration works with default export, named export, plugin options, and global mongoose.plugin
orderSchema.plugin(paginate);
orderSchema.plugin(namedPaginate, { limit: 25, leanWithId: true });
mongoose.plugin(paginate);
paginate.options = { limit: 20, lean: false };

const Order = mongoose.model<IOrder, OrderModel>('TypeOrder', orderSchema);

// Plain model without PaginateModel must NOT have `.paginate` (proves zero global module augmentation)
const plainSchema = new Schema<IOrder>({ code: String, total: Number, status: String });
const PlainOrder: Model<IOrder> = mongoose.model<IOrder>('TypePlainOrder', plainSchema);
// @ts-expect-error Paginate must not globally augment mongoose.Model
void PlainOrder.paginate;

async function verifyTypeInference() {
  // 1. Default hydrated result (0 arguments)
  const emptyCall = await Order.paginate();
  const hydratedDoc: PaginateHydratedDocument<IOrder, {}, IOrderMethods> | undefined =
    emptyCall.docs[0];
  const _compatHydrated: HydratedDocument<IOrder, IOrderMethods, PaginateQueryHelpers<IOrder>> | undefined =
    hydratedDoc;
  void _compatHydrated;
  const _code: string | undefined = hydratedDoc?.code;
  const _formatted: string | undefined = hydratedDoc?.formattedTotal();
  const _totalDocs: number = emptyCall.totalDocs;
  const _prevPage: number | null = emptyCall.prevPage;
  void _code;
  void _formatted;
  void _totalDocs;
  void _prevPage;

  // 2. Typed filter compatible with both FilterQuery (v8) and QueryFilter (v9)
  const filter: PaginateFilter<IOrder> = {
    status: 'open',
    total: { $gte: 100 },
  };
  const opts = {
    page: '2',
    limit: '15',
    sort: { total: -1 },
    select: 'code total',
    collation: { locale: 'en', strength: 2 },
    allowDiskUse: true,
    read: { pref: 'primary' },
    useEstimatedCount: false,
  } satisfies PaginateOptions<IOrder>;
  const paged: PaginateResult<HydratedDocument<IOrder, IOrderMethods, PaginateQueryHelpers<IOrder>>> =
    await Order.paginate(filter, opts);
  void paged;

  // 3. Lean result inference
  const leanRes = await Order.paginate(filter, { lean: true, leanWithVirtuals: true });
  const leanDoc: LeanPaginateDocument<IOrder> | undefined = leanRes.docs[0];
  const _leanCode: string | undefined = leanDoc?.code;
  const _leanId: string | undefined = leanDoc?.id;
  void _leanCode;
  void _leanId;
  // @ts-expect-error lean documents do not have Mongoose Document .save() method
  leanDoc?.save();

  // 4. Custom labels (default Record<string, any> and explicit generic override)
  const labels: CustomLabels = { docs: 'items', totalDocs: 'count', meta: 'paginator' };
  const dynamicCustom = await Order.paginate(filter, { customLabels: labels });
  void dynamicCustom.items;

  interface CustomOrderPage {
    items: IOrder[];
    paginator: { count: number };
  }
  const typedCustom = await Order.paginate<CustomOrderPage>(filter, { customLabels: labels });
  const _customCount: number = typedCustom.paginator.count;
  void _customCount;

  // 4b. useCustomCountFn receives the typed filter; a function without parameters still fits
  await Order.paginate(filter, {
    useCustomCountFn: (query) => {
      const typedQuery: PaginateFilter<IOrder> = query;
      return Order.countDocuments(typedQuery);
    },
  });
  await Order.paginate(filter, { useCustomCountFn: async () => 1 });
  await Order.find(filter).paginate({ useCustomCountFn: (query) => Order.countDocuments(query) });
  // @ts-expect-error the count function must return a number
  await Order.paginate(filter, { limit: 5, useCustomCountFn: () => 'many' });

  // 5. Chainable query helper (`schema.query.paginate`)
  const queryPaged = await Order.find({ status: 'open' })
    .sort({ total: -1 })
    .paginate({ page: 1, limit: 5 });
  queryPaged.docs[0]?.formattedTotal();
  const _qCode: string | undefined = queryPaged.docs[0]?.code;
  void _qCode;

  const queryLeanPaged = await Order.find({ status: 'open' })
    .lean()
    .paginate({ page: 1, limit: 5 });
  const _qlCode: string | undefined = queryLeanPaged.docs[0]?.code;
  void _qlCode;
  // @ts-expect-error pagination inherits lean() from the query
  queryLeanPaged.docs[0]?.save();
}

void verifyTypeInference;

async function verifyLeanOptions(lean: boolean) {
  const opts: PaginateOptions<IOrder> = { lean: true };
  const fromOptions = await Order.paginate({}, opts);
  const fromBoolean = await Order.paginate({}, { lean });
  const queryOptions = await Order.find().paginate(opts);
  const queryBoolean = await Order.find().paginate({ lean });

  type HydratedOrder = PaginateHydratedDocument<IOrder, {}, IOrderMethods>;
  // @ts-expect-error a contextual return type cannot rule out lean documents
  const unsafe: PaginateResult<HydratedOrder> = await Order.paginate({}, opts);
  // @ts-expect-error query results cannot be narrowed by the assignment either
  const unsafeQuery: PaginateResult<HydratedOrder> = await Order.find().paginate({ lean });
  void [unsafe, unsafeQuery];
  // @ts-expect-error the annotation allows lean documents
  fromOptions.docs[0]?.save();
  // @ts-expect-error the boolean is only known at runtime
  fromBoolean.docs[0]?.save();
  // @ts-expect-error query helpers must respect the same options
  queryOptions.docs[0]?.save();
  // @ts-expect-error instance methods are unavailable on the lean branch
  queryBoolean.docs[0]?.formattedTotal();

  for (const doc of fromOptions.docs) {
    const code: string = doc.code;
    if ('save' in doc) {
      await doc.save();
      doc.formattedTotal();
    } else {
      const plain: LeanPaginateDocument<IOrder> = doc;
      void plain;
    }
    void code;
  }

  const hydrated = await Order.paginate({}, { lean: false });
  hydrated.docs[0]?.formattedTotal();
  const override = await Order.find().lean().paginate({ lean: false });
  override.docs[0]?.formattedTotal();
  const maybeOverride: { lean?: false } = lean ? {} : { lean: false };
  const inherited = await Order.find().lean().paginate(maybeOverride);
  for (const doc of inherited.docs) {
    // @ts-expect-error an omitted override keeps the chained lean result
    doc.save();
    if ('save' in doc) await doc.save();
  }
  const stillHydrated = await Order.find().paginate(maybeOverride);
  stillHydrated.docs[0]?.save();
  const populated = await Order.find()
    .populate<{ customer: { name: string } }>('customer')
    .paginate({ lean: false });
  populated.docs[0]?.customer.name.toUpperCase();
  populated.docs[0]?.save();
  const plain = await Order.find().paginate({ lean: { virtuals: true } });
  // @ts-expect-error lean option objects also enable lean mode
  plain.docs[0]?.save();

  type Summary = { display: string };
  const projected = await Order.find().lean<Summary[]>().paginate({ limit: 1 });
  projected.docs[0]?.display.toUpperCase();
  // @ts-expect-error preserve the shape inferred from the query
  projected.docs[0]?.code;

  const explicit = await Order.paginate<Summary>({}, opts);
  explicit.docs[0]?.display.toUpperCase();
  const query = Order.find();
  const explicitLean = await query.paginate<Summary>({ lean: true });
  explicitLean.docs[0]?.display.toUpperCase();
  const explicitOptions = await query.paginate<Summary>(opts);
  explicitOptions.docs[0]?.display.toUpperCase();
  const explicitQuery = await query.paginate<typeof query, Summary>({ lean });
  explicitQuery.docs[0]?.display.toUpperCase();
  const custom = await query.paginate<{ items: Summary[] }>({
    lean,
    customLabels: { docs: 'items' },
  });
  custom.items[0]?.display.toUpperCase();
  // @ts-expect-error custom labels replace the entire result type
  custom.docs;
}

void verifyLeanOptions;

async function verifyQueryHelperInference(lean: boolean) {
  const opts: PaginateOptions<IOrder> = { lean };
  type Populated = { customer: { name: string } };
  type Summary = { display: string };

  // `satisfies` validates the options and keeps the literal value of `lean`.
  const hydratedOptions = { lean: false, limit: 5 } satisfies PaginateOptions<IOrder>;
  const fromHydratedOptions = await Order.paginate({}, hydratedOptions);
  fromHydratedOptions.docs[0]?.formattedTotal();
  const leanOptions = { lean: true, limit: 5 } satisfies PaginateOptions<IOrder>;
  const fromLeanOptions = await Order.paginate({}, leanOptions);
  // @ts-expect-error the literal true selects the lean overload
  fromLeanOptions.docs[0]?.save();
  const queryLeanOptions = await Order.find().paginate(leanOptions);
  // @ts-expect-error the query helper reads the same literal
  queryLeanOptions.docs[0]?.save();

  // Broad options can clear a virtual path as well as a stored reference.
  const populatedBroad = await Order.find().populate<Populated>('customer').paginate(opts);
  for (const doc of populatedBroad.docs) {
    // @ts-expect-error populate: [] would leave this virtual path absent
    doc.customer.name.toUpperCase();
    if ('customer' in doc) doc.customer.name.toUpperCase();
    if ('save' in doc) await doc.save();
  }
  const leanOnly: Pick<PaginateOptions<IOrder>, 'lean'> = { lean };
  const retained = await Order.find().populate<Populated>('customer').paginate(leanOnly);
  for (const doc of retained.docs) {
    doc.customer.name.toUpperCase();
    if ('save' in doc) {
      doc.customer.name.toUpperCase();
      await doc.save();
    }
  }
  const populatedBoolean = await Order.find().populate<Populated>('customer').paginate({ lean });
  for (const doc of populatedBoolean.docs) {
    if ('save' in doc) doc.customer.name.toUpperCase();
  }

  // Cancelling .lean() per call rebuilds the hydrated document with the populated paths.
  const rehydrated = await Order.find()
    .lean()
    .populate<Populated>('customer')
    .paginate({ lean: false });
  rehydrated.docs[0]?.customer.name.toUpperCase();
  rehydrated.docs[0]?.formattedTotal();
  rehydrated.docs[0]?.save();
  const rehydratedPlain = await Order.find().lean().paginate({ lean: false });
  const _rehydrated: PaginateHydratedDocument<IOrder, {}, IOrderMethods> | undefined =
    rehydratedPlain.docs[0];
  void _rehydrated;

  // Lean per call keeps what the query already typed.
  const populatedLean = await Order.find().populate<Populated>('customer').paginate({ lean: true });
  populatedLean.docs[0]?.customer.name.toUpperCase();
  const _populatedLeanId: string | undefined = populatedLean.docs[0]?.id;
  void _populatedLeanId;
  // @ts-expect-error populated lean documents are still plain
  populatedLean.docs[0]?.save();
  const projectedLean = await Order.find().lean<Summary[]>().paginate({ lean: true });
  projectedLean.docs[0]?.display.toUpperCase();
  // @ts-expect-error lean: true keeps the shape given to lean<T>()
  projectedLean.docs[0]?.code;
  const reset = await Order.find().lean<Summary[]>().paginate({ lean: false });
  reset.docs[0]?.code.toUpperCase();
  reset.docs[0]?.formattedTotal();
  // @ts-expect-error an explicit lean result is not a database projection
  reset.docs[0]?.display;

  // Single-document queries carry over .lean() as well.
  const single = await Order.findOne({ status: 'open' }).lean().paginate();
  const _singleCode: string | undefined = single.docs[0]?.code;
  void _singleCode;
  // @ts-expect-error findOne().lean() paginates plain documents
  single.docs[0]?.save();
  const singleHydrated = await Order.findOne({ status: 'open' }).paginate({ limit: 1 });
  singleHydrated.docs[0]?.formattedTotal();
  const counted = await Order.countDocuments().paginate();
  counted.docs[0]?.formattedTotal();

  // An explicit result type wins even when a query would be assignable to it.
  const query = Order.find();
  const loose = await query.paginate<Record<string, any>>({ lean: true });
  loose.docs[0]?.aggregated.toFixed(2);
  const anyLean = await query.paginate<any>({ lean: true });
  anyLean.docs[0].aggregated.toFixed(2);
  const anyBroad = await query.paginate<any>(opts);
  anyBroad.docs[0].aggregated.toFixed(2);
  const unknownDocs = await query.paginate<unknown>({ lean });
  // @ts-expect-error unknown documents have to be narrowed first
  unknownDocs.docs[0]?.code;

  // Lean options typed as an interface are accepted.
  interface LeanSettings {
    virtuals: boolean;
  }
  const leanSettings: LeanSettings = { virtuals: true };
  const withSettings = await Order.paginate({}, { lean: leanSettings });
  // @ts-expect-error a lean options object enables lean mode
  withSettings.docs[0]?.save();
  const queryWithSettings = await Order.find().paginate({ lean: leanSettings });
  // @ts-expect-error the query helper accepts the same object
  queryWithSettings.docs[0]?.save();
  // @ts-expect-error lean must be a boolean or an options object
  await Order.paginate({}, { lean: 'yes' });
}

void verifyQueryHelperInference;

async function verifyQueryExecution(lean: boolean) {
  const dynamic = await Order.find().lean(lean).sort({ code: 1 }).paginate();
  for (const doc of dynamic.docs) {
    doc.code.toUpperCase();
    // @ts-expect-error the query can return plain objects
    doc.save();
    if ('save' in doc) {
      await doc.save();
      doc.formattedTotal();
    }
  }
  const forceHydrated = await Order.find().lean(lean).paginate({ lean: false });
  forceHydrated.docs[0]?.formattedTotal();
  const disabled = await Order.find().lean(false).paginate();
  disabled.docs[0]?.formattedTotal();
  const enabled = await Order.find().lean(true).paginate();
  // @ts-expect-error the dynamic overload must leave literal true lean
  enabled.docs[0]?.save();
  const forceLean = await Order.find().lean(lean).paginate({ lean: true });
  // @ts-expect-error the per-call override takes precedence
  forceLean.docs[0]?.save();

  const single = await Order.findOne().lean().orFail().paginate();
  single.docs[0]?.code.toUpperCase();
  // @ts-expect-error orFail removes null, not lean mode
  single.docs[0]?.save();
  const hydrated = await Order.findOne().orFail().paginate();
  hydrated.docs[0]?.formattedTotal();

  // Only executing the original query runs its transformation.
  const transformed = Order.find()
    .transform(rows => rows.map(row => ({ upper: row.code.toUpperCase() })));
  (await transformed)[0]?.upper.toUpperCase();
  const page = await transformed.paginate({ lean: true });
  page.docs[0]?.code.toUpperCase();
  // @ts-expect-error paginate runs a separate find without transform
  page.docs[0]?.upper;
  // @ts-expect-error the per-call lean result stays plain
  page.docs[0]?.save();
  (await transformed.paginate()).docs[0]?.formattedTotal();

  const transformedLean = await Order.find().lean()
    .transform<string[]>(rows => rows.map(row => row.code))
    .transform(codes => codes.length)
    .paginate();
  transformedLean.docs[0]?.code.toUpperCase();
  // @ts-expect-error ignoring the transformation must not restore hydration
  transformedLean.docs[0]?.save();
  const leanAfterTransform = await transformed.lean().paginate();
  // @ts-expect-error a later lean() is forwarded to the new find
  leanAfterTransform.docs[0]?.save();
  const count: number = await Order.countDocuments().lean(lean);
  void count;
}

void verifyQueryExecution;

async function verifyDistinctPagination(lean: boolean) {
  const query = Order.find().distinct('code');
  const values = await query;
  const codes: string[] = values;
  values[0]?.toUpperCase();
  // @ts-expect-error executing distinct returns field values
  values[0]?.code;
  // @ts-expect-error an assignment cannot change the distinct field's type
  const wrongCodes: number[] = await Order.find().distinct('code').lean();
  void [codes, wrongCodes];

  const plain = await query.paginate({ lean: true });
  plain.docs[0]?.code.toUpperCase();
  plain.docs[0]?._id.toHexString();
  // @ts-expect-error pagination returns orders, not strings
  plain.docs[0]?.toUpperCase();
  // @ts-expect-error lean orders are plain objects
  plain.docs[0]?.save();

  const inherited = await query.paginate();
  inherited.docs[0]?.code.toUpperCase();
  inherited.docs[0]?.save();
  inherited.docs[0]?.formattedTotal();
  // @ts-expect-error hydrated orders are not strings either
  inherited.docs[0]?.toUpperCase();

  const hydrated = await query.paginate({ lean: false });
  hydrated.docs[0]?.save();
  hydrated.docs[0]?.formattedTotal();
  // @ts-expect-error the distinct field does not determine the document type
  hydrated.docs[0]?.toUpperCase();

  const dynamic = await query.paginate({ lean });
  for (const doc of dynamic.docs) {
    doc.code.toUpperCase();
    // @ts-expect-error the query returns documents in both branches
    doc.toUpperCase();
    // @ts-expect-error narrow the runtime flag's result before saving
    doc.save();
    if ('save' in doc) {
      await doc.save();
      doc.formattedTotal();
    }
  }

  const numeric = Order.distinct('total');
  (await numeric)[0]?.toFixed();
  const page = await numeric.paginate({ lean: true });
  page.docs[0]?.total.toFixed();
  // @ts-expect-error the page does not contain numbers
  page.docs[0]?.toFixed();

  const mapped = query.transform(items => items.map(code => code.toUpperCase()));
  (await mapped)[0]?.toUpperCase();
  (await mapped.paginate()).docs[0]?.formattedTotal();
  const withCustomer = Order.find().populate<{ customer: { name: string } }>('customer');
  const populated = await withCustomer.distinct('code').paginate();
  populated.docs[0]?.customer.name.toUpperCase();
  populated.docs[0]?.save();
  const populatedLean = await withCustomer.lean().distinct('code').paginate();
  populatedLean.docs[0]?.customer.name.toUpperCase();
  // @ts-expect-error changing operation retains both population and lean
  populatedLean.docs[0]?.save();

  const chained = Order.find().lean().distinct('code');
  (await chained)[0]?.toUpperCase();
  const inheritedLean = await chained.paginate();
  inheritedLean.docs[0]?.code.toUpperCase();
  // @ts-expect-error distinct retains the query's lean option for pagination
  inheritedLean.docs[0]?.save();
  (await chained.paginate({ lean: false })).docs[0]?.formattedTotal();
  const customLean = Order.find().lean<{ code: string }[]>().distinct('code');
  (await customLean)[0]?.toUpperCase();
  const fromCustomLean = await customLean.paginate();
  fromCustomLean.docs[0]?.code.toUpperCase();
  // @ts-expect-error lean<T>() still enables lean when distinct replaces its result
  fromCustomLean.docs[0]?.save();
  const reversed = Order.distinct('code').lean();
  (await reversed)[0]?.toUpperCase();
  // @ts-expect-error lean after distinct also applies to the new find
  (await reversed.paginate()).docs[0]?.save();
  const chainedFlag = await Order.find().distinct('code').lean(lean).paginate();
  for (const doc of chainedFlag.docs) {
    doc.code.toUpperCase();
    // @ts-expect-error lean may have been enabled on the query
    doc.save();
    if ('save' in doc) doc.formattedTotal();
  }
}

void verifyDistinctPagination;

async function verifyProjectedDistinct(lean: boolean) {
  const selected = Order.find().select<Pick<IOrder, 'code'>>('code');
  const query = selected.lean().distinct('code');
  const values: string[] = await query;
  values[0]?.toUpperCase();

  const page = await query.paginate();
  page.docs[0]?.code.toUpperCase();
  // @ts-expect-error the new find inherits lean
  page.docs[0]?.save();
  // @ts-expect-error only code was selected
  page.docs[0]?.total;
  const restored = await query.paginate({ lean: false });
  restored.docs[0]?.save();
  restored.docs[0]?.formattedTotal();
  // @ts-expect-error changing hydration does not change the projection
  restored.docs[0]?.total;

  const reversed = await selected.distinct('code').lean().paginate();
  reversed.docs[0]?.code.toUpperCase();
  // @ts-expect-error distinct leaves the projection in place
  reversed.docs[0]?.total;
  // @ts-expect-error lean after distinct is still applied
  reversed.docs[0]?.save();
  const toggled = await selected.lean().lean(false).distinct('code').paginate();
  toggled.docs[0]?.save();
  // @ts-expect-error toggling twice cannot restore unselected fields
  toggled.docs[0]?.total;
  const dynamic = await selected.lean(lean).distinct('code').paginate();
  for (const doc of dynamic.docs) {
    doc.code.toUpperCase();
    // @ts-expect-error neither branch includes total
    doc.total;
    // @ts-expect-error the flag may be true
    doc.save();
    if ('save' in doc) doc.formattedTotal();
  }

  // Recent Mongoose 9 versions also infer projections from the find arguments.
  const projected = Order.find({}, { code: 1 }).lean();
  const codes = projected.distinct('code');
  (await codes)[0]?.toUpperCase();
  const fromFind = await codes.paginate();
  fromFind.docs[0]?.code.toUpperCase();
  // @ts-expect-error typed find projections must not bypass lean tracking
  fromFind.docs[0]?.save();
  type HasTotal<T> = 'total' extends keyof T ? true : false;
  const sameProjection: HasTotal<typeof fromFind.docs[number]> extends
    HasTotal<Awaited<typeof projected>[number]> ? true : false = true;
  void sameProjection;
}

void verifyProjectedDistinct;

async function verifyLeanChanges(lean: boolean) {
  const restored = Order.find().lean().distinct('code').lean(false);
  (await restored)[0]?.toUpperCase();
  const page = await restored.paginate();
  page.docs[0]?.save();
  page.docs[0]?.formattedTotal();
  // @ts-expect-error the original operation still returns strings, the page returns documents
  page.docs[0]?.toUpperCase();
  const beforeDistinct = await Order.find().lean().lean(false).distinct('code').paginate();
  beforeDistinct.docs[0]?.save();
  const afterNative = await Order.find().lean().distinct('code').orFail().lean(false).paginate();
  afterNative.docs[0]?.formattedTotal();
  const afterCount = await Order.find().lean().countDocuments().lean(false).paginate();
  afterCount.docs[0]?.save();
  const withCustomer = await Order.find().lean().distinct('code').lean(false)
    .populate<{ customer: { name: string } }>('customer').paginate();
  withCustomer.docs[0]?.customer.name.toUpperCase();
  withCustomer.docs[0]?.save();
  const disabled = await Order.find().lean(lean).distinct('code').lean(false).paginate();
  disabled.docs[0]?.formattedTotal();
  const enabled = await restored.lean().paginate();
  // @ts-expect-error lean was enabled again
  enabled.docs[0]?.save();
  const lastFalse = await restored.lean(true).lean(false).paginate();
  lastFalse.docs[0]?.save();
  const lastFlag = await restored.lean(lean).paginate();
  for (const doc of lastFlag.docs) {
    // @ts-expect-error the last flag can enable lean
    doc.save();
    if ('save' in doc) doc.formattedTotal();
  }
  const perCall = await restored.paginate({ lean: true });
  // @ts-expect-error an explicit per-call option still wins
  perCall.docs[0]?.save();
}

void verifyLeanChanges;

async function verifyOtherOperations() {
  const update = await Order.updateOne({}, { total: 5 }).paginate();
  update.docs[0]?.formattedTotal();
  // @ts-expect-error paginate does not return the update result
  update.docs[0]?.modifiedCount;
  const removed = await Order.deleteMany({}).paginate({ lean: true });
  removed.docs[0]?.code.toUpperCase();
  // @ts-expect-error paginate does not return the deletion result
  removed.docs[0]?.deletedCount;
  // @ts-expect-error lean orders still have no document methods
  removed.docs[0]?.save();
  const modified = await Order.findOneAndUpdate({}, {}, { includeResultMetadata: true }).paginate();
  modified.docs[0]?.save();
  // @ts-expect-error the new find has no operation metadata
  modified.docs[0]?.lastErrorObject;
  const modifiedLean = await Order.findOneAndUpdate({}, {}, { includeResultMetadata: true, lean: true })
    .paginate();
  modifiedLean.docs[0]?._id.toHexString();
  // @ts-expect-error lean applies to the underlying document
  modifiedLean.docs[0]?.save();
  const count = await Order.estimatedDocumentCount().paginate({ lean: true });
  count.docs[0]?.code.toUpperCase();
  // @ts-expect-error pagination returns plain documents
  count.docs[0]?.save();
}

void verifyOtherOperations;

interface Invoice {
  customer: mongoose.Types.ObjectId;
  reviewers: mongoose.Types.ObjectId[];
}
declare const Invoices: PaginateModel<Invoice>;

async function verifyPopulatedDocuments(lean: boolean) {
  const ids = Invoices.distinct('customer').lean({ virtuals: true });
  (await ids)[0]?.toHexString();
  const invoices = await ids.paginate();
  invoices.docs[0]?.customer.toHexString();
  // @ts-expect-error an ObjectId is also an object, but is not an invoice
  invoices.docs[0]?.toHexString();
  // @ts-expect-error the query uses a lean options object
  invoices.docs[0]?.save();

  type Customer = HydratedDocument<{ name: string }, { greet(): string }>;
  type Paths = { customer: Customer; reviewers: Customer[] };
  const query = Invoices.find().populate<Paths>(['customer', 'reviewers']);
  const hydrated = await query.paginate();
  hydrated.docs[0]?.customer.save();
  hydrated.docs[0]?.reviewers[0]?.greet();

  const plain = await query.paginate({ lean: true });
  plain.docs[0]?.customer.name.toUpperCase();
  plain.docs[0]?.reviewers[0]?.name.toUpperCase();
  // @ts-expect-error lean propagates to populated documents
  plain.docs[0]?.customer.save();
  // @ts-expect-error lean also removes instance methods from populated arrays
  plain.docs[0]?.reviewers[0]?.greet();
  const dynamic = await query.paginate({ lean });
  // @ts-expect-error populated documents may be lean
  dynamic.docs[0]?.customer.save();
  const inherited = await Invoices.find().lean().populate<Paths>('customer').paginate();
  // @ts-expect-error inherited lean applies to populated documents as well
  inherited.docs[0]?.customer.save();
  const restored = await Invoices.find().lean().populate<Paths>('customer').paginate({ lean: false });
  restored.docs[0]?.save();
  // @ts-expect-error the customer can retain the lean setting captured by populate
  restored.docs[0]?.customer.save();

  const replaced = await query.paginate({ lean: true, populate: 'reviewers' });
  replaced.docs[0]?.customer.toHexString();
  // @ts-expect-error per-call populate replaces the query's population
  replaced.docs[0]?.customer.name;
  const cleared = await query.paginate({ populate: [] });
  cleared.docs[0]?.save();
  cleared.docs[0]?.customer.toHexString();
  // @ts-expect-error an empty populate list clears all populated paths
  cleared.docs[0]?.customer.name;
  const explicit = await query.paginate<{ customer: string }>({ lean: true, populate: [] });
  explicit.docs[0]?.customer.toUpperCase();
}

void verifyPopulatedDocuments;

// Generic code only knows the model through a type parameter. The model's own
// queries must still resolve to usable documents there.
class Repository<T extends { code: string }, TMethods = {}> {
  constructor(private readonly model: PaginateModel<T, {}, TMethods>) {}

  async hydrated(): Promise<PaginateResult<PaginateHydratedDocument<T, {}, TMethods>>> {
    return this.model.find().sort({ _id: 1 }).paginate({ limit: 5 });
  }

  async plain(): Promise<PaginateResult<LeanPaginateDocument<T>>> {
    return this.model.find().paginate({ lean: true });
  }

  async restored(): Promise<PaginateResult<PaginateHydratedDocument<T, {}, TMethods>>> {
    return this.model.find().lean().paginate({ lean: false });
  }

  async fromStatic(): Promise<PaginateResult<PaginateHydratedDocument<T, {}, TMethods>>> {
    return this.model.paginate();
  }

  async inspect(lean: boolean) {
    const page = await this.model.find().paginate();
    for (const doc of page.docs) {
      doc.code.toUpperCase();
      doc._id;
      await doc.save();
    }
    const replaced = await this.model.find().paginate({ populate: 'customer' });
    await replaced.docs[0]?.save();

    const rows = await this.model.find().lean().paginate();
    rows.docs[0]?.code.toUpperCase();
    rows.docs[0]?._id;
    // @ts-expect-error a lean page stays plain in generic code
    rows.docs[0]?.save();
    const perCall = await this.model.find().paginate({ lean: true });
    perCall.docs[0]?.code.toUpperCase();
    // @ts-expect-error the per-call option returns plain objects
    perCall.docs[0]?.save();

    const dynamic = await this.model.find().paginate({ lean });
    for (const doc of dynamic.docs) {
      doc.code.toUpperCase();
      // @ts-expect-error the flag is only known at runtime
      doc.save();
      if ('save' in doc) await doc.save();
    }
  }

  listed() {
    return this.model.find().select<Pick<T, 'code'>>(['code']).lean();
  }

  withoutId() {
    return this.model.find().select<Pick<T, 'code'>>(['code', '-_id']).lean();
  }

  dynamic(fields: string[]) {
    return this.model.find().select<Pick<T, 'code'>>(fields).lean();
  }

  either(hideId: boolean) {
    return this.model.find().select<Pick<T, 'code'>>(hideId ? ['code', '-_id'] : ['code']).lean();
  }
}

async function verifyGenericRepository() {
  const repository = new Repository<IOrder, IOrderMethods>(Order);
  const hydrated = await repository.hydrated();
  hydrated.docs[0]?.formattedTotal();
  const plain = await repository.plain();
  plain.docs[0]?.code.toUpperCase();
  // @ts-expect-error the repository returns plain objects
  plain.docs[0]?.save();

  // A literal list of known fields keeps _id. Only a list that may contain
  // '-_id' makes it optional.
  const listed = (await repository.listed())[0];
  listed?.code.toUpperCase();
  listed?._id.toHexString();
  (await repository.listed().paginate()).docs[0]?._id.toHexString();
  const withoutId = (await repository.withoutId())[0];
  withoutId?.code.toUpperCase();
  // @ts-expect-error the literal excludes _id
  withoutId?._id;
  const dynamic = (await repository.dynamic(['code']))[0];
  dynamic?.code.toUpperCase();
  dynamic?._id?.toHexString();
  // @ts-expect-error a runtime list may exclude _id
  dynamic?._id.toHexString();
  const either = (await repository.either(true))[0];
  either?.code.toUpperCase();
  either?._id?.toHexString();
  // @ts-expect-error one branch excludes _id
  either?._id.toHexString();
}

void verifyGenericRepository;

// An index signature on the constraint lets keyof T match even '-_id'.
// The concrete schema supplied by the caller need not have that signature.
class IndexedRepository<T extends { code: string; [key: string]: unknown }, Methods> {
  constructor(private readonly model: PaginateModel<T, {}, Methods>) {}

  listed() {
    return this.model.find().select<Pick<T, 'code'>>(['code']).lean();
  }

  either(hideId: boolean) {
    return this.model.find().select<Pick<T, 'code'>>(hideId ? ['code', '-_id'] : ['code']).lean();
  }
}

declare const indexed: IndexedRepository<{ code: string; total: number }, IOrderMethods>;
async function checkIndexedSelection() {
  (await indexed.listed())[0]?._id.toHexString();
  const query = indexed.either(true);
  const row = (await query)[0];
  row?.code.toUpperCase();
  row?._id?.toHexString();
  // @ts-expect-error One branch excludes the identifier.
  row?._id.toHexString();
  const page = await query.paginate();
  page.docs[0]?.code.toUpperCase();
  page.docs[0]?._id?.toHexString();
  // @ts-expect-error The same projection applies to the page.
  page.docs[0]?._id.toHexString();
}

void checkIndexedSelection;

// Mongoose 8 rebuilds populated documents from the query's own type
// parameters, so a query returned by lean(), distinct() or transform() has
// to keep the instance methods for a later populate<Paths>().
async function verifyMethodsAfterPopulate(lean: boolean) {
  type Populated = { customer: { name: string } };

  const toggled = await Order.find().lean().lean(false).populate<Populated>('customer');
  toggled[0]?.formattedTotal();
  toggled[0]?.customer.name.toUpperCase();
  const filtered = await Order.find()
    .transform(rows => rows.filter(row => row.code))
    .populate<Populated>('customer');
  filtered[0]?.formattedTotal();
  const afterDistinct = await Order.find().distinct('code').find().populate<Populated>('customer');
  afterDistinct[0]?.formattedTotal();

  const page = await Order.find().lean().lean(false).populate<Populated>('customer').paginate();
  page.docs[0]?.formattedTotal();
  page.docs[0]?.customer.name.toUpperCase();
  const dynamic = await Order.find().lean(lean).populate<Populated>('customer').paginate();
  for (const doc of dynamic.docs) {
    doc.customer.name.toUpperCase();
    // @ts-expect-error the query may be lean
    doc.formattedTotal();
    if ('save' in doc) doc.formattedTotal();
  }
}

void verifyMethodsAfterPopulate;
