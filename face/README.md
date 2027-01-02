The finders behind **Portrait** and **Subject**. Everything here is Google's [MediaPipe](https://github.com/google-ai-edge/mediapipe) 0.10.21, unchanged, under the Apache 2.0 licence in `LICENSE`:
`vision_bundle.mjs` and `vision_wasm_internal.*` from the npm package `@mediapipe/tasks-vision`, and the models `face_landmarker`, `hair_segmenter`, `selfie_segmenter` and `magic_touch` from Google's model store.
It runs in the browser. Photos are never sent anywhere.
