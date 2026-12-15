# maded.studio

The madedstudio website, served by GitHub Pages at https://maded.studio.

- `index.html`, `quote.html`, `privacy.html`, `terms.html`: pages
- `404.html`: shown for any address that doesn't exist (GitHub Pages uses it automatically)
- `site.css`, `site.js`: shared styles and scripts
- `images/`, `videos/`, `audio/`, `fonts/`: media
- `CNAME`: the custom domain

To update the site, change the files and push to `main`. GitHub publishes it within a minute or two.

## Arm studio (`arm.html`, served at /arm)

- `vendor/three/`: three.js 0.165.0 (MIT), served from the site so the 3D view doesn't depend on a CDN
- `files/uno/`: the virtual Arduino Uno. `avr8js.js` is avr8js 0.20.1 (MIT, Wokwi), `uno-worker.js` runs it, and the two `.hex` files are `files/ms_arm_link.ino` and `files/arm_mk2_serial.ino` compiled for an Uno with avr-gcc (Arduino core, Servo 1.2.2, SoftwareSerial). Recompile and replace a `.hex` file whenever its sketch changes.
- Live tab (`#p-live`): hand control (MediaPipe Tasks Vision 0.10.14 from jsDelivr, runs in the browser), a phone VR box mode (side-by-side stereo with gyroscope head tracking; Xbox controller through the Gamepad API), a health monitor (residual between the servo model `st.cur` and the measured angles `FD.meas`; faults can be injected for tests), and remote access over the internet (PeerJS 1.5.5, public relay; a link like /arm?join=CODE joins a station).
