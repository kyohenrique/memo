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

/** Busca simples no texto, sem diferenciar maiúsculas de minúsculas. */
export function noteMatches(note: Note, query: string): boolean {
	const normalized = query.trim().toLocaleLowerCase();
	return normalized === '' || note.content.toLocaleLowerCase().includes(normalized);
}
