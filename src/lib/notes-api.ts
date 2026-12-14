// Chamadas à API das notas a partir do navegador.
// O JSON não tem tipo "data": as datas chegam como texto (ISO 8601) e viram Date aqui.
import { resolve } from '$app/paths';
import { apiRequest, type ApiResult } from './api-client.js';
import type { Note, NoteCounts, NoteSummary } from './notes.js';

type Json<T> = {
	[K in keyof T]: T[K] extends Date ? string : T[K] extends Date | null ? string | null : T[K];
};

export type NoteList = { notes: NoteSummary[]; counts: NoteCounts };

function toDate(value: string | null): Date | null {
	return value === null ? null : new Date(value);
}

function toNote(json: Json<Note>): Note {
	return {
		...json,
		createdAt: new Date(json.createdAt),
		updatedAt: new Date(json.updatedAt),
		deletedAt: toDate(json.deletedAt)
	};
}

function toSummary(json: Json<NoteSummary>): NoteSummary {
	return { ...json, updatedAt: new Date(json.updatedAt), deletedAt: toDate(json.deletedAt) };
}

/** Converte os dados de uma resposta de sucesso, mantendo os erros como estão */
function mapResult<T, U>(result: ApiResult<T>, map: (data: T) => U): ApiResult<U> {
	return result.ok ? { ok: true, data: map(result.data) } : result;
}

const noteUrl = (id: string) => resolve('/api/notes/[id]', { id });

export async function fetchNoteList(trash: boolean, query: string): Promise<ApiResult<NoteList>> {
	const params = new URLSearchParams({ trash: trash ? '1' : '0' });
	if (query) params.set('q', query);
	const result = await apiRequest<{ notes: Json<NoteSummary>[]; counts: NoteCounts }>(
		`${resolve('/api/notes')}?${params}`,
		'GET'
	);
	return mapResult(result, (data) => ({ notes: data.notes.map(toSummary), counts: data.counts }));
}

export async function fetchNote(id: string, fetchFn?: typeof fetch): Promise<ApiResult<Note>> {
	const result = await apiRequest<{ note: Json<Note> }>(noteUrl(id), 'GET', undefined, fetchFn);
	return mapResult(result, (data) => toNote(data.note));
}

export async function createNote(): Promise<ApiResult<Note>> {
	const result = await apiRequest<{ note: Json<Note> }>(resolve('/api/notes'), 'POST', {});
	return mapResult(result, (data) => toNote(data.note));
}

/** Salva o texto; `version` é o `updatedAt` da versão carregada (409 se a nota mudou desde então) */
export async function saveNote(
	id: string,
	content: string,
	version: Date
): Promise<ApiResult<Note>> {
	const result = await apiRequest<{ note: Json<Note> }>(noteUrl(id), 'PUT', {
		content,
		updatedAt: version.toISOString()
	});
	return mapResult(result, (data) => toNote(data.note));
}

/** Move para a lixeira. `null` = a nota estava em branco e foi apagada de vez (204). */
export async function trashNote(id: string): Promise<ApiResult<Note | null>> {
	const result = await apiRequest<{ note: Json<Note> } | undefined>(noteUrl(id), 'DELETE');
	return mapResult(result, (data) => (data ? toNote(data.note) : null));
}

export async function restoreNote(id: string): Promise<ApiResult<Note>> {
	const result = await apiRequest<{ note: Json<Note> }>(
		resolve('/api/notes/[id]/restore', { id }),
		'POST'
	);
	return mapResult(result, (data) => toNote(data.note));
}

/** Apaga de vez uma nota que está na lixeira (204) */
export async function purgeNote(id: string): Promise<ApiResult<undefined>> {
	return apiRequest<undefined>(resolve('/api/notes/[id]/permanent', { id }), 'DELETE');
}

/** Esvazia a lixeira. Devolve quantas notas foram apagadas de vez. */
export async function emptyTrash(): Promise<ApiResult<number>> {
	const result = await apiRequest<{ deleted: number }>(resolve('/api/trash'), 'DELETE');
	return mapResult(result, (data) => data.deleted);
}
