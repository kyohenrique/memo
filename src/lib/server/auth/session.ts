// Sessões, seguindo o guia de sessões do Lucia (lucia-auth.com).
// O navegador guarda um token aleatório num cookie; o banco guarda só o hash SHA-256 dele,
// que é o id da sessão. Se o banco vazar, esses hashes não servem para entrar em conta nenhuma.
import type { Cookies } from '@sveltejs/kit';
import { and, desc, eq, gt, lte, ne, sql } from 'drizzle-orm';
import { SESSION_ACTIVITY_INTERVAL_MS, type AuthUser, type DeviceSession } from '#lib/auth.js';
import { db } from '#lib/server/db/index.js';
import { sessions, users } from '#lib/server/db/schema.js';
import { parseUserAgent } from './user-agent.js';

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

/** Sessão nova, como é gravada: o Session mais o navegador que entrou (User-Agent) */
export type NewSession = Session & { userAgent: string | null };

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

/**
 * O que gravar no banco quando a sessão é usada no instante `now` (`null` = nada):
 * a validade nova, se ela estiver perto de vencer, e o último uso, se já passou uma hora.
 */
export function getSessionUpdate(
	expiresAt: Date,
	lastUsedAt: Date,
	now: number
): { expiresAt?: Date; lastUsedAt: Date } | null {
	const renew = getSessionStatus(expiresAt, now) === 'renew';
	const stale = now - lastUsedAt.getTime() >= SESSION_ACTIVITY_INTERVAL_MS;
	if (!renew && !stale) return null;
	// Já que vai gravar, o último uso vai junto (é a mesma escrita)
	return renew
		? { expiresAt: new Date(now + SESSION_DURATION_MS), lastUsedAt: new Date(now) }
		: { lastUsedAt: new Date(now) };
}

/** Dados de uma sessão nova para o `token` (ainda não gravada no banco) */
export async function newSession(
	token: string,
	userId: string,
	userAgent: string | null
): Promise<NewSession> {
	return {
		id: await hashSessionToken(token),
		userId,
		expiresAt: new Date(Date.now() + SESSION_DURATION_MS),
		userAgent
	};
}

/** Grava a sessão nova. A data de entrada e o último uso ficam com o "agora" do banco. */
export async function createSession(
	token: string,
	userId: string,
	userAgent: string | null = null
): Promise<NewSession> {
	const session = await newSession(token, userId, userAgent);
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
			lastUsedAt: sessions.lastUsedAt,
			user: { id: users.id, email: users.email }
		})
		.from(sessions)
		.innerJoin(users, eq(sessions.userId, users.id))
		.where(eq(sessions.id, sessionId));
	if (!row) return null;

	const { session, lastUsedAt, user } = row;
	const now = Date.now();
	const status = getSessionStatus(session.expiresAt, now);

	if (status === 'expired') {
		await invalidateSession(session.id);
		return null;
	}

	// No máximo uma escrita por hora por sessão (ou quando ela é renovada)
	const update = getSessionUpdate(session.expiresAt, lastUsedAt, now);
	if (update) {
		await db.update(sessions).set(update).where(eq(sessions.id, session.id));
		if (update.expiresAt) session.expiresAt = update.expiresAt;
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

/**
 * Lista de aparelhos: as sessões ainda válidas da pessoa, com navegador e sistema tirados do
 * User-Agent. Este navegador vem primeiro; os outros, do uso mais recente para o mais antigo.
 */
export async function listDeviceSessions(
	userId: string,
	currentSessionId: string
): Promise<DeviceSession[]> {
	const rows = await db
		.select({
			id: sessions.id,
			createdAt: sessions.createdAt,
			lastUsedAt: sessions.lastUsedAt,
			userAgent: sessions.userAgent
		})
		.from(sessions)
		.where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, sql`now()`)))
		.orderBy(desc(sessions.lastUsedAt), desc(sessions.createdAt), sessions.id);

	const list = rows.map(({ userAgent, ...row }) => ({
		...row,
		...parseUserAgent(userAgent),
		current: row.id === currentSessionId
	}));
	// sort é estável: tirando este navegador do lugar, os outros mantêm a ordem do banco
	return list.sort((a, b) => Number(b.current) - Number(a.current));
}

/**
 * Encerra uma sessão da lista de aparelhos. Só as da própria pessoa, e nunca a deste navegador
 * (para essa existe "Sair"). Devolve `false` se não havia uma sessão assim.
 */
export async function invalidateOtherSession(
	userId: string,
	sessionId: string,
	currentSessionId: string
): Promise<boolean> {
	const ended = await db
		.delete(sessions)
		.where(
			and(
				eq(sessions.id, sessionId),
				eq(sessions.userId, userId),
				ne(sessions.id, currentSessionId)
			)
		)
		.returning({ id: sessions.id });
	return ended.length > 0;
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
	previous: Session | null,
	userAgent: string | null
): Promise<void> {
	if (previous) await invalidateSession(previous.id);
	const token = generateSessionToken();
	const session = await createSession(token, userId, userAgent);
	setSessionCookie(cookies, token, session.expiresAt);
}
