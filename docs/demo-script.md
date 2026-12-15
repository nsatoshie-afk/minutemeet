# MinuteMeet demo video: script and shot list (about 2.5 minutes)

**Setup before recording**
- Both nodes running, channel ready (`node scripts/nodes.js status` shows ChannelReady).
- For the video, use 20-second "minutes" so viewers see several payments without waiting: put `MINUTE_MS=20000` in `backend/.env`, then `npm start`. Say on camera that minutes are shortened for the video. Switch back to `60000` afterwards.
- Two browser windows side by side: left is the **student** at `http://127.0.0.1:8787/#/`, right is the **tutor dashboard** at `http://127.0.0.1:8787/#/tutor`.
- A terminal ready with `node scripts/nodes.js status`.
- Screen recorder: Windows Game Bar (Win + Alt + R) or OBS. Record your voice with the mic.

| # | Time | What's on screen | What you say (in your own words) |
|---|---|---|---|
| 1 | 0:00–0:15 | Find-a-tutor page | "This is MinuteMeet. Most help takes ten minutes, but it's sold by the hour, and tutors chase payments for days. Here you pay by the minute, and the tutor gets paid every minute over Fiber." |
| 2 | 0:15–0:35 | Terminal: `node scripts/nodes.js status` | "Behind it are two real Fiber nodes on CKB testnet, a student node and a tutor node, with one payment channel between them. Here's the channel and its balances." |
| 3 | 0:35–0:50 | Click Ada, then set the cap to 3 minutes | "I pick a tutor at 2 CKB a minute and set a cap of 3 minutes, so I can never spend more than 6 CKB." |
| 4 | 0:50–1:20 | Click Join. The call opens. Point at the payment feed, then at the tutor dashboard on the right | "Minute 1 is paid before the call even opens. That's a real Fiber payment: here's its hash, and it took about a second. On the right, the tutor's dashboard shows it landed." (For this video, each minute is 20 seconds.) |
| 5 | 1:20–1:45 | Wait for minutes 2 and 3 to pay. Both windows update | "Every minute, the tutor's node makes an invoice and the student's node pays it. No on-chain fee per minute, because it's all inside the channel." |
| 6 | 1:45–2:05 | Cap reached, the orange banner counts down 15 s, then "Call paused" | "I've hit my cap, so the money stops. There's a 15-second grace period, then the call pauses. The tutor was paid for every minute, and I'm not charged for anything after." |
| 7 | 2:05–2:20 | Click "Add 5 minutes and resume", one more payment, then End call, then the receipt | "If I want more time, one tap pays the next minute and we're back. When I end the call, I get a receipt with every payment hash." |
| 8 | 2:20–2:40 | Receipt, then a slide or the README "Real vs mocked" table | "What's real: every payment, on testnet, between our own nodes. What's demo: sample tutor profiles and a student wallet we run. Next up: stablecoin pricing, hold-invoice deposits for no-shows, and your own wallet." |

**Tips**
- Don't read the script word for word. Say it the way you'd explain it to a friend.
- If a payment takes longer on camera, keep talking: "it's waiting for the payment to settle." Never edit out a failure to fake success.
- Upload to YouTube as Unlisted and paste the link into CKBoost and the README.
