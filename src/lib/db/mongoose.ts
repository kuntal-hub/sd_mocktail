import mongoose from "mongoose";
import { getEnv } from "@/lib/env";

/**
 * One cached Mongoose connection per server process. Serverless functions and the dev server's hot
 * reload reuse it through globalThis instead of opening a new pool on every request.
 */

mongoose.set("strictQuery", "throw"); // a filter on an unknown field is a bug, not an empty result
mongoose.set("transactionAsyncLocalStorage", true); // queries inside withTransaction() join it automatically
mongoose.set("autoIndex", true); // createIndex is a no-op when the index already exists

interface Cache {
  promise: Promise<typeof mongoose> | null;
  uri: string | null;
}

const globalForDb = globalThis as typeof globalThis & { __sdMongoose?: Cache };
const cache: Cache = (globalForDb.__sdMongoose ??= { promise: null, uri: null });

export interface ConnectOptions {
  uri?: string;
  dbName?: string;
}

export async function connectDb(options: ConnectOptions = {}): Promise<typeof mongoose> {
  const env = options.uri ? null : getEnv();
  const uri = options.uri ?? env!.mongodbUri;
  const dbName = options.dbName ?? env?.mongodbDb ?? "sd_mocktail";
  const key = `${uri}#${dbName}`;

  if (cache.promise && cache.uri === key) return cache.promise;
  if (cache.promise && cache.uri !== key) await mongoose.disconnect();

  cache.uri = key;
  cache.promise = mongoose
    .connect(uri, {
      dbName,
      // Atlas Free allows a limited number of connections; keep the pool small per instance.
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 10_000,
      retryWrites: true,
    })
    .catch((error: unknown) => {
      cache.promise = null;
      cache.uri = null;
      throw error;
    });
  return cache.promise;
}

export async function disconnectDb(): Promise<void> {
  cache.promise = null;
  cache.uri = null;
  await mongoose.disconnect();
}

export { mongoose };
