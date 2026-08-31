// Retro 8-bit & Fantasy Web Audio Synthesizer for Aethelgard

class AudioEngine {
  private ctx: AudioContext | null = null;
  private isMuted: boolean = false;

  private initContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  // Play custom synthesized tone
  public playTone(freq: number, type: OscillatorType = 'sine', duration: number = 0.1, gainVal: number = 0.15) {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

      gain.gain.setValueAtTime(gainVal, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + duration);
    } catch {
      // Audio fallback silent
    }
  }

  // UI Button Click
  public playClick() {
    if (this.isMuted) return;
    this.playTone(720, 'triangle', 0.04, 0.08);
  }

  // Level Up (OSRS iconic celebratory ascending brass/chime sequence)
  public playLevelUp() {
    if (this.isMuted) return;
    const notes = [
      { f: 392.00, t: 0.12, type: 'triangle' as OscillatorType }, // G4
      { f: 523.25, t: 0.14, type: 'triangle' as OscillatorType }, // C5
      { f: 659.25, t: 0.16, type: 'triangle' as OscillatorType }, // E5
      { f: 783.99, t: 0.20, type: 'triangle' as OscillatorType }, // G5
      { f: 1046.50, t: 0.45, type: 'sine' as OscillatorType },    // C6
    ];

    notes.forEach((note, index) => {
      setTimeout(() => {
        this.playTone(note.f, note.type, note.t, 0.2);
      }, index * 110);
    });
  }

  // Woodcutting Chop (wood thud)
  public playChop() {
    if (this.isMuted) return;
    this.playTone(180, 'square', 0.08, 0.12);
    setTimeout(() => this.playTone(120, 'triangle', 0.1, 0.15), 30);
  }

  // Mining Clang (metallic resonance)
  public playMine() {
    if (this.isMuted) return;
    this.playTone(880, 'triangle', 0.05, 0.15);
    setTimeout(() => this.playTone(440, 'square', 0.12, 0.1), 20);
  }

  // Fishing Splash (liquid bubble)
  public playFish() {
    if (this.isMuted) return;
    this.playTone(320, 'sine', 0.1, 0.1);
    setTimeout(() => this.playTone(480, 'sine', 0.12, 0.12), 60);
    setTimeout(() => this.playTone(600, 'sine', 0.15, 0.15), 110);
  }

  // Forage / Leaf rustle
  public playForage() {
    if (this.isMuted) return;
    this.playTone(520, 'sine', 0.08, 0.08);
    setTimeout(() => this.playTone(640, 'sine', 0.09, 0.1), 40);
  }

  // Gold coins jingling
  public playCoins() {
    if (this.isMuted) return;
    const coins = [987.77, 1174.66, 1318.51, 1567.98];
    coins.forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'sine', 0.1, 0.12), i * 50);
    });
  }

  // Crafting anvil hammering
  public playSmithing() {
    if (this.isMuted) return;
    this.playTone(700, 'square', 0.08, 0.15);
    setTimeout(() => this.playTone(1200, 'triangle', 0.15, 0.18), 70);
  }

  // Cooking sizzling
  public playCook() {
    if (this.isMuted) return;
    this.playTone(280, 'sawtooth', 0.08, 0.05);
    setTimeout(() => this.playTone(340, 'sawtooth', 0.1, 0.05), 80);
  }

  // Combat Hit (Sword slash)
  public playSlash() {
    if (this.isMuted) return;
    this.playTone(350, 'sawtooth', 0.06, 0.18);
    setTimeout(() => this.playTone(140, 'triangle', 0.12, 0.2), 30);
  }

  // Monster hit / take damage
  public playMonsterHit() {
    if (this.isMuted) return;
    this.playTone(110, 'sawtooth', 0.2, 0.22);
  }

  // Dinosaur Roar / Beast sound
  public playDinoRoar() {
    if (this.isMuted) return;
    this.playTone(90, 'sawtooth', 0.35, 0.25);
    setTimeout(() => this.playTone(130, 'sawtooth', 0.3, 0.2), 100);
    setTimeout(() => this.playTone(70, 'sawtooth', 0.4, 0.25), 250);
  }

  // Dart Tranquilizer / Whistle
  public playTranquilizer() {
    if (this.isMuted) return;
    this.playTone(880, 'sine', 0.08, 0.12);
    setTimeout(() => this.playTone(440, 'triangle', 0.15, 0.1), 50);
  }

  // Victory Fanfare
  public playVictory() {
    if (this.isMuted) return;
    const chords = [523.25, 659.25, 783.99, 1046.5];
    chords.forEach((c, idx) => {
      setTimeout(() => this.playTone(c, 'triangle', 0.35, 0.2), idx * 80);
    });
  }
}

export const sound = new AudioEngine();
