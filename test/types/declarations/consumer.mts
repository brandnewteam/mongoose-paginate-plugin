import type { Model } from 'mongoose';
import * as library from './library.mjs';

declare const Local: Model<{ code: string }>;

async function checkOptions(options: Parameters<typeof library.list>[0], lean: boolean) {
  const hydrated = (await library.list({ limit: 5 })).docs[0];
  hydrated.format().toUpperCase();
  await hydrated.save();
  const plain = (await library.list({ lean: true })).docs[0];
  plain.code.toUpperCase();
  // @ts-expect-error The schema must not widen to any.
  plain.code.toFixed();
  // @ts-expect-error A literal true returns plain objects.
  plain.save();

  const fields = (await library.listFields('address.city')).docs[0];
  fields.address.city.toUpperCase();
  // @ts-expect-error Only the selected nested path remains.
  fields.address.street;

  const variable = (await library.list(options)).docs[0];
  variable.total.toFixed();
  // @ts-expect-error A PaginateOptions variable may enable lean.
  variable.format();
  if ('save' in variable) variable.format().toUpperCase();

  const { list } = library.CustomerShipments;
  (await list('A')).docs[0].format();
  const selected = (await list('A', {}, { lean, select: 'code -_id' })).docs[0];
  selected.code.toUpperCase();
  // @ts-expect-error The caller selected only code.
  selected.total;
  // @ts-expect-error The selection explicitly excluded the identifier.
  selected._id;
  // @ts-expect-error The runtime boolean requires narrowing.
  selected.save();
  if ('save' in selected) selected.format();

  const inherited = (await library.listQuery({})).docs[0];
  inherited.code.toUpperCase();
  // @ts-expect-error Inherit the chained lean mode.
  inherited.save();
  // @ts-expect-error Inherit the chained selection.
  inherited.total;
  const restored = (await library.listQuery({ lean: false, projection: { total: 1 } })).docs[0];
  restored.total.toFixed();
  restored._id.toHexString();
  await restored.save();
  // @ts-expect-error A per-call projection replaces the selection.
  restored.code;

  const populated = (await library.listPopulated({ options: { lean: true } })).docs[0];
  await populated.save();
  populated.customer.name.toUpperCase();
  // @ts-expect-error The reference kept the lean mode active at populate().
  populated.customer.greet();
  const cleared = (await library.listPopulated({ populate: [] })).docs[0];
  cleared.customer.toHexString();
  // @ts-expect-error Clearing the chained population restores the ObjectId.
  cleared.customer.name;

  (await library.listNative({})).docs[0].save();
  // @ts-expect-error Native models with the helper also honor lean.
  (await library.listNative({ lean: true })).docs[0].save();
  const labeled = await library.listItems({ limit: 2 });
  labeled.items[0].code.toUpperCase();
  // @ts-expect-error The custom result replaces the default page.
  labeled.docs;
}

