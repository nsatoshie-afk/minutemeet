# MinuteMeet

**Live video help where the student pays by the minute and the tutor gets paid every minute, over Fiber Network.**

Built for the *Show Me the Use Case* Fiber Network product hackathon (Nervos / CKB), December 2026.

A student in Lagos needs 12 minutes of help with a calculus question the night before an exam. Today she either books (and prepays) a full hour, or a tutor helps on trust and then chases a bank transfer for a week. MinuteMeet removes both problems: the student pays a few CKB at the start of every minute, the tutor sees each payment land in seconds, and when the money stops, the call stops.

- Hosted interface: https://nsatoshie-afk.github.io/minutemeet/ (the live demo only works while our two testnet nodes are running; see "Hosted demo" below)
- Demo video: https://youtu.be/eSTVmc7l4pk

## What's real and what's mocked

| Part | Status |
|---|---|
| Per-minute payments | **Real.** Each minute is a separate Fiber payment on CKB testnet, from the student node to the tutor node, over a real payment channel. |
| Payment confirmation | **Real.** The backend waits for `Success` on the student node and `Paid` on the tutor's invoice before counting a minute. |
| Channel balances on screen | **Real.** Read from the nodes with `list_channels`. |
| Pause when money stops | **Real.** Driven by real payment results, the spending cap, or the student switching auto-pay off. |
| Video call | Real Jitsi Meet room (meet.jit.si embed). Jitsi says embeds of the free meet.jit.si server are for demos and may cut calls after about 5 minutes. A production version would use Jitsi as a Service or a self-hosted Jitsi. |
| Tutor profiles | **Sample data.** Five made-up profiles. Every session pays the same demo tutor node. |
| Student wallet | **Demo.** The student "wallet" is a Fiber node that we run for them. No outside wallet connection yet. |
| Accounts and logins | **None yet.** One session runs at a time on the demo. |

## How it uses Fiber

```
 Browser (GitHub Pages)                   Our PC (WSL Ubuntu)
 ┌──────────────────────┐   HTTPS   ┌────────────────────────────────────────────┐
 │ MinuteMeet front end │ ────────▶ │ Cloudflare Tunnel ─▶ MinuteMeet backend    │
 │ (plain HTML/JS)      │           │                     (Node.js, no packages) │
 └──────────────────────┘           │                       │ JSON-RPC (localhost)│
                                    │          ┌────────────┴───────────┐        │
                                    │   Student fnn node          Tutor fnn node │
                                    │   RPC :8227  P2P :8228      RPC :8237 :8238│
                                    │          └──── Fiber channel ─────┘        │
                                    └──────────────────────│─────────────────────┘
                                                           ▼
                                                CKB testnet (funding tx)
```

1. **One channel, many payments.** The student node opens one channel to the tutor node (one on-chain transaction). After that, every minute is an off-chain Fiber payment that settles in about a second, with no on-chain fee per minute. Per-minute billing only makes sense because of this.
2. **Every minute, before it starts:**
   - the tutor node creates an invoice for one minute (`new_invoice`, currency `Fibt`, amount in shannons);
   - the student node pays it (`send_payment` with the invoice);
   - the backend polls `get_payment` on the student node until `Success` or `Failed`;
   - it checks `get_invoice` on the tutor node and records the minute once the invoice is `Paid`.
3. **When money stops**, because a payment fails, the spending cap is reached, or the student switches auto-pay off, the call gets a 15-second grace period and then pauses. "Resume" pays the next minute right away.
4. **Node RPC never leaves the PC.** The browser only talks to our backend. The nodes' RPC ports listen on `127.0.0.1`. No keys or secrets are in the front end or in this repo.

Code map:

