# Third-party notices

This repository does not redistribute FFmpeg, Chromium, Blender, Rhubarb, speech models, recorded character voices, the downloaded Commons original, or Python wheels. Optional tools run from separately installed executables or user-selected model directories.

- FFmpeg and FFprobe are external tools. The tested build enables GPL components including libx264. [FFmpeg legal notices](https://ffmpeg.org/legal.html)
- NumPy (Copyright the NumPy Developers) and SciPy (Copyright the SciPy Developers) are optional audio analysis dependencies under BSD-3-Clause. Consult the license text included with the precise Python wheels for bundled code. [NumPy](https://github.com/numpy/numpy/blob/v2.3.5/LICENSE.txt) · [SciPy](https://github.com/scipy/scipy/blob/v1.17.0/LICENSE.txt)
- Playwright by Microsoft is Apache-2.0. Chromium and its separately licensed components come from the installed browser distribution. [Playwright license](https://github.com/microsoft/playwright/blob/v1.62.1/LICENSE) · [Chromium license](https://chromium.googlesource.com/chromium/src/+/main/LICENSE)
- Rhubarb Lip Sync 1.14.0 by Daniel Wolf is MIT. Its acoustic model and other dependencies have separate notices in the upstream license file. [Rhubarb notices](https://github.com/DanielSWolf/rhubarb-lip-sync/blob/v1.14.0/LICENSE.md)
- Optional local speech evaluation uses faster-whisper and CTranslate2 by SYSTRAN under MIT. The independently obtained tiny.en weights are marked MIT at the tested revision. [faster-whisper license](https://github.com/SYSTRAN/faster-whisper/blob/v1.2.1/LICENSE) · [CTranslate2 license](https://github.com/OpenNMT/CTranslate2/blob/master/LICENSE) · [Model card](https://huggingface.co/Systran/faster-whisper-tiny.en/tree/0d3d19a32d3338f10357c0889762bd8d64bbdeba)
- Local test speech uses the external Flite build. Its licensing and voice-related notices are maintained upstream. [Flite COPYING](https://github.com/festvox/flite/blob/master/COPYING)
- Blender 4.3.2 was used as a standalone GPL diagnostic application. [Blender COPYING](https://github.com/blender/blender/blob/v4.3.2/COPYING)
- The optional test videos use **Victoria Harbour skyscrapers.jpg**, Wilfredo Rodríguez (Wilfredor), CC0 1.0. The video places the image on a canvas with visual overlays. The original photograph is not included in the repository. [Wikimedia source](https://commons.wikimedia.org/?curid=36018638) · [CC0](https://creativecommons.org/publicdomain/zero/1.0/)

See the [license register](docs/open-fuzz/lizenzregister.md) for verified versions, planned integrations, and distribution questions.

- AmbientCG material catalog data and preview links are used under the provider’s CC0 terms. No asset archives are bundled. [AmbientCG license](https://docs.ambientcg.com/license/)
- Kokoro ONNX and ONNX Runtime are optional external QA tools. Model weights and voices are not distributed. See the [Phase 6 licensing record](docs/phase-6/lizenzen.md) for exact revisions and unresolved voice provenance.
