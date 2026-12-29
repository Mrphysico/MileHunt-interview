# Mile Hunt · Test Version

A WebRTC meeting demo with four concurrent presenters, audience chat and a 1,000-member room limit. The limit applies to membership. Live media capacity depends on the network and hardware. The app requires no login or database.

## Hosted tests on Render

Create a **Free Node web service** from the repository root on branch `main`. Use Node 22.12 or newer.

- Build command — `npm ci --prefix server --ignore-scripts && npm ci --prefix client --include=dev && npm run build --prefix client`
- Start command — `node server/index.js --direct`
- Health check path — `/healthz`

Open the HTTPS address provided by Render. Create a meeting, then click **Add member** and copy the link to another device. The first request can take about a minute after the free service has been idle.

In direct mode the web server handles membership, signaling and chat. Each presenter sends media directly to each viewer. Use small groups for this test. This mode uses Google's public STUN service and has no TURN relay, so some networks may block calls. Anyone with the code can join. Avoid sensitive meetings.

The local setup below uses mediasoup to forward media through dedicated ports. To test direct mode locally instead, use `node server/index.js --direct` as the last command.

## First run on Windows

1. Install Node.js LTS from https://nodejs.org/ if needed. Use Node 22.12 or newer. Reopen your terminal after installing.
2. Clone this repository or extract the ZIP. Open the folder containing client and server in File Explorer. Click the address bar, type powershell and press Enter.
3. Run each line below separately. Wait for each to finish. The first two commands download dependencies. The third creates client/dist. The fourth starts Express and stays running.

   ```powershell
   npm.cmd ci --prefix client
   npm.cmd ci --prefix server
   npm.cmd run build --prefix client
   npm.cmd start --prefix server
   ```

4. Open http://localhost:3000 in Chrome or Edge. Keep PowerShell open.
5. Press Ctrl+C in PowerShell to stop. Next time, only run the last command. Rebuild after editing the client.

On macOS or Linux use npm in place of npm.cmd in a terminal opened in the project folder.

## Try two participants

1. Use headphones or mute one tab to avoid feedback. In the first tab enter Alice, click Create Meeting and allow the camera and microphone.
2. Open a second tab at http://localhost:3000. Enter Bob, type the code displayed above Alice's video and click Join. Alternatively, click Add member and use Copy invite link in the first tab and paste the link into the second. Enter Bob and click Join.
3. Look for 2/1,000 and two tiles. Open Chat, send a message and read it from the other tab. Toggle Mute and Camera off, then turn them back on.
4. Click Share screen and choose a different window to avoid a repeating mirror effect. The screen replaces your outgoing camera picture. Stop sharing restores your previous camera state.
5. Click Leave. The other tab should show 1/1,000. Leave there too to release all devices.

## Add members and switch presenters

Click Add member above the video. Copy the invitation link, share the code or enter an address and choose Open email draft. Your email app handles sending. Each person must open the meeting and join. Localhost links work only on this computer.

The first four people enter as presenters. Later arrivals watch and chat while the stage is full. Test with five tabs. Click Step down on one presenter tab to release its camera and mic. Click Join stage on the audience tab to take the open seat. New arrivals may also take free seats. Anyone with the code can join and take a free seat. Chat displays the last 200 messages received since joining.

## Local mediasoup capacity test

With the local server running on port 3000, run node client/limit-test.mjs from the project folder to simulate 1,000 members, allocate receiving transports, verify delivery of a chat message and check rejection of member 1,001. This test does not send video or audio. Actual media capacity depends on available CPU, network bandwidth and client devices. For example, four 750 kbps video feeds to roughly 1,000 viewers could use about 3 Gbps of server upload before audio and overhead. Run a representative media load test before planning a large event.

## Editing the app

With the server running, open another terminal in this folder. Run npm.cmd run dev --prefix client and use http://localhost:5186 for live edits. Vite forwards Socket.IO to port 3000. Restart the server after changing server/index.js.

## Troubleshooting and limits

- If port 3000 is in use by an existing copy, open the existing address. To run the built site on another port, set $env:PORT = '3001' in PowerShell before starting and open http://localhost:3001. The development proxy expects 3000.
- If permission is blocked, open the browser site settings next to the address, allow camera and microphone, then retry with the buttons or reload and rejoin. Check operating system privacy settings too.
- If another tab or program holds the camera, close other camera apps or leave video off in one tab. Chat still works. Use headphones to test audio.
- The server starts free mediasoup workers automatically. Each presenter sends WebRTC media to the server, which forwards it to viewers. Socket.IO handles meeting membership, chat and media setup. No separate account or cloud service is needed.
- By default media uses 127.0.0.1 for local tests. For a phone on the same trusted Wi-Fi, set MEDIA_IP in the server environment to the computer's LAN IPv4 address before starting. For example, in PowerShell, use $env:MEDIA_IP = '192.168.1.20' with your own address. Use a trusted HTTPS reverse proxy that supports WebSockets to port 3000 and open that HTTPS address on both devices. The phone must also reach the media worker's dynamically assigned UDP or TCP ports. Mobile browsers may not support sharing a screen.
- For a routed network, MEDIA_PUBLIC_IP sets the advertised address and MEDIA_WORKERS sets the number of workers up to the available CPU count. The default is up to four. Public hosting, firewall and NAT configuration, and TURN service are outside this local demo. Keep it on a trusted test network.
- Rooms disappear when empty. No recording, persistent chat, authentication or moderation is included.
