import paginate = require('mongoose-paginate-plugin');
import type { PaginateResult } from 'mongoose-paginate-plugin/types';

interface Product {
  sku: string;
}

declare const ProductModel: paginate.PaginateModel<
  Product,
  {},
  { format(): string },
  { label: string }
>;

async function verifyCommonJsHydration() {
  const { docs } = await ProductModel.paginate();
  const typedDocs: paginate.PaginateHydratedDocument<
    Product,
    {},
    { format(): string },
    { label: string }
  >[] = docs;
  for (const doc of typedDocs) {
    const label: string = doc.label;
    const formatted: string = doc.format();
    await doc.save();
    // @ts-expect-error the hydrated document must retain its declared field types
    const invalid: number = doc.sku;
    void [label, formatted, invalid];
  }
}

void verifyCommonJsHydration;

async function verifyCommonJsQuery(lean: boolean) {
  const query = ProductModel.find().lean(lean).transform(rows => rows.map(row => row.sku));
  const skus: string[] = await query;
  const page = await query.paginate();
  const compatible: PaginateResult<Product> = page;
  page.docs[0]?.sku.toUpperCase();
  // @ts-expect-error lean may be enabled when the query is paginated
  page.docs[0]?.save();
  void [skus, compatible];
}

void verifyCommonJsQuery;
