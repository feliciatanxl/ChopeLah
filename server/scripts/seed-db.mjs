/**
 * Idempotently seeds DynamoDB Local with the fictional ChopeLah catalogue,
 * physical units, reference data, and relative-date loans.
 * Guarded against remote AWS endpoints.
 */
import { loadConfig } from '../src/config.js';
import { createDynamoClients } from '../src/repositories/dynamo/client.js';
import { DynamoRepo } from '../src/repositories/dynamo/repo.js';
import { buildSeed } from '../src/seed/seed.js';
import { assertLocalEndpoint } from './setup-db.mjs';

export async function seedLocalDb(config = loadConfig(process.env)) {
  assertLocalEndpoint(config.dynamoEndpoint);
  const { doc } = createDynamoClients(config);
  const repo = new DynamoRepo(doc, config.tables);
  const seed = buildSeed(undefined, config.defaultCampusId);
  await repo.seedAll(seed);
  console.log(
    `✓ Seeded ${seed.equipment.length} equipment models, ${seed.units.length} physical units, and ${seed.loans.length} loans into DynamoDB Local (${config.dynamoEndpoint}).`,
  );
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('seed-db.mjs')) {
  await seedLocalDb();
}
