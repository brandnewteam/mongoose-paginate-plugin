import paginate = require('mongoose-paginate-plugin');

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
