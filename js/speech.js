// Wraps the browser's speech recognition and speech synthesis.

const Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;

const ERRORS = {
  'not-allowed': 'Microphone access is blocked. Allow it in the browser’s site settings, then try again.',
  'service-not-allowed': 'This browser has speech recognition turned off. Buttons and typing still work.',
  'audio-capture': 'No microphone was found.',
  network: 'Speech recognition needs an internet connection.',
  'language-not-supported': 'Speech recognition does not support this language.',
};

export class Voice {
  static supported = Boolean(Recognition);

  constructor({ onText, onInterim, onState }) {
    Object.assign(this, { onText, onInterim, onState });
    this.on = false;
    this.speaking = false;
    this.running = false;
    this.quickEnds = 0;
    if (!Recognition) return;

    const rec = this.rec = new Recognition();
    rec.lang = navigator.language || 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    // Android repeats earlier results in continuous mode, so restart per phrase there.
    rec.continuous = !/Android/i.test(navigator.userAgent);

    rec.onresult = (event) => {
      if (!this.on || this.speaking) return;
      this.quickEnds = 0;
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result.isFinal) { interim += result[0].transcript; continue; }
        const options = Array.from(result, (r) => r.transcript.trim()).filter(Boolean);
        if (options.length) this.onText(options);
      }
      if (interim) this.onInterim(interim.trim());
    };
    rec.onerror = ({ error }) => {
      if (ERRORS[error]) this.stop(ERRORS[error]);
    };
    rec.onend = () => {
      this.running = false;
      if (!this.on || this.speaking) return;
      this.quickEnds = Date.now() - this.beganAt < 1000 ? this.quickEnds + 1 : 0;
      if (this.quickEnds >= 5) return this.stop('Listening keeps cutting out. Tap the microphone to try again.');
      setTimeout(() => this.listen(), 250);
    };
    document.addEventListener('visibilitychange', () => this.listen());
  }

  start() {
    if (!this.rec || this.on) return;
    this.on = true;
    this.quickEnds = 0;
    this.listen();
    this.onState(true);
  }

  stop(reason) {
    if (!this.on) return;
    this.on = false;
    if (this.running) this.rec.abort();
    this.onState(false, reason);
  }

  listen() {
    if (!this.on || this.running || this.speaking || document.hidden) return;
    try {
      this.rec.start();
      this.running = true;
      this.beganAt = Date.now();
    } catch {
      // The previous run has not fully closed yet.
      setTimeout(() => this.listen(), 300);
    }
  }

  /** Speak a reply with the microphone closed, so the app never hears itself. */
  speak(text) {
    if (!globalThis.speechSynthesis) return;
    speechSynthesis.cancel();
    const id = this.utteranceId = (this.utteranceId ?? 0) + 1;
    const utterance = this.utterance = new SpeechSynthesisUtterance(text);
    const finish = () => {
      if (id !== this.utteranceId || !this.speaking) return;
      this.speaking = false;
      setTimeout(() => this.listen(), 150);
    };
    this.speaking = true;
    if (this.running) this.rec.abort();
    utterance.onend = utterance.onerror = finish;
    // Some browsers never fire onend; do not leave the microphone closed.
    setTimeout(finish, 2500 + text.length * 90);
    speechSynthesis.speak(utterance);
  }
}
