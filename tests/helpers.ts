import { db } from '../src/core/db/schema';

export async function resetDb() {
  db.close();
  await db.delete();
  await db.open();
}
