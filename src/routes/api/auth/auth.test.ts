// Testa as rotas de autenticação chamando os handlers diretamente, com um "navegador falso"
// (cookies guardados num Map). Usa o banco do .env (branch de desenvolvimento) e apaga tudo no final.
import type { Cookies, RequestEvent } from '@sveltejs/kit';
import { eq, inArray, like, or } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import type { AuthUser } from '#lib/auth.js';
import {
	SESSION_COOKIE_NAME,
	hashSessionToken,
	validateSessionToken
} from '#lib/server/auth/session.js';
import { db } from '#lib/server/db/index.js';
import { rateLimits, sessions, users } from '#lib/server/db/schema.js';
import * as login from './login/+server.js';
import * as logout from './logout/+server.js';
import * as me from './me/+server.js';
import * as signup from './signup/+server.js';

const runId = crypto.randomUUID();
const email = (label: string) => `vitest-${runId}-${label}@example.test`;
const PASSWORD = 'correct horse battery';

type CookieOptions = Parameters<Cookies['set']>[2];

/** Um navegador falso: guarda os cookies entre as requisições, como o de verdade */
function createBrowser(ip = `vitest-${runId}-${crypto.randomUUID()}`) {
	const jar = new Map<string, string>();
	const lastOptions = new Map<string, CookieOptions>();
	const cookies = {
		get: (name: string) => jar.get(name),
		set: (name: string, value: string, options: CookieOptions) => {
			jar.set(name, value);
			lastOptions.set(name, options);
		},
		delete: (name: string) => jar.delete(name)
	} as unknown as Cookies;

	/** Monta o evento como o hooks.server.ts deixaria: com a sessão já conferida */
	async function event(method: string, body?: unknown): Promise<RequestEvent> {
		const token = jar.get(SESSION_COOKIE_NAME);
		const validation = token ? await validateSessionToken(token) : null;
		return {
			request: new Request('http://localhost/api/auth', {
				method,
				headers: body === undefined ? undefined : { 'content-type': 'application/json' },
				body: body === undefined ? undefined : JSON.stringify(body)
			}),
			cookies,
			locals: { user: validation?.user ?? null, session: validation?.session ?? null },
			getClientAddress: () => ip
		} as unknown as RequestEvent;
	}

	return {
		jar,
		lastOptions,
		signup: async (body: unknown) => signup.POST((await event('POST', body)) as never),
		login: async (body: unknown) => login.POST((await event('POST', body)) as never),
		logout: async () => logout.POST((await event('POST')) as never),
		me: async () => me.GET((await event('GET')) as never)
	};
}

afterAll(async () => {
	const created = await db
		.select({ id: users.id })
		.from(users)
		.where(like(users.email, `vitest-${runId}-%`));
	const apiKeys = created.map((user) => `api:${user.id}`);
	await db
		.delete(rateLimits)
		.where(
			or(
				like(rateLimits.key, `%vitest-${runId}-%`),
				apiKeys.length ? inArray(rateLimits.key, apiKeys) : undefined
			)
		);
	// Apagar os usuários apaga as sessões deles (ON DELETE CASCADE)
	await db.delete(users).where(like(users.email, `vitest-${runId}-%`));
});

describe('signup', () => {
	it('creates the account, logs in and sets a safe session cookie', async () => {
		const browser = createBrowser();
		const response = await browser.signup({
			email: `  ${email('ana').toUpperCase()} `,
			password: PASSWORD
		});

		expect(response.status).toBe(201);
		const body = (await response.json()) as { user: AuthUser };
		// E-mail normalizado, e a resposta nunca traz o hash da senha
		expect(body.user.email).toBe(email('ana'));
		expect(Object.keys(body.user).sort()).toEqual(['email', 'id']);

		expect(browser.jar.get(SESSION_COOKIE_NAME)).toMatch(/^[0-9a-f]{40}$/);
		expect(browser.lastOptions.get(SESSION_COOKIE_NAME)).toMatchObject({
			httpOnly: true,
			sameSite: 'lax',
			path: '/'
		});
	});

	it('refuses an email that already has an account (any capitalization)', async () => {
		const browser = createBrowser();
		await browser.signup({ email: email('bia'), password: PASSWORD });
		const response = await browser.signup({
			email: email('bia').toUpperCase(),
			password: PASSWORD
		});

		expect(response.status).toBe(409);
		expect(await response.json()).toEqual({ error: 'EMAIL_TAKEN' });
	});

	it('validates the input and answers with codes', async () => {
		const browser = createBrowser();
		const response = await browser.signup({ email: 'not-an-email', password: '123' });

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({
			error: 'INVALID_INPUT',
			fields: { email: 'INVALID_EMAIL', password: 'PASSWORD_TOO_SHORT' }
		});
	});

	it('refuses a body that is not JSON', async () => {
		const response = await signup.POST({
			request: new Request('http://localhost/api/auth/signup', {
				method: 'POST',
				headers: { 'content-type': 'text/plain' },
				body: 'email=ana'
			})
		} as never);
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: 'INVALID_REQUEST' });
	});

	it('allows at most 5 signups per hour from the same IP', async () => {
		const browser = createBrowser();
		for (let i = 0; i < 5; i++) {
			const response = await browser.signup({ email: email(`ip-${i}`), password: PASSWORD });
			expect(response.status).toBe(201);
		}
		const blocked = await browser.signup({ email: email('ip-5'), password: PASSWORD });
		expect(blocked.status).toBe(429);
		expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
	});
});

