// Regras da conta, usadas no navegador (atributos do formulário) e no servidor (validação com Zod).

export const PASSWORD_MIN_LENGTH = 8;

// Alto o bastante para senhas de gerenciadores de senha; baixo o bastante para ninguém
// mandar um texto enorme só para deixar o servidor ocupado calculando o hash.
export const PASSWORD_MAX_LENGTH = 256;

// Tamanho máximo de um endereço de e-mail (RFC 5321)
export const EMAIL_MAX_LENGTH = 254;

/** Pessoa logada, como a API devolve (nunca inclui o hash da senha) */
export type AuthUser = {
	id: string;
	email: string;
};
