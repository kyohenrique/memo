// A lista da barra lateral: as notas da aba atual (ou o resultado da busca) e os totais.
import type { ClientError } from './api-client.js';
import { fetchNoteList } from './notes-api.js';
import {
	getNotePreview,
	getNoteTitle,
	type Note,
	type NoteCounts,
	type NoteSummary
} from './notes.js';

export class NotesStore {
	/** `$state.raw`: a lista é sempre trocada inteira, nunca alterada item a item */
	items = $state.raw<NoteSummary[]>([]);
	counts = $state<NoteCounts>({ notes: 0, trash: 0 });
	/** De qual aba são os itens carregados (null = nada carregado ainda) */
	itemsAreTrash = $state<boolean | null>(null);
	/** Texto da busca já aplicado (a barra lateral espera a pessoa parar de digitar) */
	query = $state('');

	#trash = false;
	#lastQuery = '';
	#requestId = 0;
	#onError: (error: ClientError, retry: () => void) => void;

	constructor(onError: (error: ClientError, retry: () => void) => void) {
		this.#onError = onError;
	}

	/** Carrega a lista. Se outra carga começar antes desta terminar, esta resposta é ignorada. */
	async load(trash: boolean, query: string): Promise<void> {
		this.#trash = trash;
		this.#lastQuery = query;
		const requestId = ++this.#requestId;

		const result = await fetchNoteList(trash, query);
		if (requestId !== this.#requestId) return;

		if (!result.ok) {
			this.#onError(result.error, () => void this.reload());
			return;
		}
		this.items = result.data.notes;
		this.counts = result.data.counts;
		this.itemsAreTrash = trash;
	}

	/** Carrega de novo a mesma aba e a mesma busca (depois de criar, apagar ou restaurar) */
	reload(): Promise<void> {
		return this.load(this.#trash, this.#lastQuery);
	}

	/** Depois de salvar: título, prévia e data mudam na hora, e a nota sobe para o topo */
	applySaved(note: Note): void {
		if (this.itemsAreTrash !== false || !this.items.some((item) => item.id === note.id)) return;
		const summary: NoteSummary = {
			id: note.id,
			title: getNoteTitle(note.content),
			preview: getNotePreview(note.content),
			updatedAt: note.updatedAt,
			deletedAt: null
		};
		this.items = [summary, ...this.items.filter((item) => item.id !== note.id)];
	}
}
