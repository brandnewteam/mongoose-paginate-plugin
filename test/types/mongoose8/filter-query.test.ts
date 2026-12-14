import mongoose, { Schema, type FilterQuery } from 'mongoose';
import paginate, { type PaginateModel } from 'mongoose-paginate-plugin';

interface IProduct {
  sku: string;
  price: number;
}

const productSchema = new Schema<IProduct>({
  sku: { type: String, required: true },
  price: { type: Number, required: true },
});
productSchema.plugin(paginate);

const Product = mongoose.model<IProduct, PaginateModel<IProduct>>('M8Product', productSchema);

async function verifyMongoose8FilterQuery() {
  // Mongoose 8 exports FilterQuery<T>; must be directly assignable to Model.paginate()
  const filter: FilterQuery<IProduct> = { sku: 'ABC', price: { $gt: 10 } };
  const res = await Product.paginate(filter, { page: 1, limit: 10 });
  const _sku: string | undefined = res.docs[0]?.sku;
  void _sku;

  const leanRes = await Product.paginate(filter, { lean: true });
  const _leanSku: string | undefined = leanRes.docs[0]?.sku;
  void _leanSku;
}

void verifyMongoose8FilterQuery;
