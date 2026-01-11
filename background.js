// Background service worker

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'translate') {
        const text = request.text;
        const targetLang = request.targetLang;
        const isSingleWord = request.isSingleWord;

        if (!text) {
            sendResponse({ success: false, error: 'No text provided' });
            return true;
        }

        const fetchTranslation = (lang) => {
            // Add dt=bd for dictionary, dt=t for translation, dt=md for definitions
            const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${lang}&dt=t&dt=bd&dt=md&q=${encodeURIComponent(text)}`;
            return fetch(url)
                .then(response => response.json())
                .then(data => {
                    const result = { translation: null, dictionary: null, definitions: null };

                    // Translation
                    if (data && data[0] && data[0][0] && data[0][0][0]) {
                        result.translation = data[0].map(part => part[0]).join('');
                    }

                    // Dictionary (synonyms/terms) (usually at index 1)
                    if (data && data[1] && Array.isArray(data[1])) {
                        result.dictionary = data[1].map(entry => {
                            return {
                                pos: entry[0], // part of speech
                                terms: entry[1] // array of terms
                            };
                        });
                    }

                    // Definitions (usually at index 12)
                    if (data && data[12] && Array.isArray(data[12])) {
                        result.definitions = data[12].map(entry => {
                            return {
                                pos: entry[0],
                                entry: entry[1] // array of [definition, unique_id]
                            };
                        });
                    }

                    return result;
                });
        };

        // Always fetch target language
        const targetPromise = fetchTranslation(targetLang);

        // If single word and target is not English, fetch English too
        let englishPromise = Promise.resolve({ translation: null, dictionary: null, definitions: null });
        if (isSingleWord && targetLang !== 'en') {
            englishPromise = fetchTranslation('en');
        }

        Promise.all([targetPromise, englishPromise])
            .then(([targetResult, englishResult]) => {
                if (targetResult.translation) {
                    // Check if history is enabled
                    chrome.storage.sync.get(['historyEnabled'], (settings) => {
                        if (settings.historyEnabled) {
                            const historyItem = {
                                original: text,
                                translation: targetResult.translation,
                                lang: targetLang,
                                timestamp: Date.now()
                            };

                            // Save to history
                            chrome.storage.local.get(['history'], (result) => {
                                const history = result.history || [];
                                history.unshift(historyItem); // Add to beginning
                                // Limit history to 50 items
                                if (history.length > 50) {
                                    history.pop();
                                }
                                chrome.storage.local.set({ history: history });
                            });
                        }
                    });

                    sendResponse({
                        success: true,
                        translation: targetResult.translation,
                        dictionary: targetResult.dictionary,
                        definitions: targetResult.definitions, // Add definitions
                        secondaryTranslation: englishResult.translation,
                        secondaryDictionary: englishResult.dictionary,
                        secondaryDefinitions: englishResult.definitions,
                        secondaryLang: 'en'
                    });
                } else {
                    sendResponse({ success: false, error: 'Translation failed' });
                }
            })
            .catch(error => {
                console.error('Translation error:', error);
                sendResponse({ success: false, error: error.message });
            });

        return true; // Keep the message channel open for async response
    }
});
