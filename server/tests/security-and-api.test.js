import test from 'node:test';
import assert from 'node:assert/strict';
import { setNow } from '../src/domain/dates.js';
import { DomainError } from '../src/domain/constants.js';
import { actorFromCognitoEvent } from '../src/auth/cognito.js';
import { assertLocalEndpoint } from '../scripts/setup-db.mjs';
import { createLocalServer } from '../src/local.js';
import { handler as lambdaHandler } from '../src/lambda.js';

const NOW = '2026-06-10T02:00:00.000Z';

async function startTestServer() {
  setNow(NOW);
  const instance = await createLocalServer({ port: 0, host: '127.0.0.1', storageMode: 'memory', enableLocalTestAuth: true });
  const { url } = await instance.listen();
  return { instance, url };
}

async function loginAs(url, userId) {
  const res = await fetch(`${url}/__local-auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  return data.token;
}

test('auth, RBAC, ownership, campus isolation, public catalogue projection, and duplicate asset tags', async () => {
  const { instance, url } = await startTestServer();
  try {
    // 1. Public catalogue excludes serials/borrowers
    const catRes = await fetch(`${url}/equipment?cat=cameras&q=sony`);
    assert.equal(catRes.status, 200);
    const catData = await catRes.json();
    assert.ok(catData.items.length >= 1);
    assert.equal(catData.items[0].serial, undefined);
    assert.equal(catData.items[0].units, undefined);

    // 2. Weekday availability suggestion endpoint under fixed SGT clock
    const availRes = await fetch(`${url}/equipment/fujifilm-xs20/availability?from=2026-06-12&days=14&length=3`);
    assert.equal(availRes.status, 200);
    const availData = await availRes.json();
    assert.ok(availData.nextAvailable.start >= '2026-06-15');

    // 3. Missing identity -> 401
    const unauth = await fetch(`${url}/loans/mine`);
    assert.equal(unauth.status, 401);

    const feliciaToken = await loginAs(url, 'stu-felicia');
    const marcusToken = await loginAs(url, 'stu-marcus');
    const staffToken = await loginAs(url, 'staff-ravi');

    // 4. Student cannot call staff actions -> 403
    const staffAttempt = await fetch(`${url}/staff/loans`, {
      headers: { Authorization: `Bearer ${feliciaToken}` },
    });
    assert.equal(staffAttempt.status, 403);

    const approveAttempt = await fetch(`${url}/loans/CL-ANY/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${feliciaToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(approveAttempt.status, 403);

    // 5. Student cannot read another student's loan -> 403
    const feliciaLoans = await (await fetch(`${url}/loans/mine`, { headers: { Authorization: `Bearer ${feliciaToken}` } })).json();
    const feliciaLoanId = feliciaLoans.items[0].id;
    const crossRead = await fetch(`${url}/loans/${feliciaLoanId}`, {
      headers: { Authorization: `Bearer ${marcusToken}` },
    });
    assert.equal(crossRead.status, 403);

    // 6. Duplicate asset tag rejected (409 DUPLICATE)
    const dupRes = await fetch(`${url}/equipment/sony-a6400/units`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ assetTag: 'CAM-001', serial: 'NEW-UNIQUE-999' }),
    });
    assert.equal(dupRes.status, 409);
    const dupErr = await dupRes.json();
    assert.equal(dupErr.code, 'DUPLICATE');

    // 7. Invalid uploads rejected (MIME, size, un-uploaded key)
    const badMime = await fetch(`${url}/uploads/equipment-photo`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentType: 'application/pdf', size: 1200, equipmentId: 'sony-a6400' }),
    });
    assert.equal(badMime.status, 400);

    const tooBig = await fetch(`${url}/uploads/equipment-photo`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentType: 'image/png', size: 5 * 1024 * 1024, equipmentId: 'sony-a6400' }),
    });
    assert.equal(tooBig.status, 413);

    // Student cannot request presign -> 403
    const stuUpload = await fetch(`${url}/uploads/equipment-photo`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${feliciaToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentType: 'image/png', size: 1024, equipmentId: 'sony-a6400' }),
    });
    assert.equal(stuUpload.status, 403);

    // Valid staff upload flow: presign -> local PUT -> verify & attach -> fetch
    const presignRes = await fetch(`${url}/uploads/equipment-photo`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentType: 'image/png', size: 68, equipmentId: 'draft' }),
    });
    assert.equal(presignRes.status, 200);
    const presign = await presignRes.json();
    assert.ok(presign.key.startsWith('equipment/north/draft/'));

    // Attaching before PUT fails
    const unuploadedRes = await fetch(`${url}/equipment`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Studio Mic',
        brand: 'Shure',
        category: 'audio',
        location: 'media-counter',
        maxLoanDays: 5,
        tagPrefix: 'MIC',
        summary: 'Broadcast studio microphone for tests',
        photoKeys: [presign.key],
      }),
    });
    assert.equal(unuploadedRes.status, 400);

    // Now PUT valid bytes to local upload URL, then attach
    const pngBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
    const putRes = await fetch(presign.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/png' },
      body: pngBytes,
    });
    assert.equal(putRes.status, 200);

    const createRes = await fetch(`${url}/equipment`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Studio Mic',
        brand: 'Shure',
        category: 'audio',
        location: 'media-counter',
        maxLoanDays: 5,
        tagPrefix: 'MIC',
        summary: 'Broadcast studio microphone for tests',
        photoKeys: [presign.key],
      }),
    });
    assert.equal(createRes.status, 200);
    const created = await createRes.json();
    assert.deepEqual(created.equipment.photoKeys, [presign.key]);
    assert.ok(created.equipment.photos[0].includes('/uploads/object/'));

    // 8. Unauthorised return attempt by student -> 403
    const stuReturn = await fetch(`${url}/loans/${feliciaLoanId}/return`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${feliciaToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ condition: 'good' }),
    });
    assert.equal(stuReturn.status, 403);

    // 9. Cross-campus isolation: a staff user scoped to "city" cannot read or mutate "north" loans or inventory
    const cityStaff = { id: 'staff-city', role: 'staff', campusId: 'city', name: 'City Staff', email: 'city@staff.demo.edu.sg' };
    const { LoanService } = await import('../src/services/loanService.js');
    const loanSvc = new LoanService(instance.repo);
    await assert.rejects(
      () => loanSvc.getLoanDetail(cityStaff, feliciaLoanId),
      (e) => e instanceof DomainError && e.statusCode === 404,
    );
    await assert.rejects(
      () => loanSvc.approveLoan(cityStaff, feliciaLoanId, {}),
      (e) => e instanceof DomainError && e.statusCode === 404,
    );
    const cityList = await loanSvc.listStaffLoans(cityStaff, {});
    assert.equal(cityList.items.length, 0);
  } finally {
    await instance.close();
  }
});

