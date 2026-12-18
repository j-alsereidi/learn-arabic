import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Capacitor } from '@capacitor/core';
import { Clipboard } from '@capacitor/clipboard';
import {
  ClipboardPaste, Library, BookOpen, Layers,
  Type,
  Trash2,
  Save,
  Languages,
  Edit3,
  CheckCircle2,
  AlertCircle,
  Loader,
  ArrowDown,
  Check,
  X,
  CopyPlus,
  HelpCircle,
  Search,
  BookPlus,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { formatGloss, Popup, WordCard } from './Gloss';
import { PageHeader, Guide, useGuide, usePhone } from './ui';

const API_BASE = process.env.REACT_APP_API_URL || '';

// --- Helpers ---

const stripDiacritics = (text) => {
    if (!text) return "";
    return text
        .normalize('NFD')
        .replace(/[\u064B-\u065F\u0640\u0670]/g, '')
        .replace(/[؟،!.,;:]/g, '');
};

const KnownBadge = ({ known }) => (
  <span className={`chip ${known ? 'bg-slab text-on-slab' : 'bg-raised text-body'}`}>
    {known ? 'Known' : 'Unknown'}
  </span>
);

// --- Components ---

const Tooltip = ({ children, content }) => <Popup content={content}>{children}</Popup>;

const TableRow = ({ data, columns, onClick, isActive, className = "", rowRef }) => (
  <tr
    ref={rowRef}
    onClick={onClick}
    className={`
      border-b border-line cursor-pointer transition-colors duration-200
      ${isActive ? 'bg-surface shadow-[inset_3px_0_0_rgb(var(--signal))]' : 'hover:bg-surface'}
      ${className}
    `}
  >
    {columns.map((col, idx) => (
      <td key={idx} dir={col.isArabic ? 'rtl' : undefined} className={`px-4 py-3 ${col.align === 'right' ? 'text-right' : 'text-left'} ${col.isArabic ? 'font-arabic text-[22px] leading-relaxed text-ink' : 'text-sm text-body'}`}>
        {col.render ? col.render(data) : data[col.key]}
      </td>
    ))}
  </tr>
);

// --- MAIN LIBRARY COMPONENT (Refactored logic from previous App) ---
// Opens on a new-flashcard creator; picking a sentence opens it in the editor. focusSentenceId: open that one
// (e.g. the Tutor's "view flashcard"); onOpenWord: show a lemma on Atlas.
const LibraryView = ({ focusSentenceId, onOpenWord, draft }) => {
  const fallbackDraft = useRef({ ar: '', en: '' });
  const pending = draft || fallbackDraft;
  const arabicInput = useRef(null);
  const [pasteHint, setPasteHint] = useState('');
  const [creatingCard, setCreatingCard] = useState(false);
  const guide = useGuide('library');
  // Data State
  const [sentences, setSentences] = useState([]);
  const [words, setWords] = useState([]);
  const [lemmas, setLemmas] = useState([]);
  const [wordInstances, setWordInstances] = useState([]);

  // UI State
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('sentences');
  const [selectedSentenceId, setSelectedSentenceId] = useState(null);
  const [highlightedWordId, setHighlightedWordId] = useState(null);
  const [translationInput, setTranslationInput] = useState(pending.current.en);
  const [isTranslating, setIsTranslating] = useState(false);

  const [isEditingSentence, setIsEditingSentence] = useState(false);
  const [editingSentenceText, setEditingSentenceText] = useState(pending.current.ar);

  const [isStaging, setIsStaging] = useState(false);
  const [isProcessingWords, setIsProcessingWords] = useState(false);
  const [stagedWords, setStagedWords] = useState([]);

  const [isEditingWord, setIsEditingWord] = useState(false);
  const [editingWordId, setEditingWordId] = useState(null);
  const [editingWord, setEditingWord] = useState("");
  const [editingLemma, setEditingLemma] = useState("");
  const [editingWordTrans, setEditingWordTrans] = useState("");
  const [editingLemmaTrans, setEditingLemmaTrans] = useState("");
  const [isTranslatingWord, setIsTranslatingWord] = useState(false);

  const [deleteConfirmSentence, setDeleteConfirmSentence] = useState(false);
  const [deleteConfirmWord, setDeleteConfirmWord] = useState(false);
  const [ambiguityModal, setAmbiguityModal] = useState(null);

  const [query, setQuery] = useState(""); // the tables' search
  const [selectedWordId, setSelectedWordId] = useState(null); // the Words table's row
  const [pendingTarget, setPendingTarget] = useState(null); // the open flashcard's target word, as picked (saved with Save or Enter)

  const wordRefs = useRef({}), sentenceRefs = useRef({});

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [sentencesRes, wordsRes, lemmasRes, instanceRes] = await Promise.all([
        fetch(`${API_BASE}/api/sentences`),
        fetch(`${API_BASE}/api/words`),
        fetch(`${API_BASE}/api/lemmas`),
        fetch(`${API_BASE}/api/word-instances`)
      ]);
      const [sData, wData, lData, iData] = await Promise.all([
        sentencesRes.json(), wordsRes.json(), lemmasRes.json(), instanceRes.json()
      ]);
      setSentences(sData);
      setWords(wData);
      setLemmas(lData);
      setWordInstances(iData);
    } catch (err) {
      console.error("Error fetching data:", err);
      setError("Failed to load data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const phone = usePhone();
  const [editorOpen, setEditorOpen] = useState(true);
  const showEditor = editorOpen && !isStaging;
  const editorRef = useRef(null);
  const scrollToEditor = () => editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); // the app scrolls <main>, not the window

  useEffect(() => {
    if (!selectedSentenceId) pending.current = { ar: editingSentenceText, en: translationInput };
  }, [pending, selectedSentenceId, editingSentenceText, translationInput]);

  const pasteArabic = async () => {
    const field = arabicInput.current;
    if (!field) return;
    const { selectionStart, selectionEnd, value } = field;
    setPasteHint('');
    try {
      const text = Capacitor.isNativePlatform()
        ? (await Clipboard.read()).value
        : await navigator.clipboard.readText();
      if (!field.isConnected || field.value !== value) return;
      if (!text?.trim()) { setPasteHint('No text to paste.'); return; }
      const end = selectionStart + text.length;
      setEditingSentenceText(value.slice(0, selectionStart) + text + value.slice(selectionEnd));
      requestAnimationFrame(() => field.setSelectionRange(end, end));
    } catch {
      field.focus();
      setPasteHint(phone ? 'Touch and hold the Arabic field, then tap Paste.' : 'Press Ctrl+V or ⌘V to paste.');
    }
  };

  // Browse and edit saved cards without losing an unfinished new card.
  const closeSentence = () => {
    setEditorOpen(true);
    setSelectedSentenceId(null);
    setPasteHint('');
    setIsEditingSentence(false);
    setIsEditingWord(false);
    setEditingSentenceText(pending.current.ar);
    setTranslationInput(pending.current.en);
  };

  useEffect(() => {
    if (focusSentenceId) { setEditorOpen(true); setSelectedSentenceId(focusSentenceId); setIsEditingSentence(false); setIsEditingWord(false); }
  }, [focusSentenceId]);

  const selectedSentence = sentences.find(s => s.sentence_id === selectedSentenceId);
  const lemmaOf = (word) => lemmas.find(l => l.lemma_id === word?.lemma_id);

  // Each flashcard's target word: the tokens linked to a word of its target lemma. targetTokens: sentence id ->
  // Set of token indexes; targetWords: the words, each with its flashcards, by the rank of its lemma.
  const { targetTokens, targetWords } = useMemo(() => {
    const wordById = new Map(words.map(w => [w.word_id, w])), target = new Map(sentences.map(s => [s.sentence_id, s.target_lemma_id]));
    const tokens = {}, byWord = new Map();
    for (const i of wordInstances) {
      const w = wordById.get(i.word_id), t = target.get(i.sentence_id);
      if (!w || t == null || w.lemma_id !== t) continue;
      (tokens[i.sentence_id] ??= new Set()).add(i.index);
      if (!byWord.has(w.word_id)) byWord.set(w.word_id, { word: w, sentenceIds: [] });
      const ids = byWord.get(w.word_id).sentenceIds;
      if (!ids.includes(i.sentence_id)) ids.push(i.sentence_id);
    }
    const list = [...byWord.values()].sort((a, b) => a.word.lemma_id - b.word.lemma_id || a.word.plaintext.localeCompare(b.word.plaintext));
    list.forEach(t => t.sentenceIds.sort((a, b) => a - b));
    return { targetTokens: tokens, targetWords: list };
  }, [sentences, words, wordInstances]);

  // Search: Arabic without diacritics, English, or an ID / rank
  const q = stripDiacritics(query.trim()).toLowerCase();
  const matches = (...texts) => !q || texts.some(t => t != null && stripDiacritics(String(t)).toLowerCase().includes(q));
  const visibleSentences = [...sentences].sort((a, b) => a.sentence_id - b.sentence_id)
    .filter(s => matches(s.plaintext, s.translation, s.sentence_id));
  const visibleWords = targetWords.filter(({ word }) => {
    const lemma = lemmaOf(word);
    return matches(word.plaintext, lemma?.plaintext, word.translation, formatGloss(lemma?.translation), word.lemma_id);
  });

  // Save is live only once the open card differs from what's stored (its text, translation or target word)
  const cardChanged = !!selectedSentence && ((isEditingSentence && editingSentenceText !== selectedSentence.plaintext)
    || (translationInput ?? '') !== (selectedSentence.translation ?? '') || pendingTarget !== (selectedSentence.target_lemma_id ?? null));

  const sentenceTokens = selectedSentence
    ? selectedSentence.plaintext.split(' ').map((token, index) => {
        const explicitLink = wordInstances.find(
            i => i.sentence_id === selectedSentenceId && i.index === index
        );
        if (explicitLink) {
            const linkedWord = words.find(w => w.word_id === explicitLink.word_id);
            if (linkedWord) {
                return {
                    text: token,
                    status: 'linked',
                    wordData: linkedWord,
                    index
                };
            }
        }

        const cleanToken = token.replace(/[؟،!.,;:]/g, '');
        const exactMatches = words.filter(w => w.plaintext === cleanToken || w.plaintext === token);
        if (exactMatches.length > 1) return { text: token, status: 'ambiguous', candidates: exactMatches, index };
        if (exactMatches.length) {
            return {
                text: token,
                status: 'exact',
                wordData: exactMatches[0],
                index
            };
        }

        const prunedToken = stripDiacritics(cleanToken);
        const fuzzyMatches = words.filter(w => w.prune === prunedToken);

        if (fuzzyMatches.length === 1) {
            const match = fuzzyMatches[0];
            return {
                text: token,
                status: 'inferred',
                wordData: match,
                index
            };
        } else if (fuzzyMatches.length > 1) {
            return {
                text: token,
                status: 'ambiguous',
                candidates: fuzzyMatches,
                index
            };
        }

        return {
            text: token,
            cleanText: cleanToken,
            status: 'missing',
            wordData: null,
            index
        };
      })
    : [];

  const targetOptions = [];
  for (const t of sentenceTokens) {
    const id = t.wordData?.lemma_id;
    if (id != null && !targetOptions.some(o => o.id === id)) targetOptions.push({ id, text: t.text.replace(/[؟،!.,;:]/g, ''), lemma: lemmaOf(t.wordData) });
  }
  const cycleTarget = (dir) => {  // dir 1: the next word (to the left, as Arabic runs)
    if (!targetOptions.length) return;
    const k = targetOptions.findIndex(o => o.id === pendingTarget);
    setPendingTarget(targetOptions[k < 0 ? 0 : (k + dir + targetOptions.length) % targetOptions.length].id);
  };

  const missingWords = sentenceTokens.filter(t => t.status === 'missing').map(t => t.cleanText || t.text);
  const hasMissingWords = missingWords.length > 0;

  useEffect(() => {
    if (selectedSentence) {
        setTranslationInput(selectedSentence.translation);
        setPendingTarget(selectedSentence.target_lemma_id ?? null);
        if (isEditingSentence) {
             setEditingSentenceText(selectedSentence.plaintext);
        }
        setDeleteConfirmSentence(false);
    }
  }, [selectedSentenceId, selectedSentence, isEditingSentence]);

  const handleWordClick = async (token) => {
    const {wordData, text, status, candidates, index} = token;

    if (status === 'ambiguous') {
        setAmbiguityModal({ tokenIndex: index, candidates, tokenText: text });
        return;
    }

    if (wordData) {
      handleTableWordClick(wordData);
    } else {
      setIsEditingWord(true);
      setEditingWordId(null);
      setDeleteConfirmWord(false);
      setEditingWord(stripDiacritics(text));
      setEditingLemma("");
      setEditingWordTrans("");
      setEditingLemmaTrans("");

      setIsTranslatingWord(true);
      try {
        const response = await fetch(`${API_BASE}/suggest-words`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ words: [text], sentence: selectedSentence?.plaintext })
        });
        const [suggestion] = await response.json();
        if (suggestion) {
            setEditingWord(suggestion.plaintext);
            setEditingWordTrans(suggestion.translation);
            setEditingLemma(suggestion.lemma_plaintext);
            setEditingLemmaTrans(suggestion.lemma_translation);
        }
      } catch (err) {
        console.error("Error fetching suggestions:", err);
      } finally {
        setIsTranslatingWord(false);
      }
    }
  };

  const handleTableWordClick = (word) => {
    const lemma = lemmaOf(word);
    setIsEditingWord(true);
    setEditingWordId(word.word_id);
    setEditingWord(word.plaintext);
    setEditingLemma(lemma?.plaintext || "");
    setEditingWordTrans(word.translation);
    setEditingLemmaTrans(lemma?.translation || "");
    setDeleteConfirmWord(false);
    scrollToEditor();
  };

  const openSentence = (id, scroll = true) => {
    setIsEditingSentence(false);
    setIsEditingWord(false);
    setDeleteConfirmSentence(false);
    setEditorOpen(true);
    setSelectedSentenceId(id);
    if (scroll && !phone) scrollToEditor();
  };
  const handleSentenceSelect = (s) => openSentence(s.sentence_id);

  // A word's row shows its flashcard; clicking it again, its next one
  const handleWordRowClick = ({ word, sentenceIds }) => {
    const k = selectedWordId === word.word_id ? sentenceIds.indexOf(selectedSentenceId) : -1;
    setSelectedWordId(word.word_id);
    openSentence(sentenceIds[(k + 1) % sentenceIds.length]);
  };

  // A row brought into view by scrolling its table only (scrollIntoView would move the page too)
  const showRow = (row) => {
    const box = row?.closest('.overflow-auto');
    if (!box) return;
    const r = row.getBoundingClientRect(), b = box.getBoundingClientRect(), head = box.querySelector('thead')?.offsetHeight || 0;
    if (r.top < b.top + head) box.scrollTop -= b.top + head - r.top;
    else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom;
  };

  // Keys: ↑ ↓ move through the table, ← → pick the open flashcard's target word and Enter saves it, Delete deletes the open flashcard (twice, as its button), Esc cancels that
  useEffect(() => {
    const onKey = (e) => {
      if (isStaging || isEditingWord || ambiguityModal || e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if (e.key === 'Escape' && deleteConfirmSentence) return setDeleteConfirmSentence(false);
      if (e.key === 'Delete' && selectedSentenceId && !isEditingSentence) { e.preventDefault(); return handleDeleteSentenceClick(); }
      if (selectedSentence && !isEditingSentence && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); return cycleTarget(e.key === 'ArrowLeft' ? 1 : -1); }
      if (selectedSentence && !isEditingSentence && e.key === 'Enter' && !e.target.closest?.('button')) { e.preventDefault(); return cardChanged && handleUpdateSentence(); }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const step = (ids, at) => {
        const k = ids.indexOf(at);
        return ids[k < 0 ? (e.key === 'ArrowDown' ? 0 : ids.length - 1) : Math.min(ids.length - 1, Math.max(0, k + (e.key === 'ArrowDown' ? 1 : -1)))];
      };
      if (activeTab === 'sentences') {
        const id = step(visibleSentences.map(s => s.sentence_id), selectedSentenceId);
        if (id == null) return;
        openSentence(id, false);
        setTimeout(() => showRow(sentenceRefs.current[id]));
      } else {
        const id = step(visibleWords.map(t => t.word.word_id), selectedWordId);
        if (id == null) return;
        setSelectedWordId(id);
        openSentence(visibleWords.find(t => t.word.word_id === id).sentenceIds[0], false);
        setTimeout(() => showRow(wordRefs.current[id]));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });  // re-bound each render, so it sees the current lists and selection

  const handleTranslateSentence = async () => {
    const textToTranslate = selectedSentence && !isEditingSentence ? selectedSentence.plaintext : editingSentenceText;
    if (!textToTranslate) return;

    setIsTranslating(true);
    try {
      const response = await fetch(`${API_BASE}/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: textToTranslate }),
      });
      const data = await response.json();
      if (data.translatedText) setTranslationInput(data.translatedText);
      else alert(data.details || "Translation failed.");
    } catch (error) {
      console.error("Translation error:", error);
    } finally {
      setIsTranslating(false);
    }
  };

  const handleTranslateWordEditor = async () => {
    setIsTranslatingWord(true);
    try {
      const wRes = await fetch(`${API_BASE}/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: editingWord }),
      });
      const wData = await wRes.json();
      if (wData.translatedText) setEditingWordTrans(wData.translatedText);

      if (editingLemma) {
        const rRes = await fetch(`${API_BASE}/translate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ q: editingLemma }),
        });
        const rData = await rRes.json();
        if (rData.translatedText) setEditingLemmaTrans(rData.translatedText);
      }
    } catch (error) {
      console.error("Translation error:", error);
    } finally {
      setIsTranslatingWord(false);
    }
  };

  const handleConfirmWordEditor = async () => {
    if (!editingWord || !editingLemma) {
      alert("Please enter both Word and Lemma.");
      return;
    }

    setIsProcessingWords(true);
    try {
      let response;
      if (editingWordId) {
        response = await fetch(`${API_BASE}/api/update-word/${editingWordId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                plaintext: editingWord,
                translation: editingWordTrans,
                lemma_plaintext: editingLemma,
                lemma_translation: editingLemmaTrans
            })
        });
      } else {
        const payload = {
            items: [{
            plaintext: editingWord,
            translation: editingWordTrans,
            lemma_plaintext: editingLemma,
            lemma_translation: editingLemmaTrans
            }]
        };
        response = await fetch(`${API_BASE}/add-words`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
      }
      if (!response.ok) throw new Error("Server error");
      const result = await response.json();
      if (result.success) {
        await fetchData();
        setIsEditingWord(false);
      }
    } catch (err) {
      console.error("Error saving word:", err);
      alert("Error saving word.");
    } finally {
      setIsProcessingWords(false);
    }
  };

  const handleAddWordsClick = async () => {
    if (missingWords.length === 0) return;
    setIsProcessingWords(true);
    try {
      const response = await fetch(`${API_BASE}/suggest-words`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ words: missingWords, sentence: selectedSentence.plaintext })
      });
      const suggestions = await response.json();
      setStagedWords(suggestions.map(s => ({ ...s, checked: true })));
      setIsStaging(true);
    } catch (err) {
      console.error("Error getting suggestions:", err);
      alert("Failed to get word suggestions.");
    } finally {
      setIsProcessingWords(false);
    }
  };

  const handleToggleStagedWord = (index) => {
    const updated = [...stagedWords];
    updated[index].checked = !updated[index].checked;
    setStagedWords(updated);
  };

  const handleConfirmAddWords = async () => {
    const wordsToAdd = stagedWords.filter(w => w.checked);
    if (wordsToAdd.length === 0) {
      setIsStaging(false);
      return;
    }
    setIsProcessingWords(true);
    try {
      const response = await fetch(`${API_BASE}/add-words`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: wordsToAdd })
      });
      if (!response.ok) throw new Error("Server error");
      const result = await response.json();
      if (result.success) {
        await fetchData();
        setIsStaging(false);
        setStagedWords([]);
        requestAnimationFrame(() => editorRef.current?.querySelector('.needs-choice')?.scrollIntoView({ block: 'center' }));
      }
    } catch (err) {
      console.error("Error confirming words:", err);
      alert("Error saving words.");
    } finally {
      setIsProcessingWords(false);
    }
  };

	const handleSelectAmbiguousCandidate = async (word) => {
			if (!ambiguityModal) return;

			try {
					const response = await fetch(`${API_BASE}/api/link-word`, {
							method: 'POST',
							headers: { 'Content-Type': 'application/json' },
							body: JSON.stringify({
									sentence_id: selectedSentenceId,
									index: ambiguityModal.tokenIndex,
									word_id: word.word_id
							})
					});

					if (response.ok) {
							setAmbiguityModal(null);
							await fetchData(); // Refresh to see the new 'linked' status
					} else {
							alert("Failed to save selection.");
					}
			} catch (err) {
					console.error(err);
					alert("Error saving selection.");
			}
	};

  // --- DELETE HANDLERS ---

  const handleDeleteSentenceClick = () => {
    if (deleteConfirmSentence) handleDeleteSentence();
    else setDeleteConfirmSentence(true);
  };

  const handleDeleteSentence = async () => {
    if (!selectedSentenceId) return;
    try {
        const response = await fetch(`${API_BASE}/api/delete-sentence/${selectedSentenceId}`, { method: 'DELETE' });
        if (response.ok) {
            closeSentence();
            await fetchData();
            setDeleteConfirmSentence(false);
        } else {
            alert("Failed to delete sentence.");
            setDeleteConfirmSentence(false);
        }
    } catch (err) {
        console.error(err);
        alert("Error deleting sentence");
        setDeleteConfirmSentence(false);
    }
  };

  const handleDeleteWordClick = () => {
    if (deleteConfirmWord) handleDeleteWord();
    else setDeleteConfirmWord(true);
  };

  const handleDeleteWord = async () => {
    if (!editingWordId) return;
    try {
        const response = await fetch(`${API_BASE}/api/delete-word/${editingWordId}`, { method: 'DELETE' });
        const result = await response.json();
        if (result.success) {
            await fetchData();
            setIsEditingWord(false);
            setDeleteConfirmWord(false);
        } else {
            alert("Failed to delete word: " + result.error);
            setDeleteConfirmWord(false);
        }
    } catch (err) {
        console.error(err);
        alert("Error deleting word");
        setDeleteConfirmWord(false);
    }
  };

  // --- SENTENCE EDIT HANDLERS ---

  const handleEditSentenceClick = () => {
    setIsEditingSentence(true);
    setEditingSentenceText(selectedSentence.plaintext);
  };

  const handleUpdateSentence = async () => {
    const textToSend = isEditingSentence ? editingSentenceText : selectedSentence.plaintext;
    try {
        const response = await fetch(`${API_BASE}/api/update-sentence/${selectedSentenceId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                plaintext: textToSend,
                translation: translationInput,
                target_lemma_id: pendingTarget
            })
        });
        if (response.ok) {
            setIsEditingSentence(false);
            await fetchData();
        } else {
            alert("Failed to update sentence.");
        }
    } catch (err) {
        console.error(err);
        alert("Error updating sentence");
    }
  };

  const handleCreateSentence = async () => {
    if (creatingCard) return;
    setCreatingCard(true);
    try {
        const response = await fetch(`${API_BASE}/api/create-sentence`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                plaintext: editingSentenceText,
                translation: translationInput
            })
        });
        const result = await response.json();
        if (result.success) {
            setIsEditingSentence(false);
            await fetchData();
            if (!selectedSentenceId) pending.current = { ar: '', en: '' };
            setSelectedSentenceId(result.sentence_id);
        } else {
            alert("Failed to create sentence.");
        }
    } catch (err) {
        console.error(err);
        alert("Error creating sentence");
    } finally { setCreatingCard(false); }
  };

  // --- Render (Component Scoped) ---

  // Ambiguity Modal
  const AmbiguityModal = () => {
    if (!ambiguityModal) return null;
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-overlay/50 anim-fade">
            <div className="bg-paper border border-line rounded-lg shadow-pop max-w-lg w-full overflow-hidden anim-rise">
                <div className="p-6 border-b border-line flex justify-between items-center">
                    <div>
                        <h3 className="text-[22px] font-semibold tracking-tight text-ink">Which word is it?</h3>
                        <p className="text-muted text-sm mt-1">
                            The word <span className="text-ink font-arabic mx-1">"{ambiguityModal.tokenText}"</span> matches multiple entries.
                        </p>
                    </div>
                    <button onClick={() => setAmbiguityModal(null)} aria-label="Close" className="icon-btn">
                        <X className="w-5 h-5" />
                    </button>
                </div>
                <div className="p-4 max-h-[60vh] overflow-y-auto">
                    <p className="eyebrow mb-3">Choose the meaning used here</p>
                    <div className="space-y-2">
                        {ambiguityModal.candidates.map(candidate => (
                            <button
                                key={candidate.word_id}
                                onClick={() => handleSelectAmbiguousCandidate(candidate)}
                                className="w-full flex items-center justify-between p-4 rounded-md bg-surface border border-line hover:border-ink transition-colors group text-left"
                            >
                                <div>
                                    <div className="text-[22px] font-arabic text-ink mb-1">{candidate.plaintext}</div>
                                    <div className="text-sm text-muted group-hover:text-body">{candidate.translation || formatGloss(lemmaOf(candidate)?.translation)}</div>
                                </div>
                                <div className="text-right">
                                    <div className="eyebrow mb-1">Lemma</div>
                                    <div className="text-lg font-arabic text-ink">{lemmaOf(candidate)?.plaintext}</div>
                                </div>
                            </button>
                        ))}
                    </div>
                    <div className="mt-4 pt-4 border-t border-line">
                         <button
                            onClick={() => {
                                setAmbiguityModal(null);
                                setIsEditingWord(true);
                                setEditingWord(ambiguityModal.tokenText);
                                setEditingWordId(null);
                            }}
                            className="btn w-full border border-dashed border-line text-muted hover:text-ink hover:border-ink"
                        >
                            <CopyPlus className="w-4 h-4" />
                            None of these? Create new word
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
  };

  // Word Editor
  const WordEditor = () => (
    <div className="panel p-5 sm:p-7 relative anim-fade">
       <div className="relative z-10 flex flex-col gap-6">
          <div className="flex justify-between items-center border-b border-line pb-4">
             <h2 className="text-ink text-[22px] font-semibold tracking-tight">
               {editingWordId ? "Editing Existing Word" : "Adding New Word"}
             </h2>
             <button onClick={() => setIsEditingWord(false)} aria-label="Close" className="icon-btn">
               <X className="w-5 h-5" />
             </button>
          </div>

          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="field-label">WORD (ARABIC)</label>
                <input
                  value={editingWord}
                  onChange={(e) => setEditingWord(e.target.value)}
                  className="field text-right font-arabic text-[22px]"
                />
              </div>
              <div>
                <label className="field-label">LEMMA (ARABIC)</label>
                <input
                  value={editingLemma}
                  onChange={(e) => setEditingLemma(e.target.value)}
                  placeholder="Enter Lemma..."
                  className="field text-right font-arabic text-[22px]"
                />
              </div>
            </div>

            <div className="flex justify-center">
              <button
                onClick={handleTranslateWordEditor}
                disabled={isTranslatingWord}
                className="btn-line group"
              >
                {isTranslatingWord ? <Loader className="w-4 h-4 animate-spin" /> : <ArrowDown className="w-4 h-4 group-hover:translate-y-0.5 transition-transform" />}
                {isTranslatingWord ? "Translating..." : "Translate"}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="field-label">TRANSLATION</label>
                <input
                  value={editingWordTrans}
                  onChange={(e) => setEditingWordTrans(e.target.value)}
                  placeholder="Word translation..."
                  className="field text-[18px]"
                />
              </div>
              <div>
                <label className="field-label">LEMMA TRANSLATION</label>
                <input
                  value={editingLemmaTrans}
                  onChange={(e) => setEditingLemmaTrans(e.target.value)}
                  placeholder="Lemma translation..."
                  className="field text-[18px]"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-line mt-2">
            {/* Delete Button with Safety Catch */}
            {editingWordId && (
              <button
                onClick={handleDeleteWordClick}
                onMouseLeave={() => { if (!phone) setDeleteConfirmWord(false); }}
                className={`btn ${deleteConfirmWord ? 'bg-danger text-paper' : 'border border-line text-body hover:text-danger hover:border-danger'}`}
              >
                <Trash2 className="w-4 h-4" />
                {deleteConfirmWord ? "Are you sure?" : "Delete"}
              </button>
            )}

            <div className="flex gap-2 ml-auto">
              <button
                onClick={() => setIsEditingWord(false)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmWordEditor}
                disabled={isProcessingWords}
                className="btn-primary"
              >
                {isProcessingWords ? <Loader className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {isProcessingWords ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
       </div>
    </div>
  );

  const SentenceEditor = () => {
    if (loading && sentences.length === 0 && selectedSentenceId) {
       return (
        <div className="flex flex-col items-center justify-center h-64 text-muted border border-dashed border-line rounded-lg">
          <Loader className="w-6 h-6 mb-4 animate-spin" />
          <p className="eyebrow">Loading your library</p>
        </div>
      );
    }

    if (error) {
       return (
        <div role="alert" className="flex flex-col items-center justify-center h-64 text-danger border border-dashed border-danger/40 rounded-lg">
          <AlertCircle className="w-8 h-8 mb-4" />
          <p className="text-lg font-medium">{error}</p>
        </div>
      );
    }

    if (isEditingWord) {
      return WordEditor();
    }

    const creating = !selectedSentence;

    return (
      <div className={`panel p-5 sm:p-7 relative ${creating ? 'card-creator' : ''}`}>

        <div className="sentence-editor-content relative z-10 gap-4">
          <div className="flex justify-between items-center">
             <h2 className="text-ink text-[22px] font-semibold tracking-tight">
               {creating ? (phone ? "New card" : "New flashcard") : isEditingSentence ? "Editing Sentence Text" : `Editing Sentence #${selectedSentence.sentence_id}`}
             </h2>
             {creating && phone && <button className="btn-line px-3" onClick={() => setEditorOpen(false)}><Library size={18}/>Collection</button>}
             {!creating && (
               <button onClick={closeSentence} title={phone ? "Close" : "New flashcard"} aria-label="Close" className="icon-btn md:-mr-2">
                 <X className="w-5 h-5" />
               </button>
             )}
          </div>

          <div><div className="flex items-center justify-between mb-1">
            <label htmlFor="library-arabic" className="field-label mb-0">Arabic text</label>
          </div>
          <div className="bg-paper rounded-md p-5 min-h-[112px] flex items-center justify-center border border-line focus-within:border-ink transition-colors" dir="rtl">
            {isEditingSentence || creating ? (
                /* EDIT / CREATE MODE: TEXTAREA */
                <textarea
                    id="library-arabic" ref={arabicInput}
                    value={editingSentenceText}
                    onChange={(e) => { setEditingSentenceText(e.target.value); setPasteHint(''); }}
                    className="w-full h-24 bg-transparent text-[28px] leading-[1.8] font-arabic text-ink text-center outline-none border-none resize-none focus:ring-0 focus-visible:outline-none"
                    placeholder="اكتب جملة…"
                    autoFocus={!creating}
                />
            ) : (
                /* VIEW MODE: INTERACTIVE TOKENS */
                <div className="flex flex-wrap gap-2 text-[28px] leading-[1.8] font-arabic text-ink">
                {sentenceTokens.map((token, idx) => {
                    const isFound = !!token.wordData;
										const isAmbiguous = token.status === 'ambiguous';
										const isTarget = pendingTarget != null && token.wordData?.lemma_id === pendingTarget;
										const isUnknown = isFound && !lemmaOf(token.wordData)?.known;  // red, as everywhere a word you don't know yet is shown

										return (
                    <Tooltip
                        key={idx}
                        content={isAmbiguous || !isFound
                          ? <div className="word-card"><span className="note">{isAmbiguous ? <><HelpCircle className="w-4 h-4" />Ambiguous: pick its word</> : <><AlertCircle className="w-4 h-4" />Not in the dictionary</>}</span></div>
                          : <WordCard arabic={lemmaOf(token.wordData)?.plaintext} gloss={lemmaOf(token.wordData)?.translation} rank={lemmaOf(token.wordData)?.lemma_id} />}
                    >
                        <span
                        role="button" tabIndex={0}
                        onClick={() => handleWordClick(token)}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); handleWordClick(token); } }}
                        onMouseEnter={() => isFound && token.wordData && setHighlightedWordId(token.wordData.word_id)}
                        onMouseLeave={() => setHighlightedWordId(null)}
                        className={
													`
                            inline-block min-w-11 text-center px-2 py-1 rounded transition-colors duration-200 relative border-b-2
                            ${isFound
                            ? `cursor-pointer hover:bg-raised ${isUnknown ? 'text-miss' : ''} ${highlightedWordId === token.wordData?.word_id ? 'bg-raised border-ink' : isTarget ? 'border-miss' : 'border-line'}`
                            : isAmbiguous ? 'needs-choice cursor-pointer' : 'cursor-pointer text-muted border-dashed border-muted hover:bg-raised'
                            }
                        	`

												}
                        >
                        {token.text}{isAmbiguous && <ChevronLeft size={19} className="inline-block rotate-[-90deg] mr-1" aria-label="Choose meaning" />}
                        </span>
                    </Tooltip>
                    );
                })}
                </div>
            )}
          </div>
          {creating && pasteHint && <p role="status" className="mt-2 text-sm text-body">{pasteHint}</p>}
          </div>
          <div className="flex justify-start">
            <button
              onClick={handleTranslateSentence}
              disabled={isTranslating}
              className="btn-line group"
            >
              {isTranslating ? <Loader className="w-4 h-4 animate-spin" /> : <ArrowDown className="w-4 h-4 group-hover:translate-y-0.5 transition-transform" />}
              {isTranslating ? "Translating..." : "Translate"}
            </button>
          </div>

          <div className="w-full">
            <label htmlFor="library-translation" className="field-label">English translation</label>
            <textarea id="library-translation"
              value={translationInput}
              onChange={(e) => setTranslationInput(e.target.value)}
              className="field h-32 text-[18px] leading-relaxed resize-none"
              placeholder="Enter translation here..."
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-5 border-t border-line mt-2">
            {creating ? (
                /* CREATE MODE FOOTER */
                <button
                    onClick={handleCreateSentence}
                    disabled={!editingSentenceText.trim() || creatingCard}
                    className={`${editingSentenceText.trim() ? 'btn-primary' : 'btn-line'} ml-auto px-5`}
                >
                    <BookPlus className="w-4 h-4" />
                    Create flashcard
                </button>
            ) : isEditingSentence ? (
                /* EDIT MODE FOOTER */
                <>
                    <button
                        onClick={() => setIsEditingSentence(false)}
                        className="btn-ghost"
                    >
                        Cancel
                    </button>
                    <div className="flex gap-2">
                        <button
                            onClick={handleCreateSentence}
                            className="btn-line"
                        >
                            <CopyPlus className="w-4 h-4" />
                            Save New
                        </button>
                        <button
                            onClick={handleUpdateSentence}
                            disabled={!cardChanged}
                            className={cardChanged ? 'btn-primary' : 'btn-line'}
                        >
                            <CheckCircle2 className="w-4 h-4" />
                            Confirm & Save
                        </button>
                    </div>
                </>
            ) : (
                /* VIEW MODE FOOTER */
                <>
                    {/* Delete Button with Safety Catch */}
                    <button
                        onClick={handleDeleteSentenceClick}
                        onMouseLeave={() => { if (!phone) setDeleteConfirmSentence(false); }}
                        className={`btn ${deleteConfirmSentence ? 'bg-danger text-paper' : 'border border-line text-body hover:text-danger hover:border-danger'}`}
                    >
                        <Trash2 className="w-4 h-4" />
                        {deleteConfirmSentence ? "Are you sure?" : "Delete"}
                    </button>

                    {/* Target word: ← → (or these arrows) pick one; Save or Enter keeps it */}
                    {targetOptions.length > 0 && (() => {
                      const cur = targetOptions.find(o => o.id === pendingTarget);
                      const arrow = "icon-btn";
                      return (
                        <div className="flex flex-col items-center gap-1">
                        <span className="eyebrow text-[12px]">Target word</span>
                        <div className="flex items-center gap-1 border border-line rounded-md p-0.5" title="Target word">
                          <button onClick={() => cycleTarget(1)} aria-label="Next word" className={arrow}><ChevronLeft className="w-4 h-4" /></button>
                          <div className="min-w-[160px] max-w-[240px] px-2 text-center leading-[1.1]">
                            {cur ? <>
                              <div className="flex items-baseline justify-center gap-2">
                                <span className={`font-arabic text-[22px] ${cur.lemma?.known ? 'text-ink' : 'text-miss'}`} dir="rtl">{cur.text}</span>
                                {cur.id < 1000000 && <span className="tabular-nums text-xs text-muted">#{cur.id}</span>}
                              </div>
                              <div className="text-xs text-muted truncate">{formatGloss(cur.lemma?.translation).split('; ')[0]}</div>
                            </> : <span className="text-sm text-muted">No target word</span>}
                          </div>
                          <button onClick={() => cycleTarget(-1)} aria-label="Previous word" className={arrow}><ChevronRight className="w-4 h-4" /></button>
                        </div>
                        </div>
                      );
                    })()}

                    <div className="flex gap-2">
                        <button
                            onClick={handleAddWordsClick}
                            disabled={!hasMissingWords || isProcessingWords}
className="btn-line"
                        >
                            {isProcessingWords ? <Loader className="w-4 h-4 animate-spin" /> : <Languages className="w-4 h-4" />}
                            Analyze
                        </button>

                        <button
                            onClick={handleEditSentenceClick}
                            className="btn-line"
                        >
                            <Edit3 className="w-4 h-4" />
                            Edit
                        </button>

                        <button
                            onClick={handleUpdateSentence} // SAVE NOW OVERWRITES IN VIEW MODE
                            disabled={!cardChanged}
                            className={cardChanged ? 'btn-primary' : 'btn-line'}
                        >
                            <Save className="w-4 h-4" />
                            Save
                        </button>
                    </div>
                </>
            )}
          </div>
        </div>
      </div>
    );
  };

  const StagingArea = () => (
    <div className="flex flex-col h-full">
      <div className="p-6 border-b border-line flex flex-wrap gap-4 justify-between items-center bg-surface sticky top-0 z-20">
        <div>
          <h3 className="text-[22px] font-semibold tracking-tight text-ink">Review new words</h3>
          <p className="text-muted text-sm">Uncheck any incorrect suggestions before saving.</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => setIsStaging(false)}
            className="btn-ghost"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirmAddWords}
            disabled={isProcessingWords}
            className="btn-primary px-5"
          >
            {isProcessingWords ? <Loader className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            Confirm & Save
          </button>
        </div>
      </div>

      <div className="p-6 overflow-auto custom-scrollbar flex-1">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {stagedWords.map((item, idx) => (
            <div
              key={idx}
              className={`
                relative p-4 rounded-md border transition-colors duration-200 cursor-pointer group bg-paper
                ${item.checked ? 'border-ink' : 'border-dashed border-line hover:border-muted'}
              `}
              role="checkbox" aria-checked={item.checked} tabIndex={0}
              onClick={() => handleToggleStagedWord(idx)}
              onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); handleToggleStagedWord(idx); } }}
            >
              <div className={`
                absolute top-3 right-3 w-6 h-6 rounded flex items-center justify-center transition-colors
                ${item.checked ? 'bg-slab text-on-slab' : 'border border-muted text-transparent'}
              `}>
                <Check className="w-4 h-4" />
              </div>

              <div className="space-y-4 pr-8">
                <div>
                  <div className="eyebrow mb-1">New word</div>
                  <div className="text-[28px] font-arabic text-ink mb-1" dir="rtl">{item.plaintext}</div>
                  <div className="text-sm text-body font-medium">{item.translation}</div>
                </div>

                <div className="h-px bg-line w-full" />

                <div>
                  <div className="eyebrow mb-1">Lemma</div>
                  <div className="text-[22px] font-arabic text-body mb-1" dir="rtl">{item.lemma_plaintext}</div>
                  <div className="text-sm text-muted">{item.lemma_translation}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  // Render return for LibraryView
  return (
    <div className="library-view lg:h-dvh lg:flex lg:flex-col gap-5 px-4 md:px-8 lg:px-10 py-5 lg:py-6 max-w-[1560px] mx-auto w-full">
      <PageHeader title="Library" tagline="Your own sentences, as cards." onGuide={guide.show} />
      <Guide id="library" {...guide} />
      {AmbiguityModal()}

      {/* the workspace: the collection fills the left, the open card's editor holds the right (first on a phone) */}
      <div className="library-panes lg:flex-1 lg:min-h-0 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_460px] xl:grid-cols-[minmax(0,1fr)_520px]">
      <section hidden={phone && !showEditor} ref={editorRef} className={`lg:order-2 lg:min-h-0 lg:overflow-y-auto custom-scrollbar scroll-mt-24 ${!selectedSentence && !isEditingWord ? 'creating-card' : ''}`}>
        {phone && selectedSentenceId && <button className="btn-ghost px-2 mb-1" onClick={() => setEditorOpen(false)}><ChevronLeft size={18} />Collection</button>}
        {SentenceEditor()}
        {!selectedSentence && !isEditingWord && <button type="button" onClick={pasteArabic} disabled={creatingCard} className="paste-card btn-primary w-full shrink-0 min-h-14 mt-3"><ClipboardPaste size={22}/>Paste clipboard</button>}
      </section>

      <section hidden={phone && showEditor} className="library-collection panel lg:order-1 overflow-hidden flex flex-col h-[620px] lg:h-auto lg:min-h-0 relative">
        {isStaging ? (
          StagingArea()
        ) : (
          <>
            {/* The collection's header: its name and count, the Sentences/Words switch and the search, in one row */}
            <div className="collection-tools px-5 pt-5 pb-4 border-b border-line flex flex-wrap items-end gap-x-4 gap-y-3">
            <div className="mr-auto">
              <h2 className="t-h3 max-md:hidden">Your collection</h2>
              {!loading && (() => {
                const [shown, total, noun] = activeTab === 'sentences' ? [visibleSentences.length, sentences.length, 'card'] : [visibleWords.length, targetWords.length, 'word'];
                return <p className="mt-1 text-[14px] text-muted"><b className="font-medium text-ink tabular-nums">{shown.toLocaleString('en-US')}</b>{q && ` of ${total.toLocaleString('en-US')}`} {total === 1 && !q ? noun : noun + 's'}</p>;
              })()}
            </div>
            {phone && <button className="btn-ghost order-first px-2 mr-auto" onClick={closeSentence}><ChevronLeft size={18} />New card</button>}
            <div className="nav-track">
              {[
                { id: 'sentences', label: 'Sentences', icon: Type },
                { id: 'words', label: 'Words', icon: BookOpen },
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  disabled={loading}
                  aria-current={activeTab === tab.id ? 'page' : undefined}
                  className={`nav-tab ${loading ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <tab.icon className="w-4 h-4" />
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your cards" aria-label="Search your cards"
                     onKeyDown={(e) => { if (e.key === 'Escape') setQuery(''); }}
                     className="field py-2 pl-9 text-sm bg-surface border-transparent focus:bg-paper" />
            </div>
            </div>

            {/* Table Content */}
            <div className="flex-1 overflow-auto custom-scrollbar">
              {loading && (
                <div className="flex justify-center items-center h-full text-muted p-8">
                  <Loader className="w-5 h-5 mr-2 animate-spin" />
                  <p>Loading tables...</p>
                </div>
              )}

              {!loading && (
                <>
                  {phone ? <>
                    {activeTab === 'sentences' ? visibleSentences.map(s => (
                      <button key={s.sentence_id} onClick={() => handleSentenceSelect(s)} className="text-left block w-full border-b border-line py-3">
                        <span dir="rtl" lang="ar" className="block text-right font-arabic text-[23px] leading-relaxed break-words">
                          {s.plaintext.split(' ').map((t, i) => <span key={i} className={targetTokens[s.sentence_id]?.has(i) ? 'text-signal' : ''}>{i ? ' ' : ''}{t}</span>)}
                        </span>
                        <span className="block text-sm text-body break-words">{s.translation}</span>
                        {!s.complete && <Languages size={16} aria-label="Needs analysis" className="text-miss mt-1" />}
                      </button>
                    )) : visibleWords.map(t => (
                      <div key={t.word.word_id} className="flex items-center gap-3 border-b border-line">
                        <button className="flex-1 min-w-0 text-left py-3" onClick={() => handleWordRowClick(t)}>
                          <span className="text-sm text-body block truncate">{t.word.translation || formatGloss(lemmaOf(t.word)?.translation)}</span>
                          <span className="inline-flex items-center gap-1 text-sm text-muted"><Layers size={15}/>{t.sentenceIds.length}
                            <KnownBadge known={lemmaOf(t.word)?.known} />
                          </span>
                        </button>
                        <button className="min-w-11 min-h-11 text-signal font-arabic text-[24px]" title="Show on Atlas" onClick={() => onOpenWord?.(t.word.lemma_id)}>{t.word.plaintext}</button>
                      </div>
                    ))}
                    {!(activeTab === 'sentences' ? visibleSentences : visibleWords).length &&
                      <p className="py-10 text-center text-muted">{q ? 'No matches. Try another search.' : 'Your collection is empty. Add a card here or choose a sentence in Atlas.'}</p>}
                  </> : <>
                  {/* Sentences Table */}
                  {activeTab === 'sentences' && (
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-surface sticky top-0 z-10">
                        <tr>
                          {['ID', 'Plaintext', 'Translation', 'Length', 'Analyzed'].map(h => (
                            <th key={h} className="px-4 py-3 text-[13px] font-medium text-muted border-b border-line">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/50">
                        {visibleSentences.length === 0 && <tr><td colSpan={5} className="p-6 text-sm text-muted">No matching sentences. Create a flashcard above or adjust your search.</td></tr>}
                        {visibleSentences.map(s => (
                          <TableRow
                            key={s.sentence_id}
                            rowRef={el => { sentenceRefs.current[s.sentence_id] = el; }}
                            isActive={selectedSentenceId === s.sentence_id}
                            onClick={() => handleSentenceSelect(s)}
                            data={s}
                            columns={[
                              { key: 'sentence_id', render: d => <span className="tabular-nums text-muted">#{d.sentence_id}</span> },
                              { key: 'plaintext', isArabic: true, render: d => d.plaintext.split(' ').map((t, i) => (
                                  <React.Fragment key={i}>{i > 0 && ' '}{targetTokens[d.sentence_id]?.has(i) ? <span className="text-signal">{t}</span> : t}</React.Fragment>)) },
                              { key: 'translation' },
                              { key: 'length', render: d => <span className="tabular-nums text-xs text-muted">{d.length} words</span> },
                              { key: 'complete', render: d => (
                                <div className="flex items-center gap-2">
                                   {d.complete ? <CheckCircle2 className="w-4 h-4 text-ink" /> : <Languages aria-label="Needs analysis" className="w-4 h-4 text-miss" />}
                                  <span className={d.complete ? "text-ink" : "text-muted"}>{d.complete ? "Yes" : "No"}</span>
                                </div>
                              )}
                            ]}
                          />
                        ))}
                      </tbody>
                    </table>
                  )}

                  {/* Words Table */}
                  {activeTab === 'words' && (
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-surface sticky top-0 z-10">
                        <tr>
                          {['Rank', 'Lemma', 'Word', 'Translation', 'Flashcards', 'Known'].map(h => (
                            <th key={h} className="px-4 py-3 text-[13px] font-medium text-muted border-b border-line">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/50">
                        {visibleWords.length === 0 && <tr><td colSpan={6} className="p-6 text-sm text-muted">No matching words. Create a flashcard above or adjust your search.</td></tr>}
                        {visibleWords.map(t => { const w = t.word, n = t.sentenceIds.length; return (
                          <tr
                            key={w.word_id}
                            ref={el => wordRefs.current[w.word_id] = el}
                            onClick={() => handleWordRowClick(t)}
                            className={`
                              border-b border-line/50 transition-colors duration-200 cursor-pointer
                              ${selectedWordId === w.word_id ? 'bg-surface shadow-[inset_3px_0_0_rgb(var(--signal))]' : highlightedWordId === w.word_id ? 'bg-raised' : 'hover:bg-surface'}
                            `}
                          >
                            <td className="p-4 text-sm tabular-nums text-muted">{w.lemma_id < 1000000 && `#${w.lemma_id}`}</td>
                            <td className="px-4 py-3 text-[22px] font-arabic text-ink" dir="rtl">{lemmaOf(w)?.plaintext}</td>
                            <td className="p-4 text-lg font-arabic" dir="rtl">
                              <button onClick={(e) => { e.stopPropagation(); onOpenWord?.(w.lemma_id); }} title="Show on Atlas" className="inline-flex items-center min-h-[44px] min-w-[44px] justify-center px-1 text-signal hover:underline underline-offset-4">{w.plaintext}</button>
                            </td>
                            <td className="p-4 text-sm text-body">{w.translation || formatGloss(lemmaOf(w)?.translation)}</td>
                            <td className="px-4 py-3 text-sm"><span className="tabular-nums text-xs text-muted">{n} {n === 1 ? 'flashcard' : 'flashcards'}</span></td>
                            <td className="p-4 text-sm"><KnownBadge known={lemmaOf(w)?.known} /></td>
                          </tr>
                        ); })}
                      </tbody>
                    </table>
                  )}

                  </>}
                </>
              )}
            </div>
          </>
        )}
      </section>
      </div>
    </div>
  );
}

export default LibraryView;
