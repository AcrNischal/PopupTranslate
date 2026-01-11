document.addEventListener('DOMContentLoaded', () => {
    const languageSelect = document.getElementById('targetLanguage');
    const autoTranslateToggle = document.getElementById('autoTranslate');

    function applyTheme(theme) {
        const isDark = theme === 'dark' || (theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
        if (isDark) {
            document.body.classList.add('dark-mode');
        } else {
            document.body.classList.remove('dark-mode');
        }
    }

    // Load settings
    chrome.storage.sync.get(['targetLanguage', 'autoTranslate', 'theme'], (result) => {
        if (result.targetLanguage) languageSelect.value = result.targetLanguage;
        if (result.autoTranslate !== undefined) autoTranslateToggle.checked = result.autoTranslate;
        else autoTranslateToggle.checked = true;

        applyTheme(result.theme || 'auto');
    });

    // Save on change
    languageSelect.addEventListener('change', () => {
        chrome.storage.sync.set({ targetLanguage: languageSelect.value }, () => {
            console.log('Language saved:', languageSelect.value);
        });
    });

    autoTranslateToggle.addEventListener('change', () => {
        chrome.storage.sync.set({ autoTranslate: autoTranslateToggle.checked }, () => {
            console.log('Auto-translate saved:', autoTranslateToggle.checked);
        });
    });

    document.getElementById('openOptions').addEventListener('click', () => {
        if (chrome.runtime.openOptionsPage) {
            chrome.runtime.openOptionsPage();
        } else {
            window.open(chrome.runtime.getURL('options.html'));
        }
    });
});
