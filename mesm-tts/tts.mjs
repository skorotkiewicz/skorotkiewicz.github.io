const form = document.querySelector("#mesm-tts-demo");
const text = form.querySelector("textarea");
const speak = form.querySelector('[type="submit"]');
const stop = form.querySelector('[type="button"]');
const status = form.querySelector('[role="status"]');
let context, engine, source;

function loadHeart() {
  engine ??= import("./runtime/paradee.mjs")
    .then(({ loadParadee }) => loadParadee({ model: "v3" }))
    .catch((error) => {
      engine = undefined; // Let the reader retry a failed asset load.
      throw error;
    });
  return engine;
}

function stopPlayback() {
  if (!source) return;
  const previous = source;
  source = undefined;
  previous.stop();
  previous.disconnect();
  stop.disabled = true;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (speak.disabled) return;
  const sentence = text.value.trim();
  if (!sentence) {
    status.textContent = "Enter some text to read aloud.";
    text.focus();
    return;
  }
  stopPlayback();
  speak.disabled = true;
  status.textContent = engine ? "Generating speech…" : "Loading Heart v3…";
  try {
    context ??= new AudioContext();
    await context.resume(); // Resume from the button's user gesture.
    const tts = await loadHeart();
    const samples = await tts.synth(sentence);
    if (!samples.length) {
      status.textContent = "No speech was generated. Try a short English sentence.";
      return;
    }
    const buffer = context.createBuffer(1, samples.length, tts.sampleRate);
    buffer.copyToChannel(samples, 0);
    const playback = context.createBufferSource();
    playback.buffer = buffer;
    playback.connect(context.destination);
    playback.onended = () => {
      if (source !== playback) return;
      source = undefined;
      playback.disconnect();
      stop.disabled = true;
      status.textContent = "Done.";
    };
    playback.start();
    source = playback;
    stop.disabled = false;
    status.textContent = "Playing Heart v3…";
  } catch (error) {
    console.error("Heart v3 demo:", error);
    status.textContent = "Couldn’t play Heart v3. Try again or open the full demo above.";
  } finally {
    speak.disabled = false;
  }
});

stop.addEventListener("click", () => {
  stopPlayback();
  status.textContent = "Stopped.";
});

speak.disabled = false;
