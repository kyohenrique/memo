// Consultas das notas. Toda função recebe o id de quem está logado e todo comando filtra por
// `user_id`: não existe caminho no código para ler ou mudar a nota de outra pessoa.
import { and, asc, desc, eq, ilike, isNotNull, isNull, lte, sql, type SQL } from 'drizzle-orm';
import { TRASH_RETENTION_DAYS, type Note, type NoteCounts, type NoteSummary } from '#lib/notes.js';
import { db } from '#lib/server/db/index.js';
import { notes } from '#lib/server/db/schema.js';

/** Título e prévia vêm cortados neste tamanho: a lista mostra uma linha de cada */
export const SUMMARY_MAX_LENGTH = 200;

/**
 * Expressão regular (do Postgres) que acha as duas primeiras linhas com texto:
 * pula espaços e linhas em branco, pega a 1ª linha; pula de novo, pega a 2ª (se houver).
 * Faz no banco o mesmo que `getNoteTitle`/`getNotePreview` (#lib/notes.ts) fazem no navegador,
 * e um teste confere que os dois dão o mesmo resultado.
 */
const SUMMARY_PATTERN = String.raw`^\s*(\S[^\n]*)(?:\n\s*(\S[^\n]*))?`;

const noteColumns = {
	id: notes.id,
	content: notes.content,
	createdAt: notes.createdAt,
	updatedAt: notes.updatedAt,
	deletedAt: notes.deletedAt
};

/** A nota `id`, desde que seja desta pessoa */
function ownNote(userId: string, id: string): SQL | undefined {
	return and(eq(notes.id, id), eq(notes.userId, userId));
}

/** Uma das duas primeiras linhas com texto, já cortada no banco (só ela viaja até o servidor) */
function summaryLine(group: 1 | 2) {
	return sql<
		string | null
	>`left((regexp_match(${notes.content}, ${SUMMARY_PATTERN}))[${sql.raw(String(group))}], ${SUMMARY_MAX_LENGTH})`;
}

/**
 * Na busca com LIKE/ILIKE, `%` e `_` são curingas e `\` é o caractere de escape.
 * Escapados, eles valem como texto: buscar "100%" encontra só "100%".
 */
