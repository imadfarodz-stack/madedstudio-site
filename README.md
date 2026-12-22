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
- `files/ms-arm-files.enc` is the locked ZIP behind the "Download build files" button (Build section). To replace it, copy the new ZIP to `private/MS_arm_files.zip` and run `close`.
- To lock another file, such as a download: add it to `FILES` in `tools/lock.mjs`. The studio reads it with `msGate.file('/path.enc')`, which gives a Blob.
- The older, unlocked studio is still in the git history. The scripts, sketches and print files next to it are not locked.

## Arm studio (`private/arm.html`, locked as `arm.enc`)

- Layout: Home (tiles) and five sections with 25 pages: Drive, Sort, Teach, Lab, Build. `PG` in `private/arm.html` lists the pages with their panes, camera and main button; `page(id)` opens one. A page names its main button there (`run`), and the one black button on the arm picture, `#run`, presses it. `?open=<page id>` opens a page, such as /arm?open=conn.
- Motion: `arm-anim.js` (opening, morphing tiles and markers, number rolls, page changes). Page changes only fade and slide sideways a little, and the camera moves position, target and zoom on one clock. Don't scale a box that holds the 3D canvas, and keep `scrollbar-gutter`, or sections shake again when switching. All motion is off with the system's reduced motion setting. Pictures for the tiles: `images/arm/ui/`.
- Way back: `arm-old.enc` is the studio from before this layout (22 December 2026), opened at /arm?old with the same login. To make it the main one again, copy `arm-old.enc` over `arm.enc`. It is not maintained; delete it with its line in `arm.html` when nobody needs it.
- `vendor/three/`: three.js 0.165.0 (MIT), served from the site so the 3D view doesn't depend on a CDN
- `files/uno/`: the virtual Arduino Uno. `avr8js.js` is avr8js 0.20.1 (MIT, Wokwi), `uno-worker.js` runs it, and `ms_arm.hex` is `files/ms_arm.ino` compiled for an Uno with avr-gcc (Arduino core, Servo 1.2.2, SoftwareSerial). Recompile and replace it whenever the sketch changes: the virtual Uno and the Upload button both use it.
- Drive pages (`#p-live`): hand control (MediaPipe Tasks Vision 0.10.14 from jsDelivr, runs in the browser), a phone VR box mode (side-by-side stereo with gyroscope head tracking; Xbox controller through the Gamepad API), a health monitor (residual between the servo model `st.cur` and the measured angles `FD.meas`; faults can be injected for tests), and rooms over the internet (PeerJS 1.5.5, public relay; `RM` in the code). A room holds up to six guests, one drives at a time, and the owner allows it. A link like /arm?join=CODE joins a room; the phone app uses the same messages.

- Hand gestures: `arm-hand.js` decides open, pinch (gripper) or fist (pause) from the hand landmarks, and is made to be shared by the studio and the phone app. It works in 3D, so a hand turned sideways is read right. Bump `?v=` in the import when it changes.
- Lab math: `arm-math.js` holds the pure formulas (DH frames, inverse, Jacobian, joint torques, motion profiles, Bode and margins). `arm.html` draws them in the Lab pages Tune, Arm, Moves and Report. Link lengths are those of the printed arm; part masses are estimates the user can change in Settings. Bump `?v=` in the import when the file changes.
- Build guide: `arm-build.js` is a separate 3D scene with the real parts of the MS arm, screws and step animations; the step texts are `BGS` in `arm.html`. `files/ms-parts.bin` holds the 19 printed parts (EEZYbotARM MK2 by daGHIZmo, CC BY-NC, from Thingiverse 1454048), simplified to about 110,000 triangles within 0.15 mm and already placed in the assembled arm. The arm is called MS; keep the credit in the guide. The MS logo is engraved in 006, 012 and 019 and painted by `LOGO` in `arm-build.js`; the print files are in the locked ZIP, with the credit. The ZIP also holds the 32 mm cube to sort (020, our own shape, printed three times); the belt has no print files. `createArm` in the same file gives the finished arm to the studio and to the landing page. The tool point is 104 mm in front of the wrist, the middle of a 32 mm cube held by the real gripper. Original gears: 25 and 50 teeth, so the base turns half as far as its servo, 45° each way: `GEAR` and `LIM` in `arm.html`. In the guide every part has its own place on the table (`PLACE`, `ROWS`), flies from there into the arm and stays; the current part has a blue outline. The MS logo is an outline drawing in `private/arm.html`, `arm.html` and the icons in `images/arm/`.
- Validation page: `arm-valid.js` holds the math (servo model, motor identification, accuracy and repeatability, success range, Excel file). The Arduino program answers `T1 130 1500` (joint 0 to 2, target in servo degrees, milliseconds) with 150 position readings timed by the Arduino; this needs the position wires. Results stay in the browser under `msarm.valid.v1`, with the virtual and the real arm kept apart.
- Block diagram: `sdModel()` in `arm.html` builds one list of blocks and lines from the Lab settings. `sdSvg` draws it in the Diagram tab and the report, and `sdScript` writes a MATLAB script that builds the same model in Simulink. If you change `labSim`, change `sdModel` too.
- Arduino program: `files/ms_arm.ino` is the only one, for moving, sorting, playing steps, position wires, error correction and PID. All lines are listed at its top. The page sends the settings (`J` poses, `I` steps, `U` position wires, `O` after power on), the sketch answers `OK J0` and keeps them in the EEPROM. New lines must not contain the letters B, S, E or G with a number, because older sketches would move the arm.
- Upload over USB: `stkUpload` in `arm.html` speaks STK500 version 1 to the Uno's bootloader through Web Serial (115200, then 57600 baud), writes `ms_arm.hex` and reads it back.
- PID on the Arduino: `pidStep()` in the sketch, `pdStep`/`pdSend` in `arm.html`. The loop outputs a speed that is added up into the servo's angle, so the servo looks like the Lab's motor 1/(s(τs+1)) and the Lab's gains can be used as they are. Always off after power on.
- Error correction: `fixStep()` in the sketch is an integral loop around each servo that uses the position wires. The page sends what each wire means (`Q1 4003 -3270`) and switches it with `Z1`/`Z0`; the sketch answers `FIX 1`, reports what it adds as `Z 3 -12 0` (tenths of a servo degree) and keeps both in the EEPROM. Switch: Lab, Health. Test with and without: Lab, Validation, Accuracy; the virtual servos give way by `LOAD` in `files/uno/uno-worker.js` only in that test.
- Languages: `files/i18n/fr.json` and `ar.json` map the English text to French and Arabic (`#` is a number, `{J}`/`{j}` a joint name, `{s}` any text). English text with no entry stays English, so add an entry when you change or add words in `arm.html`.
- Installable app: `arm.webmanifest` and `arm-sw.js` (scope `/arm`). The network comes first and the saved copy is the fallback. List new files the page needs in `arm-sw.js` and raise its `CACHE` name.

