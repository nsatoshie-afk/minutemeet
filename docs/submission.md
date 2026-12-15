# MinuteMeet: CKBoost submission text

Copy each section into the matching field on CKBoost. Anything in [square brackets] is yours to fill in or check before you submit. Read it out loud once and change any line that doesn't sound like you.

---

## Project name
MinuteMeet

## One-line summary
Pay-per-minute video calls for tutoring and quick expert help. The student pays every minute over Fiber, and the tutor is paid every minute, instantly.

## Project summary
Most paid help is sold in hours, but most problems take ten or fifteen minutes. A student stuck on one past question the night before an exam doesn't want to book a full hour. A freelance tutor who helps on trust often ends up chasing a transfer for days, and no-shows cost them the whole slot.

MinuteMeet sells help by the minute. You pick a tutor, set a spending cap, and join a video call. At the start of every minute, MinuteMeet pays the tutor for that minute over a Fiber payment channel, and the tutor sees it land in about a second. If the money stops (the cap runs out, a payment fails, or the student switches auto-pay off), the call pauses after a 15-second grace period. Nobody is owed anything when the call ends, and there's no invoice to send.

This only works because of Fiber. Paying 2 CKB sixty times an hour on-chain would be slow and expensive. With one channel open between student and tutor, each minute is an off-chain payment with no on-chain fee, and it settles fast enough to keep up with a live call.

## Team
- Team name: [MinuteMeet]
- Members: [your name or handle], solo builder

## Target audience
- **Students who need short, focused help.** Our first users are Nigerian students preparing for JAMB, WAEC and university exams, and students who are stuck on a coding assignment. JAMB registered 2,243,816 candidates for the 2026 UTME alone (Nairametrics, 2 March 2026).
- **Freelance tutors and experts** in Nigeria and other emerging markets who teach online and want to be paid as they work, not after.

## Market research and product-market fit
What we see on campus and in study groups:
- Tutoring already happens informally on WhatsApp and in hostels. Prices are agreed per hour or per topic, payment is by bank transfer, often after the session, and late or missing payments are common.
- Students rarely need a full hour. They need one topic or one bug sorted out, often late at night before a deadline.
- Freelancers who work with clients abroad lose time and money on slow, expensive cross-border payouts. Getting paid by the minute, as the work happens, is not something existing tools offer.

Why MinuteMeet fits:
- **For students:** you pay for the 12 minutes you used, not the hour you booked, and a hard cap means you can't overspend.
- **For tutors:** no chasing. Every minute you teach is already paid, and a no-show costs you nothing but the minute.
- **For both:** no account at a payment provider, no minimum payout, and it works across borders the same way it works next door.

[Before you submit, if you can, ask 3 to 5 tutors or students in your WhatsApp groups two questions: "How do you get paid or pay for help now?" and "Would you use per-minute pricing?" Add one or two of their answers here in your own words. Judges trust real quotes far more than claims.]

## User acquisition strategy
1. **Campus tutors first.** Recruit 20 tutors who already teach JAMB, WAEC or 100-level courses. Give them a MinuteMeet link to share, so their students pay by the minute instead of by transfer.
2. **WhatsApp and Telegram study groups.** Exam season brings in big waves of students. A "10 free minutes before your exam" offer posted in study groups, paid for by us, gets students to try it once.
3. **Freelancers on X.** Developers, designers and Solidity tutors who already sell "quick calls" can use MinuteMeet as their booking and payment link.
4. **Referral loop:** tutors earn a small share from the minutes of other tutors they bring in.

## Hosted product interface
- Link: https://nsatoshie-afk.github.io/minutemeet/
- Note for judges: the live demo runs on our own two Fiber testnet nodes, so it only works while they are running. When they aren't, the page offers a clearly labeled replay of a real testnet session (2 minutes, 8 CKB, both payment hashes, and the channel's funding transaction on the CKB testnet explorer). The demo video shows the full flow live.

## Demo video
https://youtu.be/eSTVmc7l4pk

## Technical breakdown (how it uses Fiber)
- **Two Fiber nodes (fnn v0.10.1) on CKB testnet**, both run by us: a student node and a tutor node. The student node opens one public channel to the tutor node, funded with 500 testnet CKB. That is the only on-chain transaction for any number of sessions.
- **Per-minute loop (Node.js backend):**
  1. The tutor node creates an invoice for one minute at the tutor's rate (`new_invoice`, currency `Fibt`).
  2. The student node pays it (`send_payment`).
  3. The backend polls `get_payment` until the status is `Success` or `Failed`.
  4. It confirms with `get_invoice` on the tutor node that the invoice is `Paid`, and only then counts the minute.
- Minute 1 is paid before the call opens. Each later minute is paid when the previous one runs out, so the tutor is always paid before teaching that minute.
- **When money stops** (failed payment, cap reached, or the student switches auto-pay off), the call gets a 15-second grace period, then pauses. Resuming pays the next minute at once. Unpaid invoices are cancelled with `cancel_invoice`.
- **Balances on screen** come from `list_channels` on each node. The receipt lists every minute's payment hash.
- **Security:** node RPC listens only on localhost. The browser talks to our backend, never to a node. No keys are in the front end or in the repo. The backend allows browser calls only from our own site, limits request rates, caps every session at 60 minutes and runs one session at a time.
- **Stack:** Node.js backend with no npm packages (built-in `http` module), plain HTML/JS front end on GitHub Pages, and Jitsi Meet for video.
- **Code:** https://github.com/nsatoshie-afk/minutemeet

## What is fully working and what is mocked
- **Real:** every minute is a real Fiber payment on CKB testnet between two real nodes. Payment status, channel balances and payment hashes come from the nodes. The pause and resume behaviour is driven by real payment results.
- **Mocked or simplified:** tutor profiles are sample data, and every session pays the same demo tutor node. The student "wallet" is a node we run for them, with no outside wallet connection yet. There are no accounts or logins. Video uses the free meet.jit.si server, which is meant for demos and may cut embedded calls after about 5 minutes.
- **Automated tests** use stand-in nodes to check the app logic. The real-network proof is in the demo video and the payment hashes.

## Roadmap
- **Next month:** price minutes in a stablecoin (RUSD is already whitelisted on testnet nodes), so tutors don't carry CKB price risk. Add tutor sign-up and profiles.
- **Refundable first-minute deposit** with Fiber hold invoices: the student's first minute is held, not paid, until the tutor shows up, so a no-show costs the no-show and not the other person.
- **Connect your own wallet**, so students pay from their own Fiber wallet or a hosted LSP wallet instead of a node we run.
- **Mobile app**, because most of our first users are on phones.
- **Ratings, reviews and earnings history** for tutors.

## Go-to-market
Start narrow: exam prep in Nigeria, where the need is seasonal, urgent and already paid for informally. Win the tutors first, because each tutor brings their own students. Then expand to coding help and freelancer "quick calls" on X, where buyers and sellers are often in different countries and per-minute pay over Fiber beats bank transfers. Revenue: a small fee on each minute (for example 5%), taken in the same payment flow.

## AI allowance claim
[If you want the up to $20 AI tooling allowance, say which tool you paid for and attach the receipt, as CKBoost asks.]
