import { useEffect, useState } from 'react';

const storageKey = 'mawjood.portal.preferences.v1';
const languages = ['ar', 'en'];
const themes = ['light', 'dark'];

function readStorage(key) {
    try {
        return window.localStorage.getItem(key);
    } catch {
        return null;
    }
}

function readPreferences() {
    try {
        return JSON.parse(readStorage(storageKey)) ?? {};
    } catch {
        return {};
    }
}

export function rememberLanguage(language) {
    try {
        window.localStorage.setItem(storageKey, JSON.stringify({ ...readPreferences(), language }));
    } catch {
        // The destination URL also carries the language.
    }
}

export default function usePortalPreferences({ defaultLanguage, defaultTheme, legacyThemeKey }) {
    const [preferences] = useState(readPreferences);
    const [language, setLanguage] = useState(() => {
        const requested = new URLSearchParams(window.location.search).get('lang');
        return [preferences.language, requested, readStorage('mawjood.admin.lang')]
            .find(value => languages.includes(value)) ?? defaultLanguage;
    });
    const [theme, setTheme] = useState(() => {
        return [preferences.theme, legacyThemeKey ? readStorage(legacyThemeKey) : null]
            .find(value => themes.includes(value)) ?? defaultTheme;
    });

    useEffect(() => {
        document.documentElement.lang = language;
        document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';

        try {
            window.localStorage.setItem(storageKey, JSON.stringify({ language, theme }));
        } catch {
            // The controls still work while storage is unavailable.
        }

        const url = new URL(window.location.href);
        if (url.searchParams.has('lang') && url.searchParams.get('lang') !== language) {
            url.searchParams.set('lang', language);
            window.history.replaceState(window.history.state, '', url);
        }
    }, [language, theme]);

    return { language, setLanguage, theme, setTheme };
}
