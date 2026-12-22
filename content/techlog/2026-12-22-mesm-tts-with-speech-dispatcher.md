---
title: "Mesm TTS with Speech Dispatcher"
date: 2026-12-22T10:59:07+01:00
year: "2026"
month: "2026/12"
# categories:
#   - Posts
tags:
  - linux
  - tts
  - speech-dispatcher
slug: mesm-tts-with-speech-dispatcher
draft: false
---

[Mesm TTS](https://huggingface.co/mesmertech/mesm-tts) surprised me: for something
this small, it sounds remarkably natural. Heart v3 fits its voice model,
pronunciation data, and WebAssembly engine into a **0.98 MB compressed browser
bundle**. You can listen to it in the [browser demo](https://mesmer.tools/free-tools/tts-generator).

Here's how I set it up with Speech Dispatcher on Arch Linux.

I use **Heart v3** and **Miles** as examples, but you can choose any of Mesm
TTS's [ten English voices](https://huggingface.co/mesmertech/mesm-tts#listen). The bundled Node CLI loads the selected model for
each utterance and generates the audio locally without a separate TTS server.

```text
spd-say → Speech Dispatcher (sd_generic) → wrapper → web/say.mjs → WAV → aplay
```

### Try Heart v3 in your browser

<!--Type a short English sentence and press **Speak**. The first click downloads the
voice model. Your text stays in this tab, and you don’t need Speech Dispatcher
for this demo.-->

<form id="mesm-tts-demo">
  <p>
    <label for="mesm-tts-text">Text to speak (up to 400 characters)</label><br>
    <textarea id="mesm-tts-text" rows="3" maxlength="400" required style="width: 100%; box-sizing: border-box; font: inherit">Hello! This is Heart v3, speaking right in your browser.</textarea>
  </p>
  <p>
    <button type="submit" disabled>Speak</button>
    <button type="button" disabled>Stop</button>
    <span role="status" aria-atomic="true"></span>
  </p>
</form>
<noscript><p>Enable JavaScript to try the inline demo.</p></noscript>
<script type="module" src="/mesm-tts/tts.mjs"></script>

#### 1. Install and test the prerequisites

On Arch Linux, install Speech Dispatcher (which includes `sd_generic`) and
`alsa-utils` (which provides `aplay`):

```bash
sudo pacman -S --needed speech-dispatcher alsa-utils
```

<small>
You’ll need Node.js 20 or newer. If you already use `nvm`, your existing
installation is fine as long as it meets that requirement. Otherwise, install
Arch’s `nodejs` package.

If you don’t have `hf`, install the [Hugging Face CLI](https://huggingface.co/docs/huggingface_hub/guides/cli)
before running the download command below.
</small>

```bash
hf download mesmertech/mesm-tts --local-dir "$HOME/Dev/Python/mesm-tts"
cd "$HOME/Dev/Python/mesm-tts"
node --version
command -v node
node web/say.mjs --list
```

If you used `git clone` instead and got Git LFS pointers in place of the model
or WASM files, install `git-lfs` and run `git lfs pull` from the repository.

Test synthesis and playback before configuring Speech Dispatcher:

```bash
wav=$(mktemp --suffix=.wav)
node web/say.mjs "Hello from Heart v3." "$wav" heart --model v3 && aplay -q "$wav"
rm -f -- "$wav"
```

#### 2. Create the wrapper

```bash
mkdir -p ~/.config/speech-dispatcher/modules
```

Save the following as `~/.config/speech-dispatcher/modules/mesm-tts-wrapper.sh`.
Set `NODE` to the absolute path printed by `command -v node` above, especially
if you use `nvm`: the Speech Dispatcher service won't load your shell profile.
Adjust `REPO` if your checkout is elsewhere.

```bash
#!/usr/bin/env bash
set -euo pipefail

NODE=/usr/bin/node
REPO="$HOME/Dev/Python/mesm-tts"

rate=${1:-0}
voice=${2:-heart}
text=$(cat)
[[ -n ${text//[[:space:]]/} ]] || exit 0

speed=$(LC_ALL=C awk -v rate="$rate" 'BEGIN {
    if (rate < -100) rate = -100
    if (rate > 100) rate = 100
    print 1 + (rate < 0 ? rate / 200 : rate / 100)
}')

model=()
if [[ $voice == heart ]]; then
    model=(--model v3)
fi

# A leading space keeps text starting with "--" from becoming a CLI option.
# Send WAV to aplay on fd 3; keep the CLI's status line off the audio pipe.
"$NODE" "$REPO/web/say.mjs" " $text" /dev/fd/3 "$voice" \
    --speed "$speed" "${model[@]}" 3>&1 1>&2 | aplay -q
```

Make it executable and test it directly:

```bash
chmod 755 ~/.config/speech-dispatcher/modules/mesm-tts-wrapper.sh
printf '%s\n' "It's working!" | ~/.config/speech-dispatcher/modules/mesm-tts-wrapper.sh 0 heart
```

Speech Dispatcher rates `-100`, `0`, and `100` map to Mesm speeds `0.5`, `1.0`,
and `2.0`. This wrapper handles voice and rate; it leaves pitch and volume at
their normal settings. Adjust volume in your system mixer.

#### 3. Add the generic output module

Save this as `~/.config/speech-dispatcher/modules/mesm-tts-generic.conf`.
Replace `/home/mod` with your actual home directory if it differs. Keep the
backslashes around the quotes: `sd_generic` escapes apostrophes in `$DATA` for
use inside shell single quotes.

```conf
GenericExecuteSynth "printf %s \'$DATA\' | \"/home/mod/.config/speech-dispatcher/modules/mesm-tts-wrapper.sh\" $RATE \"$VOICE\""
GenericCmdDependency "aplay"

GenericLanguage "en" "en" "UTF-8"
GenericCharset "UTF-8"
AddVoice "en" "female1" "heart"
AddVoice "en" "male1" "miles"
DefaultVoice "heart"
```

Add this line to `~/.config/speech-dispatcher/speechd.conf`. If you don't have a
user config yet, copy `/etc/speech-dispatcher/speechd.conf` there first.

```conf
AddModule "mesm-tts" "sd_generic" "mesm-tts-generic.conf"
```

On a systemd user setup, start or restart Speech Dispatcher to load the new
module:

```bash
systemctl --user restart speech-dispatcher.service
```

If Speech Dispatcher isn't managed by systemd on your setup, restart it the way
you normally start it so it rereads the configuration.

#### 4. Use it

```bash
spd-say -O                          # look for mesm-tts
spd-say -w -o mesm-tts -l en -t female1 "Hello from Heart v3."
spd-say -w -o mesm-tts -l en -t male1 "Hello from Miles."
spd-say -w -o mesm-tts -l en -t female1 -r 35 "A little faster."
```

`-t` selects a Speech Dispatcher voice type, not a Mesm voice ID. Use it
explicitly when testing: without it, Speech Dispatcher may request `male1`.
`DefaultVoice "heart"` is the fallback when the requested type has no mapping.

To use **Heart v4** or **Heart v2g+**, change `--model v3` in the wrapper to
`--model v4` or `--model v2g_v3`.

Find other voice IDs with `node web/say.mjs --list`. Change an `AddVoice` mapping
or add one for another voice type (for example, `AddVoice "en" "female2" "wren"`),
then restart Speech Dispatcher and select that type with `-t`. For non-Heart
voices, the CLI can optionally use `npm install --no-save phonemizer` in the
repo to handle words outside its lexicon.

To make Mesm TTS the default, replace the existing `DefaultModule` line in
`speechd.conf` with `DefaultModule mesm-tts` and restart Speech Dispatcher.

#### Troubleshooting

- **Mesm TTS isn't listed:** Check the `AddModule` line, the module config
  filename, and `journalctl --user -u speech-dispatcher.service -b -n 50`.
- **`-t male1` still sounds like Heart:** Check that the module config has
  `AddVoice "en" "male1" "miles"` and that you restarted Speech Dispatcher
  after saving it. Without that mapping, the module falls back to Heart.
- **The module is listed but silent:** Test the wrapper directly as shown
  above. Verify the absolute Node path and the wrapper's execute permission.
  If synthesis succeeds but `aplay` reports a device error, check your default
  ALSA output device separately with the WAV test in step 1.

#### Related

Looking for another local TTS option? My [Inflect setup for Speech Dispatcher](https://github.com/skorotkiewicz/inflect-speechd) can run alongside Mesm TTS.
