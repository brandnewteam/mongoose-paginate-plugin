import { randomUUID } from 'node:crypto';
import mongoose, { type Connection } from 'mongoose';

const DEFAULT_URI = 'mongodb://127.0.0.1:27017/?directConnection=true';

export function getMongoUri(): string {
  return process.env.MONGODB_URI ?? DEFAULT_URI;
}

export async function createTestConnection(): Promise<{
  connection: Connection;
  dbName: string;
  cleanup: () => Promise<void>;
}> {
  const dbName = `mpp_test_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const connection = await mongoose
    .createConnection(getMongoUri(), {
      dbName,
      serverSelectionTimeoutMS: 5_000,
    })
    .asPromise();

  return {
    connection,
    dbName,
    cleanup: async () => {
      try {
        await connection.dropDatabase();
      } finally {
        await connection.close();
      }
    },
  };
}

export async function supportsTransactions(connection: Connection): Promise<boolean> {
  try {
    const hello = await connection.db!.admin().command({ hello: 1 });
    return Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    return false;
  }
}
