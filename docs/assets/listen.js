// Reads a post aloud with the browser's own speech voices.
// Nothing plays until the reader asks, focus never moves on its own, and progress
// is not announced, so the player stays quiet for people using a screen reader.
(() => {
  'use strict';

  const synth = window.speechSynthesis;
  const listen = document.querySelector('#listen-toggle');
  const article = document.querySelector('#article-content');
  if (!synth || !window.SpeechSynthesisUtterance || !listen || !article) return;

  const player = document.querySelector('.listen-player');
  const playerToggle = player.querySelector('[data-listen="toggle"]');
  const speed = player.querySelector('#listen-speed');
  const voicePicker = player.querySelector('#listen-voice');
  const status = document.querySelector('.tools-status');
  const store = {
    get(key) { try { return localStorage.getItem(key); } catch (_) { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch (_) { /* Private browsing can disable storage. */ } },
  };

  // --- What to read ---
  const CODE = 'pre, .code-container, div.highlighter-rouge, .gist';
  const TABLE = 'table, .table-scroll';
  const BLOCK = `${CODE}, ${TABLE}, p, ul, ol, li, dl, dt, dd, h1, h2, h3, h4, h5, h6, blockquote, figure, figcaption, div, section, details`;
  const MAX_LENGTH = 220; // Chrome can cut off a single long utterance.

  const spoken = (node) => {
    const copy = node.cloneNode(true);
    copy.querySelectorAll('script, style, [aria-hidden="true"]').forEach((element) => element.remove());
    copy.querySelectorAll('br').forEach((element) => element.replaceWith(' '));
    copy.querySelectorAll('img').forEach((image) => image.replaceWith(image.alt ? ` Image: ${image.alt.replace(/[.\s]*$/, '')}. ` : ' '));
    copy.querySelectorAll('code').forEach((code) => { code.textContent = code.textContent.replace(/_/g, ' '); });
    return copy.textContent
      .replace(/https?:\/\/([^\s/]+)\S*/g, 'link to $1')
      .replace(/\s*(?:->|\u2192)\s*/g, ' to ')
      .replace(/\s*(?:>=|\u2265)\s*/g, ' at least ')
      .replace(/\s*(?:<=|\u2264)\s*/g, ' at most ')
      .replace(/\s+/g, ' ')
      .trim();
  };
  const sentences = (text) => {
    const parts = window.Intl?.Segmenter
      ? [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)].map((part) => part.segment)
      : text.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)|\S+/g) || [text];
    return parts.flatMap((part) => part.match(new RegExp(`.{1,${MAX_LENGTH}}(?:\\s|$)|\\S+`, 'g')) || [])
      .map((part) => part.trim()).filter((part) => /[\p{L}\p{N}]/u.test(part));
  };
  const buildQueue = () => {
    const queue = [];
    let block = 0;
    const say = (element, text) => {
      const parts = sentences(text);
      if (!parts.length) return;
      block += 1;
      parts.forEach((part) => queue.push({ element, block, text: part }));
    };
    const note = (element, text) => { if (queue.at(-1)?.text !== text) say(element, text); };
    const visit = (element) => {
      if (element.matches(CODE)) return note(element, 'There is a code example here on the page.');
      if (element.matches(TABLE)) return note(element, 'There is a table here on the page.');
      if (element.matches('script, style, [hidden], [aria-hidden="true"], details:not([open])')) return undefined;
      const blocks = [...element.children].filter((child) => child.matches(BLOCK));
      const own = document.createElement('div');
      [...element.childNodes].filter((child) => !blocks.includes(child)).forEach((child) => own.append(child.cloneNode(true)));
      const text = spoken(own);
      say(element, /^H[1-6]$/.test(element.tagName) ? text.replace(/([^.!?:])$/, '$1.') : text);
      blocks.forEach(visit);
      return undefined;
    };
    const title = document.querySelector('.reading-header h1');
    say(title, `${title.textContent.trim().replace(/[.\s]*$/, '')}. By ${listen.dataset.author}.`);
    const brief = document.querySelector('.in-brief');
    if (brief) visit(brief);
    visit(article);
    return queue;
  };

  // --- Voices ---
  let queue = [];
  let voices = [];
  const voiceLabel = (voice) => voice.name.replace(/^Microsoft /, '')
    .replace(/(?: Multilingual)?(?: Online)? \(Natural\)/, '').replace(/ - English \((.+)\)$/, ' ($1)');
  const isUS = (voice) => voice.lang.replace('_', '-') === 'en-US';
  const isNatural = (voice) => /natural|premium|enhanced/i.test(voice.name);
  const PREFERRED = ['Ava', 'Andrew', 'Emma', 'Aria', 'Jenny', 'Guy', 'Google US English', 'Samantha'];
  const preferred = (options) => PREFERRED.map((name) => options.find((voice) => new RegExp(`\\b${name}\\b`).test(voice.name))).find(Boolean);
  const isSaved = (voice) => voice.voiceURI === store.get('hoopdad-listen-voice');
  const bestVoice = () => {
    const us = voices.filter(isUS);
    const natural = us.filter(isNatural);
    return voices.find(isSaved) || preferred(natural) || natural[0] || preferred(us)
      || us.find((voice) => voice.default) || us[0] || voices.find((voice) => voice.default) || voices[0];
  };
  const loadVoices = () => {
    const previous = voicePicker.value;
    const english = synth.getVoices().filter((voice) => /^en\b/i.test(voice.lang.replace('_', '-')));
    // Multilingual voices guess the language of each sentence, so a name can switch the accent.
    const steady = english.filter((voice) => !/multilingual/i.test(voice.name));
    voices = steady.length ? steady : english;
    voicePicker.replaceChildren(...voices.map((voice) => new Option(voiceLabel(voice), voice.voiceURI)));
    // Keep a good voice for the whole post, but replace a robotic one if better voices arrive late.
    const inUse = queue.length && voices.find((voice) => voice.voiceURI === previous);
    voicePicker.value = inUse && (isNatural(inUse) || isSaved(inUse)) ? previous : bestVoice()?.voiceURI || '';
    voicePicker.closest('label').hidden = voices.length < 2;
  };
  loadVoices();
  synth.addEventListener?.('voiceschanged', loadVoices);

  // --- Playback ---
  let position = 0;
  let playing = false;
  let current; // Holding the utterance keeps browsers from discarding it mid-sentence.
  let startTimer;
  let voiceWaits = 0;

  const highlight = (element) => {
    document.querySelectorAll('.is-being-read').forEach((node) => node.classList.remove('is-being-read'));
    element?.classList.add('is-being-read');
  };
  const update = () => {
    const label = playing ? 'Pause' : queue.length ? 'Resume' : 'Listen';
    listen.querySelector('span').textContent = label;
    playerToggle.textContent = label;
    player.hidden = !queue.length;
    document.body.classList.toggle('has-listen-player', !!queue.length);
  };
  const silence = () => {
    clearTimeout(startTimer);
    current = undefined;
    synth.cancel();
  };
  const stop = (message = '') => {
    const focusInside = player.contains(document.activeElement);
    silence();
    playing = false;
    queue = [];
    position = 0;
    highlight();
    update();
    status.textContent = message;
    if (focusInside) listen.focus({ preventScroll: true }); // The focused control has just been hidden.
  };
  const failed = () => stop('Your browser could not read this aloud.');
  const speak = () => {
    silence();
    if (position >= queue.length) return stop();
    // Browsers load voices in the background, and Edge may list its natural ones last.
    const ready = voices.some(isSaved) || (/Edg\//.test(navigator.userAgent) ? voices.some(isNatural) : voices.length);
    if (!ready && voiceWaits < 15) {
      voiceWaits += 1;
      loadVoices();
      startTimer = setTimeout(speak, 100);
      return undefined;
    }
    const item = queue[position];
    const utterance = new SpeechSynthesisUtterance(item.text);
    const voice = voices.find((option) => option.voiceURI === voicePicker.value);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || 'en-US';
    utterance.rate = Number(speed.value);
    utterance.onstart = () => { if (current === utterance) clearTimeout(startTimer); };
    utterance.onend = () => {
      if (current !== utterance) return;
      position += 1;
      speak();
    };
    utterance.onerror = () => { if (current === utterance) failed(); };
    current = utterance;
    startTimer = setTimeout(failed, 10000);
    highlight(item.element);
    synth.speak(utterance);
    return undefined;
  };
  // Pausing cancels and later repeats the sentence: speechSynthesis.pause() is unreliable on Android.
  const toggle = () => {
    if (playing) {
      playing = false;
      silence();
    } else {
      status.textContent = '';
      if (!queue.length) queue = buildQueue();
      playing = true;
      speak();
    }
    update();
  };
  const move = (step) => {
    const block = queue[position].block;
    // Back returns to the start of this paragraph first, then to the one before.
    const atStart = position === queue.findIndex((item) => item.block === block);
    const target = step > 0 ? block + 1 : Math.max(1, atStart ? block - 1 : block);
    const next = queue.findIndex((item) => item.block === target);
    if (next === -1) return stop();
    position = next;
    if (playing) speak(); else highlight(queue[position].element);
    return undefined;
  };

  const actions = { toggle, back: () => move(-1), skip: () => move(1), stop: () => stop() };
  listen.addEventListener('click', toggle);
  player.addEventListener('click', (event) => actions[event.target.closest('[data-listen]')?.dataset.listen]?.());
  const savedSpeed = store.get('hoopdad-listen-speed');
  if ([...speed.options].some((option) => option.value === savedSpeed)) speed.value = savedSpeed;
  speed.addEventListener('change', () => {
    store.set('hoopdad-listen-speed', speed.value);
    if (playing) speak();
  });
  voicePicker.addEventListener('change', () => {
    store.set('hoopdad-listen-voice', voicePicker.value);
    if (playing) speak();
  });
  window.addEventListener('pagehide', () => { if (queue.length) stop(); });
  listen.hidden = false;
})();
