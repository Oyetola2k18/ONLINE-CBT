/* Course practice. No dependencies, backend, or build step. */
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const STORAGE_KEY = 'agile-practice:v1:' + new URL('.', document.baseURI).pathname;
  const MODES = {fresh: 'Fresh mix', wrong: 'Wrong bank', unseen: 'Unseen only'};
  let bank;
  let questions = new Map();
  let state;
  let view = 'home';
  let registration;
  let offlineReady = false;
  let installingPrompt;
  let reloadOnControllerChange = false;
  let confirmResolve;

  const make = (tag, className, content) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (content !== undefined) element.textContent = content;
    return element;
  };
  const plural = (count, word) => `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;
  const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const isCount = value => Number.isSafeInteger(value) && value >= 0 && value <= 1000000000;
  const validDate = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
  const signature = question => {
    const text = JSON.stringify([question.question, question.options, question.answer, question.explanation, question.image || null]);
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return (hash >>> 0).toString(16);
  };
  function shuffled(array) {
    const result = [...array];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
  function notify(text, focus = false) {
    $('message').textContent = text;
    $('message').hidden = false;
    if (focus) $('message').focus();
  }
  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch {
      $('storageWarning').textContent = 'Your browser could not save progress. Keep this page open and export a backup before leaving. Private browsing or full storage may prevent saving.';
      $('storageWarning').hidden = false;
      return false;
    }
  }
  function emptyState() {
    return {version: 1, progress: Object.create(null), session: null, settings: {
      chapters: bank.chapters.map(chapter => chapter.id), count: '20', customCount: 10, order: 'random', mode: 'fresh'
    }};
  }
  function normalizeProgress(raw, strict = false) {
    if (!isRecord(raw)) throw new Error('The progress field must be an object.');
    const result = Object.create(null);
    let ignored = 0;
    for (const [id, record] of Object.entries(raw)) {
      if (!questions.has(id)) { ignored++; continue; }
      let good = isRecord(record) && ['attempts', 'timesCorrect', 'timesWrong', 'correctStreak'].every(key => isCount(record[key]));
      if (good) {
        good = record.attempts === record.timesCorrect + record.timesWrong && record.correctStreak <= record.timesCorrect;
        good = good && (record.timesWrong !== 0 || record.correctStreak === record.timesCorrect);
        if (record.attempts === 0) {
          good = good && record.correctStreak === 0 && (record.lastResult === null) && (record.lastSeen === null);
        } else {
          good = good && validDate(record.lastSeen) && ['correct', 'wrong'].includes(record.lastResult);
          good = good && (record.lastResult === 'wrong' ? record.correctStreak === 0 && record.timesWrong > 0 : record.correctStreak >= 1);
        }
      }
      if (!good) {
        if (strict) throw new Error(`Invalid counters or result history for ${id}. No progress was changed.`);
        ignored++;
        continue;
      }
      const wrongBank = record.timesWrong > 0 && record.correctStreak < 2;
      if (strict && (typeof record.wrongBank !== 'boolean' || record.wrongBank !== wrongBank)) {
        throw new Error(`Invalid wrong-bank status for ${id}. No progress was changed.`);
      }
      if (record.attempts > 0) result[id] = {
        attempts: record.attempts, timesCorrect: record.timesCorrect, timesWrong: record.timesWrong,
        correctStreak: record.correctStreak, wrongBank, lastResult: record.lastResult,
        lastSeen: new Date(record.lastSeen).toISOString()
      };
    }
    return {progress: result, ignored};
  }
  function normalizeSession(raw) {
    if (!isRecord(raw) || !['active', 'complete'].includes(raw.status) || !Array.isArray(raw.items) || !validDate(raw.createdAt)) return null;
    const seen = new Set();
    const items = [];
    for (const item of raw.items) {
      if (!isRecord(item) || seen.has(item.id)) continue;
      const question = questions.get(item.id);
      if (!question || item.signature !== signature(question)) continue;
      if (!Array.isArray(item.options) || item.options.length !== 4 || new Set(item.options).size !== 4 || !item.options.every(index => Number.isInteger(index) && index >= 0 && index < 4)) continue;
      let response = null;
      if (item.response !== null) {
        const value = item.response;
        if (!isRecord(value) || !Number.isInteger(value.option) || value.option < 0 || value.option > 3 || typeof value.correct !== 'boolean' || value.correct !== (value.option === question.answer) || !validDate(value.answeredAt)) continue;
        response = {option: value.option, correct: value.correct, answeredAt: new Date(value.answeredAt).toISOString()};
      }
      seen.add(item.id);
      items.push({id: item.id, signature: item.signature, options: [...item.options], response});
    }
    if (!items.length) return null;
    const originalCurrent = raw.items[raw.index]?.id;
    const currentIndex = items.findIndex(item => item.id === originalCurrent);
    const firstUnanswered = items.findIndex(item => !item.response);
    const complete = raw.status === 'complete' && firstUnanswered === -1;
    return {
      id: typeof raw.id === 'string' ? raw.id : String(Date.now()), status: complete ? 'complete' : 'active', items,
      index: complete ? items.length - 1 : currentIndex >= 0 ? Math.min(currentIndex, firstUnanswered === -1 ? currentIndex : firstUnanswered) : firstUnanswered >= 0 ? firstUnanswered : items.length - 1,
      mode: ['fresh', 'wrong', 'unseen', 'retry'].includes(raw.mode) ? raw.mode : 'fresh',
      order: raw.order === 'original' ? 'original' : 'random', createdAt: raw.createdAt,
      completedAt: complete && validDate(raw.completedAt) ? raw.completedAt : null
    };
  }
  function loadState() {
    const clean = emptyState();
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return clean;
      const raw = JSON.parse(stored);
      if (!isRecord(raw) || raw.version !== 1) throw new Error('Unsupported saved data.');
      const normalized = normalizeProgress(raw.progress || {});
      clean.progress = normalized.progress;
      if (isRecord(raw.settings)) {
        const settings = raw.settings;
        if (Array.isArray(settings.chapters)) clean.settings.chapters = settings.chapters.filter(id => bank.chapters.some(chapter => chapter.id === id));
        if (['10', '20', '50', 'custom', 'all'].includes(settings.count)) clean.settings.count = settings.count;
        if (Number.isInteger(settings.customCount) && settings.customCount > 0 && settings.customCount <= 100000) clean.settings.customCount = settings.customCount;
        if (['random', 'original'].includes(settings.order)) clean.settings.order = settings.order;
        if (['fresh', 'wrong', 'unseen'].includes(settings.mode)) clean.settings.mode = settings.mode;
      }
      clean.session = normalizeSession(raw.session);
      if (raw.session && clean.session?.items.length !== raw.session.items?.length) notify('The question bank changed. Your progress for existing question IDs is kept; unavailable or changed questions were removed from the saved session.');
      if (normalized.ignored) notify('Progress for unavailable or invalid question entries was ignored. Your remaining progress is kept.');
    } catch {
      notify('Saved data could not be read. An empty practice session is ready; you can import a progress backup.');
    }
    return clean;
  }
  function validateBank(data) {
    if (!isRecord(data) || typeof data.course !== 'string' || !data.course.trim() || !Array.isArray(data.chapters) || !data.chapters.length) throw new Error('questions.json needs a course name and a chapters array.');
    const chapterIds = new Set();
    const questionIds = new Set();
    let count = 0;
    for (const chapter of data.chapters) {
      if (!isRecord(chapter) || typeof chapter.id !== 'string' || !chapter.id.trim() || chapterIds.has(chapter.id) || typeof chapter.title !== 'string' || !chapter.title.trim() || !Array.isArray(chapter.questions)) throw new Error('A chapter is incomplete or has a duplicate ID in questions.json.');
      chapterIds.add(chapter.id);
      for (const question of chapter.questions) {
        if (!isRecord(question) || !['id', 'topic', 'question', 'explanation'].every(key => typeof question[key] === 'string' && question[key].trim()) || questionIds.has(question.id)) throw new Error('A question is incomplete or has a duplicate ID in questions.json.');
        if (!Array.isArray(question.options) || question.options.length !== 4 || !question.options.every(option => typeof option === 'string' && option.trim()) || new Set(question.options.map(option => option.trim())).size !== 4 || !Number.isInteger(question.answer) || question.answer < 0 || question.answer > 3 || !['easy', 'medium', 'hard'].includes(question.difficulty)) throw new Error(`Check the four options, answer index, and difficulty for ${question.id}.`);
        if (question.image && (!isRecord(question.image) || !/^assets\/questions\/[a-z0-9_/-]+\.(svg|png|jpe?g|webp|gif)$/i.test(question.image.src) || typeof question.image.alt !== 'string' || !question.image.alt.trim())) throw new Error(`Use a local assets/questions/ image path and alt text for ${question.id}.`);
        questionIds.add(question.id);
        count++;
      }
    }
    if (!count) throw new Error('Add at least one question to questions.json.');
    return data;
  }
  function confirmAction(title, description, label = 'Confirm') {
    $('confirmTitle').textContent = title;
    $('confirmDescription').textContent = description;
    $('confirmYes').textContent = label;
    $('confirmDialog').showModal();
    return new Promise(resolve => { confirmResolve = resolve; });
  }
  function resolveConfirmation(value) {
    $('confirmDialog').close();
    if (confirmResolve) confirmResolve(value);
    confirmResolve = null;
  }
  function setView(next) {
    view = next;
    for (const name of ['loading', 'error', 'home', 'quiz', 'results']) $(`${name}View`).hidden = name !== next;
    window.scrollTo(0, 0);
  }
  function statsFor(list) {
    let seen = 0, mastered = 0, wrong = 0, attempts = 0, correct = 0;
    for (const question of list) {
      const record = state.progress[question.id];
      if (!record) continue;
      seen += record.attempts > 0 ? 1 : 0;
      mastered += record.correctStreak >= 2 ? 1 : 0;
      wrong += record.wrongBank ? 1 : 0;
      attempts += record.attempts;
      correct += record.timesCorrect;
    }
    return {seen, mastered, wrong, attempts, correct, accuracy: attempts ? Math.round(correct / attempts * 100) + '%' : '—'};
  }
  function appendStats(container, stats, total) {
    container.replaceChildren();
    for (const [value, label] of [[stats.accuracy, 'Accuracy'], [`${stats.seen}/${total}`, 'Seen'], [stats.mastered, 'Mastered'], [stats.wrong, 'Wrong bank']]) {
      const element = make('div', 'stat');
      element.append(make('strong', '', String(value)), make('span', '', label));
      container.append(element);
    }
  }
  function renderStats() {
    appendStats($('overallStats'), statsFor([...questions.values()]), questions.size);
    $('chapterStats').replaceChildren();
    for (const chapter of bank.chapters) {
      const section = make('section', 'lecture-stat');
      const grid = make('div', 'lecture-stat-grid');
      appendStats(grid, statsFor(chapter.questions), chapter.questions.length);
      section.append(make('h3', '', chapter.title), grid);
      $('chapterStats').append(section);
    }
  }
  function readSettings() {
    return {
      chapters: [...document.querySelectorAll('input[name="chapter"]:checked')].map(input => input.value),
      count: document.querySelector('input[name="count"]:checked')?.value || '20',
      customCount: Number($('customCount').value), order: $('order').value, mode: $('mode').value
    };
  }
  function matchingQuestions(settings) {
    return bank.chapters.filter(chapter => settings.chapters.includes(chapter.id)).flatMap(chapter => chapter.questions).filter(question => {
      const record = state.progress[question.id];
      return settings.mode === 'wrong' ? Boolean(record?.wrongBank) : settings.mode === 'unseen' ? !record?.attempts : true;
    });
  }
  function updateAvailability(save = true) {
    const settings = readSettings();
    const available = matchingQuestions(settings).length;
    const customValid = Number.isInteger(settings.customCount) && settings.customCount >= 1 && settings.customCount <= 100000;
    $('customCountGroup').hidden = settings.count !== 'custom';
    $('customCount').required = settings.count === 'custom';
    $('customCount').disabled = settings.count !== 'custom';
    const requested = settings.count === 'all' ? available : settings.count === 'custom' ? settings.customCount : Number(settings.count);
    $('modeDescription').textContent = settings.mode === 'wrong' ? 'Revisit missed questions. Each stays here until you answer it correctly twice in a row.' : settings.mode === 'unseen' ? 'Only questions you have never answered on this device.' : 'Practice from all selected lectures, including questions you have seen before.';
    let text;
    if (!settings.chapters.length) text = 'Select at least one lecture to begin.';
    else if (!available) text = settings.mode === 'wrong' ? 'Your selected lectures have no questions in the wrong bank.' : settings.mode === 'unseen' ? 'You have seen every question in these lectures. Try a Fresh mix.' : 'These lectures do not contain any questions yet.';
    else if (settings.count === 'custom' && !customValid) text = 'Enter a whole number from 1 to 100,000.';
    else text = `${plural(available, 'matching question')} · This session: ${Math.min(available, requested).toLocaleString()}${requested > available ? ' (all available)' : ''}`;
    $('availability').textContent = text;
    $('startButton').disabled = !available || settings.count === 'custom' && !customValid;
    if (save) {
      state.settings = {...settings, customCount: customValid ? settings.customCount : state.settings.customCount};
      persist();
    }
  }
  function renderHome() {
    const settings = state.settings;
    $('chapterList').replaceChildren();
    for (const chapter of bank.chapters) {
      const label = make('label', 'chapter-choice');
      const input = make('input');
      input.type = 'checkbox'; input.name = 'chapter'; input.value = chapter.id; input.checked = settings.chapters.includes(chapter.id);
      const copy = make('span', 'chapter-copy');
      const [prefix, ...rest] = chapter.title.split(':');
      copy.append(make('strong', '', rest.length ? rest.join(':').trim() : prefix));
      if (rest.length) copy.append(make('span', '', prefix));
      label.append(input, copy, make('span', 'chapter-count', plural(chapter.questions.length, 'question')));
      $('chapterList').append(label);
    }
    document.querySelectorAll('input[name="count"]').forEach(input => { input.checked = input.value === settings.count; });
    $('customCount').value = settings.customCount;
    $('order').value = settings.order;
    $('mode').value = settings.mode;
    const session = state.session;
    $('resumeCard').hidden = !session;
    if (session) {
      const completed = session.status === 'complete';
      const answered = session.items.filter(item => item.response).length;
      $('resumeTitle').textContent = completed ? 'Your last session is ready to review' : 'Continue where you left off';
      $('resumeDescription').textContent = `${completed ? plural(answered, 'question') + ' answered' : `Question ${session.index + 1} of ${session.items.length}`} · ${session.mode === 'retry' ? 'Retry missed' : MODES[session.mode]}`;
      $('resumeButton').textContent = completed ? 'Review last results' : 'Resume quiz';
    }
    renderStats();
    updateAvailability(false);
    setView('home');
    $('courseTitle').focus({preventScroll: true});
  }
  function imageFigure(question) {
    if (!question.image) return null;
    const figure = make('figure', 'question-figure');
    const image = make('img');
    image.src = question.image.src; image.alt = question.image.alt; image.decoding = 'async';
    image.addEventListener('error', () => {
      const warning = make('p', 'notice warning', 'This diagram could not be loaded. Reconnect to finish downloading the app, then reopen this question.');
      figure.replaceChildren(warning);
    }, {once: true});
    const caption = make('figcaption');
    const enlarge = make('button', 'text-button', 'Enlarge diagram');
    enlarge.type = 'button';
    enlarge.addEventListener('click', () => {
      $('expandedImage').src = question.image.src;
      $('expandedImage').alt = question.image.alt;
      $('imageDialog').showModal();
    });
    caption.append(enlarge); figure.append(image, caption);
    return figure;
  }
  function renderQuiz(focus = true) {
    const session = state.session;
    if (!session) { renderHome(); return; }
    if (session.status === 'complete') { renderResults(); return; }
    const item = session.items[session.index];
    const question = questions.get(item.id);
    $('questionProgress').textContent = `Question ${session.index + 1} of ${session.items.length}`;
    $('quizProgress').max = session.items.length;
    $('quizProgress').value = session.index + (item.response ? 1 : 0);
    $('questionChapter').textContent = question.chapterTitle;
    $('questionTopic').textContent = question.topic;
    $('questionDifficulty').textContent = question.difficulty;
    $('questionText').textContent = question.question;
    $('questionImage').replaceChildren();
    const figure = imageFigure(question);
    if (figure) $('questionImage').append(figure);
    $('options').replaceChildren();
    item.options.forEach((index, position) => {
      const button = make('button', 'option');
      button.type = 'button'; button.dataset.index = index;
      button.append(make('span', 'option-key', String(position + 1)));
      const copy = make('span', 'option-copy', question.options[index]);
      button.append(copy);
      if (item.response) {
        button.disabled = true;
        if (index === question.answer) {
          button.classList.add('correct');
          copy.append(make('span', 'option-label', item.response.correct ? 'Your answer · Correct' : 'Correct answer'));
        } else if (index === item.response.option) {
          button.classList.add('wrong');
          copy.append(make('span', 'option-label', 'Your answer · Incorrect'));
        }
      }
      button.addEventListener('click', () => answerQuestion(index));
      $('options').append(button);
    });
    $('feedback').hidden = !item.response;
    $('nextButton').hidden = !item.response;
    $('nextButton').textContent = session.index === session.items.length - 1 ? 'See results' : 'Next';
    $('quizHint').textContent = item.response ? 'Answer saved. Ready when you are.' : 'Choose one answer.';
    if (item.response) {
      $('feedback').className = 'feedback ' + (item.response.correct ? 'is-correct' : 'is-wrong');
      $('feedbackTitle').textContent = item.response.correct ? 'Correct.' : 'A useful one to revisit.';
      $('feedbackExplanation').textContent = question.explanation;
    }
    setView('quiz');
    if (focus) $('questionText').focus({preventScroll: true});
  }
  function makeSession(list, mode, order) {
    return {
      id: globalThis.crypto?.randomUUID?.() || String(Date.now()), status: 'active', index: 0, mode, order,
      createdAt: new Date().toISOString(), completedAt: null,
      items: list.map(question => ({id: question.id, signature: signature(question), options: shuffled([0, 1, 2, 3]), response: null}))
    };
  }
  async function startQuiz(event) {
    event.preventDefault();
    if (!$('setupForm').reportValidity()) return;
    const settings = readSettings();
    let list = matchingQuestions(settings);
    if (!list.length) { updateAvailability(); return; }
    if (state.session?.status === 'active' && !await confirmAction('Replace your saved quiz?', 'Your answered questions stay in your progress. This starts a new quiz and replaces the one you can currently resume.', 'Start new quiz')) return;
    if (settings.order === 'random') list = shuffled(list);
    const count = settings.count === 'all' ? list.length : settings.count === 'custom' ? settings.customCount : Number(settings.count);
    state.settings = settings;
    state.session = makeSession(list.slice(0, count), settings.mode, settings.order);
    persist(); $('message').hidden = true; renderQuiz();
  }
  function answerQuestion(index) {
    const session = state.session;
    if (view !== 'quiz' || !session || session.status !== 'active') return;
    const item = session.items[session.index];
    if (item.response) return;
    const question = questions.get(item.id);
    const correct = index === question.answer;
    const time = new Date().toISOString();
    const previous = state.progress[item.id] || {attempts: 0, timesCorrect: 0, timesWrong: 0, correctStreak: 0, wrongBank: false};
    const correctStreak = correct ? previous.correctStreak + 1 : 0;
    const timesWrong = previous.timesWrong + (correct ? 0 : 1);
    state.progress[item.id] = {
      attempts: previous.attempts + 1, timesCorrect: previous.timesCorrect + (correct ? 1 : 0), timesWrong,
      correctStreak, wrongBank: timesWrong > 0 && correctStreak < 2, lastResult: correct ? 'correct' : 'wrong', lastSeen: time
    };
    item.response = {option: index, correct, answeredAt: time};
    // The answer and its progress update are stored together, before any new UI.
    persist();
    const scrollPosition = window.scrollY;
    renderQuiz(false);
    window.scrollTo(0, scrollPosition);
    $('nextButton').focus({preventScroll: true});
  }
  function nextQuestion() {
    const session = state.session;
    if (view !== 'quiz' || !session || !session.items[session.index].response) return;
    if (session.index < session.items.length - 1) {
      session.index++;
      persist(); renderQuiz();
    } else {
      session.status = 'complete'; session.completedAt = new Date().toISOString();
      persist(); renderResults();
    }
  }
  function renderResults() {
    const session = state.session;
    if (!session || session.status !== 'complete') { renderHome(); return; }
    const missed = session.items.filter(item => item.response && !item.response.correct);
    const correct = session.items.length - missed.length;
    $('scorePercent').textContent = Math.round(correct / session.items.length * 100) + '%';
    $('scoreSummary').textContent = `${correct} of ${session.items.length} correct · ${plural(missed.length, 'question')} to revisit`;
    $('resultsTitle').textContent = missed.length ? 'Keep the learning going.' : 'A clear round. Well done.';
    $('retryMissed').hidden = !missed.length;
    $('missedTitle').textContent = missed.length ? 'Review your missed questions' : 'You got every question right';
    $('missedList').replaceChildren();
    if (!missed.length) {
      const empty = make('div', 'empty-state');
      empty.append(make('h3', '', 'Ready for another round?'), make('p', '', 'A second correct answer in a row marks a question as mastered. Choose a Fresh mix to keep practicing.'));
      $('missedList').append(empty);
    }
    for (const item of missed) {
      const question = questions.get(item.id);
      const card = make('article', 'missed-card');
      card.append(make('p', 'eyebrow', question.chapterTitle), make('h3', '', question.question));
      const figure = imageFigure(question); if (figure) card.append(figure);
      for (const [label, answer, className] of [['Your answer', question.options[item.response.option], 'wrong-text'], ['Correct answer', question.options[question.answer], 'correct-text']]) {
        const element = make('p', 'review-answer ' + className);
        element.append(make('strong', '', label), document.createTextNode(answer)); card.append(element);
      }
      card.append(make('p', 'review-explanation', question.explanation));
      $('missedList').append(card);
    }
    setView('results'); $('resultsTitle').focus({preventScroll: true});
  }
  function exportProgress() {
    const backup = {type: 'agile-practice-progress', version: 1, course: bank.course, exportedAt: new Date().toISOString(), progress: state.progress};
    const blob = new Blob([JSON.stringify(backup, null, 2) + '\n'], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const link = make('a'); link.href = url; link.download = `BU-CSC-419-progress-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('Progress exported. This backup includes your answer history and wrong-bank streaks; it does not include the current quiz.');
  }
  async function importProgress(event) {
    const file = event.target.files[0]; event.target.value = '';
    if (!file) return;
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('Choose a progress JSON file smaller than 5 MB.');
      const raw = JSON.parse(await file.text());
      if (!isRecord(raw) || raw.type !== 'agile-practice-progress' || raw.version !== 1 || raw.course !== bank.course || !validDate(raw.exportedAt)) throw new Error('Choose a version 1 progress backup exported from this course.');
      const normalized = normalizeProgress(raw.progress, true);
      const count = Object.keys(normalized.progress).length;
      if (!await confirmAction('Import this progress backup?', `Replace progress on this device with ${plural(count, 'question')} from the backup and clear the saved quiz. ${normalized.ignored ? plural(normalized.ignored, 'unavailable question entry') + ' will be ignored. ' : ''}Export your current progress first if you want to keep it.`, 'Import progress')) return;
      state.progress = normalized.progress; state.session = null;
      const saved = persist(); renderHome();
      notify(`Imported progress for ${plural(count, 'question')}.${normalized.ignored ? ' Unavailable question IDs were ignored.' : ''}${saved ? '' : ' Export a backup before closing; browser storage is unavailable.'}`, true);
    } catch (error) {
      notify(error instanceof SyntaxError ? 'This file is not valid JSON. Your progress has not changed.' : error.message, true);
    }
  }
  function updateConnection() {
    if (!('serviceWorker' in navigator)) $('offlineStatus').textContent = 'Offline reload unavailable';
    else $('offlineStatus').textContent = offlineReady ? navigator.onLine ? 'Ready offline' : 'Offline · ready' : navigator.onLine ? 'Preparing offline access' : 'Offline access not ready';
  }
  function showUpdate() {
    if (registration?.waiting) $('updateNotice').hidden = false;
  }
  async function setupServiceWorker() {
    updateConnection();
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    let hasControlledPage = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloadOnControllerChange || hasControlledPage) {
        if (state) persist();
        location.reload();
      }
      hasControlledPage = true;
    });
    try {
      registration = await navigator.serviceWorker.register('./sw.js', {updateViaCache: 'none'});
      showUpdate();
      const observeInstalling = worker => {
        if (!worker) return;
        const updateState = () => {
          if (worker.state === 'installed') {
            if (navigator.serviceWorker.controller) showUpdate();
            else { offlineReady = true; updateConnection(); }
          }
          if (worker.state === 'redundant' && !offlineReady) $('offlineStatus').textContent = 'Offline download incomplete';
        };
        worker.addEventListener('statechange', updateState);
        updateState();
      };
      registration.addEventListener('updatefound', () => observeInstalling(registration.installing));
      observeInstalling(registration.installing);
      navigator.serviceWorker.ready.then(() => { offlineReady = true; updateConnection(); showUpdate(); });
    } catch {
      $('offlineStatus').textContent = 'Offline setup unavailable';
    }
  }
  function bindEvents() {
    $('reloadButton').addEventListener('click', () => location.reload());
    $('setupForm').addEventListener('submit', startQuiz);
    $('setupForm').addEventListener('change', () => updateAvailability());
    $('customCount').addEventListener('input', () => updateAvailability());
    for (const [id, checked] of [['selectAll', true], ['selectNone', false]]) $(id).addEventListener('click', () => {
      document.querySelectorAll('input[name="chapter"]').forEach(input => { input.checked = checked; }); updateAvailability();
    });
    $('resumeButton').addEventListener('click', () => state.session?.status === 'complete' ? renderResults() : renderQuiz());
    $('discardButton').addEventListener('click', async () => {
      if (await confirmAction('Discard this saved session?', 'Your answer history and progress will be kept. This removes only the quiz you can currently resume.', 'Discard session')) { state.session = null; persist(); renderHome(); }
    });
    $('quitButton').addEventListener('click', () => { persist(); renderHome(); });
    $('nextButton').addEventListener('click', nextQuestion);
    $('backHome').addEventListener('click', renderHome);
    $('retryMissed').addEventListener('click', () => {
      const list = state.session.items.filter(item => item.response && !item.response.correct).map(item => questions.get(item.id));
      if (list.length) { state.session = makeSession(list, 'retry', 'original'); persist(); renderQuiz(); }
    });
    $('exportButton').addEventListener('click', exportProgress);
    $('importButton').addEventListener('click', () => $('importFile').click());
    $('importFile').addEventListener('change', importProgress);
    $('resetButton').addEventListener('click', async () => {
      if (await confirmAction('Reset all your progress?', 'This clears answer history, mastery, the wrong bank, and the saved quiz on this device. Export a backup first if you want to keep them.', 'Reset progress')) {
        state.progress = Object.create(null); state.session = null; const saved = persist(); renderHome();
        notify(saved ? 'Your progress and saved session have been reset.' : 'Progress is cleared in this page, but browser storage could not be updated.', true);
      }
    });
    $('confirmYes').addEventListener('click', () => resolveConfirmation(true));
    $('confirmNo').addEventListener('click', () => resolveConfirmation(false));
    $('confirmDialog').addEventListener('cancel', event => { event.preventDefault(); resolveConfirmation(false); });
    $('closeImage').addEventListener('click', () => $('imageDialog').close());
    $('updateButton').addEventListener('click', async () => {
      if (!registration?.waiting) { $('updateNotice').hidden = true; return; }
      if (state && !persist()) { notify('Export a backup before updating. The browser could not save your current progress.', true); return; }
      reloadOnControllerChange = true;
      $('updateButton').disabled = true; $('updateButton').textContent = 'Updating…';
      registration.waiting.postMessage({type: 'SKIP_WAITING'});
    });
    window.addEventListener('online', () => { updateConnection(); registration?.update().catch(() => {}); });
    window.addEventListener('offline', updateConnection);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && navigator.onLine) registration?.update().catch(() => {});
    });
    window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installingPrompt = event; $('installButton').hidden = false; });
    $('installButton').addEventListener('click', async () => {
      if (!installingPrompt) return;
      await installingPrompt.prompt(); await installingPrompt.userChoice; installingPrompt = null; $('installButton').hidden = true;
    });
    window.addEventListener('appinstalled', () => { installingPrompt = null; $('installButton').hidden = true; });
    document.addEventListener('keydown', event => {
      if (view !== 'quiz' || event.repeat || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]') || ['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName)) return;
      if (/^[1-4]$/.test(event.key)) {
        event.preventDefault();
        const item = state.session.items[state.session.index];
        answerQuestion(item.options[Number(event.key) - 1]);
      } else if (event.key === 'Enter' && state.session.items[state.session.index].response && (!event.target.closest('button') || event.target.id === 'nextButton')) {
        event.preventDefault(); nextQuestion();
      }
    });
    window.addEventListener('storage', event => {
      if (event.key === STORAGE_KEY && event.newValue && state) {
        state = loadState(); renderHome(); notify('Progress was updated in another tab. The latest saved session is ready to resume.');
      }
    });
  }
  async function boot() {
    bindEvents();
    setupServiceWorker();
    try {
      const response = await fetch('./questions.json');
      if (!response.ok) throw new Error(`questions.json could not be loaded (${response.status}).`);
      bank = validateBank(await response.json());
      for (const chapter of bank.chapters) for (const question of chapter.questions) questions.set(question.id, {...question, chapterId: chapter.id, chapterTitle: chapter.title});
      state = loadState();
      $('courseTitle').textContent = bank.course;
      $('bankSummary').textContent = `${plural(bank.chapters.length, 'lecture')} · ${plural(questions.size, 'question')} · Practice at your own pace`;
      persist(); renderHome();
    } catch (error) {
      $('loadError').textContent = location.protocol === 'file:' ? 'Open this folder through a local web server or upload it to an HTTPS host. Browsers cannot load the question bank or enable offline access by double-clicking index.html. See README.txt for the short setup steps.' : error instanceof SyntaxError ? 'questions.json is not valid JSON. Check the file, then try again.' : error.message;
      setView('error');
    }
  }
  boot();
})();
