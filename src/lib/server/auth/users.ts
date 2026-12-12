import { eq } from 'drizzle-orm';
import type { AuthUser } from '#lib/auth.js';
import { db } from '#lib/server/db/index.js';
import { users } from '#lib/server/db/schema.js';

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
