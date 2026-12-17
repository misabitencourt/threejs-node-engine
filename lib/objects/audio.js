import * as THREE from 'three';

/**
 * @param {unknown} value
 * @param {number} fallback
 * @returns {number}
 */
function clampVolume(value, fallback) {
  if (value == null || value === '') return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

/**
 * Create a declarative audio element (`sfx` or `music`).
 * Uses `mount: 'audio'` so `create()` wires it to the engine's audio mixer
 * without adding a mesh to the Three.js scene graph.
 * @param {object} def
 * @param {'sfx' | 'music'} kind
 */
function createAudioElement(def, kind) {
  const isMusic = kind === 'music';
  const root = new THREE.Group();
  let file = String(def.file ?? def.audio ?? def.src ?? def.path ?? '');
  let volume = clampVolume(def.volume, isMusic ? 0.4 : 0.85);
  let loop = isMusic ? def.loop !== false : !!def.loop;
  let autoplay = def.autoplay != null ? !!def.autoplay : isMusic;
  /** @type {Awaited<ReturnType<typeof import('../platform/audio.js').createAudio>> | null} */
  let audioRef = null;

  function play() {
    if (!audioRef?.enabled || !file) return Promise.resolve();
    const fn = isMusic ? audioRef.playMusic : audioRef.playSfx;
    return fn(file, isMusic ? { loop, volume } : { volume }).catch((err) => {
      console.warn(`[engine] ${kind} failed (${file}):`, err?.message || err);
    });
  }

  return {
    root,
    def,
    mount: 'audio',
    /**
     * @param {typeof audioRef} audio
     */
    onAttach(audio) {
      audioRef = audio ?? null;
      if (autoplay) void play();
    },
    get file() {
      return file;
    },
    set file(value) {
      file = String(value ?? '');
      def.file = file;
    },
    get volume() {
      return volume;
    },
    set volume(value) {
      volume = clampVolume(value, volume);
      def.volume = volume;
    },
    get loop() {
      return loop;
    },
    set loop(value) {
      loop = !!value;
      def.loop = loop;
    },
    get autoplay() {
      return autoplay;
    },
    set autoplay(value) {
      autoplay = !!value;
      def.autoplay = autoplay;
    },
    play,
    stop() {
      if (isMusic) audioRef?.stopMusic?.();
    },
    pause() {
      if (isMusic) audioRef?.pauseMusic?.();
    },
    resume() {
      if (isMusic) audioRef?.resumeMusic?.();
    },
    dispose() {
      if (isMusic) audioRef?.stopMusic?.();
    },
    update: () => {},
  };
}

/**
 * Create a declarative sound effect (`sfx`) scene element.
 * @param {object} def
 */
export function createSfxObject(def) {
  return createAudioElement(def, 'sfx');
}

/**
 * Create a declarative music soundtrack (`music`) scene element.
 * @param {object} def
 */
export function createMusicObject(def) {
  return createAudioElement(def, 'music');
}