async function check(lean: boolean) {
  const all = await library.all();
  all.totalDocs.toFixed();
  all.docs[0].code.toUpperCase();
  all.docs[0].total.toFixed();
  all.docs[0]._id.toHexString();
  all.docs[0].format().toUpperCase();
  await all.docs[0].save();
  // @ts-expect-error The schema type must survive declaration emit.
  all.docs[0].code.toFixed();

  const projected = (await library.projected()).docs[0];
  projected.code.toUpperCase();
  projected.format().toUpperCase();
  await projected.save();
  // @ts-expect-error Only code was selected.
  projected.total;
  const control = await library.portable();
  control.docs[0].format();
  const helper = (await library.helperPage()).docs[0];
  helper.code.toUpperCase();
  await helper.save();
  // @ts-expect-error Standalone query helpers respect the same selection.
  helper.total;
  const helperRestored = (await library.helperRestored()).docs[0];
  helperRestored.total.toFixed();
  await helperRestored.save();
  // @ts-expect-error The native model has no custom instance methods.
  helperRestored.format();
  const excluded = (await library.excluded()).docs[0];
  excluded.code.toUpperCase();
  // @ts-expect-error The projection excluded total.
  excluded.total;
  const nested = (await library.nested()).docs[0];
  nested.address.city.toUpperCase();
  // @ts-expect-error Only the city was selected.
  nested.address.street;

  const dynamic = (await library.dynamic(lean)).docs[0];
  dynamic.code.toUpperCase();
  // @ts-expect-error The document might be plain.
  dynamic.save();
  if ('save' in dynamic) dynamic.format();

  const rows = await library.query.exec();
  rows[0].format();
  const page = await library.sorted.limit(2).paginate();
  page.docs[0].total.toFixed();
  page.docs[0].format();
  const selected = (await library.included.paginate()).docs[0];
  selected.format();
  // @ts-expect-error Explicit _id exclusion survives pagination.
  selected._id;
  // @ts-expect-error The direct query also has the projection.
  (await library.included)[0].total;
  const one = await library.single;
  one?.code.toUpperCase();
  // @ts-expect-error findOne can return null.
  one.save();
  // @ts-expect-error Explicit exclusion on a single result.
  one?.total;
  const found = await library.required;
  found.format().toUpperCase();
  await found.save();
  // @ts-expect-error orFail() removes null and keeps the document.
  found.code.toFixed();
  (await library.requireOne('A1')).total.toFixed();
  const code: Promise<string> = library.transformed.exec();
  library.transformed.then(value => value.toUpperCase());
  // @ts-expect-error orFail must preserve promise unwrapping across declaration emit.
  library.transformed.then(value => value.then());
  void code;
  (await library.required.paginate()).docs[0].format();

  const plain = (await library.leanQuery.paginate()).docs[0];
  plain.code.toUpperCase();
  // @ts-expect-error The query inherited lean.
  plain.save();
  // @ts-expect-error The projection also survives setOptions.
  plain.total;
  (await library.codes)[0].toUpperCase();
  // @ts-expect-error The distinct query still paginates lean documents.
  (await library.codes.paginate()).docs[0].format();
  (await library.restored.paginate()).docs[0].format();
  // @ts-expect-error A distinct query still executes as a list of strings.
  (await library.restored)[0].save();

  const populated = (await library.populated.paginate()).docs[0];
  populated.format();
  populated.customer.greet().toUpperCase();
  // @ts-expect-error The populated path replaced the ObjectId.
  populated.customer.toHexString();
  const customer = (await library.populated.lean().paginate()).docs[0].customer;
  customer.name.toUpperCase();
  // @ts-expect-error Lean propagates to the populated reference.
  customer.greet();

  // The installed version decides where _id comes from, whoever emitted the query.
  const raw = (await library.query.lean())[0];
  raw._id.toHexString();
  const local = (await Local.find().lean())[0];
  // Early Mongoose 8 has no __v in its native lean type.
  type Metadata = Pick<typeof local, Extract<keyof typeof local, '_id' | '__v'>>;
  raw satisfies Metadata;
  (await library.populated.lean())[0] satisfies Metadata;
  (await library.populated.lean().paginate()).docs[0] satisfies Metadata;
  // @ts-expect-error A lean result has no document methods.
  raw.format();
  (await library.populated.lean())[0]._id.toHexString();
  (await library.required.lean())._id.toHexString();
  // @ts-expect-error The projection excluded _id before lean.
  (await library.included.lean())[0]._id;

  const inline = (await library.inline.lean())[0];
  inline.code.toUpperCase();
  inline satisfies Metadata;
  // @ts-expect-error Inline instance methods are only available before lean.
  inline.format();
  (await library.inline)[0].format().toUpperCase();
  (await library.inline.lean(true))[0].total.toFixed();
  (await library.inlineSchema.lean())[0].code.toUpperCase();
  (await library.inlineRequired.lean()).total.toFixed();
  // @ts-expect-error The inline declaration still has a numeric total.
  (await library.inlineRequired.lean()).total.toUpperCase();

  // Paginate the imported queries in the reader, after TypeScript has
  // emitted a separate inline type for each branch of the query.
  const inlinePage = (await library.inline.lean().paginate()).docs[0];
  inlinePage.code.toUpperCase();
  inlinePage.total.toFixed();
  inlinePage satisfies Metadata;
  // @ts-expect-error Lean pages have no instance methods.
  inlinePage.format();
  // @ts-expect-error The page contains plain objects.
  inlinePage.save();
  const inlineRestored = (await library.inline.lean().paginate({ lean: false })).docs[0];
  inlineRestored.format().toUpperCase();
  await inlineRestored.save();
  (await library.inline.paginate()).docs[0].format().toUpperCase();
  (await library.inlineSchema.lean().paginate()).docs[0].code.toUpperCase();
  const inlineSelected = (await library.inlineHelpers.active().lean().paginate({ select: 'code -_id' })).docs[0];
  inlineSelected.code.toUpperCase();
  // @ts-expect-error The projection omits total.
  inlineSelected.total;
  // @ts-expect-error The projection explicitly excludes the identifier.
  inlineSelected._id;
  const extended = (await library.extendedPage()).docs[0];
  extended.format().toUpperCase();
  await extended.save();
  // @ts-expect-error The instance method returns a string.
  extended.format().toFixed();

  const line = (await library.selected.lean())[0];
  line.code.toUpperCase();
  // @ts-expect-error The typed selection explicitly excluded _id.
  line._id;
  // @ts-expect-error Only code was selected.
  line.__v;
  const pageLine = (await library.selected.lean().paginate()).docs[0];
  pageLine.code.toUpperCase();
  // @ts-expect-error Paginating the same query must preserve the exclusion.
  pageLine._id;
  // @ts-expect-error Inheriting lean must not restore the version key.
  pageLine.__v;
  (await library.selected.paginate({ select: 'code' })).docs[0]._id.toHexString();
  const populatedLine = (await library.selectedWithCustomer.lean(true))[0];
  populatedLine.customer.name.toUpperCase();
  // @ts-expect-error The projection excludes _id even with all schema keys present.
  populatedLine._id;
  // @ts-expect-error A populated path must not restore __v either.
  populatedLine.__v;

  const withoutTotal = (await library.withoutTotal)[0];
  withoutTotal.__v.toFixed();
  withoutTotal._id.toHexString();
  // @ts-expect-error The selection excluded total.
  withoutTotal.total;
  (await library.withoutTotal.paginate()).docs[0].__v.toFixed();
  const leanOrder = (await library.withoutTotal.lean())[0];
  leanOrder satisfies Metadata;
  // @ts-expect-error Restoring metadata must not restore the excluded field.
  leanOrder.total;
  const leanOrderPage = (await library.withoutTotal.lean().paginate()).docs[0];
  leanOrderPage satisfies Metadata;
  (await library.withoutTotal.paginate({ lean: true })).docs[0] satisfies Metadata;
  // @ts-expect-error The page inherits the exclusion.
  leanOrderPage.total;
  const withoutNote = (await library.withoutNote.lean())[0];
  withoutNote.code.toUpperCase();
  withoutNote satisfies Metadata;
  // @ts-expect-error The selection excluded the optional note.
  withoutNote.note;
  const parcelPage = (await library.withoutNote.lean().paginate()).docs[0];
  parcelPage satisfies Metadata;
  // @ts-expect-error An optional field is still absent from the page.
  parcelPage.note;
  // @ts-expect-error Hydrating the page cannot undo the exclusion.
  (await library.withoutNote.paginate()).docs[0].note;
  (await library.listed)[0]._id.toHexString();
  const listed = (await library.listed.lean())[0];
  listed._id.toHexString();
  // @ts-expect-error Inclusive projections still omit the version key.
  listed.__v;
  (await library.listed.lean().paginate()).docs[0]._id.toHexString();

  const runtime = (await library.runtimeFields)[0];
  runtime._id?.toHexString();
  runtime.format().toUpperCase();
  // @ts-expect-error The runtime list may contain '-_id'.
  runtime._id.toHexString();
  const conditional = (await library.conditionalFields.lean())[0];
  conditional.code.toUpperCase();
  if (conditional._id) conditional._id.toHexString();
  // @ts-expect-error Only one branch returns the identifier.
  conditional._id.toHexString();
  // @ts-expect-error A page keeps the conditional projection.
  (await library.conditionalFields.lean().paginate()).docs[0]._id.toHexString();
  // @ts-expect-error A dynamic projection also reaches pagination.
  (await library.runtimeFields.lean().paginate()).docs[0]._id.toHexString();
  // @ts-expect-error An explicit exclusion removes the key entirely.
  (await library.literalFields.lean().paginate()).docs[0]._id;
  (await library.runtimeFields.lean().paginate({ select: 'code' })).docs[0]._id.toHexString();

  const custom = await library.query.paginate<{ items: typeof rows }>({ customLabels: { docs: 'items' } });
  custom.items[0].format();
  // @ts-expect-error Custom labels replace the default result.
  custom.docs;
}

