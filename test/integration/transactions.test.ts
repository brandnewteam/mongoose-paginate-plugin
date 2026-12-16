import mongoose, { Schema, type Connection } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import paginate, { type PaginateModel } from '../../src/index.js';
import { createTestConnection, getMongoUri, supportsTransactions } from './mongo-helper.js';

interface IAccount {
  code: string;
  balance: number;
}

describe('integration: transactions and transactionAsyncLocalStorage', () => {
  let connection: Connection;
  let cleanup: (() => Promise<void>) | undefined;
  let txSupported = false;
  let Account: PaginateModel<IAccount>;

  beforeAll(async () => {
    const ctx = await createTestConnection();
    connection = ctx.connection;
    cleanup = ctx.cleanup;
    txSupported = await supportsTransactions(connection);

    if (process.env.REQUIRE_TRANSACTIONS === '1' && !txSupported) {
      throw new Error(
        'REQUIRE_TRANSACTIONS=1 is set, but connected MongoDB instance is not a replica set / mongos.',
      );
    }

    const accountSchema = new Schema<IAccount>({
      code: { type: String, required: true },
      balance: { type: Number, required: true },
    });
    accountSchema.plugin(paginate);
    Account = connection.model<IAccount, PaginateModel<IAccount>>('Account', accountSchema);
    await Account.createCollection();
  });

  afterAll(async () => {
    await cleanup?.();
  });

  it('serializes count and find with explicit options.session inside a transaction and avoids estimatedDocumentCount', async (ctx) => {
    if (!txSupported) {
      ctx.skip();
      return;
    }

    await Account.deleteMany({});
    await Account.insertMany([
      { code: 'A1', balance: 100 },
      { code: 'A2', balance: 200 },
    ]);

    // 1. Aborted transaction: uncommitted writes visible inside tx, rolled back after abort
    const abortSession = await connection.startSession();
    try {
      abortSession.startTransaction();

      await Account.create([{ code: 'A3', balance: 300 }], { session: abortSession });

      // Passing useEstimatedCount: true inside a transaction must safely fall back to countDocuments
      const txPage = await Account.paginate(
        {},
        {
          page: 1,
          limit: 2,
          sort: { code: 1 },
          useEstimatedCount: true,
          options: { session: abortSession },
        },
      );

      expect(txPage.totalDocs).toBe(3);
      expect(txPage.totalPages).toBe(2);
      expect(txPage.docs.map((d) => d.code)).toEqual(['A1', 'A2']);

      // Query helper with .session(session) also sees uncommitted transaction writes
      const txQueryPage = await Account.find({ balance: { $gte: 200 } })
        .sort({ code: 1 })
        .session(abortSession)
        .paginate({ page: 1, limit: 10 });

      expect(txQueryPage.totalDocs).toBe(2);
      expect(txQueryPage.docs.map((d) => d.code)).toEqual(['A2', 'A3']);

      await abortSession.abortTransaction();
    } finally {
      await abortSession.endSession();
    }

    const afterAbort = await Account.paginate({}, { sort: { code: 1 } });
    expect(afterAbort.totalDocs).toBe(2);

    // 2. Committed transaction persists
    const commitSession = await connection.startSession();
    try {
      await commitSession.withTransaction(async () => {
        await Account.create([{ code: 'A4', balance: 400 }], { session: commitSession });
        const inside = await Account.paginate(
          {},
          { sort: { code: 1 }, options: { session: commitSession } },
        );
        expect(inside.totalDocs).toBe(3);
      });
    } finally {
      await commitSession.endSession();
    }

    const afterCommit = await Account.paginate({}, { sort: { code: 1 } });
    expect(afterCommit.totalDocs).toBe(3);
    expect(afterCommit.docs.map((d) => d.code)).toEqual(['A1', 'A2', 'A4']);
  });

  it('detects active transactions automatically via Mongoose transactionAsyncLocalStorage', async (ctx) => {
    if (!txSupported || /^8\.[0-3]\./.test(mongoose.version)) {
      ctx.skip();
      return;
    }

    const settings = { transactionAsyncLocalStorage: true, strictQuery: false };
    const isolatedMongoose = new mongoose.Mongoose(settings);

    const dbName = `mpp_als_${Date.now()}`;
    const conn = await isolatedMongoose
      .createConnection(getMongoUri(), { dbName, serverSelectionTimeoutMS: 5_000 })
      .asPromise();

    try {
      const schema = new isolatedMongoose.Schema<IAccount>({
        code: { type: String, required: true },
        balance: { type: Number, required: true },
      });
      schema.plugin(paginate);

      const AlsAccount = conn.model<IAccount, PaginateModel<IAccount>>('AlsAccount', schema);
      await AlsAccount.createCollection();
      await AlsAccount.insertMany([{ code: 'B1', balance: 50 }]);

      await conn.transaction(async () => {
        await AlsAccount.create([{ code: 'B2', balance: 150 }]);

        // No `{ session }` passed — must detect ALS transaction, serialize count+find, and avoid estimatedDocumentCount
        const insideTx = await AlsAccount.paginate(
          {},
          { page: 1, limit: 10, sort: { code: 1 }, useEstimatedCount: true },
        );
        expect(insideTx.totalDocs).toBe(2);
        expect(insideTx.docs.map((d) => d.code)).toEqual(['B1', 'B2']);

        // Explicit `{ session: null }` opts out of the transaction context
        const outsideTx = await AlsAccount.paginate(
          {},
          { page: 1, limit: 10, sort: { code: 1 }, options: { session: null } },
        );
        expect(outsideTx.totalDocs).toBe(1);
        expect(outsideTx.docs.map((d) => d.code)).toEqual(['B1']);

        // An estimated count cannot run in the ambient transaction. Its collection
        // metadata may include uncommitted writes, so only check the returned rows.
        const estimated = await AlsAccount.paginate(
          {},
          { useEstimatedCount: true, options: { session: null } },
        );
        expect(estimated.docs.map((d) => d.code)).toEqual(['B1']);
      });

      const afterTx = await AlsAccount.paginate({}, { sort: { code: 1 } });
      expect(afterTx.totalDocs).toBe(2);
    } finally {
      try {
        await conn.dropDatabase();
      } finally {
        await conn.close();
      }
    }
  });
});
