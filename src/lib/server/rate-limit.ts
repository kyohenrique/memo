// Limite de requisições ("rate limit") com janela fixa, guardado na tabela rate_limits.
// Cada chave (ex.: "login:ana@example.com:203.0.113.7") tem um contador e o início da janela.
// Passou do limite dentro da janela: a API responde 429 até a janela acabar.
import { eq, lt, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { rateLimits } from '#lib/server/db/schema.js';

export type RateLimitRule = {
	limit: number;
	windowMs: number;
};

export type RateLimitResult = { allowed: true } | { allowed: false; retryAfterSeconds: number };

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

export const RATE_LIMITS = {
	/** chave: e-mail + IP */
	login: { limit: 5, windowMs: 15 * MINUTE_MS },
	/** chave: IP */
	signup: { limit: 5, windowMs: HOUR_MS },
	/** chave: usuário */
	saveNote: { limit: 30, windowMs: MINUTE_MS },
	/**
	 * chave: usuário. Igual ao login: a senha é conferida aqui. Vale para todas as rotas que
	 * pedem a senha de novo (excluir a conta, trocar a senha), somadas: quem usa uma sessão
	 * aberta não ganha 5 tentativas a mais por rota.
	 */
	confirmPassword: { limit: 5, windowMs: 15 * MINUTE_MS },
	/** chave: usuário (demais rotas) */
	api: { limit: 100, windowMs: MINUTE_MS }
} satisfies Record<string, RateLimitRule>;

const LONGEST_WINDOW_MS = Math.max(...Object.values(RATE_LIMITS).map((rule) => rule.windowMs));

/** Conta mais uma requisição para a chave e diz se ela ainda está dentro do limite */
export async function consumeRateLimit(key: string, rule: RateLimitRule): Promise<RateLimitResult> {
	const windowEnded = sql`${rateLimits.windowStart} <= now() - make_interval(secs => ${rule.windowMs / 1000})`;

	// Um comando só, atômico ("upsert"): cria a linha com contador 1 ou, se ela já existe,
	// soma 1 (ou recomeça do 1, se a janela anterior já acabou). Duas requisições ao mesmo
	// tempo não conseguem furar o limite, porque o banco trava a linha durante a atualização.
	const [row] = await db
		.insert(rateLimits)
		.values({ key, count: 1, windowStart: sql`now()` })
		.onConflictDoUpdate({
			target: rateLimits.key,
			set: {
				count: sql`CASE WHEN ${windowEnded} THEN 1 ELSE ${rateLimits.count} + 1 END`,
				windowStart: sql`CASE WHEN ${windowEnded} THEN now() ELSE ${rateLimits.windowStart} END`
			}
		})
		.returning({
			count: rateLimits.count,
			windowStart: rateLimits.windowStart,
			// O "agora" do banco, o mesmo relógio do windowStart. Com o relógio do servidor
			// (Date.now()), uma diferença entre os dois relógios mudaria o Retry-After.
			now: sql<Date>`now()`.mapWith(rateLimits.windowStart)
		});

	if (!row) throw new Error('rate limit upsert returned no row');
	if (row.count <= rule.limit) return { allowed: true };

	const msLeft = row.windowStart.getTime() + rule.windowMs - row.now.getTime();
	return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(msLeft / 1000)) };
}

/** Zera o contador (ex.: depois de um login certo, as tentativas erradas anteriores não contam mais) */
export async function resetRateLimit(key: string): Promise<void> {
	await db.delete(rateLimits).where(eq(rateLimits.key, key));
}

/** Limpeza preguiçosa (feita no login): apaga as linhas cuja janela já acabou para qualquer regra */
export async function deleteExpiredRateLimits(): Promise<void> {
	await db
		.delete(rateLimits)
		.where(lt(rateLimits.windowStart, new Date(Date.now() - LONGEST_WINDOW_MS)));
}
