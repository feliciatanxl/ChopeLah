/**
 * Real AWS SDK v3 DynamoDB repository adapter with atomic TransactWriteItems
 * for approvals, combined/ready handovers, returns, cancellations, reallocations,
 * extensions, and campus-scoped unique asset tag / serial locks.
 */
import {
  BatchWriteCommand,
  DeleteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { DYNAMO_MAX_TX_ITEMS, DomainError } from '../../domain/constants.js';
import { GSI, uniqueAssetTagKey, uniqueSerialKey, unitKey } from './tables.js';

function assertTxLimit(items) {
  if (items.length > DYNAMO_MAX_TX_ITEMS) {
    throw new DomainError(
      'VALIDATION_ERROR',
      `Operation requires ${items.length} transactional items, exceeding DynamoDB's ${DYNAMO_MAX_TX_ITEMS}-item transaction limit.`,
      400,
    );
  }
}

function cleanUnit(item) {
  if (!item || !item.id || String(item.pk || '').startsWith('UNIQUE#')) return null;
  const { pk: _pk, sk: _sk, ...rest } = item;
  return rest;
}

function cleanLoan(item) {
  if (!item) return null;
  const { createdSort: _cs, campusStatus: _cStat, startSort: _ss, ...rest } = item;
  return { ...rest, id: rest.id ?? rest.loanId };
}

function toLoanItem(loan) {
  return {
    ...loan,
    loanId: loan.id,
    createdSort: `${loan.createdAt}#${loan.id}`,
    campusStatus: `${loan.campusId}#${loan.status}`,
    startSort: `${loan.start}#${loan.id}`,
  };
}

function toEquipmentItem(eq) {
  return {
    ...eq,
    equipmentId: eq.id,
    campusCategory: `${eq.campusId}#${eq.category}`,
  };
}

function cleanEquipment(item) {
  if (!item) return null;
  const { campusCategory: _cc, ...rest } = item;
  return { ...rest, id: rest.id ?? rest.equipmentId };
}

function toAuditItem(entry) {
  return {
    ...entry,
    sortKey: `${entry.at}#${entry.id}`,
    loanId: entry.loanId ?? 'NONE',
  };
}

function cleanAudit(item) {
  if (!item) return null;
  const { sortKey: _sk, ...rest } = item;
  return { ...rest, loanId: rest.loanId === 'NONE' ? null : rest.loanId };
}

function toNotificationItem(note) {
  const audienceKey = note.audience === 'staff' ? `staff#${note.campusId}` : note.audience;
  return {
    ...note,
    audience: audienceKey,
    sortKey: `${note.at}#${note.id}`,
  };
}

function cleanNotification(item) {
  if (!item) return null;
  const { sortKey: _sk, ...rest } = item;
  return { ...rest, audience: String(rest.audience).startsWith('staff#') ? 'staff' : rest.audience };
}

async function queryAll(doc, input) {
  const items = [];
  let ExclusiveStartKey;
  do {
    const res = await doc.send(new QueryCommand({ ...input, ExclusiveStartKey }));
    if (res.Items) items.push(...res.Items);
    ExclusiveStartKey = res.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return items;
}

async function scanAll(doc, input) {
  const items = [];
  let ExclusiveStartKey;
  do {
    const res = await doc.send(new ScanCommand({ ...input, ExclusiveStartKey }));
    if (res.Items) items.push(...res.Items);
    ExclusiveStartKey = res.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return items;
}

export class DynamoRepo {
  constructor(doc, tables) {
    this.doc = doc;
    this.tables = tables;
  }

  /* ---------------------------------------------------------------- Reference & Meta */

  async getMeta(pk, sk) {
    const res = await this.doc.send(new GetCommand({ TableName: this.tables.meta, Key: { pk, sk } }));
    return res.Item?.data ?? null;
  }

  async putMeta(pk, sk, data) {
    await this.doc.send(new PutCommand({ TableName: this.tables.meta, Item: { pk, sk, data } }));
  }

  async getReferenceData(campusId) {
    const [campuses, locations, categories, kits, projects, settings] = await Promise.all([
      this.getMeta('REF', 'campuses'),
      this.getMeta('REF', `locations#${campusId}`),
      this.getMeta('REF', 'categories'),
      this.getMeta('REF', 'kits'),
      this.getMeta('REF', 'projects'),
      this.getMeta('SETTINGS', campusId),
    ]);
    return {
      campuses: campuses ?? [],
      locations: locations ?? [],
      categories: categories ?? [],
      kits: kits ?? [],
      projects: projects ?? [],
      settings: settings ?? null,
    };
  }

  async getSettings(campusId) {
    return (await this.getMeta('SETTINGS', campusId)) ?? {};
  }

  async updateSettings(campusId, settings, auditEntry) {
    const items = [
      {
        Put: {
          TableName: this.tables.meta,
          Item: { pk: 'SETTINGS', sk: campusId, data: settings },
        },
      },
      {
        Put: {
          TableName: this.tables.audit,
          Item: toAuditItem(auditEntry),
        },
      },
    ];
    await this.doc.send(new TransactWriteCommand({ TransactItems: items }));
    return settings;
  }

  async listUsers(campusId) {
    const items = await queryAll(this.doc, {
      TableName: this.tables.meta,
      KeyConditionExpression: 'pk = :pk',
      ExpressionAttributeValues: { ':pk': `USER#${campusId}` },
    });
    return items.map((x) => x.data);
  }

  async getUser(campusId, userId) {
    return this.getMeta(`USER#${campusId}`, userId);
  }

  async getUserMe(userId) {
    const [favourites, recent, preferences] = await Promise.all([
      this.getMeta('FAV', userId),
      this.getMeta('RECENT', userId),
      this.getMeta('PREF', userId),
    ]);
    return {
      favourites: favourites ?? [],
      recent: recent ?? [],
      preferences: preferences ?? { subscriptions: [], collectionReminders: true, returnReminders: true, email: true, push: true },
    };
  }

  async setFavourites(userId, list) {
    await this.putMeta('FAV', userId, list);
    return list;
  }

  async setRecent(userId, list) {
    await this.putMeta('RECENT', userId, list);
    return list;
  }

  async setPreferences(userId, prefs) {
    await this.putMeta('PREF', userId, prefs);
    return prefs;
  }

  /* ---------------------------------------------------------------- Equipment & Units */

  async listEquipment(campusId) {
    const items = await queryAll(this.doc, {
      TableName: this.tables.equipment,
      KeyConditionExpression: 'campusId = :c',
      ExpressionAttributeValues: { ':c': campusId },
    });
    return items.map(cleanEquipment);
  }

  async getEquipment(campusId, equipmentId) {
    const res = await this.doc.send(
      new GetCommand({ TableName: this.tables.equipment, Key: { campusId, equipmentId } }),
    );
    return cleanEquipment(res.Item);
  }

  async createEquipment(eq, auditEntry, notifications = []) {
    const items = [
      {
        Put: {
          TableName: this.tables.equipment,
          Item: toEquipmentItem(eq),
          ConditionExpression: 'attribute_not_exists(equipmentId)',
        },
      },
      {
        Put: {
          TableName: this.tables.audit,
          Item: toAuditItem(auditEntry),
        },
      },
      ...notifications.slice(0, 20).map((n) => ({
        Put: { TableName: this.tables.notifications, Item: toNotificationItem(n) },
      })),
    ];
    assertTxLimit(items);
    try {
      await this.doc.send(new TransactWriteCommand({ TransactItems: items }));
    } catch (err) {
      if (err?.name === 'TransactionCanceledException') {
        throw new DomainError('CONFLICT', 'Equipment ID already exists.');
      }
      throw err;
    }
    return eq;
  }

  async updateEquipment(eq, auditEntry) {
    const items = [
      {
        Put: {
          TableName: this.tables.equipment,
          Item: toEquipmentItem(eq),
          ConditionExpression: 'attribute_exists(equipmentId)',
        },
      },
      {
        Put: {
          TableName: this.tables.audit,
          Item: toAuditItem(auditEntry),
        },
      },
    ];
    await this.doc.send(new TransactWriteCommand({ TransactItems: items }));
    return eq;
  }

  async archiveEquipment(campusId, equipmentId, archived, unitsToUpdate, auditEntry) {
    const items = [
      {
        Update: {
          TableName: this.tables.equipment,
          Key: { campusId, equipmentId },
          UpdateExpression: 'SET archived = :a, updatedAt = :u',
          ConditionExpression: 'attribute_exists(equipmentId)',
          ExpressionAttributeValues: { ':a': archived, ':u': auditEntry.at },
        },
      },
      ...unitsToUpdate.map((u) => ({
        Update: {
          TableName: this.tables.units,
          Key: { pk: u.equipmentId, sk: u.id },
          UpdateExpression: 'SET #s = :s',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: { ':s': u.status },
        },
      })),
      {
        Put: {
          TableName: this.tables.audit,
          Item: toAuditItem(auditEntry),
        },
      },
    ];
    assertTxLimit(items);
    await this.doc.send(new TransactWriteCommand({ TransactItems: items }));
  }

  async listUnitsByCampus(campusId) {
    const items = await queryAll(this.doc, {
      TableName: this.tables.units,
      IndexName: GSI.UNITS_BY_CAMPUS,
      KeyConditionExpression: 'campusId = :c',
      ExpressionAttributeValues: { ':c': campusId },
    });
    return items.map(cleanUnit).filter(Boolean);
  }

  async listUnitsForEquipment(campusId, equipmentId) {
    const items = await queryAll(this.doc, {
      TableName: this.tables.units,
      KeyConditionExpression: 'pk = :pk',
      FilterExpression: 'campusId = :c',
      ExpressionAttributeValues: { ':pk': equipmentId, ':c': campusId },
    });
    return items.map(cleanUnit).filter(Boolean);
  }

  async getUnitById(campusId, unitId) {
    const items = await queryAll(this.doc, {
      TableName: this.tables.units,
      IndexName: GSI.UNITS_BY_CAMPUS,
      KeyConditionExpression: 'campusId = :c AND sk = :sk',
      ExpressionAttributeValues: { ':c': campusId, ':sk': unitId },
    });
    return cleanUnit(items[0]);
  }

  async createUnit(unit, auditEntry) {
    const items = [
      {
        Put: {
          TableName: this.tables.units,
          Item: { pk: unit.equipmentId, sk: unit.id, ...unit },
          ConditionExpression: 'attribute_not_exists(sk)',
        },
      },
      {
        Put: {
          TableName: this.tables.units,
          Item: {
            pk: uniqueAssetTagKey(unit.campusId),
            sk: unit.assetTag,
            unitId: unit.id,
            equipmentId: unit.equipmentId,
          },
          ConditionExpression: 'attribute_not_exists(pk)',
        },
      },
      {
        Put: {
          TableName: this.tables.audit,
          Item: toAuditItem(auditEntry),
        },
      },
    ];
    if (unit.serial) {
      items.push({
        Put: {
          TableName: this.tables.units,
          Item: {
            pk: uniqueSerialKey(unit.campusId),
            sk: unit.serial,
            unitId: unit.id,
            equipmentId: unit.equipmentId,
          },
          ConditionExpression: 'attribute_not_exists(pk)',
        },
      });
    }
    try {
      await this.doc.send(new TransactWriteCommand({ TransactItems: items }));
    } catch (err) {
      if (err?.name === 'TransactionCanceledException') {
        const reasons = err.CancellationReasons ?? [];
        if (reasons[1]?.Code === 'ConditionalCheckFailed') {
          throw new DomainError('DUPLICATE', `Asset tag ${unit.assetTag} is already in use.`);
        }
        if (unit.serial && reasons[3]?.Code === 'ConditionalCheckFailed') {
          throw new DomainError('DUPLICATE', `Serial number ${unit.serial} is already registered.`);
        }
        throw new DomainError('DUPLICATE', 'Unit or unique asset tag already exists.');
      }
      throw err;
    }
    return unit;
  }

  async updateUnit(unit, prevSerial, auditEntry) {
    const items = [
      {
        Put: {
          TableName: this.tables.units,
          Item: { pk: unit.equipmentId, sk: unit.id, ...unit },
          ConditionExpression: 'attribute_exists(sk) AND campusId = :c',
          ExpressionAttributeValues: { ':c': unit.campusId },
        },
      },
      {
        Put: {
          TableName: this.tables.audit,
          Item: toAuditItem(auditEntry),
        },
      },
    ];
    if (unit.serial !== prevSerial) {
      if (prevSerial) {
        items.push({
          Delete: {
            TableName: this.tables.units,
            Key: { pk: uniqueSerialKey(unit.campusId), sk: prevSerial },
          },
        });
      }
      if (unit.serial) {
        items.push({
          Put: {
            TableName: this.tables.units,
            Item: {
              pk: uniqueSerialKey(unit.campusId),
              sk: unit.serial,
              unitId: unit.id,
              equipmentId: unit.equipmentId,
            },
            ConditionExpression: 'attribute_not_exists(pk)',
          },
        });
      }
    }
    try {
      await this.doc.send(new TransactWriteCommand({ TransactItems: items }));
    } catch (err) {
      if (err?.name === 'TransactionCanceledException') {
        throw new DomainError('DUPLICATE', 'That serial number is already registered.');
      }
      throw err;
    }
    return unit;
  }

  /* ---------------------------------------------------------------- Loans & Transactions */

  async listLoansByCampus(campusId) {
    const items = await scanAll(this.doc, {
      TableName: this.tables.loans,
      FilterExpression: 'campusId = :c',
      ExpressionAttributeValues: { ':c': campusId },
    });
    return items.map(cleanLoan).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listLoansByUser(campusId, userId) {
    const items = await queryAll(this.doc, {
      TableName: this.tables.loans,
      IndexName: GSI.LOANS_BY_USER,
      KeyConditionExpression: 'userId = :u',
      FilterExpression: 'campusId = :c',
      ExpressionAttributeValues: { ':u': userId, ':c': campusId },
      ScanIndexForward: false,
    });
    return items.map(cleanLoan);
  }

  async getLoan(campusId, loanId) {
    const res = await this.doc.send(new GetCommand({ TableName: this.tables.loans, Key: { loanId } }));
    const loan = cleanLoan(res.Item);
    if (!loan || loan.campusId !== campusId) return null;
    return loan;
  }

  async getUnitPossession(campusId, unitId) {
    const res = await this.doc.send(
      new GetCommand({ TableName: this.tables.possession, Key: { unitKey: unitKey(campusId, unitId) } }),
    );
    return res.Item ?? null;
  }

  async createLoans(loans, auditEntries, notifications) {
    const items = [
      ...loans.map((loan) => ({
        Put: {
          TableName: this.tables.loans,
          Item: toLoanItem(loan),
          ConditionExpression: 'attribute_not_exists(loanId)',
        },
      })),
      ...auditEntries.map((a) => ({ Put: { TableName: this.tables.audit, Item: toAuditItem(a) } })),
      ...notifications.map((n) => ({ Put: { TableName: this.tables.notifications, Item: toNotificationItem(n) } })),
    ];
    assertTxLimit(items);
    await this.doc.send(new TransactWriteCommand({ TransactItems: items }));
    return loans;
  }

  async approveLoanAtomic({ loan, unit, dates, today, auditEntry, notification }) {
    const uk = unitKey(loan.campusId, unit.id);
    const items = [
      {
        Update: {
          TableName: this.tables.loans,
          Key: { loanId: loan.id },
          UpdateExpression:
            'SET #s = :approved, campusStatus = :cs, unitId = :uid, staffRemark = :rem, approvedBy = :aby, updatedAt = :uat, history = :hist',
          ConditionExpression: '#s = :pending AND campusId = :campus',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: {
            ':approved': 'approved',
            ':pending': 'pending',
            ':campus': loan.campusId,
            ':cs': `${loan.campusId}#approved`,
            ':uid': unit.id,
            ':rem': loan.staffRemark ?? '',
            ':aby': loan.approvedBy ?? '',
            ':uat': loan.updatedAt,
            ':hist': loan.history,
          },
        },
      },
      {
        ConditionCheck: {
          TableName: this.tables.units,
          Key: { pk: unit.equipmentId, sk: unit.id },
          ConditionExpression: '#s = :avail AND campusId = :campus',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: { ':avail': 'available', ':campus': loan.campusId },
        },
      },
      ...dates.map((date) => ({
        Put: {
          TableName: this.tables.reservations,
          Item: {
            unitKey: uk,
            date,
            campusId: loan.campusId,
            unitId: unit.id,
            equipmentId: loan.equipmentId,
            loanId: loan.id,
            createdAt: loan.updatedAt,
          },
          ConditionExpression: 'attribute_not_exists(unitKey)',
        },
      })),
      { Put: { TableName: this.tables.audit, Item: toAuditItem(auditEntry) } },
      { Put: { TableName: this.tables.notifications, Item: toNotificationItem(notification) } },
    ];
    if (loan.start <= today) {
      items.push({
        ConditionCheck: {
          TableName: this.tables.possession,
          Key: { unitKey: uk },
          ConditionExpression: 'attribute_not_exists(loanId)',
        },
      });
    }
    assertTxLimit(items);
    try {
      await this.doc.send(new TransactWriteCommand({ TransactItems: items }));
    } catch (err) {
      if (err?.name === 'TransactionCanceledException') {
        const reasons = err.CancellationReasons ?? [];
        if (reasons[0]?.Code === 'ConditionalCheckFailed') {
          throw new DomainError('INVALID_TRANSITION', 'This request is no longer pending approval.');
        }
        if (reasons[1]?.Code === 'ConditionalCheckFailed') {
          throw new DomainError('UNIT_UNAVAILABLE', `${unit.assetTag} is not available for allocation.`);
        }
        throw new DomainError(
          'CONFLICT',
          `${unit.assetTag} is already allocated for overlapping dates. Choose another unit.`,
        );
      }
      throw err;
    }
    return loan;
  }

  async rejectLoanAtomic({ loan, auditEntry, notification }) {
    const items = [
      {
        Update: {
          TableName: this.tables.loans,
          Key: { loanId: loan.id },
          UpdateExpression: 'SET #s = :rej, campusStatus = :cs, rejectionReason = :r, updatedAt = :u, history = :h',
          ConditionExpression: '#s = :pending AND campusId = :campus',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: {
            ':rej': 'rejected',
            ':pending': 'pending',
            ':campus': loan.campusId,
            ':cs': `${loan.campusId}#rejected`,
            ':r': loan.rejectionReason,
            ':u': loan.updatedAt,
            ':h': loan.history,
          },
        },
      },
      { Put: { TableName: this.tables.audit, Item: toAuditItem(auditEntry) } },
      { Put: { TableName: this.tables.notifications, Item: toNotificationItem(notification) } },
    ];
    try {
      await this.doc.send(new TransactWriteCommand({ TransactItems: items }));
    } catch (err) {
      if (err?.name === 'TransactionCanceledException') {
        throw new DomainError('INVALID_TRANSITION', 'This request is no longer pending.');
      }
      throw err;
    }
    return loan;
  }

  async markReadyAtomic({ loan, auditEntry, notification }) {
    const items = [
      {
        Update: {
          TableName: this.tables.loans,
          Key: { loanId: loan.id },
          UpdateExpression: 'SET #s = :ready, campusStatus = :cs, updatedAt = :u, history = :h',
          ConditionExpression: '#s = :approved AND campusId = :campus',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: {
            ':ready': 'ready',
            ':approved': 'approved',
            ':campus': loan.campusId,
            ':cs': `${loan.campusId}#ready`,
            ':u': loan.updatedAt,
            ':h': loan.history,
          },
        },
      },
      { Put: { TableName: this.tables.audit, Item: toAuditItem(auditEntry) } },
      { Put: { TableName: this.tables.notifications, Item: toNotificationItem(notification) } },
    ];
    try {
      await this.doc.send(new TransactWriteCommand({ TransactItems: items }));
    } catch (err) {
      if (err?.name === 'TransactionCanceledException') {
        throw new DomainError('INVALID_TRANSITION', 'Only approved loans can be marked ready.');
      }
      throw err;
    }
    return loan;
  }

  async collectLoanAtomic({ loan, unit, extraDates, existingDates, today, auditEntry, notification }) {
    const uk = unitKey(loan.campusId, unit.id);
    const hasBookedStart = Boolean(loan.bookedStart);
    const loanExprValues = {
      ':onLoan': 'on_loan',
      ':approved': 'approved',
      ':ready': 'ready',
      ':campus': loan.campusId,
      ':uid': unit.id,
      ':today': today,
      ':cs': `${loan.campusId}#on_loan`,
      ':startVal': loan.start,
      ':ss': `${loan.start}#${loan.id}`,
      ':colVal': loan.collection,
      ':uat': loan.updatedAt,
      ':hist': loan.history,
    };
    if (hasBookedStart) loanExprValues[':bs'] = loan.bookedStart;

    const items = [
      {
        Update: {
          TableName: this.tables.loans,
          Key: { loanId: loan.id },
          UpdateExpression: hasBookedStart
            ? 'SET #s = :onLoan, campusStatus = :cs, #st = :startVal, startSort = :ss, bookedStart = :bs, #col = :colVal, updatedAt = :uat, history = :hist'
            : 'SET #s = :onLoan, campusStatus = :cs, #st = :startVal, startSort = :ss, #col = :colVal, updatedAt = :uat, history = :hist',
          ConditionExpression: '(#s = :approved OR #s = :ready) AND campusId = :campus AND unitId = :uid AND #en >= :today',
          ExpressionAttributeNames: { '#s': 'status', '#st': 'start', '#en': 'end', '#col': 'collection' },
          ExpressionAttributeValues: loanExprValues,
        },
      },
      {
        Update: {
          TableName: this.tables.units,
          Key: { pk: unit.equipmentId, sk: unit.id },
          UpdateExpression: 'SET #cond = :condVal',
          ConditionExpression: '#s = :avail AND campusId = :campus',
          ExpressionAttributeNames: { '#s': 'status', '#cond': 'condition' },
          ExpressionAttributeValues: {
            ':avail': 'available',
            ':campus': loan.campusId,
            ':condVal': loan.collection.condition,
          },
        },
      },
      {
        Put: {
          TableName: this.tables.possession,
          Item: {
            unitKey: uk,
            campusId: loan.campusId,
            unitId: unit.id,
            loanId: loan.id,
            borrowerId: loan.userId,
            since: today,
            at: loan.collection.at,
          },
          ConditionExpression: 'attribute_not_exists(loanId)',
        },
      },
      ...extraDates.map((date) => ({
        Put: {
          TableName: this.tables.reservations,
          Item: {
            unitKey: uk,
            date,
            campusId: loan.campusId,
            unitId: unit.id,
            equipmentId: loan.equipmentId,
            loanId: loan.id,
            createdAt: loan.updatedAt,
          },
          ConditionExpression: 'attribute_not_exists(unitKey)',
        },
      })),
      ...existingDates.map((date) => ({
        ConditionCheck: {
          TableName: this.tables.reservations,
          Key: { unitKey: uk, date },
          ConditionExpression: 'loanId = :lid',
          ExpressionAttributeValues: { ':lid': loan.id },
        },
      })),
      { Put: { TableName: this.tables.audit, Item: toAuditItem(auditEntry) } },
      { Put: { TableName: this.tables.notifications, Item: toNotificationItem(notification) } },
    ];
    assertTxLimit(items);
    try {
      await this.doc.send(new TransactWriteCommand({ TransactItems: items }));
    } catch (err) {
      if (err?.name === 'TransactionCanceledException') {
        const reasons = err.CancellationReasons ?? [];
        if (reasons[0]?.Code === 'ConditionalCheckFailed') {
          throw new DomainError('INVALID_TRANSITION', 'Loan is no longer ready for collection.');
        }
        if (reasons[1]?.Code === 'ConditionalCheckFailed') {
          throw new DomainError('UNIT_UNAVAILABLE', `${unit.assetTag} is no longer serviceable. Reallocate another unit.`);
        }
        if (reasons[2]?.Code === 'ConditionalCheckFailed') {
          throw new DomainError('UNIT_OUT', `${unit.assetTag} is still checked out to another borrower. Wait for return or reallocate.`);
        }
        throw new DomainError('CONFLICT', `${unit.assetTag} is reserved for another booking during these dates. Reallocate a free unit.`);
      }
      throw err;
    }
    return loan;
  }

  async returnLoanAtomic({ loan, unitUpdate, releaseDates, auditEntry, notification }) {
    const uk = unitKey(loan.campusId, loan.unitId);
    const items = [
      {
        Update: {
          TableName: this.tables.loans,
          Key: { loanId: loan.id },
          UpdateExpression: 'SET #s = :ret, campusStatus = :cs, #retObj = :retVal, updatedAt = :uat, history = :hist',
          ConditionExpression: '#s = :onLoan AND campusId = :campus',
          ExpressionAttributeNames: { '#s': 'status', '#retObj': 'return' },
          ExpressionAttributeValues: {
            ':ret': 'returned',
            ':onLoan': 'on_loan',
            ':campus': loan.campusId,
            ':cs': `${loan.campusId}#returned`,
            ':retVal': loan.return,
            ':uat': loan.updatedAt,
            ':hist': loan.history,
          },
        },
      },
      {
        Delete: {
          TableName: this.tables.possession,
          Key: { unitKey: uk },
          ConditionExpression: 'loanId = :lid',
          ExpressionAttributeValues: { ':lid': loan.id },
        },
      },
      {
        Update: {
          TableName: this.tables.units,
          Key: { pk: unitUpdate.equipmentId, sk: unitUpdate.id },
          UpdateExpression: 'SET #s = :us, #cond = :uc, maintenance = :um, inspections = :ui',
          ConditionExpression: 'attribute_exists(sk) AND campusId = :campus',
          ExpressionAttributeNames: { '#s': 'status', '#cond': 'condition' },
          ExpressionAttributeValues: {
            ':us': unitUpdate.status,
            ':uc': unitUpdate.condition,
            ':um': unitUpdate.maintenance ?? null,
            ':ui': unitUpdate.inspections,
            ':campus': loan.campusId,
          },
        },
      },
      ...releaseDates.map((date) => ({
        Delete: {
          TableName: this.tables.reservations,
          Key: { unitKey: uk, date },
          ConditionExpression: 'attribute_not_exists(loanId) OR loanId = :lid',
          ExpressionAttributeValues: { ':lid': loan.id },
        },
      })),
      { Put: { TableName: this.tables.audit, Item: toAuditItem(auditEntry) } },
      { Put: { TableName: this.tables.notifications, Item: toNotificationItem(notification) } },
    ];
    assertTxLimit(items);
    try {
      await this.doc.send(new TransactWriteCommand({ TransactItems: items }));
    } catch (err) {
      if (err?.name === 'TransactionCanceledException') {
        const reasons = err.CancellationReasons ?? [];
        if (reasons[0]?.Code === 'ConditionalCheckFailed') {
          throw new DomainError('INVALID_TRANSITION', 'This loan is no longer active on loan.');
        }
        if (reasons[1]?.Code === 'ConditionalCheckFailed') {
          throw new DomainError('CONFLICT', 'Unit possession record does not match this loan.');
        }
        throw new DomainError('CONFLICT', 'Return conflicted with another concurrent update.');
      }
      throw err;
    }
    return loan;
  }

  async cancelLoanAtomic({ loan, fromStatus, releaseDates, auditEntry, notification }) {
    const items = [
      {
        Update: {
          TableName: this.tables.loans,
          Key: { loanId: loan.id },
          UpdateExpression: 'SET #s = :canc, campusStatus = :cs, updatedAt = :uat, history = :hist',
          ConditionExpression: '#s = :from AND campusId = :campus',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: {
            ':canc': 'cancelled',
            ':from': fromStatus,
            ':campus': loan.campusId,
            ':cs': `${loan.campusId}#cancelled`,
            ':uat': loan.updatedAt,
            ':hist': loan.history,
          },
        },
      },
      { Put: { TableName: this.tables.audit, Item: toAuditItem(auditEntry) } },
    ];
    if (loan.unitId && releaseDates.length > 0) {
      const uk = unitKey(loan.campusId, loan.unitId);
      releaseDates.forEach((date) => {
        items.push({
          Delete: {
            TableName: this.tables.reservations,
            Key: { unitKey: uk, date },
            ConditionExpression: 'attribute_not_exists(loanId) OR loanId = :lid',
            ExpressionAttributeValues: { ':lid': loan.id },
          },
        });
      });
    }
    if (notification) {
      items.push({ Put: { TableName: this.tables.notifications, Item: toNotificationItem(notification) } });
    }
    assertTxLimit(items);
    try {
      await this.doc.send(new TransactWriteCommand({ TransactItems: items }));
    } catch (err) {
      if (err?.name === 'TransactionCanceledException') {
        throw new DomainError('INVALID_TRANSITION', 'Loan status changed concurrently.');
      }
      throw err;
    }
    return loan;
  }

  async reallocateUnitAtomic({ loan, oldUnitId, newUnit, dates, checkPossession, auditEntry }) {
    const oldUk = unitKey(loan.campusId, oldUnitId);
    const newUk = unitKey(loan.campusId, newUnit.id);
    const items = [
      {
        Update: {
          TableName: this.tables.loans,
          Key: { loanId: loan.id },
          UpdateExpression: 'SET unitId = :nuid, updatedAt = :uat',
          ConditionExpression: '(#s = :approved OR #s = :ready) AND campusId = :campus AND unitId = :ouid',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: {
            ':approved': 'approved',
            ':ready': 'ready',
            ':campus': loan.campusId,
            ':ouid': oldUnitId,
            ':nuid': newUnit.id,
            ':uat': loan.updatedAt,
          },
        },
      },
      {
        ConditionCheck: {
          TableName: this.tables.units,
          Key: { pk: newUnit.equipmentId, sk: newUnit.id },
          ConditionExpression: '#s = :avail AND campusId = :campus',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: { ':avail': 'available', ':campus': loan.campusId },
        },
      },
      ...dates.map((date) => ({
        Delete: {
          TableName: this.tables.reservations,
          Key: { unitKey: oldUk, date },
          ConditionExpression: 'attribute_not_exists(loanId) OR loanId = :lid',
          ExpressionAttributeValues: { ':lid': loan.id },
        },
      })),
      ...dates.map((date) => ({
        Put: {
          TableName: this.tables.reservations,
          Item: {
            unitKey: newUk,
            date,
            campusId: loan.campusId,
            unitId: newUnit.id,
            equipmentId: loan.equipmentId,
            loanId: loan.id,
            createdAt: loan.updatedAt,
          },
          ConditionExpression: 'attribute_not_exists(unitKey)',
        },
      })),
      { Put: { TableName: this.tables.audit, Item: toAuditItem(auditEntry) } },
    ];
    if (checkPossession) {
      items.push({
        ConditionCheck: {
          TableName: this.tables.possession,
          Key: { unitKey: newUk },
          ConditionExpression: 'attribute_not_exists(loanId)',
        },
      });
    }
    assertTxLimit(items);
    try {
      await this.doc.send(new TransactWriteCommand({ TransactItems: items }));
    } catch (err) {
      if (err?.name === 'TransactionCanceledException') {
        throw new DomainError('CONFLICT', `${newUnit.assetTag} is not free for these dates.`);
      }
      throw err;
    }
    return loan;
  }

  async requestExtensionAtomic({ loan, auditEntry, notification }) {
    const items = [
      {
        Update: {
          TableName: this.tables.loans,
          Key: { loanId: loan.id },
          UpdateExpression: 'SET extension = :ext, updatedAt = :uat',
          ConditionExpression: '#s = :onLoan AND campusId = :campus AND (attribute_not_exists(extension) OR extension.#es <> :pending)',
          ExpressionAttributeNames: { '#s': 'status', '#es': 'status' },
          ExpressionAttributeValues: {
            ':ext': loan.extension,
            ':uat': loan.updatedAt,
            ':onLoan': 'on_loan',
            ':campus': loan.campusId,
            ':pending': 'pending',
          },
        },
      },
      { Put: { TableName: this.tables.audit, Item: toAuditItem(auditEntry) } },
      { Put: { TableName: this.tables.notifications, Item: toNotificationItem(notification) } },
    ];
    try {
      await this.doc.send(new TransactWriteCommand({ TransactItems: items }));
    } catch (err) {
      if (err?.name === 'TransactionCanceledException') {
        throw new DomainError('PENDING', 'Extension state changed concurrently.');
      }
      throw err;
    }
    return loan;
  }

  async decideExtensionAtomic({ loan, approve, extraDates, auditEntry, notification }) {
    const uk = unitKey(loan.campusId, loan.unitId);
    const items = [
      {
        Update: {
          TableName: this.tables.loans,
          Key: { loanId: loan.id },
          UpdateExpression: 'SET #en = :endVal, extension = :ext, history = :hist, updatedAt = :uat',
          ConditionExpression: '#s = :onLoan AND campusId = :campus AND extension.#es = :pending',
          ExpressionAttributeNames: { '#s': 'status', '#en': 'end', '#es': 'status' },
          ExpressionAttributeValues: {
            ':endVal': loan.end,
            ':ext': loan.extension,
            ':hist': loan.history,
            ':uat': loan.updatedAt,
            ':onLoan': 'on_loan',
            ':campus': loan.campusId,
            ':pending': 'pending',
          },
        },
      },
      { Put: { TableName: this.tables.audit, Item: toAuditItem(auditEntry) } },
      { Put: { TableName: this.tables.notifications, Item: toNotificationItem(notification) } },
    ];
    if (approve && extraDates.length > 0) {
      extraDates.forEach((date) => {
        items.push({
          Put: {
            TableName: this.tables.reservations,
            Item: {
              unitKey: uk,
              date,
              campusId: loan.campusId,
              unitId: loan.unitId,
              equipmentId: loan.equipmentId,
              loanId: loan.id,
              createdAt: loan.updatedAt,
            },
            ConditionExpression: 'attribute_not_exists(unitKey)',
          },
        });
      });
    }
    assertTxLimit(items);
    try {
      await this.doc.send(new TransactWriteCommand({ TransactItems: items }));
    } catch (err) {
      if (err?.name === 'TransactionCanceledException') {
        throw new DomainError('CONFLICT', 'Unit is booked by someone else during the requested extension dates.');
      }
      throw err;
    }
    return loan;
  }

  /* ---------------------------------------------------------------- Audit & Notifications */

  async listAudit(campusId, limit = 500) {
    const items = await queryAll(this.doc, {
      TableName: this.tables.audit,
      KeyConditionExpression: 'campusId = :c',
      ExpressionAttributeValues: { ':c': campusId },
      ScanIndexForward: false,
      Limit: limit,
    });
    return items.map(cleanAudit);
  }

  async listAuditForLoan(loanId) {
    const items = await queryAll(this.doc, {
      TableName: this.tables.audit,
      IndexName: GSI.AUDIT_BY_LOAN,
      KeyConditionExpression: 'loanId = :lid',
      ExpressionAttributeValues: { ':lid': loanId },
      ScanIndexForward: false,
    });
    return items.map(cleanAudit);
  }

  async appendAudit(entry) {
    await this.doc.send(new PutCommand({ TableName: this.tables.audit, Item: toAuditItem(entry) }));
  }

  async listNotifications(audienceKey) {
    const items = await queryAll(this.doc, {
      TableName: this.tables.notifications,
      KeyConditionExpression: 'audience = :a',
      ExpressionAttributeValues: { ':a': audienceKey },
      ScanIndexForward: false,
    });
    return items.map(cleanNotification);
  }

  async markNotificationsRead(audienceKey, ids) {
    const notes = await queryAll(this.doc, {
      TableName: this.tables.notifications,
      KeyConditionExpression: 'audience = :a',
      ExpressionAttributeValues: { ':a': audienceKey },
    });
    const wanted = new Set(ids);
    const toUpdate = notes.filter((n) => wanted.has(n.id) && !n.read);
    await Promise.all(
      toUpdate.map((n) =>
        this.doc.send(
          new UpdateCommand({
            TableName: this.tables.notifications,
            Key: { audience: n.audience, sortKey: n.sortKey },
            UpdateExpression: 'SET #r = :t',
            ExpressionAttributeNames: { '#r': 'read' },
            ExpressionAttributeValues: { ':t': true },
          }),
        ),
      ),
    );
  }

  async addNotification(note) {
    await this.doc.send(new PutCommand({ TableName: this.tables.notifications, Item: toNotificationItem(note) }));
  }

  /* ---------------------------------------------------------------- Waitlist */

  async listWaitlist(campusId) {
    return (await this.getMeta('WAITLIST', campusId)) ?? [];
  }

  async saveWaitlist(campusId, list) {
    await this.putMeta('WAITLIST', campusId, list);
  }

  /* ---------------------------------------------------------------- Seed helper (guarded by setup/seed scripts) */

  async batchPut(tableName, items) {
    for (let i = 0; i < items.length; i += 25) {
      let chunk = items.slice(i, i + 25).map((Item) => ({ PutRequest: { Item } }));
      for (let attempt = 0; chunk.length > 0 && attempt < 5; attempt += 1) {
        const res = await this.doc.send(new BatchWriteCommand({ RequestItems: { [tableName]: chunk } }));
        chunk = res.UnprocessedItems?.[tableName] ?? [];
      }
      if (chunk.length > 0) {
        throw new Error(`Failed to write ${chunk.length} seed items to ${tableName}.`);
      }
    }
  }

  async seedAll(seedData) {
    const { campusId, campuses, locations, categories, kits, projects, settings, users, equipment, units, loans, reservations, possessions, notifications, audit, favourites, recent, preferences } = seedData;
    const metaItems = [
      { pk: 'REF', sk: 'campuses', data: campuses },
      { pk: 'REF', sk: `locations#${campusId}`, data: locations },
      { pk: 'REF', sk: 'categories', data: categories },
      { pk: 'REF', sk: 'kits', data: kits },
      { pk: 'REF', sk: 'projects', data: projects },
      { pk: 'SETTINGS', sk: campusId, data: settings },
      { pk: 'WAITLIST', sk: campusId, data: [] },
      ...users.map((u) => ({ pk: `USER#${campusId}`, sk: u.id, data: u })),
      ...Object.entries(favourites).map(([uid, fav]) => ({ pk: 'FAV', sk: uid, data: fav })),
      ...Object.entries(recent).map(([uid, rec]) => ({ pk: 'RECENT', sk: uid, data: rec })),
      ...Object.entries(preferences).map(([uid, pref]) => ({ pk: 'PREF', sk: uid, data: pref })),
    ];
    const unitItems = [];
    for (const u of units) {
      unitItems.push({ pk: u.equipmentId, sk: u.id, ...u });
      unitItems.push({ pk: uniqueAssetTagKey(u.campusId), sk: u.assetTag, unitId: u.id, equipmentId: u.equipmentId });
      if (u.serial) {
        unitItems.push({ pk: uniqueSerialKey(u.campusId), sk: u.serial, unitId: u.id, equipmentId: u.equipmentId });
      }
    }
    await Promise.all([
      this.batchPut(this.tables.meta, metaItems),
      this.batchPut(this.tables.equipment, equipment.map(toEquipmentItem)),
      this.batchPut(this.tables.units, unitItems),
      this.batchPut(this.tables.loans, loans.map(toLoanItem)),
      this.batchPut(this.tables.reservations, reservations),
      this.batchPut(this.tables.possession, possessions),
      this.batchPut(this.tables.notifications, notifications.map(toNotificationItem)),
      this.batchPut(this.tables.audit, audit.map(toAuditItem)),
    ]);
  }

  async deleteReservationKeysForUnit(campusId, unitId, dates) {
    const uk = unitKey(campusId, unitId);
    for (const date of dates) {
      await this.doc.send(new DeleteCommand({ TableName: this.tables.reservations, Key: { unitKey: uk, date } }));
    }
  }
}
