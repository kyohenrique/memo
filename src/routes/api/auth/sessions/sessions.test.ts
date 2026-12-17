// Testa "trocar a senha", a lista de aparelhos e "sair dos outros aparelhos" chamando os
// handlers diretamente, com o
// cookie de sessão num Map (o `locals` é montado com validateSessionToken, como o
// hooks.server.ts faria). Usa o banco do .env (branch de desenvolvimento) e apaga tudo no final.
import type { Cookies, RequestEvent } from '@sveltejs/kit';
import { eq, inArray, like, or } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import type { AuthUser } from '#lib/auth.js';
import { hashPassword, verifyPassword } from '#lib/server/auth/password.js';
import {
	SESSION_COOKIE_NAME,
	createSession,
	generateSessionToken,
	hashSessionToken,
	validateSessionToken
} from '#lib/server/auth/session.js';
import { getPasswordHash } from '#lib/server/auth/users.js';
import { db } from '#lib/server/db/index.js';
import { rateLimits, sessions, users } from '#lib/server/db/schema.js';
import { RATE_LIMITS } from '#lib/server/rate-limit.js';
import * as account from '../../account/+server.js';
import * as password from '../../account/password/+server.js';
import * as list from './+server.js';
import * as one from './[id]/+server.js';
import * as others from './others/+server.js';

const runId = crypto.randomUUID();
const PASSWORD = 'correct horse battery';
const NEW_PASSWORD = 'new staple battery';
const createdUserIds: string[] = [];

/** Conta nova, com a senha de teste e uma sessão aberta */
async function newAccount(): Promise<{ user: AuthUser; token: string }> {
	const [user] = await db
		.insert(users)
		.values({
			email: `vitest-${runId}-${createdUserIds.length}@example.test`,
			passwordHash: await hashPassword(PASSWORD)
		})
		.returning({ id: users.id, email: users.email });
	if (!user) throw new Error('user not created');
	createdUserIds.push(user.id);
	return { user, token: await openSession(user.id) };
}

async function openSession(userId: string, userAgent: string | null = null): Promise<string> {
	const token = generateSessionToken();
	await createSession(token, userId, userAgent);
	return token;
}

/** Chama `handler` como um navegador com o cookie `token` (ou sem sessão) */
async function call(
	handler: (event: never) => Response | Promise<Response>,
	method: string,
	token: string | null,
	body?: unknown,
	params: Record<string, string> = {}
) {
	const jar = new Map<string, string>();
	if (token) jar.set(SESSION_COOKIE_NAME, token);
	const cookies = {
		get: (name: string) => jar.get(name),
		set: (name: string, value: string) => jar.set(name, value),
		delete: (name: string) => jar.delete(name)
	} as unknown as Cookies;

	const validation = token ? await validateSessionToken(token) : null;
	const event = {
		request: new Request('http://localhost/api', {
			method,
			headers: body === undefined ? undefined : { 'content-type': 'application/json' },
			body: body === undefined ? undefined : JSON.stringify(body)
		}),
		cookies,
		params,
		locals: { user: validation?.user ?? null, session: validation?.session ?? null }
	} as unknown as RequestEvent;

	const response = await handler(event as never);
	return { response, jar };
}

const changePassword = (token: string | null, body?: unknown) =>
	call(password.PUT, 'PUT', token, body);
const signOutOthers = (token: string | null) => call(others.DELETE, 'DELETE', token);
const listDevices = (token: string | null) => call(list.GET, 'GET', token);
const endDevice = (token: string | null, id: string) =>
	call(one.DELETE, 'DELETE', token, undefined, { id });

const WINDOWS_CHROME =
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const IPHONE_SAFARI =
	'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

async function setSession(token: string, values: { lastUsedAt?: Date; expiresAt?: Date }) {
	await db
		.update(sessions)
		.set(values)
		.where(eq(sessions.id, await hashSessionToken(token)));
}

async function passwordIs(userId: string, candidate: string): Promise<boolean> {
	const hash = await getPasswordHash(userId);
	return hash !== null && (await verifyPassword(hash, candidate));
}

async function isValid(token: string): Promise<boolean> {
	return (await validateSessionToken(token)) !== null;
}

async function countSessions(userId: string): Promise<number> {
	const rows = await db
		.select({ id: sessions.id })
		.from(sessions)
		.where(eq(sessions.userId, userId));
	return rows.length;
}

afterAll(async () => {
	if (createdUserIds.length) {
		await db
			.delete(rateLimits)
			.where(or(...createdUserIds.map((id) => like(rateLimits.key, `%:${id}`))));
		// Apagar os usuários apaga as sessões deles (ON DELETE CASCADE)
		await db.delete(users).where(inArray(users.id, createdUserIds));
	}
});

