# TV Voice Remote

Speak on your phone, play on a Samsung (Tizen) TV. Installable web app (PWA).

## Deploy
    npx vercel login
    npx vercel --prod

## Set up on the phone (same Wi-Fi as the TV)
1. Open the Vercel link in Chrome, then menu → Add to Home screen → Install.
2. Settings: TV IP address, then the YouTube TV code
   (TV: YouTube → Settings → Link with TV code).
3. Allow the microphone and "local network" when Chrome asks.

## Say
- "play Kesariya song": plays the first result
- "cricket highlights": shows results, tap one
- "open Netflix" / "YouTube kholo"
- "pause", "play", "next"
- "volume up 5", "mute", "home", "back", "channel 105"

## Remote
Buttons and typing go over Wi-Fi to the TV. First time: Open TV page -> Advanced -> Proceed, then Allow on the TV.
Tap "Swipe" to use the round pad as a touchpad. Long-press the app icon for "Voice search".

## Limits
- Netflix and Prime Video can be opened, not searched.
- Cannot use the phone's IR blaster (no browser API). Power on with the remote or IR app.
- YouTube linking uses an unofficial Google API, so it can break.

## Develop
    npm test
    npm run dev    # http://localhost:3000
