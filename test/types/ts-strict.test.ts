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
  const opts: PaginateOptions<IOrder> = {
    page: '2',
    limit: '15',
    sort: { total: -1 },
    select: 'code total',
    collation: { locale: 'en', strength: 2 },
    allowDiskUse: true,
    read: { pref: 'primary' },
    useEstimatedCount: false,
  };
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
  const _qCode: string | undefined = queryPaged.docs[0]?.code;
  void _qCode;

  const queryLeanPaged = await Order.find({ status: 'open' })
    .lean()
    .paginate({ page: 1, limit: 5 });
  const _qlCode: string | undefined = queryLeanPaged.docs[0]?.code;
  void _qlCode;
}

void verifyTypeInference;
