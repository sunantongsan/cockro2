# Pot Duck for Roblox

A portrait puzzle with the first 30 ponds from the Android game. Open Pot-Duck-Roblox.rbxlx in Roblox Studio and press Play (F5). Tap ducklings in the direction of their bills, then tap the pot duck. A collision costs one of three hearts. Fenced lanes begin in pond 3, keyed gates in pond 10, and the later ponds add sleepy ducks, turning ducks and eggs. The music and duck calls can be muted in the pond menu. Thai and English use the player's Roblox locale.

To save a private test, choose **File → Publish to Roblox** and create a new experience under your own account. Choose a new experience rather than selecting an existing place. Keep the audience private for the first test. Studio supports Windows and macOS.

The Roblox client draws the original Android artwork with ImageLabel sprites cropped from the creator-owned image atlas 102504151284822. Its place configuration requests portrait on mobile, and the board and controls sit side by side on wide viewports. The play controls respect the safe area while the scenery covers the display.

Best stars are checked by replaying the player's moves on the server and saved via DataStore in published experiences. Studio Play tests use session-only progress.

Build with Python 3 and Node.js:

```sh
python roblox/build.py Pot-Duck-Roblox.rbxlx
```
