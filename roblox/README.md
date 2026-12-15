# Pot Duck for Roblox

A portrait puzzle with the first three ponds from the Android game. Open Pot-Duck-Roblox.rbxlx in Roblox Studio and press Play (F5). Tap ducklings in the direction of their bills, then tap the pot duck. A collision costs one of three hearts. The third pond has fenced lanes. Thai and English use the player's Roblox locale.

To save a private test, choose **File → Publish to Roblox** and create a new experience under your own account. Choose a new experience rather than selecting an existing place. Keep the audience private for the first test. Studio supports Windows and macOS.

The place includes the original artwork at two resolutions. Images are decoded once per client. Published places that cannot create editable images use native GUI strips derived from the same artwork. If a published production version uses Creator Hub image assets, set a String attribute named `ImageAsset` on each matching folder in `ReplicatedStorage/PotDuck/Art` to its approved rbxassetid URL. Full image assets and individual cropped sprites can be exported with the build command below. Original background music is omitted. Game feedback uses Roblox's bundled chime.

Best stars are checked by replaying the player's moves on the server and saved via DataStore in published experiences. Studio Play tests use session-only progress.

Build with Python 3, Pillow, zstandard, and Node.js:

```sh
python roblox/build.py Pot-Duck-Roblox.rbxlx
```

To also export full PNGs for the Asset Manager, add `--art-dir png`. No network connection, account credentials, or changes to the Android game are needed for a build.
