# maded.studio

The madedstudio website, served by GitHub Pages at https://maded.studio.

- `index.html`, `quote.html`, `privacy.html`, `terms.html`: pages
- `404.html`: shown for any address that doesn't exist (GitHub Pages uses it automatically)
- `site.css`, `site.js`: shared styles and scripts
- `images/`, `videos/`, `audio/`, `fonts/`: media
- `CNAME`: the custom domain

To update the site, change the files and push to `main`. GitHub publishes it within a minute or two.

## Early access login (`arm.html`, served at /arm)

- `arm.html` is only the login page (one shared password, no database; capitals don't matter). The studio is `arm.enc`, encrypted with a random key. `arm-login.txt` is that key, locked with the password. The page opens both in the visitor's browser. Never commit the readable studio, the password or the key.
- To edit the studio: `node tools/lock.mjs open` writes `private/arm.html` (ignored by git), edit that, then `node tools/lock.mjs close` and commit `arm.enc`. Run `open --force` after pulling, or you will overwrite newer work with an old copy.
- To change the password, turn it off or turn it on again: the owner has a private file, `MS_arm_password.html`, which makes a new line for `arm-login.txt` to save on GitHub. It holds the key, so it must never be committed. The key stays the same, so someone who knew the old password, or saved the line while the password was off, could still open the locked files with special effort. For a full change, run `open`, then `node tools/lock.mjs password`, and commit the `.enc` files and `arm-login.txt`; the private file then needs the new `studio.key` text in its `KEY` line.
- `files/ms-arm-files.enc` is the locked ZIP behind the "Download build files" button (Build tab). To replace it, copy the new ZIP to `private/MS_arm_files.zip` and run `close`.
- To lock another file, such as a download: add it to `FILES` in `tools/lock.mjs`. The studio reads it with `msGate.file('/path.enc')`, which gives a Blob.
- The older, unlocked studio is still in the git history. The scripts, sketches and print files next to it are not locked.

## Arm studio (`private/arm.html`, locked as `arm.enc`)

- `vendor/three/`: three.js 0.165.0 (MIT), served from the site so the 3D view doesn't depend on a CDN
- `files/uno/`: the virtual Arduino Uno. `avr8js.js` is avr8js 0.20.1 (MIT, Wokwi), `uno-worker.js` runs it, and the `.hex` files are the sketches in `files/` compiled for an Uno with avr-gcc (Arduino core, Servo 1.2.2, SoftwareSerial). Recompile and replace a `.hex` file whenever its sketch changes.
- Live tab (`#p-live`): hand control (MediaPipe Tasks Vision 0.10.14 from jsDelivr, runs in the browser), a phone VR box mode (side-by-side stereo with gyroscope head tracking; Xbox controller through the Gamepad API), a health monitor (residual between the servo model `st.cur` and the measured angles `FD.meas`; faults can be injected for tests), and remote access over the internet (PeerJS 1.5.5, public relay; a link like /arm?join=CODE joins a station).

- Lab math: `arm-math.js` holds the pure formulas (DH frames, inverse, Jacobian, joint torques, motion profiles, Bode and margins). `arm.html` draws them in the Lab tabs Math, Arm, Torque, Moves and Report. Link lengths are those of the printed arm; part masses are estimates the user can change in Settings. Bump `?v=` in the import when the file changes.
- Build guide: `arm-build.js` is a separate 3D scene with the real parts of the MS arm, screws and step animations; the step texts are `BGS` in `arm.html`. `files/ms-parts.bin` holds the 19 printed parts (EEZYbotARM MK2 by daGHIZmo, CC BY-NC, from Thingiverse 1454048), simplified to about 110,000 triangles within 0.15 mm and already placed in the assembled arm. The arm is called MS; keep the credit in the guide. The MS logo is engraved in 006, 012 and 019 and painted by `LOGO` in `arm-build.js`; the print files are in the locked ZIP, with the credit. `createArm` in the same file gives the finished arm to the studio and to the landing page. The tool point is 104 mm in front of the wrist, the middle of a 32 mm cube held by the real gripper. Original gears: 25 and 50 teeth, so the base turns half as far as its servo, 45° each way: `GEAR` and `LIM` in `arm.html`. In the guide every part has its own place on the table (`PLACE`, `ROWS`), flies from there into the arm and stays; the current part has a blue outline. The MS logo is an outline drawing in `private/arm.html`, `arm.html` and the icons in `images/arm/`.
- Validation tab: `arm-valid.js` holds the math (servo model, motor identification, accuracy and repeatability, success range, Excel file). The Sorter sketch answers `TS130 1500` (joint, target in servo degrees, milliseconds) with 150 position readings timed by the Arduino; this needs the position wires. Results stay in the browser under `msarm.valid.v1`, with the virtual and the real arm kept apart. After changing `ms_arm_sorter.ino`, rebuild `files/uno/ms_arm_sorter.hex` with `POSITION_WIRES 1`.
- Block diagram: `sdModel()` in `arm.html` builds one list of blocks and lines from the Lab settings. `sdSvg` draws it in the Diagram tab and the report, and `sdScript` writes a MATLAB script that builds the same model in Simulink. If you change `labSim`, change `sdModel` too.
- Real sorting: `files/ms_arm_sorter.ino` is the receiver plus belt, TCS3200 color sensor and optional position wires. It is also compiled to `files/uno/ms_arm_sorter.hex`, with `POSITION_WIRES 1`. Error correction: `fixStep()` in the sketch is an integral loop around each servo that uses the position wires. The page sends what each wire means (`QS4003 -3270`) and switches it with `Z1`/`Z0`; the sketch answers `FIX 1`, reports what it adds as `Z 3 -12 0` (tenths of a servo degree) and keeps both in the EEPROM. Switch: Live, Health. Test with and without: Lab, Validation, Accuracy; the virtual servos give way by `LOAD` in `files/uno/uno-worker.js` only in that test.
- Languages: `files/i18n/fr.json` and `ar.json` map the English text to French and Arabic (`#` is a number, `{J}`/`{j}` a joint name, `{s}` any text). English text with no entry stays English, so add an entry when you change or add words in `arm.html`.
- Installable app: `arm.webmanifest` and `arm-sw.js` (scope `/arm`). The network comes first and the saved copy is the fallback. List new files the page needs in `arm-sw.js` and raise its `CACHE` name.

## Arm studio landing page (`arm-studio.html`, served at /arm-studio)

- `arm-studio.js` runs the scroll scenes and `arm-studio-model.js` holds the 3D arm and belt, copied from `arm.html`. The screenshots in `images/arm/` come from the studio. Bump `?v=` when a css or js file changes.

## Homepage (`index.html`)

- Mostly 2D: canvas drawings and moving type in `home-v2.js`, layout in `home-v2.css`; the only 3D is CSS perspective on the film screens. Prices, booking, brief, questions and dialogs use `home-3d-base.css` and `home-3d-base.js`. Bump `?v=` in the page when a css or js file changes.
- `videos/loops/`: short silent versions of the films for the screens. The full films in `videos/` play in the video window.
- The older pages (home-classic, home-3d, outreach-classic, outreach-v2, outreach-v3) were removed on 2026-12-22; they are in the git history at 0c6eefd.
