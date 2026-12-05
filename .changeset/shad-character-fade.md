---
"@fluxdown/core-plugins": minor
"@fluxdown/react-base-plugins": minor
"@fluxdown/react-plugins": minor
"@fluxdown/react-native-plugins": minor
"@fluxdown/react-lynx-plugins": minor
"@fluxdown/vue-lynx-plugins": minor
"@fluxdown/vue-base-plugins": minor
"@fluxdown/vue-plugins": minor
"@fluxdown/solid-plugins": minor
"@fluxdown/taro-plugins": minor
"@fluxdown/svelte-plugins": minor
"@fluxdown/angular-plugins": minor
"@fluxdown/uni-app-plugins": minor
"@fluxdown/react-ink-plugins": minor
"@fluxdown/react-native": patch
"@fluxdown/core": patch
"fluxdown": minor
---

Rework the `shad` trailing fade so each newly visible character plays its own opacity fade, independent of reveal progress, instead of a gradient mask that follows the cursor. A fade keeps running after the stream pauses. Each batch's duration adapts to how many characters are already fading: `duration × length ÷ characters in flight`, capped at `duration`, so roughly `length` characters fade at once. `shad` now accepts `length` (default `10`) and `duration` (default `400` ms); the `maskWidth` option and the `SHAD_HOST_VALUE` export are removed, and fade spans use `SHAD_FADE_VALUE`. The chunk effect now shares the same entrance tracking, and fade spans carry stable render keys like chunk batches. On React Native, shad fades each character through its text color alpha, like chunk, instead of measuring and drawing a gradient mask. The Vue, Svelte, Solid, Taro and Angular renderers play the same per-character CSS fade as React. On React Lynx and Vue Lynx, shad fades each character through its text color on the main thread, like chunk, with linear easing; Vue Lynx text animations accept an `easing` like React Lynx. On Uni App, shad fades each character through the same inline effect layer as chunk, with linear easing, and the masked text component and its trailing-word flag are removed. On React Ink, shad blends each character's terminal color from the background to the text color over its fade, instead of shading the tail as a fixed gradient.
