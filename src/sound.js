// Each note lists its start and duration in seconds, followed by its pitches in hertz.
const SOUND_EFFECTS = {
  choice: {
    wave: "sine",
    volume: .035,
    notes: [[0, .05, 700]]
  },
  sessionWon: {
    wave: "triangle",
    volume: .105,
    notes: [
      [0, .11, 523.25],
      [.09, .12, 659.25],
      [.19, .13, 783.99],
      [.30, .34, 659.25, 783.99, 1046.50]
    ]
  },
  fanfare: {
    wave: "triangle",
    volume: .27,
    notes: [
      [0, .15, 523.25],
      [.17, .15, 523.25],
      [.34, .21, 523.25, 783.99],
      [.57, .30, 783.99, 1046.50],
      [.90, .15, 698.46, 880],
      [1.08, .15, 783.99, 987.77],
      [1.26, .24, 587.33, 783.99, 1174.66],
      [1.53, .78, 261.63, 659.25, 783.99, 1046.50]
    ]
  }
};

let gameAudioContext;
let playingSound;
let latestSoundRequest = 0;

async function playGameSound(effect) {
  const AudioContext = window.AudioContext ?? window.webkitAudioContext;
  if (!AudioContext) return;

  const request = ++latestSoundRequest;
  try {
    gameAudioContext ??= new AudioContext();
    const context = gameAudioContext;
    if (context.state !== "running") await context.resume();
    if (context.state !== "running" || request !== latestSoundRequest) return;

    const previous = playingSound;
    const output = context.createGain();
    playingSound = output;
    output.connect(context.destination);
    if (previous) {
      previous.gain.setTargetAtTime(0, context.currentTime, .012);
      window.setTimeout(() => previous.disconnect(), 90);
    }

    const start = context.currentTime + .012;
    for (const [offset, duration, ...pitches] of effect.notes) {
      const noteStart = start + offset;
      const noteEnd = noteStart + duration;
      const peak = effect.volume / pitches.length;
      for (const pitch of pitches) {
        const voice = context.createOscillator();
        const envelope = context.createGain();
        voice.type = effect.wave;
        voice.frequency.value = pitch;
        envelope.gain.setValueAtTime(.0001, noteStart);
        envelope.gain.exponentialRampToValueAtTime(peak, noteStart + .008);
        envelope.gain.setValueAtTime(peak, noteStart + duration * .5);
        envelope.gain.exponentialRampToValueAtTime(.0001, noteEnd);
        voice.connect(envelope);
        envelope.connect(output);
        voice.start(noteStart);
        voice.stop(noteEnd);
      }
    }
  } catch {
    // Audio can be blocked by the browser or device.
  }
}
