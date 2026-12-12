import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword, verifyPasswordOrDummy } from './password.js';

describe('password hashing', () => {
	it('stores an argon2id hash, never the password itself', async () => {
		const hash = await hashPassword('correct horse battery');
		expect(hash).toMatch(/^\$argon2id\$/);
		expect(hash).not.toContain('correct horse battery');
	});

	it('accepts the right password and rejects a wrong one', async () => {
		const hash = await hashPassword('correct horse battery');
		expect(await verifyPassword(hash, 'correct horse battery')).toBe(true);
		expect(await verifyPassword(hash, 'correct horse batterY')).toBe(false);
	});

	it('uses a random salt: the same password gives different hashes', async () => {
		const [a, b] = await Promise.all([
			hashPassword('same password'),
			hashPassword('same password')
		]);
		expect(a).not.toBe(b);
	});

	it('rejects any password when there is no account (dummy hash)', async () => {
		expect(await verifyPasswordOrDummy(null, 'not-a-real-password')).toBe(false);
		expect(await verifyPasswordOrDummy(null, 'anything')).toBe(false);
	});
});
