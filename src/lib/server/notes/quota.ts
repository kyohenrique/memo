// Limites de espaço por pessoa: no máximo MAX_NOTES_PER_USER notas e MAX_STORAGE_BYTES de
// texto no total, contando a lixeira. Conferidos antes de criar e de salvar uma nota.
//
// A conferência e a gravação são dois comandos separados: dois salvamentos ao mesmo tempo
// podem passar juntos do limite por, no máximo, o tamanho de uma nota. Tudo bem: o limite
// existe para impedir que alguém encha o banco, não para contar cada byte.
import type { ApiErrorCode } from '#lib/api.js';
import { MAX_NOTES_PER_USER, MAX_STORAGE_BYTES } from '#lib/notes.js';
import type { StorageUsage } from './queries.js';

const encoder = new TextEncoder();

/** Tamanho do texto em bytes (UTF-8), o mesmo que o `octet_length` do banco */
export function utf8Length(text: string): number {
	return encoder.encode(text).byteLength;
}

/** Cabe mais uma nota com este texto? Devolve o código do erro, ou `null` se cabe. */
export function createQuotaError(usage: StorageUsage, content: string): ApiErrorCode | null {
	if (usage.notes >= MAX_NOTES_PER_USER) return 'NOTE_LIMIT_REACHED';
	if (usage.otherBytes + utf8Length(content) > MAX_STORAGE_BYTES) return 'STORAGE_LIMIT_REACHED';
	return null;
}

/**
 * Cabe salvar este texto na nota? Diminuir sempre pode, mesmo acima do limite: quem passou
 * dele (por exemplo, se o limite baixar um dia) consegue apagar texto para voltar a caber.
 */
export function saveQuotaError(usage: StorageUsage, content: string): ApiErrorCode | null {
	const bytes = utf8Length(content);
	if (bytes <= usage.noteBytes) return null;
	return usage.otherBytes + bytes > MAX_STORAGE_BYTES ? 'STORAGE_LIMIT_REACHED' : null;
}
