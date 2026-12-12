// Tema: "system" segue o sistema operacional; "light" e "dark" são escolhas manuais.
// A escolha manual fica no localStorage e vira o atributo data-theme do <html>.
// O script em src/app.html aplica a escolha antes da página aparecer.

export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_STORAGE_KEY = 'memo-theme';

export function readThemePreference(): ThemePreference {
	try {
		const stored = localStorage.getItem(THEME_STORAGE_KEY);
		return stored === 'light' || stored === 'dark' ? stored : 'system';
	} catch {
		// localStorage pode estar bloqueado (modo privado, iframes)
		return 'system';
	}
}

export function applyThemePreference(preference: ThemePreference): void {
	const root = document.documentElement;

	if (preference === 'system') {
		delete root.dataset.theme;
	} else {
		root.dataset.theme = preference;
	}

	try {
		if (preference === 'system') localStorage.removeItem(THEME_STORAGE_KEY);
		else localStorage.setItem(THEME_STORAGE_KEY, preference);
	} catch {
		// Sem localStorage, o tema vale só até recarregar a página
	}
}
