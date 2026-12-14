import mongoose, { Schema, type QueryFilter } from 'mongoose';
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

const Product = mongoose.model<IProduct, PaginateModel<IProduct>>('M9Product', productSchema);

async function verifyMongoose9QueryFilter() {
  // Mongoose 9 renamed FilterQuery<T> to QueryFilter<T>; must be directly assignable to Model.paginate()
  const filter: QueryFilter<IProduct> = { sku: 'ABC', price: { $gt: 10 } };
  const res = await Product.paginate(filter, { page: 1, limit: 10 });
  const _sku: string | undefined = res.docs[0]?.sku;
  void _sku;

  // @ts-expect-error Mongoose 9 rejects boolean values for numeric fields
  await Product.paginate({ price: true });

  const leanRes = await Product.paginate(filter, { lean: true });
  const _leanSku: string | undefined = leanRes.docs[0]?.sku;
  void _leanSku;
}

void verifyMongoose9QueryFilter;
