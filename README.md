# Sommet for iOS

Sommet is an open-source companion app for iPhone and iPad that helps you keep using classic Suunto watches after Movescount. Pair a watch over Bluetooth to download workouts, send routes and waypoints, or change watch settings. You can also import GPX files and compare routes on a map without pairing a watch.

## Features

- **Activities and training history.** Download workouts from a watch and browse their maps, charts, calendar, and training totals. Select multiple metrics at once in **Activity Charts**. Save or share activities as GPX or FIT, or upload them to Strava, Runalyze, or intervals.icu when configured.
- **Routes and points of interest.** Import GPX routes and waypoints, create points of interest on the map, and organize them in the local Library. Copy routes and points to a compatible watch, or export items already stored on it.
- **Multi-route comparison.** Open **Routes & POIs → … → Compare routes** to overlay up to five routes from the Library and the watch. Each route has its own line color, with slope colors on the outer edge. You can switch basemaps and show or hide route waypoints.
- **Maps and route planning.** Inspect elevation profiles and cumulative ascent in route details, view weather along a route, and download basemap areas for offline use. Route details and the comparison map show online terrain contours.
- **Watch maintenance and backups.** Manage supported watch settings and sport modes, sync the watch clock and GPS assistance data, and back up or restore supported data. Kailash users can browse their travel history and export recorded GPS tracks.
- **Optional synchronization.** Use a self-hosted Sommet Sync server to share activities, routes, and points of interest across your devices.

## Compatible watches

Sommet for iOS connects over Bluetooth Low Energy to the **Suunto Ambit3** family, **Traverse**, **Traverse Alpha**, and **Kailash**. Available features depend on the watch model. For USB-only watches such as Ambit and Ambit2, see the [upstream Sommet project](https://github.com/skinnie/sommet).

This repository contains the standalone iOS port of [Sommet](https://github.com/skinnie/sommet). The current upstream reference is [`4d60fc47`](https://github.com/skinnie/sommet/commit/4d60fc478a916bff9a6ad0f7b1c7999010e86fc3), with selected changes ported to iOS. This repository includes the React Native app, Xcode project, and watch protocol sources.

## Recording Suunto App output

With a compatible watch connected, open **Sport Modes**, select a mode, and turn on **App logging** for the Suunto App you want to record. Each mode has its own switch for each enabled app. The setting applies to new activities recorded in that mode. After syncing an activity that contains app output, find the curves under **Activity Charts** in the activity detail.

## Build and debug

You need macOS with Xcode, Node.js 22.11 or later, and CocoaPods. From the repository root, set up the local config and dependencies.

```sh
cp -n src/config/secrets.example.ts src/config/secrets.ts
npm ci
pod install
```

1. Open `Sommet.xcworkspace` and select the `Sommet` scheme and your iPhone. Choose your Apple development team in **Signing & Capabilities**. The development bundle identifier is `com.mono.sommet`.
2. Build and run from Xcode. Debug builds use the bundled JavaScript by default. For Metro, run `npm start` and set `SOMMET_USE_METRO=1` in the Xcode scheme's Run environment.
3. On the iPhone, grant Sommet Bluetooth access. On the Traverse Alpha, choose **Pair Mobile App**, then connect from Sommet.
4. Check that Home identifies **Suunto Traverse Alpha** and shows its battery level. Read an activity and export a GPX/FIT file before testing navigation writes. Exports saved without a picker appear in **Files → On My iPhone → Sommet → Downloads**.

The iPhone uses BLE to communicate with the watch. On a Kailash, use **Options → Connectivity → Pair MobileApp?** to pair. A paired Kailash reconnects on its own while Sommet is in the foreground. Use Xcode's console for `[sommet.ble]` and `[sommet.core]` messages. Forgetting a watch in Sommet removes its app registration. Manage system pairing in iOS Bluetooth settings.

## Local configuration

The example Strava OAuth config has empty values. Keep any development credentials in `src/config/secrets.ts` and any machine-specific Xcode settings in `.xcode.env.local`. Local watch sync, GPX/FIT, POIs, and routes work with the blank Strava config.

Git ignores the local config, signing keys and provisioning profiles, runtime databases, activity and route exports, and build products. Commit changes to the example config using empty or sample values.