## Phone app (`ms-arm/`, served at /ms-arm/)

- A separate installable web app for driving the arm: Home, Drive, Sort, Moves, Connect. It is not under /arm on purpose, because the studio's `arm-sw.js` covers every address that starts with /arm.
- `app.js` runs it, `words.js` holds French and Arabic, `login.js` asks for the studio's password (same `arm-login.txt`). The files themselves are not locked. `sw.js` keeps it working offline: raise `CACHE` and the `?v=` numbers when files change.
- The 3D arm, belt and kinematics come from `arm-studio-model.js`, shared with the landing page.
- Real arm: Bluetooth (HM-10) with the lines of `files/ms_arm.ino`; it moves nothing until the arm has said where it is. Or through the studio's Remote, with the same messages (`t:'s'` also carries `a`, sorting on, and `n`, sorted counts).
- `anim.js` holds the motion (springs, melting words, the message drop, dialogs that open from their button). `open()` in `app.js` moves between pages with the one 3D canvas. Stop never waits for an animation, and all motion is off when the phone asks for reduced motion.
- Rooms: `ROOM` in `app.js` opens a room on the phone (PeerJS, the same messages as the studio's Share, so either can join the other). Up to 6 others, one drives at a time, watching only until allowed, anyone may press Stop. `/ms-arm/?join=CODE` joins.
- Speed: `bake.js` joins pieces that move together (70 to 30 things to draw), so change the model before `join3D()`; `light.js` draws the arm with a third of its triangles from `arm-light.bin` (made by `tools/arm-light.js`, make it again when `arm-build.js` or `files/ms-parts.bin` change; an old one is ignored). Shadows are redrawn only when something moved, and the picture gets less sharp by itself on a phone that can't keep 60 pictures a second.
- Updates: raise `CACHE` in `sw.js`. The app opens from its saved copy and offers the new version when it is loaded.
- Android app (`studio.maded.msarm`, `files/MS_ARM.apk`): holds its own copy of these files and needs no browser. It reads `ms-arm/sw.js` on the site: when the number in CACHE is higher, it fetches every file in FILES and offers "Open it". So raise CACHE with each change and list new files. `ms-arm/native.js` is the page's half of Bluetooth, gamepad, VR screen, sharing and updates; the Java half, its build steps (BUILD.txt) and signing key are in the private backup. A new APK is only needed when the Java changes: put it in `files/` and its versionCode in `ms-arm/apk.json`. `.well-known/assetlinks.json` lets links to /ms-arm/ open in the app.
- Graphics: Settings, Graphics (`CFG.gfx`: auto, smooth, medium, best) sets sharpness (`GFX`), simpler paint (`paint()`) and shadows. Auto steps down by itself (`pace`, `paceVR`). The hand is searched for in `hand-worker.js`, so it never holds up the picture.
- VR (`drawVR`): the arm is drawn for one eye per picture into its own, slightly wider image (`look`), and every screen picture only turns those two images to where the head is now. So the view follows the head at the full rate of the screen even when the arm takes longer to draw. `paceVR` aims at 90 FPS. The Android app (from 2.1) asks for the screen's fastest rate and gives the head's turn straight from the gyroscope (`MSNative.head`, `MSNative.hz`).
- Saved moves stay in the phone's browser under `msarm.phone.moves.v1`.

## Arm studio landing page (`arm-studio.html`, served at /arm-studio)

- `arm-studio.js` runs the scroll scenes and `arm-studio-model.js` holds the 3D arm and belt, copied from `arm.html`. The Rooms scene draws one arm into two frames (`rooms()`), and the tuning chart is a small model of its own (`tuneSim()`). The screenshots `images/arm/in-*.webp` come from the studio and `app-*.webp` from the phone app; take new ones when those change. Bump `?v=` when a css or js file changes.

## Homepage (`index.html`)

- Mostly 2D: canvas drawings and moving type in `home-v2.js`, layout in `home-v2.css`; the only 3D is CSS perspective on the film screens. Prices, booking, brief, questions and dialogs use `home-3d-base.css` and `home-3d-base.js`. Bump `?v=` in the page when a css or js file changes.
- `videos/loops/`: short silent versions of the films for the screens. The full films in `videos/` play in the video window.
- The older pages (home-classic, home-3d, outreach-classic, outreach-v2, outreach-v3) were removed on 2026-12-22; they are in the git history at 0c6eefd.
