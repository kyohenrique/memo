// Usa o banco do .env (branch de desenvolvimento). As chaves de teste são apagadas no final.
import { eq, like } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { db } from '#lib/server/db/index.js';
import { rateLimits } from '#lib/server/db/schema.js';
import { consumeRateLimit, resetRateLimit } from './rate-limit.js';

const runId = crypto.randomUUID();
const rule = { limit: 3, windowMs: 60_000 };
const newKey = () => `vitest:${runId}:${crypto.randomUUID()}`;

afterAll(async () => {
	await db.delete(rateLimits).where(like(rateLimits.key, `vitest:${runId}:%`));
});

describe('rate limit', () => {
	it('allows up to the limit and then blocks until the window ends', async () => {
		const key = newKey();
		const results = [];
		for (let i = 0; i < 4; i++) results.push(await consumeRateLimit(key, rule));

		expect(results.slice(0, 3).every((result) => result.allowed)).toBe(true);
		expect(results[3]).toMatchObject({ allowed: false });
		const retryAfter = results[3]?.allowed === false ? results[3].retryAfterSeconds : 0;
		expect(retryAfter).toBeGreaterThan(0);
		expect(retryAfter).toBeLessThanOrEqual(60);
	});

	it('counts each key separately', async () => {
		const [a, b] = [newKey(), newKey()];
		for (let i = 0; i < 3; i++) await consumeRateLimit(a, rule);
		expect(await consumeRateLimit(a, rule)).toMatchObject({ allowed: false });
		expect(await consumeRateLimit(b, rule)).toEqual({ allowed: true });
	});

	it('starts over when the window has ended', async () => {
		const key = newKey();
		for (let i = 0; i < 4; i++) await consumeRateLimit(key, rule);
		// Simula a passagem do tempo: a janela começou 2 minutos atrás
		await db
			.update(rateLimits)
			.set({ windowStart: new Date(Date.now() - 120_000) })
			.where(eq(rateLimits.key, key));

		expect(await consumeRateLimit(key, rule)).toEqual({ allowed: true });
	});

	it('can be reset (after a successful login)', async () => {
		const key = newKey();
		for (let i = 0; i < 4; i++) await consumeRateLimit(key, rule);
		await resetRateLimit(key);
		expect(await consumeRateLimit(key, rule)).toEqual({ allowed: true });
	});

	it('cannot be bypassed with simultaneous requests', async () => {
		const key = newKey();
		// 10 requisições ao mesmo tempo com limite 3: exatamente 3 passam
		const results = await Promise.all(
			Array.from({ length: 10 }, () => consumeRateLimit(key, rule))
		);
		expect(results.filter((result) => result.allowed)).toHaveLength(3);
	});
});
