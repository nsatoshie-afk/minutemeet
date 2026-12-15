# MinuteMeet demo video: script and shot list (about 3 minutes)

Real minutes, real payments: the video uses normal 60-second minutes, so nothing is sped up.

**Before you press record**
- Both nodes running and the backend running (`node src/server.js` in Ubuntu, window left open).
- Browser window 1 (left half of the screen): `http://127.0.0.1:8787/#/` (student).
- Browser window 2 (right half): `http://127.0.0.1:8787/#/tutor` (tutor dashboard).
- A second Ubuntu window with this typed but not run yet: `cd ~/minutemeet/backend && node scripts/nodes.js status`.
- Do one short test call first and close Jitsi's two pop-ups (press **OK** and **Don't show again**), so they don't appear on camera.
- Recorder: Snipping Tool screen recording (**Win + Shift + R**, drag over the whole screen, check the mic is on), or OBS.

| # | Time | What's on screen | What you say (in your own words) |
|---|---|---|---|
| 1 | 0:00–0:15 | Find-a-tutor page | "This is MinuteMeet. Most help takes ten minutes, but it's sold by the hour, and tutors chase payments for days. Here you pay by the minute, and the tutor gets paid every minute over Fiber." |
| 2 | 0:15–0:35 | Ubuntu: run `node scripts/nodes.js status` | "Behind it are two real Fiber nodes on CKB testnet, running on my PC: a student node and a tutor node, with one payment channel between them. Here's the channel and its balances." |
| 3 | 0:35–0:50 | Pick Ada (2 CKB a minute), set the cap to 2 minutes | "I pick a tutor at 2 CKB a minute and cap it at 2 minutes, so I can never spend more than 4 CKB." |
| 4 | 0:50–1:15 | Press Join. Point at Minute 1 in the payment list, then at the tutor dashboard | "Minute 1 is paid before the call even opens. That's a real Fiber payment, here's its hash, and it settled in under a second. On the right, the tutor's dashboard shows the money arrived." |
| 5 | 1:15–1:55 | Stay on the call screen while you talk | "Every minute, the tutor's node makes an invoice and the student's node pays it. There's no on-chain fee per minute, because it all happens inside the channel. The tutor is always paid before they teach that minute." |
| 6 | 1:55–2:10 | Minute 2 lands on both screens | "There's minute 2, paid the moment minute 1 ran out." |
| 7 | 2:10–2:35 | Cap reached: orange banner counts down 15 s, then "Call paused" | "I've hit my cap, so the money stops. I get 15 seconds of grace, then the call pauses. The tutor was paid for every minute, and nobody owes anybody anything." |
| 8 | 2:35–2:50 | Press **End call**, show the receipt | "When I end the call I get a receipt with every payment hash." |
| 9 | 2:50–3:10 | Receipt, or the README's "Real vs mocked" table | "What's real: every payment, on testnet, between my own two nodes. What's demo: sample tutor profiles and a student wallet I run. Next: stablecoin pricing, hold-invoice deposits for no-shows, and connecting your own wallet." |

**Tips**
- Don't read the script word for word. Say it the way you'd explain it to a friend.
- If a payment takes longer on camera, keep talking. Never edit out a failure to fake success.
- Jitsi's free server is for demos and cuts embedded calls after 5 minutes, so keep the video under 5 minutes.
- Upload to YouTube as Unlisted, then paste the link into CKBoost and the README.
