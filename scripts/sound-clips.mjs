import { Buffer } from "node:buffer";

// Each note lists its start and duration in seconds, followed by its pitches in hertz.
const scores = {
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

const sampleRate = 24000;
const leadIn = .012;
const attack = .008;
const quiet = .0001;
const headerSize = 44;
const sampleSize = 2;

function renderSamples({ wave, volume, notes }) {
  const end = Math.max(...notes.map(([offset, duration]) => offset + duration));
  const samples = new Float32Array(Math.round((leadIn + end) * sampleRate));

  for (const [offset, duration, ...pitches] of notes) {
    const first = Math.round((leadIn + offset) * sampleRate);
    const frames = Math.round(duration * sampleRate);
    const peak = volume / pitches.length;
    const release = duration / 2;
    for (let frame = 0; frame < frames; frame++) {
      const time = frame / sampleRate;
      let level = peak;
      if (time < attack) level = quiet * Math.pow(peak / quiet, time / attack);
      else if (time > release) level = peak * Math.pow(quiet / peak, (time - release) / release);

      for (const pitch of pitches) {
        const sine = Math.sin(2 * Math.PI * pitch * time);
        const sample = wave === "sine" ? sine : 2 * Math.asin(sine) / Math.PI;
        samples[first + frame] += level * sample;
      }
    }
  }
  return samples;
}

function wavDataUrl(samples) {
  const pcmSize = samples.length * sampleSize;
  const wav = Buffer.alloc(headerSize + pcmSize);

  wav.write("RIFF", 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVE", 8);
  wav.write("fmt ", 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // Linear PCM
  wav.writeUInt16LE(1, 22); // Mono
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * sampleSize, 28);
  wav.writeUInt16LE(sampleSize, 32);
  wav.writeUInt16LE(sampleSize * 8, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(pcmSize, 40);

  for (let frame = 0; frame < samples.length; frame++) {
    const sample = Math.max(-1, Math.min(1, samples[frame]));
    wav.writeInt16LE(Math.round(sample * 32767), headerSize + frame * sampleSize);
  }
  return "data:audio/wav;base64," + wav.toString("base64");
}

export function renderSoundEffects() {
  return Object.fromEntries(
    Object.entries(scores).map(([name, score]) => [name, wavDataUrl(renderSamples(score))])
  );
}
