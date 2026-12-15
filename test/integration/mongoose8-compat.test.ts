import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import mongooseLeanVirtuals from 'mongoose-lean-virtuals';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import paginate from '../../dist/esm/index.js';
import { getMongoUri, supportsTransactions } from './mongo-helper.js';

const require = createRequire(import.meta.url);
// Loaded via createRequire because mongoose-v8's bundled .d.ts declares module 'mongoose' (not 'mongoose-v8').
const mongoose8: any = require('mongoose-v8');

describe('integration: runtime compatibility with Mongoose 8', () => {
  const dbName = `mpp_m8_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  let conn: any;
  let txSupported = false;

  beforeAll(async () => {
    conn = await mongoose8
      .createConnection(getMongoUri(), { dbName, serverSelectionTimeoutMS: 5_000 })
      .asPromise();
    txSupported = await supportsTransactions(conn);
  });

  afterAll(async () => {
    if (conn) {
      try {
        await conn.dropDatabase();
      } finally {
        await conn.close();
      }
    }
  });

  it('paginates via ESM and CJS builds with leanWithVirtuals and query helper on Mongoose 8', async () => {
    const cjsPaginate = require(path.resolve(process.cwd(), 'dist/cjs/index.cjs'));

    const schema = new mongoose8.Schema({
      name: { type: String, required: true },
      order: { type: Number, required: true },
    });
    schema.virtual('label').get(function (this: { order: number; name: string }) {
      return `#${this.order}:${this.name}`;
    });
    schema.plugin(mongooseLeanVirtuals as any);
    schema.plugin(paginate as any);

    const Model = conn.model('M8Item', schema) as any;
    await Model.insertMany([
      { name: 'alpha', order: 1 },
      { name: 'beta', order: 2 },
      { name: 'gamma', order: 3 },
      { name: 'delta', order: 4 },
    ]);

    const res = await Model.paginate(
      {},
      { page: '2', limit: '2', sort: { order: 1 }, lean: true, leanWithVirtuals: true },
    );
    expect(res.totalDocs).toBe(4);
    expect(res.totalPages).toBe(2);
    expect(res.page).toBe(2);
    expect(res.docs.map((d: any) => d.label)).toEqual(['#3:gamma', '#4:delta']);
    expect(res.docs[0].id).toBe(String(res.docs[0]._id));

    const chained = await Model.find({ order: { $gte: 2 } })
      .sort({ order: 1 })
      .paginate({ limit: 2 });
    expect(chained.totalDocs).toBe(3);
    expect(chained.docs.map((d: any) => d.name)).toEqual(['beta', 'gamma']);

    const cjsSchema = new mongoose8.Schema({ code: String });
    cjsSchema.plugin(cjsPaginate);
    const CjsModel = conn.model('M8CjsItem', cjsSchema) as any;
    await CjsModel.insertMany([{ code: 'x' }, { code: 'y' }]);
    const cjsRes = await CjsModel.paginate({}, { limit: 1, sort: { code: 1 } });
    expect(cjsRes.totalDocs).toBe(2);
    expect(cjsRes.docs[0].code).toBe('x');
  });

  it('handles transactions and transactionAsyncLocalStorage safely on Mongoose 8', async (ctx) => {
    if (!txSupported || /^8\.[0-3]\./.test(mongoose8.version)) {
      ctx.skip();
      return;
    }

    const m8 = new mongoose8.Mongoose();
    m8.set('transactionAsyncLocalStorage', true);
    const txConn = await m8
      .createConnection(getMongoUri(), {
        dbName: `${dbName}_tx`,
        serverSelectionTimeoutMS: 5_000,
      })
      .asPromise();

    try {
      const schema = new m8.Schema({ code: String });
      schema.plugin(paginate as any);
      const TxModel = txConn.model('M8TxItem', schema) as any;
      await TxModel.createCollection();
      await TxModel.insertMany([{ code: 'init' }]);

      await txConn.transaction(async () => {
        await TxModel.create([{ code: 'in-tx' }]);
        const res = await TxModel.paginate(
          {},
          { sort: { code: 1 }, useEstimatedCount: true },
        );
        expect(res.totalDocs).toBe(2);
        expect(res.docs.map((d: any) => d.code)).toEqual(['in-tx', 'init']);
      });
    } finally {
      try {
        await txConn.dropDatabase();
      } finally {
        await txConn.close();
      }
    }
  });
});
