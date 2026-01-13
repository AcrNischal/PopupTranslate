// Content Script for Auto Translate

let popupContainer = null;
let shadowRoot = null;
let currentSelection = null;
let isTranslating = false;

// Styles for the popup
const styles = `
.at-popup {
  position: absolute;
  z-index: 2147483647;
  background: rgba(255, 255, 255, 0.95);
  backdrop-filter: blur(10px);
  border-radius: 12px;
  box-shadow: 0 10px 25px rgba(0,0,0,0.15), 0 2px 10px rgba(0,0,0,0.05);
  padding: 16px;
  max-width: 320px;
  min-width: 150px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 14px;
  line-height: 1.5;
  color: #2c3e50;
  border: 1px solid rgba(255,255,255,0.5);
  animation: fadeIn 0.25s cubic-bezier(0.16, 1, 0.3, 1);
  box-sizing: border-box;
}

.at-popup-content {
  margin-bottom: 0;
}

.at-loading {
  color: #7f8c8d;
  font-size: 0.9em;
  display: flex;
  align-items: center;
  gap: 8px;
}

.at-loading::after {
  content: '';
  width: 12px;
  height: 12px;
  border: 2px solid #ddd;
  border-top-color: #3498db;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

.at-error {
    color: #e74c3c;
    font-weight: 500;
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(8px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* Scrollbar for long content */
.at-popup::-webkit-scrollbar {
  width: 4px;
}
.at-popup::-webkit-scrollbar-track {
  background: transparent;
}
.at-popup::-webkit-scrollbar-thumb {
  background: #ccc;
  border-radius: 4px;
}

/* Dark Mode Styles for Content Popup */
.at-dark .at-popup {
  background: rgba(30, 30, 30, 0.95);
  border-color: rgba(255, 255, 255, 0.1);
  color: #e0e0e0;
  box-shadow: 0 10px 25px rgba(0,0,0,0.5), 0 2px 10px rgba(0,0,0,0.3);
}

.at-dark .at-loading {
  color: #aaa;
}

.at-dark .at-loading::after {
  border-color: #555;
  border-top-color: #64b5f6;
}

.at-dark .at-popup-content div {
    color: #e0e0e0 !important;
}

.at-dark .at-popup-content span[style*="color: #1976d2"] {
    color: #90caf9 !important;
}

.at-dark .at-popup-content div[style*="border-top"] {
     border-top-color: #444 !important;
}

.at-header-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
}

.at-translation-text {
  flex: 1;
}

.at-copy-btn {
  background: none;
  border: none;
  cursor: pointer;
  padding: 4px;
  border-radius: 4px;
  color: #bdc3c7;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
  opacity: 0.7;
}

.at-copy-btn:hover {
  background-color: #f0f2f5;
  color: #1976d2;
  opacity: 1;
}

.at-dark .at-copy-btn:hover {
  background-color: #333;
  color: #64b5f6;
}

.at-copy-icon {
  width: 16px;
  height: 16px;
}
`;

function createPopup() {
    if (popupContainer) return;

    popupContainer = document.createElement('div');
    popupContainer.id = 'auto-translate-host';
    // Use attachShadow to isolate styles
    shadowRoot = popupContainer.attachShadow({ mode: 'open' });

    // Add styles
    const styleEl = document.createElement('style');
    styleEl.textContent = styles;
    shadowRoot.appendChild(styleEl);

    // Add container for popup content
    const contentWrapper = document.createElement('div');
    contentWrapper.id = 'at-wrapper';
    shadowRoot.appendChild(contentWrapper);

    document.body.appendChild(popupContainer);
}

function showPopup(x, y, content, loadingText = null) {
    createPopup();
    const wrapper = shadowRoot.getElementById('at-wrapper');

    if (loadingText) {
        wrapper.innerHTML = `<div class="at-popup"><div class="at-loading">${loadingText}</div></div>`;
    } else {
        wrapper.innerHTML = `<div class="at-popup"><div class="at-popup-content">${content}</div></div>`;
    }

    const popup = wrapper.firstChild;

    // Positioning logic
    const rect = popup.getBoundingClientRect();

    // Adjust if going off screen
    let top = y - rect.height - 10;
    let left = x;

    if (top < 0) {
        top = y + 20; // Show below if not enough space above
    }

    if (left + rect.width > window.innerWidth) {
        left = window.innerWidth - rect.width - 10;
    }

    if (left < 10) {
        left = 10;
    }

    popup.style.top = `${top + window.scrollY}px`;
    popup.style.left = `${left + window.scrollX}px`;
}

function hidePopup() {
    if (popupContainer && shadowRoot) {
        const wrapper = shadowRoot.getElementById('at-wrapper');
        if (wrapper) wrapper.innerHTML = '';
    }
}

