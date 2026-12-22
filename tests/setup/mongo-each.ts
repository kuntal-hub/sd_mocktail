import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, inject } from "vitest";
import { connectDb, disconnectDb, mongoose } from "@/lib/db/mongoose";
import { resetEnvCache } from "@/lib/env";

/** Each test file gets its own database on the shared replica set, dropped afterwards. */
process.env.MONGODB_URI = inject("mongoUri");
process.env.MONGODB_DB = `test_${randomBytes(6).toString("hex")}`;
process.env.BETTER_AUTH_SECRET = "integration-test-secret-integration-test";
process.env.BETTER_AUTH_URL = "http://localhost:3000";
process.env.APP_ENV = "test";
resetEnvCache();

beforeAll(async () => {
  await connectDb();
});

afterAll(async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
  }
  await disconnectDb();
});
