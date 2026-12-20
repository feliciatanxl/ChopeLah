/**
 * DynamoDB table definitions and key builders.
 * Used by setup-db.mjs and repositories/dynamo/repo.js.
 */

export const GSI = {
  EQUIPMENT_BY_CATEGORY: 'byCategory',
  UNITS_BY_CAMPUS: 'byCampus',
  LOANS_BY_USER: 'byUser',
  LOANS_BY_STATUS: 'byStatus',
  AUDIT_BY_LOAN: 'byLoan',
};

export function unitKey(campusId, unitId) {
  return `${campusId}#${unitId}`;
}

export function uniqueAssetTagKey(campusId) {
  return `UNIQUE#ASSET_TAG#${campusId}`;
}

export function uniqueSerialKey(campusId) {
  return `UNIQUE#SERIAL#${campusId}`;
}

export function buildTableDefinitions(tables) {
  return [
    {
      TableName: tables.equipment,
      KeySchema: [
        { AttributeName: 'campusId', KeyType: 'HASH' },
        { AttributeName: 'equipmentId', KeyType: 'RANGE' },
      ],
      AttributeDefinitions: [
        { AttributeName: 'campusId', AttributeType: 'S' },
        { AttributeName: 'equipmentId', AttributeType: 'S' },
        { AttributeName: 'campusCategory', AttributeType: 'S' },
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: GSI.EQUIPMENT_BY_CATEGORY,
          KeySchema: [
            { AttributeName: 'campusCategory', KeyType: 'HASH' },
            { AttributeName: 'equipmentId', KeyType: 'RANGE' },
          ],
          Projection: { ProjectionType: 'ALL' },
        },
      ],
      BillingMode: 'PAY_PER_REQUEST',
    },
    {
      TableName: tables.units,
      // PK holds equipmentId for physical units OR UNIQUE#ASSET_TAG#<campusId> / UNIQUE#SERIAL#<campusId> for conditional uniqueness locks.
      KeySchema: [
        { AttributeName: 'pk', KeyType: 'HASH' },
        { AttributeName: 'sk', KeyType: 'RANGE' },
      ],
      AttributeDefinitions: [
        { AttributeName: 'pk', AttributeType: 'S' },
        { AttributeName: 'sk', AttributeType: 'S' },
        { AttributeName: 'campusId', AttributeType: 'S' },
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: GSI.UNITS_BY_CAMPUS,
          KeySchema: [
            { AttributeName: 'campusId', KeyType: 'HASH' },
            { AttributeName: 'sk', KeyType: 'RANGE' },
          ],
          Projection: { ProjectionType: 'ALL' },
        },
      ],
      BillingMode: 'PAY_PER_REQUEST',
    },
    {
      TableName: tables.loans,
      KeySchema: [{ AttributeName: 'loanId', KeyType: 'HASH' }],
      AttributeDefinitions: [
        { AttributeName: 'loanId', AttributeType: 'S' },
        { AttributeName: 'userId', AttributeType: 'S' },
        { AttributeName: 'createdSort', AttributeType: 'S' },
        { AttributeName: 'campusStatus', AttributeType: 'S' },
        { AttributeName: 'startSort', AttributeType: 'S' },
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: GSI.LOANS_BY_USER,
          KeySchema: [
            { AttributeName: 'userId', KeyType: 'HASH' },
            { AttributeName: 'createdSort', KeyType: 'RANGE' },
          ],
          Projection: { ProjectionType: 'ALL' },
        },
        {
          IndexName: GSI.LOANS_BY_STATUS,
          KeySchema: [
            { AttributeName: 'campusStatus', KeyType: 'HASH' },
            { AttributeName: 'startSort', KeyType: 'RANGE' },
          ],
          Projection: { ProjectionType: 'ALL' },
        },
      ],
      BillingMode: 'PAY_PER_REQUEST',
    },
    {
      TableName: tables.reservations,
      KeySchema: [
        { AttributeName: 'unitKey', KeyType: 'HASH' },
        { AttributeName: 'date', KeyType: 'RANGE' },
      ],
      AttributeDefinitions: [
        { AttributeName: 'unitKey', AttributeType: 'S' },
        { AttributeName: 'date', AttributeType: 'S' },
      ],
      BillingMode: 'PAY_PER_REQUEST',
    },
    {
      TableName: tables.possession,
      KeySchema: [{ AttributeName: 'unitKey', KeyType: 'HASH' }],
      AttributeDefinitions: [{ AttributeName: 'unitKey', AttributeType: 'S' }],
      BillingMode: 'PAY_PER_REQUEST',
    },
    {
      TableName: tables.notifications,
      KeySchema: [
        { AttributeName: 'audience', KeyType: 'HASH' },
        { AttributeName: 'sortKey', KeyType: 'RANGE' },
      ],
      AttributeDefinitions: [
        { AttributeName: 'audience', AttributeType: 'S' },
        { AttributeName: 'sortKey', AttributeType: 'S' },
      ],
      BillingMode: 'PAY_PER_REQUEST',
    },
    {
      TableName: tables.audit,
      KeySchema: [
        { AttributeName: 'campusId', KeyType: 'HASH' },
        { AttributeName: 'sortKey', KeyType: 'RANGE' },
      ],
      AttributeDefinitions: [
        { AttributeName: 'campusId', AttributeType: 'S' },
        { AttributeName: 'sortKey', AttributeType: 'S' },
        { AttributeName: 'loanId', AttributeType: 'S' },
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: GSI.AUDIT_BY_LOAN,
          KeySchema: [
            { AttributeName: 'loanId', KeyType: 'HASH' },
            { AttributeName: 'sortKey', KeyType: 'RANGE' },
          ],
          Projection: { ProjectionType: 'ALL' },
        },
      ],
      BillingMode: 'PAY_PER_REQUEST',
    },
    {
      TableName: tables.meta,
      KeySchema: [
        { AttributeName: 'pk', KeyType: 'HASH' },
        { AttributeName: 'sk', KeyType: 'RANGE' },
      ],
      AttributeDefinitions: [
        { AttributeName: 'pk', AttributeType: 'S' },
        { AttributeName: 'sk', AttributeType: 'S' },
      ],
      BillingMode: 'PAY_PER_REQUEST',
    },
  ];
}
