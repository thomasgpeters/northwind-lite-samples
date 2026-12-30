# Fleet Map Demo

**A hands-off live-map demo.** Made-up trucks drive real Texas interstate routes (Houston, Dallas,
San Antonio, Corpus Christi, Laredo, Beaumont) on an edge-to-edge map. The camera alternates
between a wide view of the whole network and short ride-alongs with one truck, showing its route,
speed and miles to go, and the map switches between satellite and street view along the way.
It's time-lapsed, there's nothing to tap, it doesn't log in or connect to any back end, and it
needs the internet only for the map images.

## Deploy it with VCP Lite from GitHub

This folder is a ready-made test application for [Visual Control Plane](https://github.com/thomasgpeters/Visual-Control-Plane) Lite.
In VCP, click **Deploy App**, choose the GitHub source, and enter:

| Field | Enter |
|---|---|
| App Name | Fleet Map Demo |
| Repository | `thomasgpeters/northwind-lite-samples` |
| Folder | `fleet-map-demo` |
| Branch | `main` |

Then choose **Vite + React** (port **4173**), click **Review**, then **Build & Run**. When it runs, **Open App** shows the trucks.
`vcp-app.json` holds the same answers for the file route. VCP builds with Node 20; the demo builds there (checked with Node 20.20.2).

## Quick start

You need [Node.js](https://nodejs.org) 22.12 or newer. Then, in this folder:

```bash
npm install
```

```bash
npm run dev
```

Open **http://localhost:5173**. That's it. The rest of this page covers the details.

### See it on your phone

**On the same Wi-Fi as the computer** (quickest):

1. On the computer, in this folder, run `npm run dev -- --host`.
2. It prints two addresses. Use the **Network** one, for example `http://192.168.1.25:5173/`.
3. On the phone (connected to the same Wi-Fi), open that address in Safari or Chrome.

If the phone can't connect: on a Mac, allow incoming connections for "node" when macOS asks
(or in System Settings, Network, Firewall); a guest or office Wi-Fi may block it, so try a home network.

**For anyone, anywhere** (a link you can text): run `npm run build`, then drag the `dist`
folder onto [app.netlify.com/drop](https://app.netlify.com/drop) (free). It gives you a web
address that opens on any phone. Any other static web host works too.

**As a real installed app:** see section 4 (needs Android Studio or Xcode).

---

## Dependencies at a glance

There are two kinds, and you install them in this order.

| | What | How you get it | Check it |
| --- | --- | --- | --- |
| **1. On your computer** | **Node.js 22.12 or newer** (the current LTS is fine), which includes **npm** | install once (section 1) | `node -v` and `npm -v` |
| **2. In this folder** | the project's packages: React, Ionic, Leaflet, Vite, TypeScript and the rest (full list in section 5) | `npm install`, run inside this folder | a `node_modules` folder appears |

**Important:** every `npm run …` command uses the packages from step 2. If you skip `npm install`,
you get errors such as `tsc: command not found` or `vite: command not found`.

Only for a phone app (optional, section 4): Android Studio, or a Mac with Xcode.

At run time the app uses **the internet only for the satellite and street map images**. Without a
connection it still runs: it shows its own built-in map (see "Offline map" below).

---

## 1. Install Node.js (once per computer)

**Mac**, either way:
- Download the **LTS** installer from [nodejs.org](https://nodejs.org) and run it, or
- with [Homebrew](https://brew.sh): `brew install node`

**Windows:** the **LTS** installer from [nodejs.org](https://nodejs.org).

**Linux (Ubuntu/Debian):** follow the instructions at [nodejs.org/en/download](https://nodejs.org/en/download)
(the version in the system package manager is often too old).

Then open a **new** terminal window and check:

```bash
node -v
```

```bash
npm -v
```

`node -v` must print `v22.12` or higher. (Tested with Node 22 and npm 10.)

---

## 2. Set up and run

1. Open a terminal **in this folder**. On a Mac, for the unzipped download in Downloads:

   ```bash
   cd ~/Downloads/fleet-map-demo
   ```

   (In the Fleet-Dispatcher repository the folder is `demos/fleet-map-demo`.)

2. Install the project's packages. Do this once, and again only if `package.json` changes.
   It takes about a minute and creates a `node_modules` folder:

   ```bash
   npm install
   ```

   It should end with `found 0 vulnerabilities`.

3. Start the app:

   ```bash
   npm run dev
   ```

4. Open **http://localhost:5173** in your browser. To watch it on your phone on the same Wi-Fi,
   stop it (Ctrl+C) and start it with `npm run dev -- --host`, then open the "Network" address it prints.

### Make the one-file version to share

```bash
npm run build:single
```

```bash
cp dist-single/index.html fleet-map-demo.html
```

`fleet-map-demo.html` is the whole app in one file. Anyone can double-click it in a browser,
on a computer or a phone, with nothing installed.

### All commands (run in this folder, after `npm install`)

| Command | What it does |
| --- | --- |
| `npm run dev` | runs the app at http://localhost:5173 while you work on it |
| `npm test` | runs the unit tests (truck movement and the camera script) |
| `npm run build:single` | builds the one-file version: `dist-single/index.html` |
| `npm run build` | builds into `dist/` (for the phone app or a web server) |
| `npm run preview` | serves the `dist/` build at http://localhost:4173 |

---

## 3. Troubleshooting

| You see | Why | Fix |
| --- | --- | --- |
| `tsc: command not found`, `vite: command not found` | the project's packages aren't installed in this folder | run `npm install` in this folder, then try again |
| `node: command not found` or `npm: command not found` | Node.js isn't installed, or the terminal was opened before installing it | install Node.js (section 1) and open a new terminal |
| `npm install` warns `EBADENGINE`, or a command fails with a syntax error | Node is too old | `node -v` must be 22.12 or higher; install the current LTS |
| `npm install` ends with "N vulnerabilities" | an older copy of this folder (Vite 5 / Vitest 2) | use the current version of this folder (it reports 0); don't run `npm audit fix --force` |
| `ENOENT: no such file or directory, open '.../package.json'` | the terminal isn't in this folder | `cd` into the `fleet-map-demo` folder first |
| an orange **OFFLINE MAP** tag, and a plain dark map | the satellite and street images can't load (no internet, or a network that blocks server.arcgisonline.com) | nothing to fix: the demo is using its built-in map. Connect to the internet and reload to get the images back |
| a completely black screen, no "Fleet live" label | the app didn't start | reload the page; if it stays black, open the browser console (Cmd+Option+J in Chrome) and look for red errors |
| port 5173 is in use | another dev server is running | stop it, or use the other address Vite prints |

---

## Offline map

The demo carries its own simple map: the outlines of Texas and the neighbouring states and
Mexico, lakes, the major highways and city names (from Natural Earth, public domain;
`src/data/offline.json`, about 140 KB). It is drawn underneath the satellite and street images:

- **online**, the images cover it completely, and you never see it;
- **offline or on a weak connection**, it shows wherever the images are missing, an orange
  **OFFLINE MAP** tag appears at the top, and the credit line reads "Map data: Natural Earth".

The trucks, their routes and the camera work the same either way.

---

## 4. Make it a phone app (optional)

The app is built with Capacitor, so the same code installs as a real Android or iPhone app.

| For | You also need |
| --- | --- |
| Android | [Android Studio](https://developer.android.com/studio) (current version; it includes the JDK and the Android SDK), and a phone with USB debugging on, or an emulator |
| iPhone / iPad | a Mac with [Xcode](https://developer.apple.com/xcode/) 16 or newer (from the App Store), and an Apple ID for signing |

```bash
npx cap add ios
```

```bash
npm run cap:ios
```

(For Android: `npx cap add android`, then `npm run cap:android`.) The `cap add` step is needed only
the first time. The second command builds the app, copies it into the native project and opens
Xcode (or Android Studio). Pick your phone or a simulator and press **Run**.

---

## 5. Packages it uses

`npm install` installs these from `package.json`. Versions are the ones it was tested with.

**App**

| Package | Version | Purpose |
| --- | --- | --- |
| react, react-dom | 18.3 | the user interface |
| @ionic/react | 8.8 | mobile app shell (full-screen page, safe areas) |
| leaflet | 1.9.4 | the map |
| @capacitor/core | 8.7 | runs the web app inside the phone app |

**Build and test tools**

| Package | Version | Purpose |
| --- | --- | --- |
| vite | 8.4 | development server and build |
| @vitejs/plugin-react | 6.3 | React support for Vite |
| vite-plugin-singlefile | 2.3 | the one-file build |
| typescript | 5.9 | type checking (the `tsc` command) |
| vitest | 5.1 | unit tests |
| @capacitor/cli, @capacitor/android, @capacitor/ios | 8.7 | phone app projects |
| @types/react, @types/react-dom, @types/leaflet | 18.3 / 1.9 | type definitions |

**Online service (at run time)**

| Service | Used for |
| --- | --- |
| Esri World Imagery, World Street Map and reference layers (server.arcgisonline.com) | the satellite and street map images |

No account or key is needed for a demo. The small credit line in the corner is required by the
map provider.

---

## 6. What's inside

| File | What it does |
| --- | --- |
| `src/MapDemo.tsx` | the map, the trucks and the camera |
| `src/sim.ts` | where a truck is at any moment (tested) |
| `src/tour.ts` | the camera script: wide view, ride-along, map swap (tested) |
| `src/fleet.ts` | the made-up trucks and the time-lapse speed |
| `src/data/routes.json` | interstate shapes between the cities (Natural Earth roads, public domain) |
| `src/offlineMap.ts`, `src/offlineData.ts`, `src/data/offline.json` | the built-in map shown when the images can't load (tested) |
| `src/basemaps.ts` | satellite and street map sources |
| `src/demo.css` | the look: edge to edge, glass cards, truck markers |
| `capacitor.config.ts` | phone app name and id |

**Easy changes**

- Trucks, their lanes and speeds, or how fast time runs: `src/fleet.ts`.
- How long each shot lasts: `OVERVIEW_S` and `FOLLOW_S` in `src/tour.ts`.
- Colours and card style: the variables at the top of `src/demo.css`.
- App name and id for the phone stores: `capacitor.config.ts`.
