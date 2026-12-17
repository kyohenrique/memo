// Esquema do banco (Drizzle): cada `pgTable` exportada aqui vira uma tabela no Postgres.
// Depois de mudar este arquivo: `npm run db:generate` cria a migration (SQL) e
// `npm run db:migrate` aplica no banco do .env.

import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { MAX_NOTE_LENGTH } from '#lib/notes.js';

/**
 * Data e hora com fuso (timestamptz), guardada com precisão de milissegundos.
 * O Postgres guardaria microssegundos, mas o JavaScript só tem milissegundos: com
 * precisão 3, a data que o cliente recebe e devolve é exatamente a do banco.
 * Isso importa na checagem de conflito (o `updated_at` funciona como versão da nota).
 */
function timestamptz(name: string) {
	return timestamp(name, { withTimezone: true, precision: 3, mode: 'date' });
}

export const users = pgTable('users', {
	// UUID aleatório gerado pelo Postgres: não revela quantos usuários existem
	id: uuid('id').primaryKey().defaultRandom(),
	// Sempre gravado já normalizado (minúsculas, sem espaços); UNIQUE impede duplicado
	email: text('email').notNull().unique(),
	// Hash argon2 da senha (a senha em si nunca é guardada)
	passwordHash: text('password_hash').notNull(),
	createdAt: timestamptz('created_at').notNull().defaultNow()
});

export const sessions = pgTable(
	'sessions',
	{
		// Hash SHA-256 do token do cookie (o token em si nunca é guardado)
		id: text('id').primaryKey(),
		// ON DELETE CASCADE: apagar o usuário apaga as sessões dele
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		expiresAt: timestamptz('expires_at').notNull(),
		// Quando a pessoa entrou neste navegador (login, cadastro ou troca de senha)
		createdAt: timestamptz('created_at').notNull().defaultNow(),
		// Último uso: gravado no máximo uma vez por hora (ver SESSION_ACTIVITY_INTERVAL_MS)
		lastUsedAt: timestamptz('last_used_at').notNull().defaultNow(),
		// Cabeçalho User-Agent do navegador que entrou (cortado em 512 caracteres). A lista de
		// aparelhos tira dele o navegador e o sistema. Nulo se o navegador não mandou.
		userAgent: text('user_agent')
	},
	(table) => [index('sessions_user_id_idx').on(table.userId)]
);

export const notes = pgTable(
	'notes',
	{
		// UUID aleatório: aparece na URL (/notes/<id>) sem permitir adivinhar outras notas
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		content: text('content').notNull().default(''),
		createdAt: timestamptz('created_at').notNull().defaultNow(),
		updatedAt: timestamptz('updated_at').notNull().defaultNow(),
		// null = nota ativa; uma data = está na lixeira desde então
		deletedAt: timestamptz('deleted_at')
	},
	(table) => [
		// A lista sempre busca "notas desta pessoa, mais recentes primeiro"
		index('notes_user_id_updated_at_idx').on(table.userId, table.updatedAt.desc()),
		// Defesa em profundidade: o banco recusa texto acima do limite mesmo se a API falhar
		check(
			'notes_content_length',
			sql`char_length(${table.content}) <= ${sql.raw(String(MAX_NOTE_LENGTH))}`
		)
	]
);

export const rateLimits = pgTable('rate_limits', {
	// Ex.: "login:<e-mail>:<ip>" ou "save:<id do usuário>"
	key: text('key').primaryKey(),
	// Quantas requisições já houve na janela atual
	count: integer('count').notNull(),
	// Quando a janela atual começou (passado o tempo da janela, a contagem recomeça)
	windowStart: timestamptz('window_start').notNull()
});
