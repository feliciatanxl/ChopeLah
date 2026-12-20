/**
 * Core HTTP router shared by AWS Lambda (src/lambda.js) and the local loopback
 * runner (src/local.js). Enforces CORS allowlist, authentication, campus
 * isolation, input validation, and consistent { code, message } errors.
 */
import { DomainError } from './domain/constants.js';
import { EquipmentService } from './services/equipmentService.js';
import { LoanService } from './services/loanService.js';
import { MeService } from './services/meService.js';
import { SettingsService } from './services/settingsService.js';
import { UploadService } from './services/uploadService.js';

function corsHeaders(origin, allowlist) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
  if (origin && allowlist.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Headers'] = 'Content-Type,Authorization';
    headers['Access-Control-Allow-Methods'] = 'GET,POST,PATCH,DELETE,OPTIONS';
  }
  return headers;
}

function matchPath(pattern, path) {
  const pParts = pattern.split('/').filter(Boolean);
  const aParts = path.split('/').filter(Boolean);
  if (pParts.length !== aParts.length) return null;
  const params = {};
  for (let i = 0; i < pParts.length; i += 1) {
    if (pParts[i].startsWith(':')) {
      params[pParts[i].slice(1)] = decodeURIComponent(aParts[i]);
    } else if (pParts[i] !== aParts[i]) {
      return null;
    }
  }
  return params;
}

