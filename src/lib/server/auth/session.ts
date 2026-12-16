// Sessões, seguindo o guia de sessões do Lucia (lucia-auth.com).
// O navegador guarda um token aleatório num cookie; o banco guarda só o hash SHA-256 dele,
// que é o id da sessão. Se o banco vazar, esses hashes não servem para entrar em conta nenhuma.
import type { Cookies } from '@sveltejs/kit';
import { and, eq, lte, ne } from 'drizzle-orm';
import type { AuthUser } from '#lib/auth.js';
import { db } from '#lib/server/db/index.js';
import { sessions, users } from '#lib/server/db/schema.js';

export const SESSION_COOKIE_NAME = 'session';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Uma sessão dura 30 dias... */
export const SESSION_DURATION_MS = 30 * DAY_MS;

/** ...e, quando faltam menos de 15, ganha mais 30 dias (contados a partir de agora) */
export const SESSION_RENEWAL_THRESHOLD_MS = 15 * DAY_MS;

export type Session = {
	id: string;
	userId: string;
	expiresAt: Date;
};

export type SessionValidation = {
	session: Session;
	user: AuthUser;
	/** A validade foi estendida agora: o cookie precisa ser gravado de novo */
	renewed: boolean;
};

// 20 bytes aleatórios em hexadecimal
const TOKEN_PATTERN = /^[0-9a-f]{40}$/;

function toHex(bytes: Uint8Array): string {
	return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Token novo: 20 bytes (160 bits) do gerador aleatório criptográfico, impossível de adivinhar */
export function generateSessionToken(): string {
	return toHex(crypto.getRandomValues(new Uint8Array(20)));
}

/** Id da sessão = hash SHA-256 do token, em hexadecimal */
export async function hashSessionToken(token: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
	return toHex(new Uint8Array(digest));
}

/** Situação de uma sessão no instante `now` (em milissegundos) */
export function getSessionStatus(expiresAt: Date, now: number): 'expired' | 'renew' | 'valid' {
	const remaining = expiresAt.getTime() - now;
	if (remaining <= 0) return 'expired';
	if (remaining < SESSION_RENEWAL_THRESHOLD_MS) return 'renew';
	return 'valid';
}

/** Dados de uma sessão nova para o `token` (ainda não gravada no banco) */
export async function newSession(token: string, userId: string): Promise<Session> {
	return {
		id: await hashSessionToken(token),
		userId,
		expiresAt: new Date(Date.now() + SESSION_DURATION_MS)
	};
}

export async function createSession(token: string, userId: string): Promise<Session> {
	const session = await newSession(token, userId);
	await db.insert(sessions).values(session);
	return session;
}

/** Confere o token do cookie. Devolve `null` se ele não corresponde a uma sessão válida. */
export async function validateSessionToken(token: string): Promise<SessionValidation | null> {
	// Token em formato errado não pode existir: nem consulta o banco
	if (!TOKEN_PATTERN.test(token)) return null;

	const sessionId = await hashSessionToken(token);
	const [row] = await db
		.select({
			session: { id: sessions.id, userId: sessions.userId, expiresAt: sessions.expiresAt },
			user: { id: users.id, email: users.email }
		})
		.from(sessions)
		.innerJoin(users, eq(sessions.userId, users.id))
		.where(eq(sessions.id, sessionId));
	if (!row) return null;

	const { session, user } = row;
	const status = getSessionStatus(session.expiresAt, Date.now());

	if (status === 'expired') {
		await invalidateSession(session.id);
		return null;
	}

	if (status === 'renew') {
		session.expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
		await db
			.update(sessions)
			.set({ expiresAt: session.expiresAt })
			.where(eq(sessions.id, session.id));
	}

	return { session, user, renewed: status === 'renew' };
}

export async function invalidateSession(sessionId: string): Promise<void> {
	await db.delete(sessions).where(eq(sessions.id, sessionId));
}

/**
 * "Sair dos outros aparelhos": apaga todas as sessões da pessoa, menos a deste navegador.
 * Quem estava logado em outro lugar recebe 401 no próximo pedido. Devolve quantas acabaram.
 */
export async function invalidateOtherSessions(
	userId: string,
	currentSessionId: string
): Promise<number> {
	const ended = await db
		.delete(sessions)
		.where(and(eq(sessions.userId, userId), ne(sessions.id, currentSessionId)))
		.returning({ id: sessions.id });
	return ended.length;
}

/** Limpeza preguiçosa (feita no login): apaga as sessões já vencidas da pessoa */
export async function deleteExpiredSessions(userId: string): Promise<void> {
	await db
		.delete(sessions)
		.where(and(eq(sessions.userId, userId), lte(sessions.expiresAt, new Date())));
}

export function setSessionCookie(cookies: Cookies, token: string, expiresAt: Date): void {
	// httpOnly: o JavaScript da página não consegue ler o cookie.
	// sameSite 'lax': outros sites não conseguem usar o cookie em pedidos que mudam dados.
	// secure (só HTTPS) é o padrão do SvelteKit, exceto em localhost durante o desenvolvimento.
	cookies.set(SESSION_COOKIE_NAME, token, {
		httpOnly: true,
		sameSite: 'lax',
		path: '/',
		expires: expiresAt
	});
}

export function deleteSessionCookie(cookies: Cookies): void {
	cookies.delete(SESSION_COOKIE_NAME, { httpOnly: true, sameSite: 'lax', path: '/' });
}

/**
 * Login ou cadastro deram certo: cria a sessão nova e grava o cookie.
 * Se o navegador já tinha uma sessão, ela é encerrada (não fica sobrando no banco).
 */
export async function startSession(
	cookies: Cookies,
	userId: string,
	previous: Session | null
): Promise<void> {
	if (previous) await invalidateSession(previous.id);
	const token = generateSessionToken();
	const session = await createSession(token, userId);
	setSessionCookie(cookies, token, session.expiresAt);
}
