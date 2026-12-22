# Third-Party Notices

Ponytail Copilot Sync incorporates upstream work by DietrichGebert from <https://github.com/DietrichGebert/ponytail>. The upstream release, commit, asset allow-list, and checksums are recorded authoritatively in `upstream.json`. The upstream README at the pinned revision is reproduced in `UPSTREAM-README.md`.

The full MIT license is in [LICENSE](LICENSE) and is included in both the packaged VSIX and the Agent Plugin source.

## Artwork

`media/ponytail-integration.png` is an AI-assisted adaptation of upstream [`assets/logo.png`](https://github.com/DietrichGebert/ponytail/blob/7801d061243d7b753bad0e0b3c057cd250b11755/assets/logo.png), distributed under the upstream repository's MIT license, copyright (c) 2026 DietrichGebert. No separate artwork license was present in that asset directory at the pinned revision. The adaptation adds generic editor and plug badges and a square composition to distinguish this community integration. The unchanged original is retained as `resources/ponytail-original.png` in the source repository.

Artwork source commit: `7801d061243d7b753bad0e0b3c057cd250b11755` (v5.3.3). SHA-256: `818905aa5c99519b4e648fee82828c97dbeb471603335c990605dfe29b966121`. This presentation asset is pinned separately from the prompt updater; future artwork changes need review and an updated attribution record.

`media/ponytail-status.svg` (U+E001, dark themes) and `media/ponytail-status-light.svg` (U+E002, light themes) are monochrome adaptations of the original face in `media/ponytail.woff`. Both derivatives use the same upstream MIT license and attribution. The font was generated with svgtofont (startUnicode 0xe001, fontHeight 1000, normalize, centerHorizontally, fixedWidth), an asset-generation tool rather than a runtime dependency.

The community integration does not claim authorship of the upstream artwork or endorsement by its creators. It does not incorporate Microsoft's Visual Studio Code logo; see the [VS Code brand guidelines](https://code.visualstudio.com/brand).

## Board and reports

The original Board and its logo module from Ponytail 5.4.0 are bundled under the upstream MIT license above. The Gain and Debt pages reuse the Board stylesheet and colors.

## ignore

The extension bundles the MIT-licensed ignore library for nested ignore rules.

Copyright (c) 2013 Kael Zhang <i@kael.me>, contributors
http://kael.me/

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.