export function escapeLikePattern(text: string): string {
	return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/**
 * Lista (ou busca) as notas ativas ou as da lixeira, com os totais de cada aba.
 * Antes, apaga de vez o que está na lixeira há mais de 30 dias (limpeza preguiçosa:
 * acontece quando a lista é pedida, sem tarefa agendada).
 */
export async function listNotes(
	userId: string,
	options: { trash: boolean; query: string }
): Promise<{ notes: NoteSummary[]; counts: NoteCounts }> {
	const filters = [
		eq(notes.userId, userId),
		options.trash ? isNotNull(notes.deletedAt) : isNull(notes.deletedAt)
	];
	if (options.query) {
		filters.push(ilike(notes.content, `%${escapeLikePattern(options.query)}%`));
	}

	// Os três comandos vão juntos, numa transação só: uma ida ao banco em vez de três,
	// e a lista e os totais já enxergam a lixeira depois da limpeza.
	const [, rows, countRows] = await db.batch([
		db
			.delete(notes)
			.where(
				and(
					eq(notes.userId, userId),
					lte(notes.deletedAt, sql`now() - make_interval(days => ${TRASH_RETENTION_DAYS})`)
				)
			),
		db
			.select({
				id: notes.id,
				title: summaryLine(1),
				preview: summaryLine(2),
				updatedAt: notes.updatedAt,
				deletedAt: notes.deletedAt
			})
			.from(notes)
			.where(and(...filters))
			// Notas: a última editada primeiro. Lixeira: a última apagada primeiro.
			// O id desempata, para a ordem nunca mudar sozinha entre duas cargas.
			.orderBy(options.trash ? desc(notes.deletedAt) : desc(notes.updatedAt), asc(notes.id)),
		db
			.select({
				notes: sql<number>`count(*) filter (where ${notes.deletedAt} is null)`.mapWith(Number),
				trash: sql<number>`count(*) filter (where ${notes.deletedAt} is not null)`.mapWith(Number)
			})
			.from(notes)
			.where(eq(notes.userId, userId))
	]);

	return {
		notes: rows.map((row) => ({
			...row,
			title: row.title?.trim() ?? '',
			preview: row.preview?.trim() ?? ''
		})),
		counts: countRows[0] ?? { notes: 0, trash: 0 }
	};
}

export type StorageUsage = {
	/** Quantas notas a pessoa tem, inclusive na lixeira */
	notes: number;
	/** Bytes de texto de todas as notas da pessoa, menos a nota `noteId` */
	otherBytes: number;
	/** Bytes de texto da nota `noteId` (0 se não foi pedida ou não existe) */
	noteBytes: number;
};

/**
 * Espaço que a pessoa já ocupa (para conferir os limites antes de criar ou salvar).
 * `octet_length` lê só o tamanho guardado junto com o texto, sem ler nem descompactar o
 * texto em si: é barato mesmo com notas grandes. Já `char_length` precisaria ler tudo.
 */
export async function getStorageUsage(
	userId: string,
	noteId: string | null = null
): Promise<StorageUsage> {
	const bytes = sql`octet_length(${notes.content})`;
	const [usage] = await db
		.select({
			notes: sql<number>`count(*)::int`,
			otherBytes: sql<number>`coalesce(sum(${bytes}) FILTER (WHERE ${notes.id} IS DISTINCT FROM ${noteId}), 0)::int`,
			noteBytes: sql<number>`coalesce(sum(${bytes}) FILTER (WHERE ${notes.id} = ${noteId}), 0)::int`
		})
		.from(notes)
		.where(eq(notes.userId, userId));
	return usage ?? { notes: 0, otherBytes: 0, noteBytes: 0 };
}

export async function createNote(userId: string, content: string): Promise<Note> {
	const [note] = await db.insert(notes).values({ userId, content }).returning(noteColumns);
	if (!note) throw new Error('insert returned no row');
	return note;
}

/** A nota (ativa ou na lixeira), ou `null` se não existe ou é de outra pessoa */
export async function getNote(userId: string, id: string): Promise<Note | null> {
	const [note] = await db.select(noteColumns).from(notes).where(ownNote(userId, id));
	return note ?? null;
}

export type SaveResult =
	{ status: 'saved'; note: Note } | { status: 'conflict' } | { status: 'not_found' };

/**
 * Salva o texto se a nota ainda está na versão que o navegador carregou (`version` =
 * `updatedAt` de quando ela foi lida). Isso se chama controle de concorrência otimista:
 * em vez de travar a nota enquanto alguém edita, confere na hora de gravar se ninguém
 * gravou antes. Conferir e gravar é um comando só, então dois salvamentos ao mesmo tempo
 * com a mesma versão não passam os dois: o banco aplica um, e o outro já não encontra a versão.
 */
export async function saveNote(
	userId: string,
	id: string,
	content: string,
	version: Date
): Promise<SaveResult> {
	const [note] = await db
		.update(notes)
		.set({ content, updatedAt: sql`now()` })
		.where(and(ownNote(userId, id), isNull(notes.deletedAt), eq(notes.updatedAt, version)))
		.returning(noteColumns);
	if (note) return { status: 'saved', note };

	// Nada foi gravado: descobre por quê. Se a nota existe e está ativa, a versão era velha.
	const [current] = await db
		.select({ deletedAt: notes.deletedAt })
		.from(notes)
		.where(ownNote(userId, id));
	return current && current.deletedAt === null ? { status: 'conflict' } : { status: 'not_found' };
}

export type TrashResult =
	{ status: 'trashed'; note: Note } | { status: 'purged' } | { status: 'not_found' };

/**
 * Move a nota para a lixeira. Uma nota em branco (só espaços e quebras de linha)
 * é apagada de vez: não há nada para restaurar, e a lixeira não se enche de notas vazias.
 */
export async function trashNote(userId: string, id: string): Promise<TrashResult> {
	const purged = await db
		.delete(notes)
		.where(
			and(
				ownNote(userId, id),
				isNull(notes.deletedAt),
				// `!~`: não combina com a expressão regular `\S` = não tem nenhum caractere visível
				sql`${notes.content} !~ ${String.raw`\S`}`
			)
		)
		.returning({ id: notes.id });
	if (purged.length > 0) return { status: 'purged' };

	const [note] = await db
		.update(notes)
		.set({ deletedAt: sql`now()` })
		.where(and(ownNote(userId, id), isNull(notes.deletedAt)))
		.returning(noteColumns);
	return note ? { status: 'trashed', note } : { status: 'not_found' };
}

/**
 * Tira a nota da lixeira. O `updatedAt` não muda: a nota volta para o lugar dela na lista,
 * e a versão continua a mesma para quem a tinha aberta.
 */
export async function restoreNote(userId: string, id: string): Promise<Note | null> {
	const [note] = await db
		.update(notes)
		.set({ deletedAt: null })
		.where(and(ownNote(userId, id), isNotNull(notes.deletedAt)))
		.returning(noteColumns);
	return note ?? null;
}

/**
 * Apaga de vez uma nota que está na lixeira. Só funciona na lixeira (`deleted_at` preenchido):
 * uma nota ativa nunca é apagada de vez por engano, nem se o pedido vier repetido.
 * `true` se a nota foi apagada.
 */
export async function purgeNote(userId: string, id: string): Promise<boolean> {
	const purged = await db
		.delete(notes)
		.where(and(ownNote(userId, id), isNotNull(notes.deletedAt)))
		.returning({ id: notes.id });
	return purged.length > 0;
}

/**
 * Esvazia a lixeira: apaga de vez todas as notas da pessoa que estão nela, num comando só.
 * Devolve quantas foram apagadas.
 */
export async function emptyTrash(userId: string): Promise<number> {
	const purged = await db
		.delete(notes)
		.where(and(eq(notes.userId, userId), isNotNull(notes.deletedAt)))
		.returning({ id: notes.id });
	return purged.length;
}
