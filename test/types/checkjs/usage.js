// @ts-check
const mongoose = require('mongoose');
const paginate = require('mongoose-paginate-plugin');
const { paginate: namedPaginate } = require('mongoose-paginate-plugin');

/**
 * @typedef {Object} OrderDoc
 * @property {string} code
 * @property {number} amount
 * @property {'open' | 'paid'} status
 */

const orderSchema = new mongoose.Schema({
  code: { type: String, required: true },
  amount: { type: Number, required: true },
  status: { type: String, enum: ['open', 'paid'], required: true },
});

// Direct CJS require() returns the callable plugin function (drop-in for mongoose-paginate-v2)
orderSchema.plugin(paginate);
orderSchema.plugin(namedPaginate, { limit: 25 });
paginate.options = { limit: 20 };

/** @type {import('mongoose-paginate-plugin').PaginateModel<OrderDoc>} */
const Order = /** @type {any} */ (mongoose.model('CheckJsOrder', orderSchema));

/**
 * @param {string | undefined} page
 * @param {string | undefined} limit
 * @returns {Promise<import('mongoose-paginate-plugin').PaginateResult<import('mongoose').HydratedDocument<OrderDoc>>>}
 */
async function listOrders(page, limit) {
  /** @satisfies {import('mongoose-paginate-plugin').PaginateOptions<OrderDoc>} */
  const options = {
    page,
    limit,
    sort: { amount: -1 },
    collation: { locale: 'en', strength: 2 },
    allowDiskUse: true,
    read: { pref: 'primary' },
  };
  return Order.paginate({ status: 'open' }, options);
}

async function runExamples() {
  const hydrated = await listOrders('1', '10');
  /** @type {number} */
  const totalDocs = hydrated.totalDocs;
  /** @type {string | undefined} */
  const code = hydrated.docs[0]?.code;

  const leanResult = await Order.paginate(
    { amount: { $gte: 50 } },
    { lean: true, leanWithVirtuals: true },
  );
  /** @type {string | undefined} */
  const leanId = leanResult.docs[0]?.id;
  /** @type {number | undefined} */
  const leanAmount = leanResult.docs[0]?.amount;

  /** @type {import('mongoose-paginate-plugin').PaginateOptions<OrderDoc>} */
  const options = { lean: true };
  const page = await Order.paginate({}, options);
  // @ts-expect-error a broadly typed options object can enable lean mode
  page.docs[0]?.save();

  const customResult = await Order.paginate(
    {},
    { customLabels: { docs: 'items', totalDocs: 'count', meta: 'paginator' } },
  );
  const items = customResult.items;

  const chained = await Order.find({ status: 'open' })
    .sort({ amount: 1 })
    .paginate({ page: 1, limit: 5 });
  /** @type {string | undefined} */
  const chainedCode = chained.docs[0]?.code;

  return { totalDocs, code, leanId, leanAmount, items, chainedCode };
}

module.exports = { Order, listOrders, runExamples };
