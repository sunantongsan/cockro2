# Android content patches

The welcome screen checks `play/patch.json` on the main branch automatically. To ship changed gameplay or art, edit the files in `play/`, run `python3 tools/make_patch.py REVISION` with a higher integer, and commit the content and manifest together. Add a new content file to the generator's file list before generating its manifest.

The Android app checks byte counts and SHA-256 for the complete staged set, reuses matching installed files, switches revisions after verification, and launches the last installed game if offline or interrupted. Increase minEngine for content requiring a new Android shell. Use the Android test APK workflow to package native changes.
