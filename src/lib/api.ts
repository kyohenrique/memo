// Formato dos erros da API, compartilhado entre o servidor e o navegador.
// A API responde só com códigos; quem mostra o texto (já traduzido) é o navegador.

export type ApiErrorCode =
	| 'INVALID_REQUEST' // o corpo não é JSON
	| 'INVALID_INPUT' // dados em formato errado (detalhes em `fields`)
	| 'INVALID_CREDENTIALS' // e-mail ou senha errados (de propósito, não diz qual dos dois)
	| 'EMAIL_TAKEN' // já existe uma conta com esse e-mail
	| 'UNAUTHORIZED' // precisa estar logado
	| 'RATE_LIMITED' // requisições demais: tentar de novo mais tarde
	| 'NOTE_NOT_FOUND' // a nota não existe, não é desta pessoa ou não está no estado certo
	| 'NOTE_CONFLICT' // a nota mudou no servidor depois que foi carregada
	| 'WRONG_PASSWORD' // a senha de confirmação (excluir a conta, trocar a senha) não confere
	| 'NOTE_LIMIT_REACHED' // a pessoa já tem o máximo de notas (contando a lixeira)
	| 'STORAGE_LIMIT_REACHED' // o texto de todas as notas passaria do limite de espaço
	| 'SESSION_NOT_FOUND'; // o aparelho já foi desconectado, não é desta pessoa ou é este navegador

export type FieldErrorCode =
	'INVALID_EMAIL' | 'PASSWORD_TOO_SHORT' | 'PASSWORD_TOO_LONG' | 'NOTE_TOO_LONG';

export type FieldErrors = Partial<
	Record<'email' | 'password' | 'currentPassword' | 'newPassword' | 'content', FieldErrorCode>
>;

/** Corpo de toda resposta de erro da API */
export type ApiErrorBody = {
	error: ApiErrorCode;
	fields?: FieldErrors;
};
