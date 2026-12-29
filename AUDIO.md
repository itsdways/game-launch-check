# Audio loop QA

Run the same local ambience file through each browser engine's `decodeAudioData` and render its declared wrap with `OfflineAudioContext`. Catch decoded-length changes, quiet padding, abrupt sample jumps and a wrap that differs from the start of the decoded region. The checker does not rewrite files, play audio, or send assets over the network.

```sh
npm ci
npx playwright install chromium firefox webkit
node audio-fixtures/make.mjs
node audio-loop.mjs audio-fixtures/loops.json
node --test audio-loop.test.mjs
GAME_LAUNCH_AUDIO_ALL=1 node --test audio-loop.test.mjs
```

The sample includes intentionally bad assets, so the sample CLI exits 1 when all its engines are available. WAVs are generated locally from a synthetic, non-musical tone. Default tests require Chromium; the environment flag also requires Firefox and WebKit.

Create a JSON manifest next to your assets; paths are relative to the manifest. For example:

```json
{
  "browsers": ["chromium", "firefox", "webkit"],
  "assets": [{"file":"shoreline.ogg","start":0.12,"end":6.5,"duration":6.6,"maxJump":0.15,"maxQuietMs":5}]
}
```

Omit `browsers` to check all three. Omitting loop boundaries checks the full decoded file. `duration` is the expected entire decoded duration in seconds, optional, checked within two sample frames. `start` and `end` use seconds. All checks render at 48 kHz with playback rate 1 and no additional effects. Extremes across channels are reported. `maxJump` is the permitted absolute step on the normalized signal scale, and samples with absolute amplitude ≤0.0001 count as quiet for `maxQuietMs`. Adjust thresholds for the asset: silence can be intentional, and a numeric pass cannot replace listening. Cross-engine parity means the measured channels, decoded frame counts and loop boundaries match exactly; a single engine can never prove parity. Per-engine versions and results are included.

- **0:** requested engines ran and no configured threshold or parity difference was flagged.
- **1:** check ran and found a seam, duration or parity difference to review.
- **2:** invalid manifest, unreadable/oversized (>16 MiB) input, browser unavailable, or a browser couldn't decode/render the asset. Other browsers can still contribute results.

This is not a native Safari or real-device test. Playwright WebKit is an engine build; browser codec support can differ by platform. It does not test autoplay, real-time audio output, device interruption, music, caching, HTMLMediaElement streaming, or the implementation of the game itself.

### Why this check

[Howler #1615](https://github.com/goldfire/howler.js/issues/1615) recorded a loop that worked in Chromium and Safari but cut early in Firefox at the time. That does not mean current Firefox is broken. The [Anipixels loop-seam checker](https://anipixels.github.io/tools/audio-loop-checker/index.html) already provides interactive waveform analysis in one browser and [SpliceSentry](https://github.com/KanadeK/splicesentry) audits named WAV edit points from the command line. This check is specifically for replaying the same declared loop across browser decoders in one CI report. See [Web Audio 1.1 loop behavior](https://www.w3.org/TR/webaudio/#looping-AudioBufferSourceNode).
