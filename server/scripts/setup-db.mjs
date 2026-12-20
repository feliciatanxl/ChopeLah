/**
 * Creates DynamoDB Local tables idempotently.
 * Guarded against remote AWS endpoints — refuses to run unless DYNAMODB_ENDPOINT
 * points to localhost / 127.0.0.1 / [::1].
 */
import { CreateTableCommand, DescribeTableCommand, waitUntilTableExists } from '@aws-sdk/client-dynamodb';
import { loadConfig } from '../src/config.js';
import { createDynamoClients } from '../src/repositories/dynamo/client.js';
import { buildTableDefinitions } from '../src/repositories/dynamo/tables.js';

export function assertLocalEndpoint(endpoint) {
  if (!endpoint) {
    throw new Error('DYNAMODB_ENDPOINT is required for local setup. Refusing to target live AWS DynamoDB.');
  }
  const url = new URL(endpoint);
  if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname)) {
    throw new Error(`Refusing db:setup against non-local endpoint "${endpoint}". Only localhost/127.0.0.1 is allowed.`);
  }
}

export async function setupLocalTables(config = loadConfig(process.env)) {
  assertLocalEndpoint(config.dynamoEndpoint);
  const { raw } = createDynamoClients(config);
  const defs = buildTableDefinitions(config.tables);

  for (const def of defs) {
    try {
      await raw.send(new DescribeTableCommand({ TableName: def.TableName }));
      console.log(`✓ Table exists: ${def.TableName}`);
    } catch (err) {
      if (err?.name !== 'ResourceNotFoundException') throw err;
      await raw.send(new CreateTableCommand(def));
      await waitUntilTableExists({ client: raw, maxWaitTime: 30 }, { TableName: def.TableName });
      console.log(`✓ Created table: ${def.TableName}`);
    }
  }
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('setup-db.mjs')) {
  await setupLocalTables();
}
