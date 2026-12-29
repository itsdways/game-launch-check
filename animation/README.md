# Animation playback contract

    npm ci
    npx playwright install chromium
    node animation/check.mjs animation/sample.gltf animation/contract.json

Runs the real Three.js GLTFLoader and AnimationMixer in headless Chromium. At explicit times, verifies a uniquely named clip moves the intended nodes to known local positions and leaves any declared bystander at its expected position. Reports observed and expected samples, returns 1 for numeric mismatches and 2 for setup/invalid asset/contract/lookup errors. The bundled synthetic asset moves Mover two units along x while Bystander stays still.

Use an owned, self-contained GLB or glTF with embedded data and supported extensions. Copy the sample contract and supply explicit expected translation vectors in model units. Use a clip and node names unique within the asset. No external networking, custom decoder support, pixel screenshot, real-time GPU frame check, or retargeting is performed. This is asset playback under one pinned runtime, not proof that your game's scene loads or its own animation controller plays it. v1 tests node local translation, not rotations, skins, morph values, or rendered output.

[Khronos glTF Validator](https://github.com/KhronosGroup/glTF-Validator) validates asset structure and [glTF Transform](https://github.com/donmccurdy/glTF-Transform/blob/main/packages/functions/src/inspect.ts) can inventory clip details. [ReversePort](https://github.com/laaielichter/Reverseport/blob/main/docs/guides/gltf-porting.md) has an overlapping asset-level portability goal, including channel target checks. This fixture instead samples the loaded Three.js runtime. [Three.js issue #31987](https://github.com/mrdoob/three.js/issues/31987) documents an inter-viewer morph difference not tested by this translation-only v1.
