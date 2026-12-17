// Estes testes usam o banco do .env (o branch de desenvolvimento do Neon).
// Cada execução cria um usuário de teste próprio e apaga tudo no final.
import { eq, like } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SESSION_ACTIVITY_INTERVAL_MS } from '#lib/auth.js';
import { db } from '#lib/server/db/index.js';
import { sessions, users } from '#lib/server/db/schema.js';
import {
	SESSION_DURATION_MS,
	SESSION_RENEWAL_THRESHOLD_MS,
	createSession,
	generateSessionToken,
	getSessionStatus,
	getSessionUpdate,
	hashSessionToken,
	invalidateSession,
	validateSessionToken
} from './session.js';
import { createUser } from './users.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const runId = crypto.randomUUID();
let userId: string;

beforeAll(async () => {
	const user = await createUser(`vitest-${runId}@example.test`, 'not-a-real-hash');
	if (!user) throw new Error('could not create the test user');
	userId = user.id;
});

afterAll(async () => {
	// Apagar o usuário apaga as sessões dele (ON DELETE CASCADE)
	await db.delete(users).where(like(users.email, `vitest-${runId}%`));
});

describe('session token', () => {
	it('is 20 random bytes in hex, different every time', () => {
		const tokens = new Set(Array.from({ length: 100 }, () => generateSessionToken()));
		expect(tokens.size).toBe(100);
		for (const token of tokens) expect(token).toMatch(/^[0-9a-f]{40}$/);
	});

	it('is hashed with SHA-256', async () => {
		// Valor de referência do SHA-256 de "abc"
		expect(await hashSessionToken('abc')).toBe(
			'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
		);
	});
});

describe('session status', () => {
	const now = Date.now();

	it('is valid with more than 15 days left', () => {
		expect(getSessionStatus(new Date(now + 20 * DAY_MS), now)).toBe('valid');
	});

	it('is renewed with less than 15 days left', () => {
		expect(getSessionStatus(new Date(now + SESSION_RENEWAL_THRESHOLD_MS - 1), now)).toBe('renew');
	});

	it('is expired at or after the expiry date', () => {
		expect(getSessionStatus(new Date(now), now)).toBe('expired');
		expect(getSessionStatus(new Date(now - 1), now)).toBe('expired');
	});
});

describe('session update on use', () => {
	const now = Date.now();
	const farFromExpiring = new Date(now + 20 * DAY_MS);

	it('writes nothing when it was used less than an hour ago', () => {
		expect(getSessionUpdate(farFromExpiring, new Date(now - 59 * 60 * 1000), now)).toBeNull();
	});

	it('records the last use once an hour has passed', () => {
		const lastUsedAt = new Date(now - SESSION_ACTIVITY_INTERVAL_MS);
		expect(getSessionUpdate(farFromExpiring, lastUsedAt, now)).toEqual({
			lastUsedAt: new Date(now)
		});
	});

	it('renews and records the last use in the same write', () => {
		const closeToExpiring = new Date(now + 10 * DAY_MS);
		expect(getSessionUpdate(closeToExpiring, new Date(now), now)).toEqual({
			expiresAt: new Date(now + SESSION_DURATION_MS),
			lastUsedAt: new Date(now)
		});
	});
});

describe('sessions in the database', () => {
	it('stores only the hash of the token, never the token', async () => {
		const token = generateSessionToken();
		await createSession(token, userId);

		const byToken = await db.select().from(sessions).where(eq(sessions.id, token));
		const byHash = await db
			.select()
			.from(sessions)
			.where(eq(sessions.id, await hashSessionToken(token)));
		expect(byToken).toHaveLength(0);
		expect(byHash).toHaveLength(1);
	});

	it('validates a fresh session and returns its user', async () => {
		const token = generateSessionToken();
		await createSession(token, userId);

		const result = await validateSessionToken(token);
		expect(result?.user).toEqual({ id: userId, email: `vitest-${runId}@example.test` });
		expect(result?.renewed).toBe(false);
	});

	it('rejects tokens that do not exist or are malformed', async () => {
		expect(await validateSessionToken(generateSessionToken())).toBeNull();
		expect(await validateSessionToken("' OR 1=1 --")).toBeNull();
		expect(await validateSessionToken('')).toBeNull();
	});

	it('rejects and deletes an expired session', async () => {
		const token = generateSessionToken();
		const session = await createSession(token, userId);
		await db
			.update(sessions)
			.set({ expiresAt: new Date(Date.now() - 1000) })
			.where(eq(sessions.id, session.id));

		expect(await validateSessionToken(token)).toBeNull();
		expect(await db.select().from(sessions).where(eq(sessions.id, session.id))).toHaveLength(0);
	});

	it('renews a session close to expiring for 30 more days', async () => {
		const token = generateSessionToken();
		const session = await createSession(token, userId);
		await db
			.update(sessions)
			.set({ expiresAt: new Date(Date.now() + 10 * DAY_MS) })
			.where(eq(sessions.id, session.id));

		const result = await validateSessionToken(token);
		expect(result?.renewed).toBe(true);
		const [stored] = await db.select().from(sessions).where(eq(sessions.id, session.id));
		const expected = Date.now() + SESSION_DURATION_MS;
		expect(Math.abs((stored?.expiresAt.getTime() ?? 0) - expected)).toBeLessThan(60_000);
	});

	it('stores the browser (User-Agent) and the sign-in time', async () => {
		const token = generateSessionToken();
		const session = await createSession(token, userId, 'Firefox/133.0');
		const [stored] = await db.select().from(sessions).where(eq(sessions.id, session.id));
		expect(stored?.userAgent).toBe('Firefox/133.0');
		expect(Math.abs((stored?.createdAt.getTime() ?? 0) - Date.now())).toBeLessThan(60_000);
		expect(stored?.lastUsedAt.getTime()).toBe(stored?.createdAt.getTime());
	});

	it('records the last use at most once an hour', async () => {
		const token = generateSessionToken();
		const session = await createSession(token, userId);
		const lastUsed = async () =>
			(await db.select().from(sessions).where(eq(sessions.id, session.id)))[0]?.lastUsedAt;

		// Usada há 2 horas: o pedido de agora grava o último uso...
		const twoHoursAgo = new Date(Date.now() - 2 * SESSION_ACTIVITY_INTERVAL_MS);
		await db.update(sessions).set({ lastUsedAt: twoHoursAgo }).where(eq(sessions.id, session.id));
		await validateSessionToken(token);
		const recorded = await lastUsed();
		expect(Math.abs((recorded?.getTime() ?? 0) - Date.now())).toBeLessThan(60_000);

		// ...e o pedido seguinte, logo depois, não grava nada
		await validateSessionToken(token);
		expect((await lastUsed())?.getTime()).toBe(recorded?.getTime());
	});

	it('stops working after logout (invalidateSession)', async () => {
		const token = generateSessionToken();
		const session = await createSession(token, userId);
		await invalidateSession(session.id);
		expect(await validateSessionToken(token)).toBeNull();
	});
});
