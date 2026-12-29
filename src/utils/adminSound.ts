export const ADMIN_SOUND_STORAGE_KEY = 'awn-admin-sound-enabled';

type AudioContextCtor = typeof AudioContext;

let sharedAudioCtx: AudioContext | null = null;
let lastTonePlayedAt = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & { webkitAudioContext?: AudioContextCtor };
  const Ctor = window.AudioContext ?? win.webkitAudioContext;
  if (!Ctor) return null;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

export function getAdminSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(ADMIN_SOUND_STORAGE_KEY);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

export function setAdminSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ADMIN_SOUND_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage restrictions
  }
}

function playChimeOnContext(ctx: AudioContext): void {
  const baseTime = ctx.currentTime + 0.01;

  const scheduleNote = (freq: number, startOffset: number, duration: number) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, baseTime + startOffset);

    gain.gain.setValueAtTime(0.0001, baseTime + startOffset);
    gain.gain.exponentialRampToValueAtTime(0.055, baseTime + startOffset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, baseTime + startOffset + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(baseTime + startOffset);
    osc.stop(baseTime + startOffset + duration + 0.01);
  };

  scheduleNote(587.33, 0, 0.13); // D5
  scheduleNote(880.0, 0.11, 0.17); // A5
}

/**
 * يشغّل نغمة تنبيه لطيفة وخفيفة عبر Web Audio API بدون ملفات MP3 أو مكتبات خارجية،
 * مع تجاوز قيود autoplay بصمت دون أخطاء console.
 */
export function playAdminNotificationTone(): void {
  if (!getAdminSoundEnabled()) return;

  const nowMs = Date.now();
  if (nowMs - lastTonePlayedAt < 1200) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    lastTonePlayedAt = nowMs;
    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          if (ctx.state === 'running') {
            playChimeOnContext(ctx);
          }
        })
        .catch(() => undefined);
      return;
    }

    playChimeOnContext(ctx);
  } catch {
    // ignore Web Audio autoplay / hardware errors silently
  }
}
