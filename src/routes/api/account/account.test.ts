// Testa a exclusão de conta chamando o handler diretamente, com o cookie de sessão num Map
// (o `locals` é montado com validateSessionToken, como o hooks.server.ts faria).
// Usa o banco do .env (branch de desenvolvimento) e apaga tudo no final.
import type { Cookies, RequestEvent } from '@sveltejs/kit';
import { eq, inArray, like, or, sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import type { AuthUser } from '#lib/auth.js';
import { hashPassword } from '#lib/server/auth/password.js';
import {
	SESSION_COOKIE_NAME,
	createSession,
	generateSessionToken,
	validateSessionToken
} from '#lib/server/auth/session.js';
import { db } from '#lib/server/db/index.js';
import { notes, rateLimits, sessions, users } from '#lib/server/db/schema.js';
import { RATE_LIMITS, consumeRateLimit } from '#lib/server/rate-limit.js';
import * as account from './+server.js';

const runId = crypto.randomUUID();
const PASSWORD = 'correct horse battery';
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

async function openSession(userId: string): Promise<string> {
	const token = generateSessionToken();
	await createSession(token, userId);
	return token;
}

/** DELETE /api/account a partir de um navegador com o cookie `token` (ou sem sessão) */
async function deleteAccount(token: string | null, body?: unknown) {
	const jar = new Map<string, string>();
	if (token) jar.set(SESSION_COOKIE_NAME, token);
	const cookies = {
		get: (name: string) => jar.get(name),
		set: (name: string, value: string) => jar.set(name, value),
		delete: (name: string) => jar.delete(name)
	} as unknown as Cookies;

	const validation = token ? await validateSessionToken(token) : null;
	const event = {
		request: new Request('http://localhost/api/account', {
			method: 'DELETE',
			headers: body === undefined ? undefined : { 'content-type': 'application/json' },
			body: body === undefined ? undefined : JSON.stringify(body)
		}),
		cookies,
		locals: { user: validation?.user ?? null, session: validation?.session ?? null }
	} as unknown as RequestEvent;

	const response = await account.DELETE(event as never);
	return { response, jar };
}

async function userExists(id: string): Promise<boolean> {
	const rows = await db.select({ id: users.id }).from(users).where(eq(users.id, id));
	return rows.length === 1;
}

async function countNotes(userId: string): Promise<number> {
	const rows = await db.select({ id: notes.id }).from(notes).where(eq(notes.userId, userId));
	return rows.length;
}

async function countSessions(userId: string): Promise<number> {
	const rows = await db
		.select({ id: sessions.id })
		.from(sessions)
		.where(eq(sessions.userId, userId));
	return rows.length;
}

/** Contadores de limite de requisições ligados à pessoa (pelo id ou pelo e-mail do login) */
async function countRateLimits(user: AuthUser): Promise<number> {
	const rows = await db
		.select({ key: rateLimits.key })
		.from(rateLimits)
		.where(
			or(
				like(rateLimits.key, `%:${user.id}`),
				sql`starts_with(${rateLimits.key}, ${`login:${user.email}:`})`
			)
		);
	return rows.length;
}

afterAll(async () => {
	await db
		.delete(rateLimits)
		.where(
			or(
				like(rateLimits.key, `%vitest-${runId}-%`),
				...createdUserIds.map((id) => like(rateLimits.key, `%:${id}`))
			)
		);
	// Apagar os usuários apaga as sessões e as notas deles (ON DELETE CASCADE)
	if (createdUserIds.length) await db.delete(users).where(inArray(users.id, createdUserIds));
});

describe('DELETE /api/account', () => {
	it('needs a session', async () => {
		const { response } = await deleteAccount(null, { password: PASSWORD });
		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({ error: 'UNAUTHORIZED' });
	});

	it('refuses a body that is not JSON', async () => {
		const { token } = await newAccount();
		const { response } = await deleteAccount(token);
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: 'INVALID_REQUEST' });
	});

	it('refuses a wrong password and keeps everything', async () => {
		const { user, token } = await newAccount();
		await db.insert(notes).values({ userId: user.id, content: 'Keep me' });

		const { response, jar } = await deleteAccount(token, { password: 'wrong password' });

		expect(response.status).toBe(403);
		expect(await response.json()).toEqual({ error: 'WRONG_PASSWORD' });
		expect(await userExists(user.id)).toBe(true);
		expect(await countNotes(user.id)).toBe(1);
		// A sessão continua valendo, e o cookie continua no navegador
		expect(await validateSessionToken(token)).not.toBeNull();
		expect(jar.get(SESSION_COOKIE_NAME)).toBe(token);
	});

	it('deletes the account, every session, every note and the rate limit counters', async () => {
		const { user, token } = await newAccount();
		const otherDeviceToken = await openSession(user.id);
		await db.insert(notes).values([
			{ userId: user.id, content: 'Active note' },
			{ userId: user.id, content: 'Trashed note', deletedAt: new Date() }
		]);
		await consumeRateLimit(`api:${user.id}`, RATE_LIMITS.api);
		await consumeRateLimit(`login:${user.email}:vitest-${runId}-ip`, RATE_LIMITS.login);

		// Outra pessoa, que não pode perder nada
		const other = await newAccount();
		await db.insert(notes).values({ userId: other.user.id, content: 'Not yours' });
		await consumeRateLimit(`api:${other.user.id}`, RATE_LIMITS.api);

		const { response, jar } = await deleteAccount(token, { password: PASSWORD });

		expect(response.status).toBe(204);
		expect(jar.has(SESSION_COOKIE_NAME)).toBe(false);
		expect(await userExists(user.id)).toBe(false);
		expect(await countSessions(user.id)).toBe(0);
		expect(await countNotes(user.id)).toBe(0);
		expect(await countRateLimits(user)).toBe(0);
		// A sessão do outro aparelho também acabou
		expect(await validateSessionToken(otherDeviceToken)).toBeNull();

		expect(await userExists(other.user.id)).toBe(true);
		expect(await validateSessionToken(other.token)).not.toBeNull();
		expect(await countNotes(other.user.id)).toBe(1);
		expect(await countRateLimits(other.user)).toBe(1);
	});

	it('allows 5 attempts every 15 minutes, even with the right password after that', async () => {
		const { user, token } = await newAccount();

		for (let attempt = 0; attempt < RATE_LIMITS.confirmPassword.limit; attempt++) {
			const { response } = await deleteAccount(token, { password: `wrong ${attempt}` });
			expect(response.status).toBe(403);
		}
		const { response } = await deleteAccount(token, { password: PASSWORD });

		expect(response.status).toBe(429);
		expect(Number(response.headers.get('retry-after'))).toBeGreaterThan(0);
		expect(await userExists(user.id)).toBe(true);
	});
});
