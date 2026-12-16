import type { Model, Types } from 'mongoose';
import type {
  PaginateFilter,
  PaginateHydratedDocument,
  PaginateModel,
  PaginateOptions,
  PaginateQueryHelpers,
  PaginateResult,
} from 'mongoose-paginate-plugin';

interface Shipment {
  code: string;
  total: number;
  address: { city: string; street: string };
  customer: Types.ObjectId;
}
type Methods = { format(): string };
declare const Shipments: PaginateModel<Shipment, {}, Methods>;

export const all = () => Shipments.paginate();
export const projected = () => Shipments.paginate({}, { select: 'code' });
export const excluded = () => Shipments.paginate({}, { projection: { total: 0 } });
export const nested = () => Shipments.find().sort('code').paginate({ select: 'address.city' });
export const dynamic = (lean: boolean) => Shipments.find().lean(lean).paginate();
declare const Native: Model<Shipment, PaginateQueryHelpers<Shipment>>;
export const helperPage = () => Native.find().paginate({ select: 'code' });
// The helper's named document must survive a lean override. Emitting the
// native query's Document here would bind the page to the producer's version.
export const helperRestored = () => Native.find().lean().paginate({ lean: false });

// Keep options generic at emit time. The consumer chooses lean and the
// projection, including through an intersection with the method's defaults.
export function list<O extends PaginateOptions<Shipment>>(options: O) {
  return Shipments.paginate({}, options);
}

export function listFields<S extends string>(select: S) {
  return Shipments.paginate({}, { lean: true, select });
}

type ListOptions = Omit<PaginateOptions<Shipment>, 'customLabels'>;
export class CustomerShipments {
  static async list<const O extends ListOptions = {}>(code: string, filters?: PaginateFilter<Shipment>, options?: O) {
    const queryOptions = Object.assign({ limit: 10 }, options);
    return Shipments.paginate({ ...filters, code }, queryOptions);
  }
}

export function listQuery<const O extends ListOptions>(options: O) {
  return Shipments.find().lean().select<Pick<Shipment, 'code'>>('code -_id').paginate(options);
}

export function listNative<O extends PaginateOptions<Shipment>>(options: O) {
  return Native.find().paginate(options);
}

export function listItems<O extends Pick<ListOptions, 'page' | 'limit'>>(options: O) {
  return Shipments.paginate<{ items: Shipment[] }>({}, { ...options, customLabels: { docs: 'items' } });
}

// Control with an explicit public signature, independent of inference.
type Code = Pick<PaginateHydratedDocument<Shipment, {}, Methods>, 'code' | 'format' | 'save'>;
export function portable(): Promise<PaginateResult<Code>> {
  return Shipments.paginate({}, { select: 'code' });
}

export const query = Shipments.find();
export const sorted = Shipments.find().sort('code');
export const included = Shipments.find({}, { code: 1, _id: 0 });
export const single = Shipments.findOne({}, { total: 0, _id: 0 });
export const required = Shipments.findOne().sort('code').orFail();
export const requireOne = (code: string) => Shipments.findOne({ code }).orFail().exec();
export const transformed = Shipments.findOne().transform(async row => row?.code ?? '').orFail();
export const leanQuery = Shipments.find().setOptions({ lean: true, projection: { code: 1, _id: 0 } });
export const codes = Shipments.find().lean().distinct('code');
export const restored = Shipments.find().lean().distinct('code').orFail().lean(false);
type Customer = PaginateHydratedDocument<{ name: string }, {}, { greet(): string }>;
export const populated = Shipments.find().populate<{ customer: Customer }>('customer');

export function listPopulated<const O extends ListOptions>(options: O) {
  return Shipments.find().lean().populate<{ customer: Customer }>('customer').lean(false).paginate(options);
}

// Inline types are emitted separately for each member of the query union.
declare const InlineMethods: PaginateModel<Shipment, {}, { format(): string }>;
declare const InlineSchema: PaginateModel<{ code: string; total: number }>;
export const inline = InlineMethods.find();
export const inlineRequired = InlineMethods.findOne().orFail();
export const inlineSchema = InlineSchema.find();

interface Helpers { active(): this }
declare const WithHelpers: PaginateModel<Shipment, Helpers, { format(): string }>;
export const inlineHelpers = WithHelpers.find();

