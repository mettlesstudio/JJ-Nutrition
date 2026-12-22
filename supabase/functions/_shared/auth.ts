import { constantTimeEqual } from './crypto.ts';
import { getAdminDb } from './db.ts';

export interface VerifiedAdmin {
  id: string;
  email: string | null;
}

export async function requireAdminUser(req: Request): Promise<VerifiedAdmin> {
  const authHeader = req.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw { status: 401, code: 'UNAUTHORIZED', message: 'Admin authentication token is required.' };
  }
  const jwt = authHeader.slice(7).trim();
  if (!jwt) {
    throw { status: 401, code: 'UNAUTHORIZED', message: 'Admin authentication token is required.' };
  }

  const db = getAdminDb();
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data?.user?.id) {
    throw { status: 401, code: 'INVALID_TOKEN', message: 'Invalid or expired authentication token.' };
  }

  const allowlist = (Deno.env.get('ADMIN_USER_IDS') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowlist.length === 0 || !allowlist.includes(data.user.id)) {
    throw {
      status: 403,
      code: 'FORBIDDEN',
      message: 'Account is not authorised for practitioner admin access.',
    };
  }

  return { id: data.user.id, email: data.user.email ?? null };
}

export function requireWorkerAuth(req: Request): void {
  const expected = (Deno.env.get('WORKER_SECRET') || '').trim();
  const provided = (req.headers.get('x-worker-secret') || '').trim();
  if (!expected || !provided || !constantTimeEqual(provided, expected)) {
    throw { status: 401, code: 'UNAUTHORIZED', message: 'Invalid worker credentials.' };
  }
}