describe('login', () => {
	it('gives the same answer for an unknown email and a wrong password', async () => {
		await createBrowser().signup({ email: email('caio'), password: PASSWORD });

		const unknown = await createBrowser().login({ email: email('nobody'), password: PASSWORD });
		const wrong = await createBrowser().login({ email: email('caio'), password: 'wrong password' });

		expect(unknown.status).toBe(401);
		expect(wrong.status).toBe(401);
		expect(await unknown.json()).toEqual({ error: 'INVALID_CREDENTIALS' });
		expect(await wrong.json()).toEqual({ error: 'INVALID_CREDENTIALS' });
	});

	it('logs in, and the database keeps only the hash of the token', async () => {
		await createBrowser().signup({ email: email('duda'), password: PASSWORD });
		const browser = createBrowser();
		const response = await browser.login({ email: email('duda'), password: PASSWORD });

		expect(response.status).toBe(200);
		const token = browser.jar.get(SESSION_COOKIE_NAME) ?? '';
		const byToken = await db.select().from(sessions).where(eq(sessions.id, token));
		const byHash = await db
			.select()
			.from(sessions)
			.where(eq(sessions.id, await hashSessionToken(token)));
		expect(byToken).toHaveLength(0);
		expect(byHash).toHaveLength(1);
	});

	it('blocks after 5 attempts in 15 minutes, even with the right password', async () => {
		await createBrowser().signup({ email: email('edu'), password: PASSWORD });
		const browser = createBrowser();
		for (let i = 0; i < 5; i++) {
			const response = await browser.login({ email: email('edu'), password: `wrong ${i}` });
			expect(response.status).toBe(401);
		}
		const blocked = await browser.login({ email: email('edu'), password: PASSWORD });
		expect(blocked.status).toBe(429);
		expect(await blocked.json()).toEqual({ error: 'RATE_LIMITED' });
		expect(browser.jar.has(SESSION_COOKIE_NAME)).toBe(false);
	});
});

describe('me and logout', () => {
	it('returns the logged-in user, and 401 without a session', async () => {
		const browser = createBrowser();
		await browser.signup({ email: email('fe'), password: PASSWORD });

		const response = await browser.me();
		expect(response.status).toBe(200);
		expect(((await response.json()) as { user: AuthUser }).user.email).toBe(email('fe'));

		const anonymous = await createBrowser().me();
		expect(anonymous.status).toBe(401);
		expect(await anonymous.json()).toEqual({ error: 'UNAUTHORIZED' });
	});

	it('logout ends the session on the server, not only in the browser', async () => {
		const browser = createBrowser();
		await browser.signup({ email: email('gui'), password: PASSWORD });
		const token = browser.jar.get(SESSION_COOKIE_NAME) ?? '';

		const response = await browser.logout();
		expect(response.status).toBe(204);
		expect(browser.jar.has(SESSION_COOKIE_NAME)).toBe(false);
		// Mesmo quem tivesse copiado o token antes não consegue mais usá-lo
		expect(await validateSessionToken(token)).toBeNull();
	});

	it('logging in again replaces the previous session of the same browser', async () => {
		const browser = createBrowser();
		await browser.signup({ email: email('hel'), password: PASSWORD });
		const first = browser.jar.get(SESSION_COOKIE_NAME) ?? '';

		await browser.login({ email: email('hel'), password: PASSWORD });
		expect(browser.jar.get(SESSION_COOKIE_NAME)).not.toBe(first);
		expect(await validateSessionToken(first)).toBeNull();
	});
});