// Keep H generic during declaration emit. The consumer supplies additional
// helpers that the producer cannot know about.
export class ShipmentRepository<H extends Helpers> {
  constructor(private readonly model: PaginateModel<Shipment, H, Methods>) {}

  query() {
    return this.model.find().lean();
  }

  list() {
    return this.model.find().lean().paginate();
  }

  hydrated() {
    return this.model.find().lean().paginate({ lean: false });
  }
}

// Some models register the plugin helpers in their own interface too.
// The page must still emit a single portable hydrated document type.
interface ExtendedHelpers extends PaginateQueryHelpers<Shipment> { active(): this }
declare const Extended: PaginateModel<Shipment, ExtendedHelpers, { format(): string }>;
export const extendedPage = () => Extended.find().active().paginate();

// The selection has every schema field, just like an unprojected query
// emitted by a Mongoose version that adds _id and __v only at lean().
interface Line { code: string }
declare const Lines: PaginateModel<Line>;
export const selected = Lines.find().select<Line>('code -_id');
export const selectedWithCustomer = Shipments.find().populate<{ customer: { name: string } }>('customer')
  .select<Omit<Shipment, 'customer'> & { customer: { name: string } }>({
    code: 1, total: 1, address: 1, customer: 1, _id: 0,
  });

// An exclusive selection keeps the metadata, and an array only removes _id
// with a literal '-_id'. Leaving out an optional field is a selection too.
interface Parcel { code: string; note?: string }
declare const Parcels: PaginateModel<Parcel>;
export const withoutTotal = Shipments.find().select<Omit<Shipment, 'total'>>('-total');
export const withoutNote = Parcels.find().select<Omit<Parcel, 'note'>>({ note: 0 });
export const listed = Shipments.find().select<Pick<Shipment, 'code' | 'address'>>(['code', 'address.city']);

declare const hideId: boolean;
const fields: string[] = ['code', '-_id'];
export const runtimeFields = Shipments.find().select<Pick<Shipment, 'code'>>(fields);
export const conditionalFields = Shipments.find().select<Pick<Shipment, 'code'>>(hideId ? ['code', '-_id'] : ['code']);
export const literalFields = Shipments.find().select<Pick<Shipment, 'code'>>(['code', '-_id']);

// Resolve the schema before exporting the page, while select() must still
// choose its overload inside a repository with an open-ended constraint.
function selectCodes<T extends { code: string; [key: string]: unknown }, M>(
  model: PaginateModel<T, {}, M>, hideId: boolean,
) {
  return model.find().select<Pick<T, 'code'>>(hideId ? ['code', '-_id'] : ['code']).lean().paginate();
}
declare const Indexed: PaginateModel<{ code: string; total: number }, {}, Methods>;
export const indexedPage = (hideId: boolean) => selectCodes(Indexed, hideId);

export class Repository<T extends { code: string }, M> {
  constructor(private readonly model: PaginateModel<T, {}, M>) {}

  list() {
    return this.model.find().paginate({ select: 'code' });
  }

  // Check generic reads here on the four declaration targets. Mongoose
  // 8.7.2 and 8.8.4 lose generic scalar types even on native lean queries.
  // The shared suite also checks the rows after the schema is specified.
  async codes(fields: string[], hideId: boolean) {
    const one = await this.model.findOne().select<Pick<T, 'code'>>('code').lean().orFail();
    const first = await this.model.findOne().select<Pick<T, 'code'>>(['code']).lean().orFail();
    const maybe = await this.model.findOne().select<Pick<T, 'code'>>('code').lean();
    maybe?.code.toUpperCase();
    const byString = await this.model.find().select<Pick<T, 'code'>>('code').lean();
    const rows = await this.model.find().select<Pick<T, 'code'>>({ code: 1 }).lean();
    const listed = await this.model.find().select<Pick<T, 'code'>>(['code']).lean();
    const withoutId = await this.model.find().select<Pick<T, 'code'>>(['code', '-_id']).lean();
    const dynamic = await this.model.find().select<Pick<T, 'code'>>(fields).lean();
    const either = await this.model.find().select<Pick<T, 'code'>>(hideId ? ['code', '-_id'] : ['code']).lean();
    return [
      one.code, first.code, byString[0].code, rows[0].code,
      listed[0].code, withoutId[0].code, dynamic[0].code, either[0].code,
    ].map(code => code.toUpperCase());
  }
}