describe('PUT /api/account/password', () => {
	it('needs a session', async () => {
		const { response } = await changePassword(null, {
			currentPassword: PASSWORD,
			newPassword: NEW_PASSWORD
		});
		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({ error: 'UNAUTHORIZED' });
	});

	it('refuses a body that is not JSON', async () => {
		const { token } = await newAccount();
		const { response } = await changePassword(token);
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: 'INVALID_REQUEST' });
	});

	it('refuses a new password that is too short or too long', async () => {
		const { user, token } = await newAccount();

		const short = await changePassword(token, { currentPassword: PASSWORD, newPassword: 'short' });
		expect(short.response.status).toBe(400);
		expect(await short.response.json()).toEqual({
			error: 'INVALID_INPUT',
			fields: { newPassword: 'PASSWORD_TOO_SHORT' }
		});

		const long = await changePassword(token, {
			currentPassword: PASSWORD,
			newPassword: 'x'.repeat(257)
		});
		expect(await long.response.json()).toEqual({
			error: 'INVALID_INPUT',
			fields: { newPassword: 'PASSWORD_TOO_LONG' }
		});

		expect(await passwordIs(user.id, PASSWORD)).toBe(true);
	});

	it('refuses a wrong current password and changes nothing', async () => {
		const { user, token } = await newAccount();
		const otherDevice = await openSession(user.id);

		const { response, jar } = await changePassword(token, {
			currentPassword: 'wrong password',
			newPassword: NEW_PASSWORD
		});

		expect(response.status).toBe(403);
		expect(await response.json()).toEqual({ error: 'WRONG_PASSWORD' });
		expect(await passwordIs(user.id, PASSWORD)).toBe(true);
		expect(await isValid(token)).toBe(true);
		expect(await isValid(otherDevice)).toBe(true);
		expect(jar.get(SESSION_COOKIE_NAME)).toBe(token);
	});

	it('changes the password, ends every session and gives this browser a new one', async () => {
		const { user, token } = await newAccount();
		const otherDevice = await openSession(user.id);
		// Outra pessoa, que não pode perder a sessão
		const other = await newAccount();

		const { response, jar } = await changePassword(token, {
			currentPassword: PASSWORD,
			newPassword: NEW_PASSWORD
		});

		expect(response.status).toBe(204);
		expect(await passwordIs(user.id, NEW_PASSWORD)).toBe(true);
		expect(await passwordIs(user.id, PASSWORD)).toBe(false);

		// O token antigo deste navegador e o do outro aparelho não valem mais...
		expect(await isValid(token)).toBe(false);
		expect(await isValid(otherDevice)).toBe(false);
		// ...e este navegador continua logado, com um token novo no cookie
		const newToken = jar.get(SESSION_COOKIE_NAME);
		expect(newToken).toBeDefined();
		expect(newToken).not.toBe(token);
		expect((await validateSessionToken(newToken ?? ''))?.user.id).toBe(user.id);
		expect(await countSessions(user.id)).toBe(1);

		expect(await isValid(other.token)).toBe(true);
	});

	it('shares the 5 attempts every 15 minutes with account deletion', async () => {
		const { user, token } = await newAccount();
		const half = Math.ceil(RATE_LIMITS.confirmPassword.limit / 2);

		// Tentativas erradas nas duas rotas, somando o limite
		for (let attempt = 0; attempt < half; attempt++) {
			const { response } = await call(account.DELETE, 'DELETE', token, { password: 'wrong' });
			expect(response.status).toBe(403);
		}
		for (let attempt = half; attempt < RATE_LIMITS.confirmPassword.limit; attempt++) {
			const { response } = await changePassword(token, {
				currentPassword: 'wrong',
				newPassword: NEW_PASSWORD
			});
			expect(response.status).toBe(403);
		}

		// Agora nem a senha certa passa, em nenhuma das duas
		const change = await changePassword(token, {
			currentPassword: PASSWORD,
			newPassword: NEW_PASSWORD
		});
		expect(change.response.status).toBe(429);
		expect(Number(change.response.headers.get('retry-after'))).toBeGreaterThan(0);
		const remove = await call(account.DELETE, 'DELETE', token, { password: PASSWORD });
		expect(remove.response.status).toBe(429);
		expect(await passwordIs(user.id, PASSWORD)).toBe(true);
	});
});

