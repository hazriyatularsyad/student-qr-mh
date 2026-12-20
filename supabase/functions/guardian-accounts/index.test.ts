import assert from 'node:assert/strict';
import { createHandler, randomPin, waliEmail, type Deps, type Target } from './handler.ts';

const req = (body: unknown, auth = 'Bearer t') =>
  new Request('http://x/guardian-accounts', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(auth ? { authorization: auth } : {}) },
    body: JSON.stringify(body),
  });

const t = (nis: string, user_id: string | null = null): Target =>
  ({ guardian_id: `g-${nis}`, nis, student_name: `Murid ${nis}`, class_name: '1-A', user_id });

const deps = (role: string | null, targets: Target[], calls: string[] = []): Deps => ({
  getCallerRole: async () => role,
  listTargets: async (_auth, nis) => (nis ? targets.filter((x) => nis.includes(x.nis)) : targets),
  createAuthUser: async (email, pw) => { calls.push(`create ${email} ${pw}`); return { id: `u-${email}` }; },
  linkGuardian: async (gid, uid) => { calls.push(`link ${gid} ${uid}`); },
  deleteAuthUser: async (id) => { calls.push(`delete ${id}`); },
  setPassword: async (uid, pw) => { calls.push(`password ${uid} ${pw}`); },
  randomPin: () => '123456',
});

Deno.test('401 without a JWT, 403 for a petugas', async () => {
  assert.equal((await createHandler(deps('admin', []))(req({ action: 'create' }, ''))).status, 401);
  assert.equal((await createHandler(deps('petugas', []))(req({ action: 'create' }))).status, 403);
});

Deno.test('400 for an unknown action or a bad NIS list', async () => {
  assert.equal((await createHandler(deps('admin', []))(req({ action: 'drop' }))).status, 400);
  assert.equal((await createHandler(deps('admin', []))(req({ action: 'create', nis: [1] }))).status, 400);
});

Deno.test('create makes accounts only for guardians without one and returns their PINs once', async () => {
  const calls: string[] = [];
  const res = await createHandler(deps('admin', [t('001'), t('002', 'u-old')], calls))(req({ action: 'create' }));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), {
    created: [{ nis: '001', student_name: 'Murid 001', class_name: '1-A', pin: '123456' }],
    failed: [],
  });
  assert.deepEqual(calls, ['create 001@wali.invalid 123456', 'link g-001 u-001@wali.invalid']);
});

Deno.test('a failed link removes the new auth user and reports the NIS', async () => {
  const calls: string[] = [];
  const d = deps('admin', [t('001')], calls);
  d.linkGuardian = async () => { throw new Error('boom'); };
  const res = await createHandler(d)(req({ action: 'create', nis: ['001'] }));
  assert.deepEqual(await res.json(), { created: [], failed: ['001'] });
  assert.ok(calls.includes('delete u-001@wali.invalid'));
});

Deno.test('reset_pin sets a new PIN for an existing account, 404 without one', async () => {
  const calls: string[] = [];
  const ok = await createHandler(deps('admin', [t('001', 'u1')], calls))(req({ action: 'reset_pin', nis: '001' }));
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).pin, '123456');
  assert.deepEqual(calls, ['password u1 123456']);
  const missing = await createHandler(deps('admin', [t('002')]))(req({ action: 'reset_pin', nis: '002' }));
  assert.equal(missing.status, 404);
});

Deno.test('PINs are 6 digits and NIS maps to a lowercase synthetic email', () => {
  for (let i = 0; i < 200; i++) assert.match(randomPin(), /^\d{6}$/);
  assert.equal(waliEmail(' T900 '), 't900@wali.invalid');
});

Deno.test('preflight OPTIONS answers 204 and needs no auth', async () => {
  const res = await createHandler(deps(null, []))(new Request('http://x/guardian-accounts', { method: 'OPTIONS' }));
  assert.equal(res.status, 204);
});

Deno.test('a superadmin may create accounts too', async () => {
  const res = await createHandler(deps('superadmin', [t('001')]))(req({ action: 'create' }));
  assert.equal(res.status, 200);
});

Deno.test('targets are read with the caller JWT, so a level admin only reaches their level', async () => {
  let seen = '';
  const d = deps('admin', [t('001')]);
  d.listTargets = async (auth) => { seen = auth; return []; };
  await createHandler(d)(req({ action: 'create' }, 'Bearer level-admin'));
  assert.equal(seen, 'Bearer level-admin');
});
