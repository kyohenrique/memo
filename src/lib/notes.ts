// Regras das notas que valem no cliente e no servidor.

export type Note = {
	id: string;
	content: string;
	createdAt: Date;
	updatedAt: Date;
	/** null = nota ativa; uma data = está na lixeira desde então */
	deletedAt: Date | null;
};

/** Item da lista: só o que a tela mostra, sem o texto inteiro da nota */
export type NoteSummary = {
	id: string;
	/** Primeira linha não vazia ('' = nota sem título) */
	title: string;
	/** Segunda linha não vazia */
	preview: string;
	updatedAt: Date;
	deletedAt: Date | null;
};

export type NoteCounts = {
	notes: number;
	trash: number;
};

export const MAX_NOTE_LENGTH = 100_000;

/** Notas há mais tempo que isso na lixeira são apagadas de vez */
export const TRASH_RETENTION_DAYS = 30;

// Limites de espaço por pessoa, contando também as notas da lixeira. Protegem o banco grátis
// (1 GB para todo mundo) de uma conta que tente enchê-lo.

/** Quantas notas uma pessoa pode ter */
export const MAX_NOTES_PER_USER = 1000;

/**
 * Total de texto de todas as notas, em bytes (UTF-8): 5 MB. Em português dá quase 5 milhões
 * de caracteres (letras sem acento ocupam 1 byte; as acentuadas, 2).
 */
export const MAX_STORAGE_BYTES = 5_000_000;

/** As `count` primeiras linhas não vazias, sem espaços nas pontas. */
function firstNonEmptyLines(content: string, count: number): string[] {
	const lines: string[] = [];
	let start = 0;

	// Percorre linha a linha e para cedo: notas podem ter até 100.000 caracteres
	while (lines.length < count && start <= content.length) {
		const end = content.indexOf('\n', start);
		const line = content.slice(start, end === -1 ? undefined : end).trim();
		if (line) lines.push(line);
		if (end === -1) break;
		start = end + 1;
	}

	return lines;
}

/** Título = primeira linha não vazia ('' se a nota estiver vazia). */
export function getNoteTitle(content: string): string {
	return firstNonEmptyLines(content, 1)[0] ?? '';
}

/** Prévia na lista = segunda linha não vazia. */
export function getNotePreview(content: string): string {
	return firstNonEmptyLines(content, 2)[1] ?? '';
}

export function countWords(content: string): number {
	const text = content.trim();
	return text ? text.split(/\s+/).length : 0;
}
