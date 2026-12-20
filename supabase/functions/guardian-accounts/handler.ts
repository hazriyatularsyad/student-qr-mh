export type Target = { guardian_id: string; nis: string; student_name: string; class_name: string; user_id: string | null };

export type Deps = {
  getCallerRole: (authHeader: string) => Promise<string | null>;
  // Active guardians of active students the caller may manage (read under the caller's RLS); all, or only the given NIS.
  listTargets: (authHeader: string, nis?: string[]) => Promise<Target[]>;
  createAuthUser: (email: string, password: string) => Promise<{ id: string }>;
  linkGuardian: (guardianId: string, userId: string) => Promise<void>;
  deleteAuthUser: (id: string) => Promise<void>;
  setPassword: (userId: string, password: string) => Promise<void>;
  randomPin?: () => string;
};

// Same mapping as toLoginEmail in src/lib/wali.ts: guardians type only their NIS.
export const waliEmail = (nis: string) => `${nis.trim().toLowerCase()}@wali.invalid`;

export const randomPin = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
};

const json = (status: number, payload: unknown) =>
  new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json', ...cors } });

const isNisList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string' && x.trim() !== '');

export const createHandler = (deps: Deps) => async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const auth = req.headers.get('authorization');
  if (!auth) return json(401, { error: 'Belum login.' });
  const role = await deps.getCallerRole(auth);
  if (role !== 'admin' && role !== 'superadmin') return json(403, { error: 'Hanya admin.' });

  const pin = deps.randomPin ?? randomPin;
  const b = await req.json().catch(() => null);

  if (b?.action === 'create' && (b.nis === undefined || isNisList(b.nis))) {
    const targets = (await deps.listTargets(auth, b.nis)).filter((t) => !t.user_id);
    const created: { nis: string; student_name: string; class_name: string; pin: string }[] = [];
    const failed: string[] = [];
    for (const t of targets) {
      const p = pin();
      let userId: string | null = null;
      try {
        userId = (await deps.createAuthUser(waliEmail(t.nis), p)).id;
        await deps.linkGuardian(t.guardian_id, userId);
        created.push({ nis: t.nis, student_name: t.student_name, class_name: t.class_name, pin: p });
      } catch {
        if (userId) await deps.deleteAuthUser(userId).catch(() => {});
        failed.push(t.nis);
      }
    }
    return json(200, { created, failed });
  }

  if (b?.action === 'reset_pin' && typeof b.nis === 'string' && b.nis.trim() !== '') {
    const [t] = await deps.listTargets(auth, [b.nis]);
    if (!t?.user_id) return json(404, { error: 'Wali ini belum punya akun.' });
    const p = pin();
    await deps.setPassword(t.user_id, p);
    return json(200, { nis: t.nis, student_name: t.student_name, class_name: t.class_name, pin: p });
  }

  return json(400, { error: 'Data tidak valid.' });
};
