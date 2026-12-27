# Article downloads on small touch screens

Shanghai measurements on 2026-12-27 against a0a818c7 showed that the Chinese
2026 annual review served a 56,343-byte compressed CJK manifest and a 32,019-byte
highlight.js bundle. A small touch screen with JavaScript enabled uses system
fonts. This article contains inline code but no preformatted code blocks.

The preload media query mirrors the small-touch check in reading-fonts.js.
Remove the query before activating an eligible stylesheet so a later rotation
does not disable it. The noscript link remains unconditional. On posts Hugo
only includes highlight.js when rendered content contains a pre element. Other
layouts may use pre elements outside their content.

Check the annual review and the Muse article with an empty cache. The phone
should fetch neither font CSS nor font slices. Only Muse should fetch the
highlighter and apply it to its code. The desktop must still handle slow font
CSS without moving the reader. Run scripts/reading-fonts.test.mjs and
tests/e2e/home-first-paint.spec.ts against production Hugo output. Compare
transferred bytes separately from timing and connection failures.
