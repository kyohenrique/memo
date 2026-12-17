import { eq, like, or, sql } from 'drizzle-orm';
import type { AuthUser } from '#lib/auth.js';
import { db } from '#lib/server/db/index.js';
import { rateLimits, sessions, users } from '#lib/server/db/schema.js';
import type { NewSession } from './session.js';

/**
 * Cria a conta. Devolve `null` se o e-mail já está em uso.
 * `ON CONFLICT DO NOTHING`: se o e-mail já existe, o banco simplesmente não insere
 * (a restrição UNIQUE decide, mesmo com dois cadastros chegando ao mesmo tempo).
 */
export async function createUser(email: string, passwordHash: string): Promise<AuthUser | null> {
	const [user] = await db
		.insert(users)
		.values({ email, passwordHash })
		.onConflictDoNothing({ target: users.email })
		.returning({ id: users.id, email: users.email });
	return user ?? null;
}

export async function getUserByEmail(
	email: string
): Promise<(AuthUser & { passwordHash: string }) | null> {
	const [user] = await db
		.select({ id: users.id, email: users.email, passwordHash: users.passwordHash })
		.from(users)
		.where(eq(users.email, email));
	return user ?? null;
}

export async function getPasswordHash(userId: string): Promise<string | null> {
	const [user] = await db
		.select({ passwordHash: users.passwordHash })
		.from(users)
		.where(eq(users.id, userId));
	return user?.passwordHash ?? null;
}

/**
 * Troca a senha e recomeça as sessões, numa transação só (`db.batch`): grava o hash novo,
 * apaga todas as sessões da pessoa (inclusive a deste navegador) e cria `session`, a nova
 * sessão deste navegador. Ou tudo acontece, ou nada: nunca fica a senha nova com as
 * sessões antigas ainda valendo.
 */
export async function changePassword(
	userId: string,
	passwordHash: string,
	session: NewSession
): Promise<void> {
	await db.batch([
		db.update(users).set({ passwordHash }).where(eq(users.id, userId)),
		db.delete(sessions).where(eq(sessions.userId, userId)),
		db.insert(sessions).values(session)
	]);
}

/**
 * Exclui a conta e tudo o que é da pessoa, numa transação só (`db.batch`).
 * - Sessões e notas: o banco apaga sozinho, por causa do `ON DELETE CASCADE` nas chaves
 *   estrangeiras que apontam para `users`.
 * - Contadores de limite de requisições: não têm chave estrangeira (a chave é um texto),
 *   então são apagados aqui. Os da pessoa terminam com o id dela (`api:<id>`,
 *   `save:<id>`...) e os de login começam com o e-mail (`login:<e-mail>:<ip>`).
 */
export async function deleteUser(user: AuthUser): Promise<void> {
	await db.batch([
		db
			.delete(rateLimits)
			.where(
				or(
					like(rateLimits.key, `%:${user.id}`),
					sql`starts_with(${rateLimits.key}, ${`login:${user.email}:`})`
				)
			),
		db.delete(users).where(eq(users.id, user.id))
	]);
}
