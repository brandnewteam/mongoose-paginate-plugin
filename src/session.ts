import type { ClientSession, Model } from 'mongoose';

interface TransactionStore {
  session?: ClientSession | null;
}

interface AsyncLocalStorageLike {
  getStore?: () => TransactionStore | undefined;
}

interface ModelWithTransactionStorage {
  db?: {
    base?: {
      transactionAsyncLocalStorage?: AsyncLocalStorageLike;
    };
  };
  base?: {
    transactionAsyncLocalStorage?: AsyncLocalStorageLike;
  };
}

/**
 * Resolves the active MongoDB ClientSession for a paginated operation, following
 * Mongoose's own precedence rules:
 * 1. Explicit `session` property in execution options (including explicit `null`/`undefined` opt-out).
 * 2. Implicit session stored in Mongoose's `transactionAsyncLocalStorage` (Mongoose 8.4+ / 9).
 */
export function resolveActiveSession(
  model: Model<any, any, any, any, any, any>,
  explicitOptions?: Record<string, unknown>,
): ClientSession | null {
  if (explicitOptions && Object.prototype.hasOwnProperty.call(explicitOptions, 'session')) {
    const explicitSession = explicitOptions.session;
    return (explicitSession as ClientSession | null | undefined) ?? null;
  }

  const candidate = model as unknown as ModelWithTransactionStorage;
  const als =
    candidate.db?.base?.transactionAsyncLocalStorage ??
    candidate.base?.transactionAsyncLocalStorage;

  const store = als?.getStore?.();
  return store?.session ?? null;
}

/**
 * Returns true if the given session currently has an active MongoDB transaction.
 */
export function isSessionInTransaction(session: ClientSession | null | undefined): boolean {
  if (!session || typeof session.inTransaction !== 'function') {
    return false;
  }
  return Boolean(session.inTransaction());
}
