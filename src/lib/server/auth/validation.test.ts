import { describe, expect, it } from 'vitest';
import { loginSchema, signupSchema, toFieldErrors } from './validation.js';

function fieldErrors(schema: typeof signupSchema | typeof loginSchema, input: unknown) {
	const result = schema.safeParse(input);
	return result.success ? null : toFieldErrors(result.error);
}

describe('signup validation', () => {
	it('normalizes the email: trims spaces and lowercases', () => {
		const result = signupSchema.parse({ email: '  Ana@Example.COM ', password: '12345678' });
		expect(result.email).toBe('ana@example.com');
	});

	it('rejects an invalid email', () => {
		expect(fieldErrors(signupSchema, { email: 'ana', password: '12345678' })).toEqual({
			email: 'INVALID_EMAIL'
		});
	});

	it('requires at least 8 characters in the password', () => {
		expect(fieldErrors(signupSchema, { email: 'ana@example.com', password: '1234567' })).toEqual({
			password: 'PASSWORD_TOO_SHORT'
		});
		expect(fieldErrors(signupSchema, { email: 'ana@example.com', password: '12345678' })).toBe(
			null
		);
	});

	it('rejects a huge password', () => {
		expect(
			fieldErrors(signupSchema, { email: 'ana@example.com', password: 'a'.repeat(257) })
		).toEqual({ password: 'PASSWORD_TOO_LONG' });
	});

	it('rejects missing fields and non-object bodies', () => {
		expect(fieldErrors(signupSchema, {})).toEqual({
			email: 'INVALID_EMAIL',
			password: 'PASSWORD_TOO_SHORT'
		});
		expect(signupSchema.safeParse('ana@example.com').success).toBe(false);
	});
});

describe('login validation', () => {
	it('does not check the minimum length (a short password is just a wrong password)', () => {
		expect(loginSchema.safeParse({ email: 'ana@example.com', password: '123' }).success).toBe(true);
	});
});
