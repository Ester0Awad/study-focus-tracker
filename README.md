# Study Focus Tracker

[![Test](https://github.com/Ester0Awad/study-focus-tracker/actions/workflows/test.yml/badge.svg)](https://github.com/Ester0Awad/study-focus-tracker/actions/workflows/test.yml)

A desk device that tracks how long I actually study. An Arduino detects when I'm sitting at my desk, a button starts and stops study sessions, and a web dashboard shows my focus time per day.

![Dashboard with focus stats, streak, weekly goal, focus per day and by hour, and recent sessions (sample data)](docs/dashboard.jpg)

**Why:** I wanted real numbers on my study habits instead of guessing. Timers and apps don't know if I actually stayed at my desk. This does.

## Quick start

1. Wire the sensor, button and LED ([diagram](#wiring)) and upload `firmware/study_focus_tracker` from the Arduino IDE.
2. In a terminal: `cd logger && npm ci && npm start`. It finds the board by itself.
3. Type `s` + Enter (or press the button) to start a session, study, then do it again to stop.
4. `npm run dashboard` and open http://localhost:5173.

No hardware yet? `npm start -- --replay sample-events.txt` and `npm run dashboard` work without it.

## How it works

```
[Ultrasonic sensor] --\
                       +--> [Arduino Uno] --USB serial--> [Laptop logger] --> sessions.json --> [Web dashboard]
[Button] + [LED] -----/
```

1. **Arduino Uno** measures the distance to my chair with an ultrasonic sensor. If something is closer than a threshold for a few seconds, I'm "at the desk."
2. **Button** starts and stops a study session. The **LED** is on while a session is running and you're at the desk, and blinks while you're away.
3. During a session, time only counts as **focus time** while I'm at the desk, so breaks are excluded automatically.
4. The Arduino prints one JSON event per line over USB serial.
5. A **Node.js logger** on my laptop reads those events and saves sessions to a file.
6. A **web dashboard** charts focus minutes per day.

## Parts

| Part | Qty | Notes |
|---|---|---|
| Arduino Uno | 1 | |
| HC-SR04 ultrasonic distance sensor | 1 | Usually included in Arduino starter kits |
| Push button | 1 | |
| LED + 220 Ω resistor | 1 | |
| Breadboard + jumper wires | | |
| USB cable | 1 | Power + data to the laptop |

## Requirements

- [Arduino IDE](https://www.arduino.cc/en/software) 2.x (or `arduino-cli`) to upload the firmware
- [Node.js](https://nodejs.org) 20 or newer for the logger and dashboard (`.nvmrc` pins 22)
- No extra Arduino libraries: the sketch uses only the built-in core

## Wiring

![Wiring diagram: HC-SR04 on 5V, D9, D10 and GND; button from D2 to GND; LED on D13 through a 220 ohm resistor to GND](docs/wiring.svg)

| Arduino pin | Connects to |
|---|---|
| 5V | HC-SR04 VCC |
| GND | HC-SR04 GND, button, LED (via resistor) |
| D9 | HC-SR04 TRIG |
| D10 | HC-SR04 ECHO |
| D2 | Button (other leg to GND; uses the internal pull-up) |
| D13 | LED (+ leg), LED (−) leg through 220 Ω to GND |

## Firmware

Open `firmware/study_focus_tracker/study_focus_tracker.ino` in the Arduino IDE, select **Arduino Uno**, and upload. GitHub Actions compiles the sketch for the Uno on every push, so it's known to build; it still needs to be tested on real hardware. Open the Serial Monitor at **115200 baud** to see events like:

```json
{"event":"session_start","ms":5120,"focus_ms":0,"session_ms":0}
{"event":"present","ms":8340,"focus_ms":0,"session_ms":3220}
{"event":"away","ms":912400,"focus_ms":904060,"session_ms":907280}
{"event":"session_end","ms":930000,"focus_ms":904060,"session_ms":924880}
```

Tune `PRESENT_DISTANCE_CM` at the top of the file to match the distance from the sensor to your chair.

## Logger

Requires Node.js 20+.

```sh
cd logger
npm install
npm test                                  # unit tests, no hardware needed
npm start -- --replay sample-events.txt   # try it without the Arduino
npm start                                 # real device, found automatically; type s + Enter to start/stop a session
npm start -- /dev/tty.usbmodem1101        # or name the port (macOS: ls /dev/tty.usb*; Windows: COM3)
```

Each finished session is appended to `data/sessions.json`:

```json
{ "started_at": "...", "ended_at": "...", "session_minutes": 50, "focus_minutes": 44.9, "focus_ratio": 0.9, "away_count": 1 }
```

To open your sessions in Excel or Google Sheets, run `npm run export-csv`, which writes `data/sessions.csv`. To save it somewhere else, add `--out`: `npm run export-csv -- --out ~/Desktop/focus.csv`. `npm run export-csv -- --help` lists the options.

## Dashboard

```sh
cd logger
npm run dashboard   # then open http://localhost:5173
npm run dashboard -- --port 8080   # if 5173 is taken (--help lists options)
```

Shows today's focus time, the last 7 days, the average focus ratio, your study streak, a chart of focus minutes per day, and recent sessions. Until you've recorded real sessions it shows sample data (`dashboard/sample-sessions.json`).

The streak counts days in a row with at least 30 focus minutes. To use a different daily goal, add it to the URL, for example `http://localhost:5173/?goal=60`.

If you haven't studied yet today, the Today card says when your last session was.

The weekly progress bar counts Monday to Sunday. Its goal is 5 days of your daily goal (150 minutes by default); set your own with `?week=300`. Values that aren't positive numbers are ignored, and the defaults are used.

For a quick look in the terminal instead:

```sh
npm run summary              # today, last 7 days as a text bar chart, total, and streak
npm run summary -- --days 14 # a longer stretch
npm run summary -- --weeks   # totals per week
npm run summary -- --json    # stats as JSON (today's minutes, streak, totals), for other scripts
npm run summary -- --goal 45 # streak counts days with 45+ minutes (default 30)
npm run summary -- --sample  # same, using the sample data
npm run summary -- --help    # list all options
```

## Where data is saved

Sessions are saved to `data/sessions.json` (not committed to git). To keep them somewhere else, such as a synced folder, set `FOCUS_DATA_FILE`:

```sh
FOCUS_DATA_FILE=~/Dropbox/study/sessions.json npm start
```

The dashboard, summary and CSV export read the same variable.

## Tuning

All settings are constants at the top of `firmware/study_focus_tracker/study_focus_tracker.ino`:

| Setting | Default | What it does |
|---|---|---|
| `PRESENT_DISTANCE_CM` | 70 | Anything closer than this counts as someone at the desk |
| `PRESENT_CONFIRM_MS` | 3000 | How long you must be near before you count as present |
| `AWAY_CONFIRM_MS` | 5000 | How long you must be gone before you count as away |
| `STATUS_INTERVAL_MS` | 60000 | How often a `status` event is printed during a session |
| `AWAY_BLINK_MS` | 500 | How fast the LED blinks while you're away during a session |
| `DEBUG_DISTANCE` | false | Set to `true` to print every distance reading, to help choose `PRESENT_DISTANCE_CM` |

To pick `PRESENT_DISTANCE_CM`, open the Serial Monitor, sit normally, then lean back and stand up, and watch where the `present`/`away` events switch. Set it a little beyond your normal sitting distance.

## Troubleshooting

| Problem | Fix |
|---|---|
| Logger says it can't find the port, or "Problem with …" | Close the Arduino IDE's Serial Monitor (only one program can use the port), then check the port name (`ls /dev/tty.usb*` on Mac) and pass it: `npm start -- /dev/tty.usbmodem1101`, or `npm start -- COM3` on Windows. |
| Serial Monitor shows garbled text | Set the baud rate to **115200**. |
| Logger prints `sensor_error` | The sensor got no echo for 5 seconds. Check the TRIG (D9) and ECHO (D10) wires and that VCC is on 5V. |
| It always says `away` | Check TRIG is on D9 and ECHO on D10, and that the sensor faces where you sit. Very soft surfaces like a hoodie can absorb the sound, so try aiming at your chest or face. |
| The button doesn't do anything | Test without it: type `s` and press Enter in the Serial Monitor to start or stop a session. If that works, check the button's wires (D2 and GND). |
| The button starts and stops many times | The wire is loose, or it's not wired from D2 to GND. |
| A session disappeared | Sessions are saved when they end. If you stop the logger with Ctrl+C mid-session, it's saved and marked *partial*. If the USB cable is unplugged, the logger saves the session as *partial* and stops; plug the board back in and run `npm start` again. If the board resets while the logger is still connected, that session is lost and the logger prints a warning. |
| Summary, CSV export or dashboard says "Couldn't read …" | The data file (`data/sessions.json`, or your `FOCUS_DATA_FILE`) isn't a valid list of sessions, usually after a hand edit. Fix or delete it. The logger itself moves a broken file aside to `sessions.json.bad-<time>` and starts a new one. |

## Roadmap

- [x] Project plan, parts and wiring
- [x] Arduino firmware: presence detection, button, LED, JSON events over serial
- [x] Laptop logger: read serial events, save sessions
- [x] Web dashboard: focus minutes per day
- [x] Wiring diagram
- [ ] Photos and demo video
- [x] Study streak with a daily goal
- [x] Weekly goal progress on the dashboard (`?week=`)
- [x] Start/stop sessions from the laptop, and save partial sessions on Ctrl+C
- [ ] Test the full setup on real hardware
- [ ] Stretch: a small OLED display on the device

## Contributing

Ideas and fixes are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for how to run everything without the hardware.

## License

MIT
