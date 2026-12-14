"""Synthesise the pond effect sounds into play/. Needs numpy and ffmpeg with libvorbis.

water-run.ogg  quick paddling footsteps on water, for a duck running out of the nest
duck-drop.ogg  a soft cartoon falling whistle, for the flock dropping into the pond
land.ogg       a deep plop under the supplied splash.ogg, for one duck landing
"""
import subprocess
import tempfile
from pathlib import Path

import numpy as np

SR = 44100
play = Path(__file__).resolve().parents[1] / "play"
rand = np.random.default_rng(7)


def bubble(f0, rise, tau, length):
    """A rising, decaying sine: the ring of a small air bubble closing in water."""
    t = np.arange(int(length * SR)) / SR
    freq = f0 * (1 + rise * t)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    return np.sin(phase) * np.exp(-t / tau) * np.minimum(1, t / 0.002)


def noise_burst(tau, length, lo, hi):
    n = int(length * SR)
    spec = np.fft.rfft(rand.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    spec[(f < lo) | (f > hi)] = 0
    burst = np.fft.irfft(spec, n)
    burst /= np.abs(burst).max()
    t = np.arange(n) / SR
    return burst * np.exp(-t / tau) * np.minimum(1, t / 0.001)


def place(out, clip, at):
    i = int(at * SR)
    end = min(len(out), i + len(clip))
    out[i:end] += clip[:end - i]


def write(name, data):
    data = data / np.abs(data).max() * 0.7
    with tempfile.NamedTemporaryFile(suffix=".wav") as wav:
        pcm = (data * 32767).astype("<i2").tobytes()
        header = (b"RIFF" + (36 + len(pcm)).to_bytes(4, "little") + b"WAVEfmt " + (16).to_bytes(4, "little")
                  + (1).to_bytes(2, "little") + (1).to_bytes(2, "little") + SR.to_bytes(4, "little")
                  + (SR * 2).to_bytes(4, "little") + (2).to_bytes(2, "little") + (16).to_bytes(2, "little")
                  + b"data" + len(pcm).to_bytes(4, "little"))
        wav.write(header + pcm); wav.flush()
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav.name, "-c:a", "libvorbis", "-q:a", "4",
                        str(play / name)], check=True)


# Seven light slaps with bubbles, speeding up a little like a duck taking off.
run = np.zeros(int(0.75 * SR))
at = 0.0
for step in range(7):
    place(run, noise_burst(0.010, 0.05, 900, 6000) * 0.55, at)
    place(run, bubble(rand.uniform(520, 900), rand.uniform(9, 16), 0.022, 0.09), at + 0.004)
    for _ in range(2):
        place(run, bubble(rand.uniform(1500, 2800), 10, 0.010, 0.04) * 0.35, at + rand.uniform(0.01, 0.05))
    at += 0.095 - step * 0.006
run *= np.minimum(1, np.linspace(1.6, 0, len(run)))
write("water-run.ogg", run)

# A gentle descending whistle with a little vibrato.
t = np.arange(int(0.42 * SR)) / SR
freq = 1250 * (520 / 1250) ** (t / t[-1]) * (1 + 0.025 * np.sin(2 * np.pi * 9 * t))
phase = 2 * np.pi * np.cumsum(freq) / SR
whistle = (np.sin(phase) + 0.18 * np.sin(2 * phase)) * np.minimum(1, t / 0.03) * np.minimum(1, (t[-1] - t) / 0.06)
write("duck-drop.ogg", whistle * 0.6)

# A deep plop with the supplied splash on top.
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(play / "splash.ogg"), "-f", "s16le", "-ac", "1",
                      "-ar", str(SR), "-"], capture_output=True, check=True).stdout
splash = np.frombuffer(raw, "<i2").astype(float) / 32768
land = np.zeros(len(splash) + int(0.02 * SR))
place(land, bubble(230, 6, 0.045, 0.2) * 0.9, 0)
place(land, splash / np.abs(splash).max(), 0.012)
write("land.ogg", land)
