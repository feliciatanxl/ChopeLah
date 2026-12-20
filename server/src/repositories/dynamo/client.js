import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

export function createDynamoClients(config) {
  const opts = { region: config.region };
  if (config.dynamoEndpoint) {
    opts.endpoint = config.dynamoEndpoint;
    // DynamoDB Local accepts dummy credentials without contacting AWS STS.
    opts.credentials = {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'local',
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'local',
    };
  }
  const raw = new DynamoDBClient(opts);
  const doc = DynamoDBDocumentClient.from(raw, {
    marshallOptions: { removeUndefinedValues: true },
  });
  return { raw, doc };
}
