package main

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"math"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"testing"
)

// Validate the complete cached adjacency list, including transitions which
// are temporarily blocked by room-specific props.
func TestKeystoneLanes(t *testing.T) {
	initRooms("coast")
	defer activate("coast")
	for name := range maps {
		if name == "opera" {
			continue
		}
		activate(name)
		n := len(walk)
		for v, e := range geometry.lanes {
			i := v % n
			height := 0.
			if v >= n {
				height = upper[i]
				if height == 0 {
					continue
				}
			}
			var want []uint16
			for _, dir := range [][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}} {
				x, z := i%mapW+dir[0], i/mapW+dir[1]
				if x < 0 || z < 0 || x >= mapW || z >= mapH {
					continue
				}
				j := z*mapW + x
				if height <= .61 {
					want = append(want, uint16(j))
				}
				if upper[j] > 0 && math.Abs(upper[j]-height) <= .61 {
					want = append(want, uint16(j+n))
				}
			}
			if !slices.Equal(want, e.to[:e.count]) {
				t.Fatalf("%s tile %d", name, v)
			}
		}
		// A later pooled search must not overwrite a path retained by a bot.
		path := route(spawns["T"][0], spawns["CT"][0])
		copyPath := slices.Clone(path)
		for j := range spawns["T"] {
			route(spawns["CT"][j], spawns["T"][j])
		}
		if !slices.Equal(copyPath, path) {
			t.Fatal("pooled path mutated", name)
		}
	}
}
func TestKeystoneShorelines(t *testing.T) {
	initRooms("coast")
	defer activate("coast")
	for name := range maps {
		activate(name)
		for k := -1; k <= mapW; k++ {
			for j := -1; j <= mapH; j++ {
				for _, offset := range []float64{0, .001, .5, .99999} {
					x, z := float64(k)+offset, float64(j)+offset
					exact := false
					for _, r := range zones {
						if math.Abs(x-r[0].(float64)) <= r[2].(float64)/2 && math.Abs(z-r[1].(float64)) <= r[3].(float64)/2 {
							exact = true
							break
						}
					}
					if (groundHeight(x, z) == 0) != exact {
						t.Fatalf("%s %.4f %.4f", name, x, z)
					}
				}
			}
		}
	}
}
func TestKeystoneRelayField(t *testing.T) {
	initRooms("coast")
	defer activate("coast")
	game := &Game{mode: "zombies", score: map[string]int{}}
	activateRoom(&Room{mapID: "relay", game: game})
	p := game.make("Survivor", "T", false)
	game.start()
	p.V = V{13, 7}
	q := game.make("Bitten", "CT", true)
	spawn(q, 0)
	q.V = V{17, 7}
	if target, _ := game.hunt(q, 1); target != nil {
		t.Fatal("routed through closed gate")
	}
	if !game.openGate(p) {
		t.Fatal("gate")
	}
	if target, path := game.hunt(q, 1.01); target != p || len(path) == 0 {
		t.Fatal("gate did not invalidate field")
	}
	p.V = V{5, 5}
	game.hunt(q, 2)
	if game.z.flow.next[cell(p.V)] != cell(p.V)+1 {
		t.Fatal("goal failed to follow player")
	}
	p.alive = false
	if target, _ := game.hunt(q, 3); target != nil || len(game.z.flow.queue) != 0 {
		t.Fatal("stale prey")
	}
}
func TestKeystoneThreshold(t *testing.T) {
	g, p := theatre(t, false)
	for i, w := range walls {
		if materials[i] != "bridge" {
			continue
		}
		for j, r := range walls {
			if materials[j] != "theatre" {
				continue
			}
			if math.Abs(w.X-r.X) < (w.W+r.W)*.5-.0001 && math.Abs(w.Z-r.Z) < (w.D+r.D)*.5-.0001 {
				t.Fatalf("deck %d clips wall %d", i, j)
			}
		}
	}
	p.V = V{28, 40}
	p.Y = 3.6
	p.money = 5000
	if !blockedAt(28, 38.5, 3.6) || !g.openGate(p) {
		t.Fatal("upper gate")
	}
	for _, y := range []float64{0, 3.6} {
		for _, x := range []float64{25.5, 28, 30.5} {
			for k := 0; k <= 32; k++ {
				z := 37.5 + float64(k)/16
				if blockedAt(x, z, y) || math.Abs(floorAtPoint(x, z, y+.305)-y) > .001 {
					t.Fatal("threshold", x, y, z)
				}
			}
		}
	}
	if !blockedAt(28, 38.5, 7.2) {
		t.Fatal("missing crown")
	}
}
func TestKeystoneWireMaps(t *testing.T) {
	initRooms("coast")
	defer activate("coast")
	mux := http.NewServeMux()
	mapEndpoints(mux)
	for id := range maps {
		activate(id)
		rooms["default"].mapID = id
		peer := &Peer{out: make(chan []byte, 2)}
		sendMap(peer, "welcome", "player")
		sendMap(peer, "mapChange", "")
		for _, kind := range []string{"welcome", "mapChange"} {
			frame := <-peer.out
			header := 2
			if frame[1] == 126 {
				header = 4
				if int(binary.BigEndian.Uint16(frame[2:4])) != len(frame)-4 {
					t.Fatal("length")
				}
			}
			var msg struct {
				Type, ID string
				Map      json.RawMessage
			}
			expected, _ := json.Marshal(mapPayload())
			if json.Unmarshal(frame[header:], &msg) != nil || msg.Type != kind || (msg.ID == "player") != (kind == "welcome") || !bytes.Equal(msg.Map, expected) {
				t.Fatal(id, kind)
			}
		}
		rr := httptest.NewRecorder()
		mux.ServeHTTP(rr, httptest.NewRequest("GET", "/map.js?room=default", nil))
		data := bytes.TrimSuffix(bytes.TrimPrefix(rr.Body.Bytes(), []byte("window.LOCKDOWN_MAP=")), []byte(";"))
		var m M
		if json.Unmarshal(data, &m) != nil || m["name"] != id || m["room"] != "default" || m["rules"] == nil {
			t.Fatal("invalid map bootstrap", id)
		}
	}
	rooms["default"].mapID = "coast"
}
func TestKeystoneMeshes(t *testing.T) {
	if _, err := exec.LookPath("node"); err != nil {
		t.Skip("developer mesh tests require Node")
	}
	initRooms("coast")
	defer activate("coast")
	mux := http.NewServeMux()
	mapEndpoints(mux)
	r := httptest.NewRecorder()
	mux.ServeHTTP(r, httptest.NewRequest("GET", "/api/maps", nil))
	filename := filepath.Join(t.TempDir(), "maps.json")
	if err := os.WriteFile(filename, r.Body.Bytes(), 0600); err != nil {
		t.Fatal(err)
	}
	out, err := exec.Command("node", "tests/keystone.js", filename).CombinedOutput()
	if err != nil {
		t.Fatal(err, string(out))
	}
	t.Log(string(out))
}

// The player should be able to return through the same openings without
// catching a ceiling or landing on the floor above the stairs.
func TestKeystoneDescents(t *testing.T) {
	theatre(t, false)
	for _, flight := range []struct{ x, z, base, dir float64 }{
		{18, 50.8, 0, -1}, {38, 50.8, 0, -1}, {14, 26.2, 0, 1}, {42, 26.2, 0, 1},
		{12.5, 21.8, 0, -1}, {43.5, 21.8, 0, -1}, {14.5, 20.2, 3.6, 1}, {41.5, 20.2, 3.6, 1},
	} {
		p := &Player{V: V{flight.x, flight.z + 7.5*flight.dir}, Y: flight.base + 3.6, Grounded: true, weapon: "pistol"}
		if flight.dir > 0 {
			p.yaw = math.Pi
		}
		for k := 0; k < 50; k++ {
			physics(p, M{"forward": true}, false)
		}
		if !p.Grounded || math.Abs(p.Y-flight.base) > .005 || (p.Z-flight.z)*flight.dir > .35 {
			t.Errorf("descent %v reached %v y=%v on ground=%v", flight, p.V, p.Y, p.Grounded)
		}
	}
}