interface ShipmentHelpers {
  active(): this;
  byCode(code: string): this;
}
declare const shipments: library.ShipmentRepository<ShipmentHelpers>;
async function checkGenericHelpers() {
  const row = (await shipments.list()).docs[0];
  row.code.toUpperCase();
  row._id.toHexString();
  // @ts-expect-error The producer enabled lean.
  row.format();
  const query = shipments.query().active().byCode('A');
  // @ts-expect-error The consumer's helper still requires a string.
  query.byCode(42);
  const selected = (await query.paginate({ select: 'code' })).docs[0];
  selected.code.toUpperCase();
  // @ts-expect-error Only code was requested.
  selected.total;
  // @ts-expect-error Calling helpers must not reset lean.
  selected.save();
  const doc = (await shipments.hydrated()).docs[0];
  doc.format().toUpperCase();
  await doc.save();
}

declare const repo: library.Repository<{ code: string; total: number }, { print(): string }>;
async function checkGeneric() {
  const row = (await repo.list()).docs[0];
  row.code.toUpperCase();
  row.print().toUpperCase();
  await row.save();
  // @ts-expect-error The generic selection is still inclusive.
  row.total;

  (await repo.codes(['code'], true))[0].toUpperCase();
  const plain = (await library.indexedPage(true)).docs[0];
  plain.code.toUpperCase();
  plain._id?.toHexString();
  // @ts-expect-error The generic selection may omit _id.
  plain._id.toHexString();
  // @ts-expect-error Only code was selected.
  plain.total;
  // @ts-expect-error A lean page has no instance methods.
  plain.format();
}
