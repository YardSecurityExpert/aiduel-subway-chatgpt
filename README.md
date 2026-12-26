# Prague Metro 3D

From this folder on macOS, run `./start.command`. It installs missing dependencies and opens Google Chrome at http://127.0.0.1:4173. Requires Node.js 22 with npm, Chrome with WebGL 2, curl and Python 3 for schedule refreshes. Stop the server with Ctrl+C in its terminal.

Drag to pan, right-drag to orbit, scroll to zoom, and use WASD and Q/E to move. Click a train and choose **Ride this train**. Drag to orbit it and press Esc to leave. The layers button includes a station finder, depth labels and vertical scale. The info button lists sources.

## Real data

- [PID GTFS](https://data.pid.cz/PID_GTFS.zip) supplies station coordinates, passenger track shapes and trip schedules. The included network snapshot covers all 61 line platforms at 58 stations. The server checks daily for new timetables.
- Golemio [positions](https://api.golemio.cz/v2/vehiclepositions/gtfsrt/vehicle_positions.pb) and [trip updates](https://api.golemio.cz/v2/vehiclepositions/gtfsrt/trip_updates.pb) are polled every 15 seconds. Only reported metro vehicles appear. The app drops reports at 120 seconds, indicates failures and never fills gaps with scheduled trains.
- [Metro Xray](https://metroxray.com/praha/stanice/) supplies platform depths below local ground. Budějovická is marked as a 9 m estimate.
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL, via [OpenFreeMap](https://openfreemap.org/) and [OpenMapTiles](https://openmaptiles.org/). The derived street and footprint extract is in `public/map.json` under ODbL.

## Estimates and limits

The surface is flat. Vertical alignment between platforms, reversing tracks, building heights and tunnel architecture are illustrative. The default vertical scale is 1×. The detailed cutaway shows one nearby track corridor at a time. Both five-car models are built in code. Type is inferred by line (81-71M on A/B, Siemens M1 on C).

Underground reports can be inferred or delayed. Motion between fixes uses track distance and timetable estimates, with corrections as reports arrive. Trains can pause, overlap or shift. Unmatched trips can lack exact destinations, stops or delays. No feed means no live tracking. Station closures and future network changes are not automatically reflected in the bundled geometry.

With the server running during service, `npm test` checks the live view, rides, estimated station depth and simulated feed failures in an isolated Chrome session.
