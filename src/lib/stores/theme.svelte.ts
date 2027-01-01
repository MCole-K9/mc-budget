import { browser } from '$app/env';

type Theme = 'light' | 'dark';

function applyTheme(theme: Theme) {
	document.documentElement.setAttribute('data-theme', theme);
	// The title bar of the installed app; app.html holds its two colors
	const titleBar = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
	if (titleBar) titleBar.content = titleBar.dataset[theme] ?? '';
}

class ThemeStore {
	current = $state<Theme>('light');

	constructor() {
		if (browser) {
			const stored = localStorage.getItem('theme') as Theme | null;
			const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
			this.current = stored || (prefersDark ? 'dark' : 'light');
			applyTheme(this.current);
		}
	}

	set(value: Theme) {
		this.current = value;
		if (browser) {
			localStorage.setItem('theme', value);
			applyTheme(value);
		}
	}

	toggle() {
		this.set(this.current === 'light' ? 'dark' : 'light');
	}
}

export const theme = new ThemeStore();
