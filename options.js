document.addEventListener('DOMContentLoaded', () => {
    // Navigation Tabs
    const tabs = document.querySelectorAll('.nav-btn');
    const sections = document.querySelectorAll('.tab-content');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            // Remove active class from all
            tabs.forEach(t => t.classList.remove('active'));
            sections.forEach(s => s.classList.remove('active'));

            // Add active to current
            tab.classList.add('active');
            const targetId = tab.dataset.tab;
            document.getElementById(targetId).classList.add('active');
        });
    });

    // --- HISTORY LOGIC ---
    const historyList = document.getElementById('historyList');
    const clearBtn = document.getElementById('clearHistory');
    const searchInput = document.getElementById('historySearch');
    const dateInput = document.getElementById('historyDate');

    let currentHistory = []; // Store currently loaded history

    function renderHistory() {
        const filterText = searchInput.value.toLowerCase();
        const filterDate = dateInput.value; // YYYY-MM-DD

        const filtered = currentHistory.filter(item => {
            // Text Filter
            const matchesText = !filterText ||
                (item.original && item.original.toLowerCase().includes(filterText)) ||
                (item.translation && item.translation.toLowerCase().includes(filterText));

            // Date Filter
            let matchesDate = true;
            if (filterDate) {
                const itemDate = new Date(item.timestamp);
                // Compare YYYY-MM-DD
                const itemDateStr = itemDate.getFullYear() + '-' +
                    String(itemDate.getMonth() + 1).padStart(2, '0') + '-' +
                    String(itemDate.getDate()).padStart(2, '0');
                matchesDate = itemDateStr === filterDate;
            }

            return matchesText && matchesDate;
        });

        if (filtered.length === 0) {
            historyList.innerHTML = '<p class="empty-state">No matching history found.</p>';
            return;
        }

        historyList.innerHTML = '';
        filtered.forEach(item => {
            const div = document.createElement('div');
            div.className = 'history-item';

            const date = new Date(item.timestamp).toLocaleString();

            div.innerHTML = `
          <div class="h-header">
            <span>${item.lang.toUpperCase()}</span>
            <span>${date}</span>
          </div>
          <div class="h-original">${escapeHtml(item.original)}</div>
          <div class="h-translation">${escapeHtml(item.translation)}</div>
        `;
            historyList.appendChild(div);
        });
    }

    function loadHistory() {
        chrome.storage.local.get(['history'], (result) => {
            currentHistory = result.history || [];
            renderHistory();
        });
    }

    searchInput.addEventListener('input', renderHistory);
    dateInput.addEventListener('change', renderHistory);

    clearBtn.addEventListener('click', () => {
        if (confirm('Are you sure you want to clear your translation history?')) {
            chrome.storage.local.set({ history: [] }, () => {
                loadHistory();
            });
        }
    });

    loadHistory();

    // --- SETTINGS LOGIC ---
    const languageSelect = document.getElementById('optTargetLanguage');
    const themeSelect = document.getElementById('optTheme');
    const autoTranslateToggle = document.getElementById('optAutoTranslate');
    const historyEnabledToggle = document.getElementById('optHistoryEnabled');

    function applyTheme(theme) {
        const isDark = theme === 'dark' || (theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
        if (isDark) {
            document.body.classList.add('dark-mode');
        } else {
            document.body.classList.remove('dark-mode');
        }
    }

    // Load settings
    chrome.storage.sync.get(['targetLanguage', 'autoTranslate', 'historyEnabled', 'theme'], (result) => {
        if (result.targetLanguage) languageSelect.value = result.targetLanguage;

        const theme = result.theme || 'auto';
        themeSelect.value = theme;
        applyTheme(theme);

        if (result.autoTranslate !== undefined) autoTranslateToggle.checked = result.autoTranslate;
        else autoTranslateToggle.checked = true; // Default auto-translate ON

        if (result.historyEnabled !== undefined) historyEnabledToggle.checked = result.historyEnabled;
        else historyEnabledToggle.checked = false; // Default history OFF
    });

    // Save changes
    languageSelect.addEventListener('change', () => {
        chrome.storage.sync.set({ targetLanguage: languageSelect.value });
    });

    themeSelect.addEventListener('change', () => {
        const theme = themeSelect.value;
        chrome.storage.sync.set({ theme: theme });
        applyTheme(theme);
    });

    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        chrome.storage.sync.get(['theme'], (result) => {
            if (!result.theme || result.theme === 'auto') {
                applyTheme('auto');
            }
        });
    });

    autoTranslateToggle.addEventListener('change', () => {
        chrome.storage.sync.set({ autoTranslate: autoTranslateToggle.checked });
    });

    historyEnabledToggle.addEventListener('change', () => {
        chrome.storage.sync.set({ historyEnabled: historyEnabledToggle.checked });
    });

    // Helper
    function escapeHtml(text) {
        if (!text) return '';
        return text
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    // Refresh history if storage changes (listener)
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes.history) {
            loadHistory();
        }
    });
});
