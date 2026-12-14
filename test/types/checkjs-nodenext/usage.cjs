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

orderSchema.plugin(paginate);
orderSchema.plugin(namedPaginate, { limit: 25 });
paginate.options = { limit: 20 };

/** @type {import('mongoose-paginate-plugin').PaginateModel<OrderDoc>} */
const Order = /** @type {any} */ (mongoose.model('CheckJsNodeNextOrder', orderSchema));

async function run() {
  const res = await Order.paginate({ status: 'open' }, { page: '1', limit: '10', sort: { amount: -1 } });
  /** @type {number} */
  const totalDocs = res.totalDocs;
  /** @type {string | undefined} */
  const code = res.docs[0]?.code;

  const leanRes = await Order.paginate({ amount: { $gte: 10 } }, { lean: true, leanWithVirtuals: true });
  /** @type {string | undefined} */
  const id = leanRes.docs[0]?.id;

  const chained = await Order.find({ status: 'open' }).lean().paginate({ page: 2, limit: 5 });
  /** @type {number | undefined} */
  const chainedAmount = chained.docs[0]?.amount;

  return { totalDocs, code, id, chainedAmount };
}

module.exports = { Order, run };
