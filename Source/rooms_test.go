package main

import (
	"encoding/json"
	"math"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestLobbyIsolationAndValidation(t *testing.T) {
	initRooms("coast")
	defer configureMap("coast")
	create := func(body string) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		r := httptest.NewRequest("POST", "/api/lobbies", strings.NewReader(body))
		lobbyAPI(w, r)
		return w
	}
	if w := create(`{"map":"unknown","mode":"tdm"}`); w.Code != 400 {
		t.Fatal(w.Code)
	}
	a := create(`{"name":"one","map":"harbor","mode":"tdm","bots":2,"goal":40,"duration":300}`)
	b := create(`{"name":"two","map":"garden","mode":"elimination","bots":2,"goal":7,"duration":85}`)
	if a.Code != 201 || b.Code != 201 {
		t.Fatal(a.Code, b.Code)
	}
	var x, y M
	json.Unmarshal(a.Body.Bytes(), &x)
	json.Unmarshal(b.Body.Bytes(), &y)
	r1, r2 := findRoom(x["id"].(string)), findRoom(y["id"].(string))
	activate(r1.mapID)
	if mapName != "harbor" {
		t.Fatal(mapName)
	}
	p := r1.game.make("A", "T", false)
	r1.game.tick()
	if r1.game.phase != "live" || !p.alive {
		t.Fatal("DM start")
	}
	activate(r2.mapID)
	q := r2.game.make("B", "T", false)
	r2.game.tick()
	if r2.game.phase != "buy" || !q.alive || r2.game.bomb.state != "none" {
		t.Fatal("elimination start")
	}
	if r1.game.humans() != 1 || r2.game.humans() != 1 || r1.game.players[0] == r2.game.players[0] || r1.game.phase != "live" {
		t.Fatal("rooms not isolated")
	}
}
func TestDeathmatchRespawn(t *testing.T) {
	configureMap("coast")
	g := Game{mode: "tdm", phase: "live", end: now() + 100, score: map[string]int{"T": 0, "CT": 0}, winTarget: 10, peers: map[*Peer]bool{}}
	a := g.make("a", "T", false)
	b := g.make("b", "CT", false)
	spawn(a, 0)
	spawn(b, 0)
	a.V = V{2, 2}
	b.V = V{2, 5}
	g.dmEquip(a)
	g.buy(a, "rifle")
	b.primary = "smg"
	b.hp = 1
	a.yaw = 0
	g.shoot(a, now(), false)
	if b.alive || g.score["T"] != 1 || b.respawnAt < now() {
		t.Fatal("kill/score", b.hp, g.score)
	}
	g.tick()
	if b.alive {
		t.Fatal("premature respawn")
	}
	b.respawnAt = now() - 1
	g.tick()
	if !b.alive || b.hp != 100 || b.primary != "smg" || b.guns["smg"] == nil {
		t.Fatal("respawn/loadout")
	}
	g.score["T"] = 10
	g.tick()
	if g.phase != "match" {
		t.Fatal("score limit")
	}
}
func TestAirSteering(t *testing.T) {
	configureMap("coast")
	p := &Player{V: V{2, 2}, Grounded: false, Y: 1, VZ: 6, VY: 0}
	physics(p, M{"right": true}, false)
	// The new lateral steering rotates momentum slightly instead of preserving VZ exactly.
	if p.VX < 1.8 || p.VZ < 5.8 || math.Hypot(p.VX, p.VZ) < 6 {
		t.Fatal("air steering/momentum", p.VX, p.VZ)
	}
	p = &Player{V: V{2, 2}, Grounded: true, VZ: 8}
	physics(p, M{"jump": true, "forward": true}, false)
	if p.VZ < 7.99 || p.Grounded {
		t.Fatal("bhop momentum")
	}
}

func TestMapPools(t *testing.T) {
	initRooms("opera")
	if rooms["default"].mapID != "coast" {
		t.Fatal("invalid quick play")
	}
	for _, mode := range []string{"zombies", "tdm", "bomb", "elimination", "ffa", "gungame", "instagib", "chamber"} {
		game := &Game{mode: mode, phase: "match"}
		p := game.make("A", "T", false)
		for id := range maps {
			want := (mode == "zombies") == (id == "opera" || id == "relay")
			game.mapVotes = nil
			game.vote(p, id)
			if (game.voteCounts()[id] == 1) != want {
				t.Fatal("vote", mode, id)
			}
			if !want {
				w := httptest.NewRecorder()
				body, _ := json.Marshal(M{"map": id, "mode": mode, "name": "Test"})
				lobbyAPI(w, httptest.NewRequest("POST", "/api/lobbies", strings.NewReader(string(body))))
				if w.Code != 400 {
					t.Fatal("create", mode, id, w.Code)
				}
			}
		}
	}
}