export function createApp({ repo, storage, config, resolveActor }) {
  const equipmentSvc = new EquipmentService(repo, storage, config);
  const loanSvc = new LoanService(repo);
  const meSvc = new MeService(repo);
  const settingsSvc = new SettingsService(repo);
  const uploadSvc = new UploadService(storage, config);

  const routes = [
    ['GET', '/health', async () => ({ status: 'ok', service: 'chopelah-api', storage: config.storageMode, region: config.region })],
    ['GET', '/reference', async (ctx) => repo.getReferenceData(ctx.actor?.campusId || ctx.query.campusId || config.defaultCampusId)],
    ['GET', '/equipment', async (ctx) => equipmentSvc.getCatalogue(ctx.actor?.campusId || ctx.query.campusId || config.defaultCampusId, ctx.query)],
    ['GET', '/equipment/:id', async (ctx) => equipmentSvc.getPublicEquipmentDetail(ctx.actor?.campusId || ctx.query.campusId || config.defaultCampusId, ctx.params.id, ctx.query)],
    ['GET', '/equipment/:id/availability', async (ctx) => equipmentSvc.getDailyAvailability(ctx.actor?.campusId || ctx.query.campusId || config.defaultCampusId, ctx.params.id, ctx.query)],

    // Protected personal routes
    ['GET', '/me', async (ctx) => meSvc.getMe(await ctx.requireAuth())],
    ['POST', '/me/favourites/:id/toggle', async (ctx) => meSvc.toggleFavourite(await ctx.requireAuth(), ctx.params.id)],
    ['POST', '/me/recent', async (ctx) => meSvc.recordView(await ctx.requireAuth(), ctx.body?.equipmentId)],
    ['POST', '/me/notifications/read', async (ctx) => meSvc.markNotificationsRead(await ctx.requireAuth(), ctx.body?.ids)],
    ['PATCH', '/me/preferences', async (ctx) => meSvc.updatePreferences(await ctx.requireAuth(), ctx.body)],

    // Student & shared loan routes
    ['GET', '/loans/mine', async (ctx) => loanSvc.getMyLoans(await ctx.requireAuth())],
    ['GET', '/loans/:id', async (ctx) => loanSvc.getLoanDetail(await ctx.requireAuth(), ctx.params.id)],
    ['POST', '/loans', async (ctx) => loanSvc.createRequest(await ctx.requireAuth(), ctx.body)],
    ['POST', '/loans/kit', async (ctx) => loanSvc.createKitRequest(await ctx.requireAuth(), ctx.body)],
    ['POST', '/loans/:id/cancel', async (ctx) => loanSvc.cancelLoan(await ctx.requireAuth(), ctx.params.id, ctx.body?.reason)],
    ['POST', '/loans/:id/extension', async (ctx) => loanSvc.requestExtension(await ctx.requireAuth(), ctx.params.id, ctx.body)],

    // Staff loan operations
    ['GET', '/staff/dashboard', async (ctx) => settingsSvc.getStaffDashboard(await ctx.requireAuth())],
    ['GET', '/staff/loans', async (ctx) => loanSvc.listStaffLoans(await ctx.requireAuth(), ctx.query)],
    ['GET', '/staff/inventory', async (ctx) => equipmentSvc.getStaffInventory(await ctx.requireAuth())],
    ['GET', '/staff/equipment/:id', async (ctx) => equipmentSvc.getStaffEquipmentDetail(await ctx.requireAuth(), ctx.params.id)],
    ['GET', '/staff/audit', async (ctx) => settingsSvc.getStaffAudit(await ctx.requireAuth())],
    ['GET', '/staff/users', async (ctx) => settingsSvc.getStaffUsers(await ctx.requireAuth())],

    ['POST', '/loans/:id/approve', async (ctx) => loanSvc.approveLoan(await ctx.requireAuth(), ctx.params.id, ctx.body)],
    ['POST', '/loans/:id/reject', async (ctx) => loanSvc.rejectLoan(await ctx.requireAuth(), ctx.params.id, ctx.body?.reason)],
    ['POST', '/loans/:id/ready', async (ctx) => loanSvc.markReady(await ctx.requireAuth(), ctx.params.id)],
    ['POST', '/loans/:id/collect', async (ctx) => loanSvc.collectLoan(await ctx.requireAuth(), ctx.params.id, ctx.body)],
    ['POST', '/loans/:id/return', async (ctx) => loanSvc.returnLoan(await ctx.requireAuth(), ctx.params.id, ctx.body)],
    ['POST', '/loans/:id/extension/decision', async (ctx) => loanSvc.decideExtension(await ctx.requireAuth(), ctx.params.id, ctx.body)],
    ['POST', '/loans/:id/reallocate', async (ctx) => loanSvc.reallocateUnit(await ctx.requireAuth(), ctx.params.id, ctx.body?.unitId)],
    ['POST', '/loans/:id/remind', async (ctx) => loanSvc.sendReminder(await ctx.requireAuth(), ctx.params.id)],

    // Staff inventory & uploads
    ['POST', '/equipment', async (ctx) => equipmentSvc.createEquipment(await ctx.requireAuth(), ctx.body)],
    ['PATCH', '/equipment/:id', async (ctx) => equipmentSvc.updateEquipment(await ctx.requireAuth(), ctx.params.id, ctx.body)],
    ['POST', '/equipment/:id/archive', async (ctx) => equipmentSvc.archiveEquipment(await ctx.requireAuth(), ctx.params.id)],
    ['POST', '/equipment/:id/restore', async (ctx) => equipmentSvc.restoreEquipment(await ctx.requireAuth(), ctx.params.id)],
    ['POST', '/equipment/:id/units', async (ctx) => equipmentSvc.addUnit(await ctx.requireAuth(), ctx.params.id, ctx.body)],
    ['PATCH', '/units/:id', async (ctx) => equipmentSvc.updateUnit(await ctx.requireAuth(), ctx.params.id, ctx.body)],
    ['POST', '/units/:id/maintenance', async (ctx) => equipmentSvc.setMaintenance(await ctx.requireAuth(), ctx.params.id, ctx.body)],
    ['POST', '/units/:id/archive', async (ctx) => equipmentSvc.archiveUnit(await ctx.requireAuth(), ctx.params.id)],
    ['POST', '/uploads/equipment-photo', async (ctx) => uploadSvc.createEquipmentPhotoUpload(await ctx.requireAuth(), ctx.body)],

    // Staff settings
    ['PATCH', '/settings', async (ctx) => settingsSvc.updateSettings(await ctx.requireAuth(), ctx.body)],
  ];

  async function handle(req) {
    const method = (req.method || 'GET').toUpperCase();
    const origin = req.headers?.origin || req.headers?.Origin || '';
    const headers = corsHeaders(origin, config.corsOrigins);

    if (method === 'OPTIONS') {
      return { statusCode: 204, headers, body: '' };
    }

    const path = req.path || '/';
    let matched = null;
    let params = {};
    for (const [m, pattern, fn] of routes) {
      if (m !== method) continue;
      const p = matchPath(pattern, path);
      if (p) {
        matched = fn;
        params = p;
        break;
      }
    }

    if (!matched) {
      return {
        statusCode: 404,
        headers,
        body: JSON.stringify({ code: 'NOT_FOUND', message: `Route ${method} ${path} was not found.` }),
      };
    }

    let cachedActor;
    let actorResolved = false;
    const requireAuth = async () => {
      if (!actorResolved) {
        cachedActor = await resolveActor(req);
        actorResolved = true;
      }
      if (!cachedActor) throw new DomainError('UNAUTHENTICATED', 'Authentication is required.', 401);
      return cachedActor;
    };

    let optionalActor = null;
    if (req.headers?.authorization || req.headers?.Authorization || req.rawEvent?.requestContext?.authorizer?.claims) {
      try {
        optionalActor = await requireAuth();
      } catch {
        // Public routes ignore invalid/absent tokens unless they invoke requireAuth.
      }
    }

    try {
      const result = await matched({
        method,
        path,
        params,
        query: req.query ?? {},
        body: req.body,
        actor: optionalActor,
        requireAuth,
      });
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify(result ?? { ok: true }),
      };
    } catch (err) {
      if (err instanceof DomainError) {
        return {
          statusCode: err.statusCode || 400,
          headers,
          body: JSON.stringify({
            code: err.code,
            message: err.message,
            ...(err.details ? { details: err.details } : {}),
          }),
        };
      }
      // Log safe summary only (never tokens, headers, or private bodies)
      console.error('[ChopeLah API error]', method, path, err?.name || 'Error', err?.message || '');
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ code: 'INTERNAL_ERROR', message: 'Something went wrong on the server.' }),
      };
    }
  }

  return { handle };
}
