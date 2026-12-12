// Validação da entrada das rotas de notas.
import { z } from 'zod';
import type { FieldErrors } from '#lib/api.js';
import { MAX_NOTE_LENGTH } from '#lib/notes.js';

export const SEARCH_MAX_LENGTH = 200;

/**
 * Id da nota que vem na URL. Um texto que não é UUID nem chega ao banco:
 * o Postgres daria erro ao comparar com uma coluna `uuid`.
 */
export const noteIdSchema = z.uuid();

// `max` conta como o navegador conta (o `maxlength` do textarea): um emoji vale 2.
// É um pouco mais rígido que a restrição do banco, então o banco nunca recusa o que passou aqui.
const content = z.string().max(MAX_NOTE_LENGTH);

/** GET /api/notes?q=&trash= */
export const listQuerySchema = z.object({
	q: z.string().trim().max(SEARCH_MAX_LENGTH).default(''),
	trash: z.enum(['0', '1']).default('0')
});

/** POST /api/notes: o texto é opcional ("Nova nota" cria uma nota vazia) */
export const createNoteSchema = z.object({
	content: content.default('')
});

/** PUT /api/notes/:id: o texto novo e a versão (`updatedAt`) que o navegador carregou */
export const updateNoteSchema = z.object({
	content,
	updatedAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value))
});

/** Converte os problemas do Zod nos códigos de campo da API */
export function toNoteFieldErrors(error: z.ZodError): FieldErrors | undefined {
	const tooLong = error.issues.some(
		(issue) => issue.path[0] === 'content' && issue.code === 'too_big'
	);
	return tooLong ? { content: 'NOTE_TOO_LONG' } : undefined;
}