- `backend/src/sessions.js`: the per-minute payment loop, grace period and pause logic
- `backend/src/fiber.js`: a small JSON-RPC client for `fnn` (v0.10.1)
- `backend/src/app.js`: the HTTP API the front end uses
- `backend/src/address.js`: turns a node's lock script into its CKB testnet address (for funding from the faucet)
- `backend/scripts/nodes.js`: `status`, `connect`, `open`, `pay` helpers for setting up the nodes
- `frontend/`: the five screens (find a tutor, start session, live call, receipt, tutor dashboard), plus a node status page at `#/setup`
- `node-setup/`: scripts that create, start and stop the two testnet nodes
- `backend/dev/mock-fnn.js`: a **stand-in** pair of nodes used only by the automated tests

## Run it yourself

You need Linux, macOS or Windows with WSL (Ubuntu), Node.js 18 or later, `curl` and `openssl`.

1. **Download Fiber node v0.10.1**
   ```bash
   mkdir -p ~/minutemeet-nodes && cd ~/minutemeet-nodes
   curl -L -o fnn.tar.gz https://github.com/nervosnetwork/fiber/releases/download/v0.10.1/fnn_v0.10.1-x86_64-linux-portable.tar.gz
   tar -xzf fnn.tar.gz && ./fnn --version
   ```
2. **Get this repo and make two nodes** (student and tutor, each with its own new key)
   ```bash
   cd ~ && git clone https://github.com/nsatoshie-afk/minutemeet.git
   cd ~/minutemeet && bash node-setup/setup-nodes.sh
   ```
3. **Start both nodes** (you pick a password that locks the keys on disk)
   ```bash
   bash node-setup/start-nodes.sh
   ```
4. **See their CKB addresses**
   ```bash
   cd ~/minutemeet/backend && node scripts/nodes.js status
   ```
5. **Fund both addresses** at https://faucet.nervos.org (student: at least 700 CKB, tutor: at least 250 CKB). Run `status` again until both show the CKB on-chain.
6. **Connect, open a channel, and send one test payment**
   ```bash
   node scripts/nodes.js connect
   node scripts/nodes.js open 500
   node scripts/nodes.js pay 1
   ```
7. **Start MinuteMeet** and open http://127.0.0.1:8787
   ```bash
   cp .env.example .env && node src/server.js
   ```
8. Open the **Tutor dashboard** in a second window to watch payments land.

Stop the nodes with `bash node-setup/stop-nodes.sh`.

## Hosted demo

The front end is a static site on GitHub Pages. To make it reach the backend on our PC we run a free Cloudflare quick tunnel:

```bash
cloudflared tunnel --url http://127.0.0.1:8787
```

Then open `https://nsatoshie-afk.github.io/minutemeet/?api=https://<tunnel-address>.trycloudflare.com`. When our PC is off, the hosted page says the demo backend is offline. The demo video shows the full flow with real testnet payments.

## Tests

```bash
cd backend && node --test test/*.test.js
```

The tests run the payment loop and the HTTP API against **stand-in nodes** (`backend/dev/mock-fnn.js`). They check the app's logic, such as one payment per minute, cap, grace, pause, resume and receipts. They don't prove anything about real Fiber nodes. That's what the demo video and the testnet payment hashes are for.

## Roadmap

- **Stablecoin pricing.** Price minutes in a stablecoin (testnet nodes already whitelist RUSD) so tutors aren't exposed to CKB price swings.
- **Refundable first-minute deposit** with Fiber hold invoices, so no-shows cost the no-show and not the other person.
- **Outside wallet connection**, so students pay from their own Fiber wallet instead of a node we run.
- **Mobile app** for students who only have a phone, which is most of our first users.
- **Ratings and tutor profiles**, with earnings history and payouts.

## License

MIT

## Replay of a real session

The hosted page needs our two Fiber nodes to be running for the live demo. When they are off, the page offers a replay of a real session instead, clearly labeled as a replay. It plays back the recorded payment times and payment hashes from `frontend/replay.json`, and shows both node public keys and the channel's funding transaction, which can be checked on the CKB testnet explorer. Nothing is paid while the replay plays.

To record a new one, run a call, then:

```
cd ~/minutemeet/backend && node scripts/export-replay.js
```