function handleSelection() {
    setTimeout(() => {
        const selection = window.getSelection();
        const text = selection.toString().trim();
        const wordCount = text.length > 0 ? text.split(/\s+/).length : 0;

        // Check if selection exists
        if (wordCount > 0) {
            // Removed the check: if (text.split(/\s+/).length <= 1) return;

            currentSelection = text;

            // Get settings first
            chrome.storage.sync.get(['autoTranslate', 'targetLanguage', 'theme'], (result) => {
                if (chrome.runtime.lastError) {
                    console.error("Storage Error:", chrome.runtime.lastError);
                    return;
                }

                const autoTranslate = result ? result.autoTranslate : true; // Default true if storage fails or empty
                if (autoTranslate === false) return;

                const targetLang = (result && result.targetLanguage) ? result.targetLanguage : 'en';
                const theme = (result && result.theme) ? result.theme : 'auto';

                // Calculate position
                const range = selection.getRangeAt(0);
                const rect = range.getBoundingClientRect();
                const x = rect.left + (rect.width / 2);
                const y = rect.top;

                // Show loading
                const loadingText = wordCount === 1 ? 'Searching Meaning...' : 'Translating...';
                showPopup(x, y, '', loadingText);

                // Apply theme
                const wrapper = shadowRoot.getElementById('at-wrapper');
                const isDark = theme === 'dark' || (theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
                if (isDark) {
                    wrapper.classList.add('at-dark');
                } else {
                    wrapper.classList.remove('at-dark');
                }

                isTranslating = true;

                // Request translation
                chrome.runtime.sendMessage({
                    action: 'translate',
                    text: text,
                    targetLang: targetLang,
                    isSingleWord: wordCount === 1
                }, (response) => {
                    isTranslating = false;

                    // Check for runtime errors (like connection issues)
                    if (chrome.runtime.lastError) {
                        console.error("Runtime Error:", chrome.runtime.lastError);
                        const wrapper = shadowRoot.getElementById('at-wrapper');
                        if (wrapper) wrapper.innerHTML = `<div class="at-popup"><div class="at-error">Connection Error: ${chrome.runtime.lastError.message}</div></div>`;
                        return;
                    }

                    if (response && response.success) {
                        // Matched font style to be closer to meaning (size 1em, color #333, normal weight)
                        let content = `
                            <div class="at-header-row">
                                <div class="at-translation-text" style="font-size: 1em; color: #333; margin-bottom: 4px;">${response.translation}</div>
                                <button class="at-copy-btn" title="Copy translation">
                                    <svg class="at-copy-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                                    </svg>
                                </button>
                            </div>
                        `;

                        // Show Definitions (Meanings) - Priority
                        if (response.definitions) {
                            content += `<div style="margin-top: 8px; font-size: 0.9em; color: #333;">`;
                            response.definitions.slice(0, 2).forEach(group => { // Limit to 2 parts of speech
                                content += `<div style="margin-bottom: 4px;"><span style="font-weight: 600; color: #1976d2; font-style: italic;">${group.pos}</span>`;
                                if (group.entry && group.entry.length > 0) {
                                    // entry[0] is definition
                                    content += `<div style="margin-left: 8px; color: #555;">• ${group.entry[0][0]}</div>`;
                                }
                                content += `</div>`;
                            });
                            content += `</div>`;
                        }

                        // Show Dictionary (Synonyms) - Secondary
                        if (response.dictionary && !response.definitions) {
                            content += `<div style="margin-top: 8px; font-size: 0.9em; color: #555;">`;
                            response.dictionary.forEach(entry => {
                                content += `<div style="margin-bottom: 4px;"><span style="font-style: italic; color: #7f8c8d;">${entry.pos}</span>: ${entry.terms.slice(0, 3).join(', ')}</div>`;
                            });
                            content += `</div>`;
                        }


                        // Secondary translation (English)
                        if (response.secondaryTranslation) {
                            content += `<div style="margin-top: 8px; border-top: 1px solid #eee; padding-top: 6px;">`;
                            content += `<div style="font-size: 0.85em; color: #999; margin-bottom: 2px;">English:</div>`;
                            content += `<div style="color: #333;">${response.secondaryTranslation}</div>`;
                            content += `</div>`;
                        }

                        showPopup(x, y, content);

                        // Attach Copy Listener
                        setTimeout(() => {
                            const wrapper = shadowRoot.getElementById('at-wrapper');
                            const copyBtn = wrapper.querySelector('.at-copy-btn');
                            if (copyBtn) {
                                copyBtn.addEventListener('click', (e) => {
                                    e.stopPropagation();
                                    navigator.clipboard.writeText(response.translation).then(() => {
                                        // Visual feedback
                                        copyBtn.style.color = '#27ae60';
                                        setTimeout(() => {
                                            copyBtn.style.color = ''; // Reset
                                        }, 1500);
                                    });
                                });
                            }
                        }, 0);

                    } else {
                        showPopup(x, y, `<span class="at-error">Error: ${response ? response.error : 'Unknown'}</span>`);
                    }
                });
            });
        }
    }, 10);
}

// Event Listeners
document.addEventListener('mouseup', (e) => {
    // If clicking inside our popup, ignore
    if (popupContainer && popupContainer.contains(e.target)) return;

    // Check selection
    handleSelection();
});

document.addEventListener('keyup', (e) => {
    // Check selection on keyup (shift+arrow etc)
    if (e.key === 'Shift' || e.key.startsWith('Arrow')) {
        handleSelection();
    }
});

// Auto-dismiss logic
document.addEventListener('mousedown', (e) => {
    // If clicking outside popup, hide it
    if (popupContainer && !popupContainer.contains(e.target)) {
        // Also check if clicking inside shadow dom (harder to detect from outside event)
        // But we attached event to document, so e.target is usually outside shadow dom unless composed.
        // Actually, if we click outside the text selection, the selection is usually cleared by browser.
        // We should just hide popup if the selection is cleared or changed.
        hidePopup();
    }
});

document.addEventListener('selectionchange', () => {
    const selection = window.getSelection();
    if (selection.type === 'Caret' || selection.toString().trim().length === 0) {
        if (!isTranslating) {
            hidePopup();
        }
    }
});
