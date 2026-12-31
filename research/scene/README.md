# The made-up scene

The example of the first day and the sweeps with a known camera path, on which the engine is measured, are rendered, so that no photo of anybody is needed. Python with Blender in it (`pip install bpy`), some minutes to hours of computing.

- `MODELS` (default `/tmp/huangpian/models`) holds the models of https://github.com/KhronosGroup/glTF-Sample-Assets: FlightHelmet (the folder), GlassVaseFlowers, ToyCar, DiffuseTransmissionTeacup, BoomBox, AntiqueCamera, SheenChair, Lantern (`.glb`); and the skies `venice_sunset_1k.hdr` and `moonless_golf_1k.hdr` of https://polyhaven.com. All of them CC0 1.0.
- `sweep.py` writes `seq_A`, `seq_B`, `seq_C` below `SEQ` (default `/tmp/huangpian/scene`): 36 pictures each and `gt.json`, the true path. They are for `tests/engine.mjs`, `accept.mjs`, `flat.mjs`, `profile.mjs`, `photos.mjs`; `tests/all.sh` leaves out what has no scene.
- `sample.py` writes the views of `site/sample/`.
