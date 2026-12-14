import { AsyncLocalStorage } from 'node:async_hooks';
import { describe, expect, it, vi } from 'vitest';
import type { ClientSession, Model } from 'mongoose';
import { executePaginate } from '../../src/paginate.js';
import { isSessionInTransaction, resolveActiveSession } from '../../src/session.js';

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

function createFakeQuery<T>(executor: () => Promise<T>) {
  const query = {
    op: 'find',
    setOptions: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    sort: vi.fn().mockReturnThis(),
    collation: vi.fn().mockReturnThis(),
    allowDiskUse: vi.fn().mockReturnThis(),
    read: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    populate: vi.fn().mockReturnThis(),
    lean: vi.fn().mockReturnThis(),
    exec: vi.fn(executor),
  };
  return query;
}

describe('session resolution and transaction serialization', () => {
  it('resolves explicit session, ALS session, and explicit session: null opt-out', () => {
    const als = new AsyncLocalStorage<{ session: ClientSession }>();
    const alsSession = { inTransaction: () => true } as unknown as ClientSession;
    const explicitSession = { inTransaction: () => false } as unknown as ClientSession;
    const fakeModel = {
      db: { base: { transactionAsyncLocalStorage: als } },
    } as unknown as Model<any>;

    als.run({ session: alsSession }, () => {
      expect(resolveActiveSession(fakeModel)).toBe(alsSession);
      expect(isSessionInTransaction(resolveActiveSession(fakeModel))).toBe(true);

      expect(resolveActiveSession(fakeModel, { session: explicitSession })).toBe(explicitSession);
      expect(isSessionInTransaction(resolveActiveSession(fakeModel, { session: explicitSession }))).toBe(false);

      expect(resolveActiveSession(fakeModel, { session: null })).toBeNull();
      expect(isSessionInTransaction(resolveActiveSession(fakeModel, { session: null }))).toBe(false);
    });

    expect(resolveActiveSession(fakeModel)).toBeNull();
  });

  it('runs count and find in parallel when not inside an active transaction', async () => {
    const events: string[] = [];
    const countDeferred = createDeferred<number>();
    const findDeferred = createDeferred<Array<{ _id: string }>>();

    const fakeModel = {
      modelName: 'Item',
      countDocuments: vi.fn(() => {
        events.push('count:start');
        return createFakeQuery(async () => {
          const res = await countDeferred.promise;
          events.push('count:end');
          return res;
        });
      }),
      find: vi.fn(() => {
        events.push('find:start');
        return createFakeQuery(async () => {
          const res = await findDeferred.promise;
          events.push('find:end');
          return res;
        });
      }),
    } as unknown as Model<any>;

    const pending = executePaginate(fakeModel, {}, [{ page: 1, limit: 10 }]);

    // Both operations should have started concurrently before either resolves
    await Promise.resolve();
    expect(events).toEqual(['count:start', 'find:start']);

    findDeferred.resolve([{ _id: '1' }]);
    countDeferred.resolve(1);
    const result = await pending;

    expect(result.totalDocs).toBe(1);
    expect(result.docs).toEqual([{ _id: '1' }]);
  });

  it('serializes count and find and avoids estimatedDocumentCount when explicit session is in transaction', async () => {
    const events: string[] = [];
    const countDeferred = createDeferred<number>();
    const txSession = { inTransaction: () => true } as unknown as ClientSession;

    const fakeModel = {
      modelName: 'Item',
      estimatedDocumentCount: vi.fn(() => {
        throw new Error('estimatedDocumentCount must not be called in a transaction');
      }),
      countDocuments: vi.fn(() => {
        events.push('count:start');
        return createFakeQuery(async () => {
          const res = await countDeferred.promise;
          events.push('count:end');
          return res;
        });
      }),
      find: vi.fn(() => {
        events.push('find:start');
        return createFakeQuery(async () => {
          events.push('find:end');
          return [{ _id: '1' }];
        });
      }),
    } as unknown as Model<any>;

    const pending = executePaginate(fakeModel, {}, [
      { page: 1, limit: 10, useEstimatedCount: true, options: { session: txSession } },
    ]);

    await Promise.resolve();
    // Only count has started; find must wait for count to finish
    expect(events).toEqual(['count:start']);
    expect(fakeModel.estimatedDocumentCount).not.toHaveBeenCalled();

    countDeferred.resolve(1);
    await pending;

    expect(events).toEqual(['count:start', 'count:end', 'find:start', 'find:end']);
  });

  it('serializes count and find when inside transactionAsyncLocalStorage', async () => {
    const als = new AsyncLocalStorage<{ session: ClientSession }>();
    const txSession = { inTransaction: () => true } as unknown as ClientSession;
    const events: string[] = [];
    const countDeferred = createDeferred<number>();

    const fakeModel = {
      modelName: 'Item',
      db: { base: { transactionAsyncLocalStorage: als } },
      estimatedDocumentCount: vi.fn(() => {
        throw new Error('estimatedDocumentCount must not be called in a transaction');
      }),
      countDocuments: vi.fn(() => {
        events.push('count:start');
        return createFakeQuery(async () => {
          const res = await countDeferred.promise;
          events.push('count:end');
          return res;
        });
      }),
      find: vi.fn(() => {
        events.push('find:start');
        return createFakeQuery(async () => {
          events.push('find:end');
          return [{ _id: '1' }];
        });
      }),
    } as unknown as Model<any>;

    await als.run({ session: txSession }, async () => {
      const pending = executePaginate(fakeModel, {}, [{ useEstimatedCount: true }]);
      await Promise.resolve();
      expect(events).toEqual(['count:start']);
      countDeferred.resolve(1);
      await pending;
    });

    expect(events).toEqual(['count:start', 'count:end', 'find:start', 'find:end']);
  });

  it('uses estimatedDocumentCount outside transactions when requested', async () => {
    const fakeModel = {
      modelName: 'Item',
      estimatedDocumentCount: vi.fn(() => createFakeQuery(async () => 42)),
      countDocuments: vi.fn(() => {
        throw new Error('countDocuments should not be called');
      }),
      find: vi.fn(() => createFakeQuery(async () => [{ _id: '1' }])),
    } as unknown as Model<any>;

    const result = await executePaginate(fakeModel, {}, [{ useEstimatedCount: true }]);
    expect(result.totalDocs).toBe(42);
    expect(fakeModel.estimatedDocumentCount).toHaveBeenCalledTimes(1);
  });

  it('forwards explicit sessions and opt-outs to estimated counts', async () => {
    const estimatedDocumentCount = vi.fn(() => createFakeQuery(async () => 1));
    const model = { estimatedDocumentCount } as unknown as Model<any>;
    const inactiveSession = { inTransaction: () => false } as unknown as ClientSession;

    for (const session of [null, undefined, inactiveSession]) {
      await executePaginate(model, {}, [
        { useEstimatedCount: true, limit: 0, options: { session, maxTimeMS: 1000, skip: 5 } },
      ]);
      expect(estimatedDocumentCount.mock.lastCall).toStrictEqual([{ session, maxTimeMS: 1000 }]);
    }
  });

  it('skips find when limit is 0 and skips countDocuments when pagination is false', async () => {
    const findSpy = vi.fn(() => createFakeQuery(async () => [{ _id: '1' }, { _id: '2' }]));
    const countSpy = vi.fn(() => createFakeQuery(async () => 99));
    const fakeModel = {
      modelName: 'Item',
      countDocuments: countSpy,
      find: findSpy,
    } as unknown as Model<any>;

    const zeroRes = await executePaginate(fakeModel, {}, [{ limit: 0 }]);
    expect(zeroRes.docs).toEqual([]);
    expect(zeroRes.totalDocs).toBe(99);
    expect(findSpy).not.toHaveBeenCalled();

    countSpy.mockClear();
    const allRes = await executePaginate(fakeModel, {}, [{ pagination: false }]);
    expect(allRes.docs).toHaveLength(2);
    expect(allRes.totalDocs).toBe(2);
    expect(allRes.limit).toBe(2);
    expect(countSpy).not.toHaveBeenCalled();
  });

  it('throws TypeError when customFind does not exist on the model', async () => {
    const fakeModel = {
      modelName: 'Item',
      countDocuments: vi.fn(() => createFakeQuery(async () => 0)),
    } as unknown as Model<any>;

    await expect(
      executePaginate(fakeModel, {}, [{ customFind: 'nonExistentMethod' }]),
    ).rejects.toThrow(TypeError);
  });

  it('rejects a customFind that does not return a find query without executing it', async () => {
    const deleteQuery = { ...createFakeQuery(async () => ({ deletedCount: 3 })), op: 'deleteMany' };
    const fakeModel = {
      modelName: 'Item',
      countDocuments: vi.fn(() => createFakeQuery(async () => 0)),
      deleteMany: vi.fn(() => deleteQuery),
      notAQuery: vi.fn(() => undefined),
    } as unknown as Model<any>;

    for (const options of [{}, { pagination: false }]) {
      await expect(
        executePaginate(fakeModel, {}, [{ ...options, customFind: 'deleteMany' }]),
      ).rejects.toThrow(/must return a find query/);
    }
    expect(deleteQuery.exec).not.toHaveBeenCalled();

    await expect(
      executePaginate(fakeModel, {}, [{ customFind: 'notAQuery' }]),
    ).rejects.toThrow(TypeError);
  });

  it('passes the paginated filter to useCustomCountFn', async () => {
    const fakeModel = {
      modelName: 'Item',
      find: vi.fn(() => createFakeQuery(async () => [{ _id: '1' }])),
    } as unknown as Model<any>;
    const filter = { status: 'open' };
    const useCustomCountFn = vi.fn(async () => 7);

    const res = await executePaginate(fakeModel, filter, [{ useCustomCountFn }]);
    expect(useCustomCountFn).toHaveBeenCalledExactlyOnceWith(filter);
    expect(res.totalDocs).toBe(7);

    useCustomCountFn.mockClear();
    await executePaginate(fakeModel, undefined, [{ useCustomCountFn }]);
    expect(useCustomCountFn).toHaveBeenCalledExactlyOnceWith({});
  });

  it('counts the returned documents when pagination is false, whatever the count option', async () => {
    const estimatedSpy = vi.fn(() => createFakeQuery(async () => 500));
    const countSpy = vi.fn(() => createFakeQuery(async () => 500));
    const useCustomCountFn = vi.fn(async () => 500);
    const fakeModel = {
      modelName: 'Item',
      estimatedDocumentCount: estimatedSpy,
      countDocuments: countSpy,
      find: vi.fn(() => createFakeQuery(async () => [{ _id: '1' }, { _id: '2' }])),
    } as unknown as Model<any>;

    for (const options of [{ useEstimatedCount: true }, { useCustomCountFn }]) {
      const res = await executePaginate(fakeModel, { status: 'open' }, [
        { ...options, pagination: false },
      ]);
      expect(res.docs).toHaveLength(2);
      expect(res.totalDocs).toBe(2);
      expect(res.limit).toBe(2);
    }
    expect(estimatedSpy).not.toHaveBeenCalled();
    expect(countSpy).not.toHaveBeenCalled();
    expect(useCustomCountFn).not.toHaveBeenCalled();
  });
});
