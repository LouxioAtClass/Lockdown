# LOCKDOWN v44.0 · Keystone

The server uses the Go standard library and embeds the browser files in public.
No npm install is needed. Keep the Source folder intact.

## Build and host

With Go 1.23 or newer on Windows, run BUILD-WINDOWS.bat. The executable
appears beside the Source folder. Start it and visit http://localhost:8080.

For a reproducible Windows build from a Linux shell, use Go 1.24.11 and
run this command inside Source. The module has no external dependencies.

```sh
CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -buildvcs=false -trimpath -ldflags="-s -w" -o ../LOCKDOWN.exe .
```

To host locally on Linux or macOS, run these commands inside Source.

```sh
go test ./...
go build -buildvcs=false -trimpath -o ../lockdown .
../lockdown
```

Node enables additional checks in the Go suite. The optional live tests use
Python and websockets. The browser tests use Python and Playwright.

## Map performance in v44

- `lanes.go` builds ordered height transitions once per map. Each route search consults the active room’s walk mask. The search pool owns the scratch arrays and the calling bot owns the returned waypoints.
- `pursuit.go` reuses a reverse search for survivors who are still on the same tiles. Gate purchases invalidate the search. Orphée keeps separate nodes for its storeys.
- `web_assets.go` prepares the static map JSON once. Each join and map change gets its own WebSocket frame.
- `public/client.js` groups terrain by position, floor, surface direction and draw order. Visibility checks account for the height of occluders. Keep a movable door or breakable object separate from static walls.
- `public/lighting.js` rebuilds affected shadow rows from all remaining casters, including those overlapping the removed object.

## Renderer

- `public/scene.js` handles hidden faces, weapon simplification and distance thresholds. Zoom increases the distance at which full detail is retained.
- `public/lighting.js` builds the theatre light field, ground shadow mask, clouds and material textures. Texture unit 0 is reserved for postprocessing.
- `public/batches.js` contains the packed 36-byte actor stream, lamp and contact passes and persistent surface marks.
- `public/client.js` selects map shaders, assembles visible ranges and chooses the render target. Auto antialiasing reads the preset when the page opens. The direct path uses a color texture with a depth-stencil renderbuffer. The alternative copies the browser-resolved image.
- `public/shared.js` accelerates short effects rays with a separate padded grid.

## Simulation and network

`tempo.go` tags contact cells that lie entirely on solid ground. Only ground-level movement inside an empty cell can skip the normal probes. The full solver still runs on steps and ledges. Zombie AI passes movement axes directly into the same simulation as human input.

`stream.go` owns the reusable JSON encoder and socket buffers. Each room writes its shared snapshot prefix once. The room appends a private suffix and copies the result into a buffer owned by one peer. The socket writer hands the buffer back only after the write completes. The spare queue holds at most two buffers of up to 64 KiB per peer.

## Developer checks

From Source, run the following commands. Browser checks expect a fresh local server. An optional Chromium executable path follows the URL.

```sh
go test -count=1 ./...
go vet ./...
go test -race ./...
go test -run '^$' -bench Rotation -benchmem -cpu=1 -benchtime=140ms -count=3
go test -run '^$' -bench 'Opera|Party|Broadcast' -benchmem -cpu=1
node tests/limelight.js
node tests/effect_rays.js
python tests/limelight.py http://127.0.0.1:8080
python tests/theatre.py http://127.0.0.1:8080
python tests/tempo.py http://127.0.0.1:8080
python tests/frame_cost.py http://127.0.0.1:8080
python tests/outdoor_cost.py http://127.0.0.1:8080
```

The race detector needs a supported platform and C toolchain. The release build does not. For the map benchmarks see `../Docs/Benchmarks.txt`. Copy `rotation_bench_test.go` to the v43 Source directory to compare identical route queries.

For browser measurements, join a fresh local default lobby on Costa. In a separate run, join Zombies on Orphée. Run the corresponding script in the joined game page as a developer tools snippet. Reload the page between scripts. Both scripts stop the local animation loop and swap local maps for testing.

- `tests/rotation_frame.js` prints per-map frame samples and average terrain indices for the current mode.
- `tests/rotation_visibility.js` compares culled and full draws. Change the final call from `()` to `(true)` to test the 16-bit fallback without multi-draw.

To compare releases, start v43 and v44 on separate ports using the PORT environment variable. Run `python tests/compare.py http://127.0.0.1:18843 http://127.0.0.1:18844`. The optional third argument is the browser executable and the fourth is the repetition count. Timings include a GPU synchronization read for testing. The normal frame loop does not perform this read.

## Zombie damage timing

In zombies.go, zombieBiteCooldown controls each attacker's bite interval
and survivorHitCooldown controls the window shared by all zombie hits on
one survivor. Both use game seconds. main.go enforces the window before
armour, health and healing timers are affected. cooldown_test.go exercises
multiple attackers, two survivors, shocks and spawn protection.
