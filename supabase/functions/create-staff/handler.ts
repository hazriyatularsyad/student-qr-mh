export type Caller = { role: string | null; jenjang: string | null };

export type Deps = {
  getCaller: (authHeader: string) => Promise<Caller>;
  createAuthUser: (email: string, password: string) => Promise<{ id: string }>;
  insertStaff: (row: { id: string; full_name: string; role: string; jenjang: string | null }) => Promise<void>;
  deleteAuthUser: (id: string) => Promise<void>;
};

const LEVELS = ['TK', 'SD', 'SMP', 'SMA'];

// The browser preview calls this function cross-origin, so every response needs CORS headers.
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
};

const json = (status: number, payload: unknown) =>
  new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json', ...cors } });

export const createHandler = (deps: Deps) => async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const auth = req.headers.get('authorization');
  if (!auth) return json(401, { error: 'Belum login.' });
  const caller = await deps.getCaller(auth);
  if (caller.role !== 'superadmin' && caller.role !== 'admin') return json(403, { error: 'Hanya admin.' });

  const b = await req.json().catch(() => null);
  const ok = b && typeof b.email === 'string' && b.email.includes('@')
    && typeof b.password === 'string' && b.password.length >= 8
    && typeof b.full_name === 'string' && b.full_name.trim() !== ''
    && ['petugas', 'admin', 'superadmin'].includes(b.role)
    && (b.jenjang == null || LEVELS.includes(b.jenjang));
  if (!ok) return json(400, { error: 'Data tidak valid.' });

  // A level admin only adds petugas, always to their own level.
  let jenjang: string | null = b.jenjang ?? null;
  if (caller.role === 'admin') {
    if (b.role !== 'petugas') return json(403, { error: 'Admin jenjang hanya bisa membuat akun petugas.' });
    jenjang = caller.jenjang;
  }
  if (b.role === 'admin' && !jenjang) return json(400, { error: 'Admin jenjang wajib punya jenjang.' });
  if (b.role === 'superadmin') jenjang = null;

  const user = await deps.createAuthUser(b.email, b.password);
  try {
    await deps.insertStaff({ id: user.id, full_name: b.full_name.trim(), role: b.role, jenjang });
  } catch {
    await deps.deleteAuthUser(user.id);
    return json(500, { error: 'Gagal membuat akun.' });
  }
  return json(201, { id: user.id });
};
