// Validação da entrada com Zod: o servidor nunca confia no que o navegador manda.
import { z } from 'zod';
import type { FieldErrors } from '#lib/api.js';
import { EMAIL_MAX_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '#lib/auth.js';

// E-mail normalizado (sem espaços nas pontas, em minúsculas) antes de conferir o formato.
// Assim "Ana@Example.com " e "ana@example.com" são a mesma conta.
const email = z.string().trim().toLowerCase().max(EMAIL_MAX_LENGTH).pipe(z.email());

export const signupSchema = z.object({
	email,
	password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH)
});

// No login o tamanho mínimo não é conferido: senha curta é só uma senha errada,
// e a resposta continua sendo o erro genérico.
export const loginSchema = z.object({
	email,
	password: z.string().max(PASSWORD_MAX_LENGTH)
});

/** Converte os problemas do Zod nos códigos de campo da API */
export function toFieldErrors(error: z.ZodError): FieldErrors {
	const fields: FieldErrors = {};
	for (const issue of error.issues) {
		const field = issue.path[0];
		if (field === 'email') {
			fields.email ??= 'INVALID_EMAIL';
		} else if (field === 'password' || field === 'currentPassword' || field === 'newPassword') {
			fields[field] ??= issue.code === 'too_big' ? 'PASSWORD_TOO_LONG' : 'PASSWORD_TOO_SHORT';
		}
	}
	return fields;
}

// Excluir a conta: como no login, o tamanho mínimo não é conferido (senha curta é só uma
// senha errada)
export const deleteAccountSchema = z.object({
	password: z.string().max(PASSWORD_MAX_LENGTH)
});

// Trocar a senha: a atual é conferida como no login (sem tamanho mínimo); a nova segue as
// regras do cadastro
export const changePasswordSchema = z.object({
	currentPassword: z.string().max(PASSWORD_MAX_LENGTH),
	newPassword: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH)
});

// Id de uma sessão na lista de aparelhos: o hash SHA-256 do token, em hexadecimal.
// Fora desse formato nem chega ao banco.
export const sessionIdSchema = z.string().regex(/^[0-9a-f]{64}$/);
