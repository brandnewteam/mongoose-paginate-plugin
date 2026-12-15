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

  // Broadly typed options keep the paths typed by populate on both branches.
  const populatedBroad = await Order.find().populate<Populated>('customer').paginate(opts);
  for (const doc of populatedBroad.docs) {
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

interface Invoice {
  customer: mongoose.Types.ObjectId;
  reviewers: mongoose.Types.ObjectId[];
}
declare const Invoices: PaginateModel<Invoice>;

async function verifyPopulatedDocuments(lean: boolean) {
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