test('Cognito authorizer claim extraction & campus isolation reject missing claims and trust only verified claims', () => {
  const cfg = { trustedCampusMap: { 'user-sub-1': 'city', 'ravi@staff.demo.edu.sg': 'north' } };

  // Missing claims -> 401
  assert.throws(() => actorFromCognitoEvent({}, cfg), (e) => e instanceof DomainError && e.statusCode === 401);

  // Missing group -> 403
  assert.throws(
    () => actorFromCognitoEvent({ requestContext: { authorizer: { claims: { sub: 'user-sub-1' } } } }, cfg),
    (e) => e instanceof DomainError && e.statusCode === 403,
  );

  // Missing campus claim & not in trusted map -> 403
  assert.throws(
    () =>
      actorFromCognitoEvent(
        { requestContext: { authorizer: { claims: { sub: 'unknown-sub', 'cognito:groups': 'student' } } } },
        cfg,
      ),
    (e) => e instanceof DomainError && e.statusCode === 403,
  );

  // Valid custom:campusId claim takes precedence
  const actor = actorFromCognitoEvent(
    {
      requestContext: {
        authorizer: {
          claims: {
            sub: 'cognito-stu-1',
            email: 'stu@student.demo.edu.sg',
            'cognito:groups': 'student',
            'custom:campusId': 'north',
          },
        },
      },
    },
    cfg,
  );
  assert.deepEqual({ id: actor.id, role: actor.role, campusId: actor.campusId }, { id: 'cognito-stu-1', role: 'student', campusId: 'north' });

  // Trusted map fallback when custom:campusId is absent
  const mapped = actorFromCognitoEvent(
    {
      requestContext: {
        authorizer: {
          claims: { sub: 'user-sub-1', 'cognito:groups': ['staff'], name: 'City Staff' },
        },
      },
    },
    cfg,
  );
  assert.equal(mapped.campusId, 'city');
  assert.equal(mapped.role, 'staff');

  // Custom OAuth2 scope enforcement on access tokens
  const scopedCfg = { ...cfg, requiredScope: 'chopelah/api' };
  assert.throws(
    () =>
      actorFromCognitoEvent(
        {
          requestContext: {
            authorizer: {
              claims: {
                sub: 'user-sub-1',
                token_use: 'access',
                scope: 'aws.cognito.signin.user.admin',
                'cognito:groups': ['student'],
              },
            },
          },
        },
        scopedCfg,
      ),
    (e) => e instanceof DomainError && e.statusCode === 403,
  );

  const pkceAccessActor = actorFromCognitoEvent(
    {
      requestContext: {
        authorizer: {
          claims: {
            sub: 'user-sub-1',
            username: 'felicia.tan',
            token_use: 'access',
            scope: 'openid profile email chopelah/api',
            'cognito:groups': ['student'],
          },
        },
      },
    },
    scopedCfg,
  );
  assert.equal(pkceAccessActor.campusId, 'city');
  assert.deepEqual(pkceAccessActor.scopes, ['openid', 'profile', 'email', 'chopelah/api']);
});

test('Lambda handler rejects unauthenticated calls even if client supplies fake headers', async () => {
  const prevMode = process.env.STORAGE_MODE;
  process.env.STORAGE_MODE = 'dynamodb';
  try {
    const res = await lambdaHandler({
      httpMethod: 'POST',
      path: '/loans/CL-123456/approve',
      headers: { 'x-test-role': 'staff', 'x-user-id': 'staff-ravi', 'x-campus-id': 'north' },
      body: JSON.stringify({}),
    });
    assert.equal(res.statusCode, 401);
  } finally {
    if (prevMode === undefined) delete process.env.STORAGE_MODE;
    else process.env.STORAGE_MODE = prevMode;
  }
});

test('local DB setup/seed scripts refuse remote DynamoDB endpoints', () => {
  assert.throws(() => assertLocalEndpoint(''), /required/i);
  assert.throws(() => assertLocalEndpoint('https://dynamodb.us-east-1.amazonaws.com'), /non-local/i);
  assert.doesNotThrow(() => assertLocalEndpoint('http://127.0.0.1:8000'));
  assert.doesNotThrow(() => assertLocalEndpoint('http://localhost:8000'));
});
