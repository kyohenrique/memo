// Texto, no idioma atual, para cada código de erro da API.
import type { FieldErrorCode } from './api.js';
import type { ClientError } from './api-client.js';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './auth.js';
import { formatNumber } from './format.js';
import {
	MAX_NOTE_LENGTH,
	MAX_NOTES_PER_USER,
	MAX_STORAGE_BYTES,
	TRASH_RETENTION_DAYS
} from './notes.js';
import { m } from './paraglide/messages.js';
import { getLocale } from './paraglide/runtime.js';

function fieldErrorMessage(code: FieldErrorCode): string {
	switch (code) {
		case 'INVALID_EMAIL':
			return m.api_error_invalid_email();
		case 'PASSWORD_TOO_SHORT':
			return m.api_error_password_too_short({ min: PASSWORD_MIN_LENGTH });
		case 'PASSWORD_TOO_LONG':
			return m.api_error_password_too_long({ max: PASSWORD_MAX_LENGTH });
		case 'NOTE_TOO_LONG':
			return m.api_error_note_too_long({ max: formatNumber(MAX_NOTE_LENGTH, getLocale()) });
	}
}

export function errorMessage(error: ClientError): string {
	const { fields } = error;
	const fieldError =
		fields?.email ??
		fields?.password ??
		fields?.currentPassword ??
		fields?.newPassword ??
		fields?.content;
	if (fieldError) return fieldErrorMessage(fieldError);

	switch (error.code) {
		case 'INVALID_CREDENTIALS':
			return m.api_error_invalid_credentials();
		case 'EMAIL_TAKEN':
			return m.api_error_email_taken();
		case 'RATE_LIMITED':
			return m.api_error_rate_limited();
		case 'NOTE_NOT_FOUND':
			return m.api_error_note_not_found();
		case 'WRONG_PASSWORD':
			return m.api_error_wrong_password();
		case 'NOTE_LIMIT_REACHED':
			return m.api_error_note_limit({
				max: formatNumber(MAX_NOTES_PER_USER, getLocale()),
				days: TRASH_RETENTION_DAYS
			});
		case 'STORAGE_LIMIT_REACHED':
			return m.api_error_storage_limit({
				max: formatNumber(MAX_STORAGE_BYTES / 1_000_000, getLocale()),
				days: TRASH_RETENTION_DAYS
			});
		case 'NETWORK_ERROR':
			return m.api_error_network();
		default:
			return m.api_error_unexpected();
	}
}
