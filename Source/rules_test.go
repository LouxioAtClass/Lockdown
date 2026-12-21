package main

import (
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestPlaygroundRulesAPI(t *testing.T) {
	initRooms("coast")
	defer configureMap("coast")
	for _, mode := range []string{"ffa", "instagib", "bomb"} {
		w := httptest.NewRecorder()
		lobbyAPI(w, httptest.NewRequest("POST", "/api/lobbies", strings.NewReader(`{"map":"pit","mode":"`+mode+`","bots":0,"rules":{"headOnly":true,"infiniteReserve":true,"randomLoadout":true}}`)))
		if w.Code != 201 {
			t.Fatal(w.Body.String())
		}
		var m M
		if err := json.Unmarshal(w.Body.Bytes(), &m); err != nil {
			t.Fatal(err)
		}
		r := findRoom(m["id"].(string)).game.rules
		if !r.InfiniteReserve || r.RandomLoadout != (mode == "ffa") || r.HeadOnly != (mode != "instagib") {
			t.Fatal(mode, r)
		}
	}
	if g.rules != (MatchRules{}) {
		t.Fatal("rules leaked to default lobby")
	}
}
func TestRandomLoadout(t *testing.T) {
	configureMap("pit")
	game := Game{mode: "ffa", rules: MatchRules{RandomLoadout: true}}
	p := game.make("P", "T", false)
	spawn(p, 0)
	seen := map[string]bool{}
	for i := 0; i < 200; i++ {
		game.randomLoadout(p)
		seen[p.weapon] = true
		if p.guns[p.weapon] == nil || p.guns[p.sidearm()] == nil || (p.primary != "" && p.primary != p.weapon) {
			t.Fatal("bad inventory")
		}
	}
	if len(seen) != len(weapons)-1 || seen["deagle"] {
		t.Fatal(seen)
	}
	game.mode = "gungame"
	p.weapon = "pistol"
	game.randomLoadout(p)
	if p.weapon != "pistol" {
		t.Fatal("forced gun replaced")
	}
}
func TestInfiniteReserve(t *testing.T) {
	configureMap("pit")
	game := Game{mode: "ffa", rules: MatchRules{InfiniteReserve: true}, phase: "live", end: now() + 60, score: map[string]int{"T": 0, "CT": 0}}
	p := game.make("P", "T", false)
	q := game.make("Q", "CT", false)
	spawn(p, 0)
	spawn(q, 0)
	p.guns["pistol"].ammo = 1
	p.guns["pistol"].reserve = 0
	game.shoot(p, now(), false)
	if p.guns["pistol"].reserve != weapons["pistol"].reserve {
		t.Fatal("reserve not replenished")
	}
	p.reload = now() - 1
	game.tick()
	if p.guns["pistol"].ammo != weapons["pistol"].mag || p.guns["pistol"].reserve != weapons["pistol"].reserve {
		t.Fatal("reload failed")
	}
}
func TestHeadOnly(t *testing.T) {
	configureMap("pit")
	game := Game{mode: "ffa", rules: MatchRules{HeadOnly: true}, phase: "live", score: map[string]int{"T": 0, "CT": 0}}
	p := game.make("P", "T", false)
	q := game.make("Q", "CT", false)
	spawn(p, 0)
	spawn(q, 0)
	p.V = V{2, 2}
	q.V = V{2, 4}
	p.yaw = 0
	p.pitch = -.3
	game.shoot(p, now(), false)
	if q.hp != 100 {
		t.Fatal("body damage in head-only")
	}
	p.pitch = 0
	p.lastShot = 0
	game.shoot(p, now(), false)
	if q.hp >= 100 {
		t.Fatal("headshot did not damage")
	}
}
