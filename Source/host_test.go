package main

import (
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestHostBotControls(t *testing.T) {
	configureMap("coast")
	g := Game{mode: "bomb", target: 2, difficulty: "easy", phase: "waiting", peers: map[*Peer]bool{}, score: map[string]int{"T": 0, "CT": 0}}
	a := g.make("Host", "T", false)
	b := g.make("Guest", "CT", false)
	pa := &Peer{p: a, out: make(chan []byte, 64)}
	pb := &Peer{p: b, out: make(chan []byte, 64)}
	g.peers[pa] = true
	g.peers[pb] = true
	g.tick()
	if len(g.players) != 4 {
		t.Fatal("expected bot fill", len(g.players))
	}
	change := M{"type": "configureBots", "target": float64(0), "difficulty": "easy"}
	g.message(pb, change)
	if g.target != 2 {
		t.Fatal("guest changed bots")
	}
	g.score["T"] = 4
	g.message(pa, change)
	if g.target != 0 || len(g.players) != 2 || g.score["T"] != 0 || g.phase != "buy" {
		t.Fatal("disable bots", g.target, len(g.players), g.phase, g.score)
	}
	g.remove(a)
	delete(g.peers, pa)
	g.tick()
	if g.phase != "waiting" || g.host() != b || b.alive {
		t.Fatal("host transfer / waiting")
	}
	g.lastHostChange = 0
	g.message(pb, M{"type": "configureBots", "target": float64(2), "difficulty": "normal"})
	if len(g.players) != 4 || g.phase != "buy" || g.difficulty != "normal" {
		t.Fatal("enable bots after transfer")
	}
	g.lastHostChange = 0
	g.message(pb, M{"type": "configureBots", "target": float64(1.5), "difficulty": "easy"})
	if g.target != 2 {
		t.Fatal("invalid value accepted")
	}
	g.score["CT"] = 3
	old := g.epoch
	g.message(pb, M{"type": "restartMatch"})
	if g.score["CT"] != 0 || g.epoch == old {
		t.Fatal("restart failed")
	}
}
func TestNoBotModes(t *testing.T) {
	configureMap("coast")
	for _, mode := range []string{"bomb", "elimination", "tdm", "ffa", "gungame", "instagib"} {
		g := Game{mode: mode, target: 0, difficulty: "easy", phase: "waiting", peers: map[*Peer]bool{}, score: map[string]int{"T": 0, "CT": 0}}
		a := g.make("A", "T", false)
		g.tick()
		if g.phase != "waiting" || len(g.players) != 1 {
			t.Fatal(mode, "solo waiting")
		}
		b := g.make("B", "CT", false)
		g.tick()
		if g.phase == "waiting" || !a.alive || !b.alive || len(g.players) != 2 {
			t.Fatal(mode, "no start")
		}
		g.remove(b)
		g.tick()
		if g.phase != "waiting" || a.alive {
			t.Fatal(mode, "no waiting after leave")
		}
	}
}
func TestCreateHumanOnlyLobby(t *testing.T) {
	initRooms("coast")
	defer configureMap("coast")
	w := httptest.NewRecorder()
	lobbyAPI(w, httptest.NewRequest("POST", "/api/lobbies", strings.NewReader(`{"map":"pit","mode":"gungame","bots":0,"difficulty":"easy","goal":8,"duration":120}`)))
	if w.Code != 201 {
		t.Fatal(w.Code, w.Body.String())
	}
	var m M
	if json.Unmarshal(w.Body.Bytes(), &m) != nil || m["bots"] != float64(0) {
		t.Fatal(w.Body.String())
	}
	r := findRoom(m["id"].(string))
	activate(r.mapID)
	r.game.make("A", "T", false)
	r.game.tick()
	if r.game.phase != "waiting" || len(r.game.players) != 1 {
		t.Fatal("unexpected bots")
	}
}