describe('DELETE /api/auth/sessions/others', () => {
	it('needs a session', async () => {
		const { response } = await signOutOthers(null);
		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({ error: 'UNAUTHORIZED' });
	});

	it('ends the other sessions of this person and keeps this one', async () => {
		const { user, token } = await newAccount();
		const laptop = await openSession(user.id);
		const phone = await openSession(user.id);
		const other = await newAccount();

		const first = await signOutOthers(token);
		expect(first.response.status).toBe(200);
		expect(await first.response.json()).toEqual({ ended: 2 });
		expect(await isValid(token)).toBe(true);
		expect(await isValid(laptop)).toBe(false);
		expect(await isValid(phone)).toBe(false);
		// O cookie deste navegador não muda
		expect(first.jar.get(SESSION_COOKIE_NAME)).toBe(token);

		// Ninguém mais conectado: nada a encerrar, e não é erro
		const second = await signOutOthers(token);
		expect(await second.response.json()).toEqual({ ended: 0 });

		expect(await isValid(other.token)).toBe(true);
	});
});

describe('GET /api/auth/sessions', () => {
	it('needs a session', async () => {
		const { response } = await listDevices(null);
		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({ error: 'UNAUTHORIZED' });
	});

	it('lists the open sessions of this person, this browser first', async () => {
		const { user, token } = await newAccount();
		const hour = 60 * 60 * 1000;
		const laptop = await openSession(user.id, WINDOWS_CHROME);
		const phone = await openSession(user.id, IPHONE_SAFARI);
		await setSession(laptop, { lastUsedAt: new Date(Date.now() - 24 * hour) });
		await setSession(phone, { lastUsedAt: new Date(Date.now() - 3 * hour) });
		// Vencida: não aparece
		const expired = await openSession(user.id, WINDOWS_CHROME);
		await setSession(expired, { expiresAt: new Date(Date.now() - 1000) });
		// Outra pessoa: não aparece
		await newAccount();

		const { response } = await listDevices(token);
		expect(response.status).toBe(200);
		const body = (await response.json()) as { sessions: Record<string, unknown>[] };

		expect(body.sessions.map((device) => [device.id, device.current])).toEqual([
			[await hashSessionToken(token), true],
			[await hashSessionToken(phone), false],
			[await hashSessionToken(laptop), false]
		]);
		expect(body.sessions[1]).toMatchObject({ browser: 'Safari', os: 'iOS', mobile: true });
		expect(body.sessions[2]).toMatchObject({ browser: 'Chrome', os: 'Windows', mobile: false });
		// Este navegador foi aberto sem User-Agent
		expect(body.sessions[0]).toMatchObject({ browser: null, os: null, mobile: false });
		// Só os campos da lista: nem o User-Agent inteiro, nem o dono, nem a validade
		expect(Object.keys(body.sessions[0] ?? {}).sort()).toEqual([
			'browser',
			'createdAt',
			'current',
			'id',
			'lastUsedAt',
			'mobile',
			'os'
		]);
	});
});

describe('DELETE /api/auth/sessions/[id]', () => {
	it('needs a session', async () => {
		const { response } = await endDevice(null, 'a'.repeat(64));
		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({ error: 'UNAUTHORIZED' });
	});

	it('ends one session of this person and keeps the others', async () => {
		const { user, token } = await newAccount();
		const laptop = await openSession(user.id);
		const phone = await openSession(user.id);

		const first = await endDevice(token, await hashSessionToken(laptop));
		expect(first.response.status).toBe(204);
		expect(await isValid(laptop)).toBe(false);
		expect(await isValid(phone)).toBe(true);
		expect(await isValid(token)).toBe(true);

		// De novo: já não existe
		const second = await endDevice(token, await hashSessionToken(laptop));
		expect(second.response.status).toBe(404);
		expect(await second.response.json()).toEqual({ error: 'SESSION_NOT_FOUND' });
	});

	it("never ends another person's session", async () => {
		const { token } = await newAccount();
		const other = await newAccount();

		const { response } = await endDevice(token, await hashSessionToken(other.token));
		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ error: 'SESSION_NOT_FOUND' });
		expect(await isValid(other.token)).toBe(true);
	});

	it('does not end this browser (that is what "Sign out" is for)', async () => {
		const { token } = await newAccount();
		const { response } = await endDevice(token, await hashSessionToken(token));
		expect(response.status).toBe(404);
		expect(await isValid(token)).toBe(true);
	});

	it('answers 404 for an id that is not a session id', async () => {
		const { token } = await newAccount();
		for (const id of ['not-an-id', 'A'.repeat(64), token]) {
			const { response } = await endDevice(token, id);
			expect(response.status).toBe(404);
		}
	});
});
