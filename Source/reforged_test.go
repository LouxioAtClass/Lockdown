package main

import (
	"crypto/sha256"
	"encoding/json"
	"math"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestPrivateLobbyAndTeams(t *testing.T) {
	initRooms("coast")
	defer configureMap("coast")
	w := httptest.NewRecorder()
	lobbyAPI(w, httptest.NewRequest("POST", "/api/lobbies", strings.NewReader(`{"name":"Private","map":"pit","mode":"bomb","password":"lan-code","rules":{"speedPercent":150,"gravityPercent":25,"damagePercent":200,"instantReload":true,"friendlyFire":true}}`)))
	if w.Code != 201 || strings.Contains(w.Body.String(), "lan-code") {
		t.Fatal(w.Code, w.Body.String())
	}
	var m M
	json.Unmarshal(w.Body.Bytes(), &m)
	r := findRoom(m["id"].(string))
	activate(r.mapID)
	g := r.game
	if !g.private || g.passwordHash != sha256.Sum256([]byte("lan-code")) || g.rules.SpeedPercent != 150 || g.rules.GravityPercent != 25 || !g.rules.FriendlyFire {
		t.Fatal("settings missing")
	}
	a := &Peer{out: make(chan []byte, 64)}
	g.message(a, M{"type": "join", "password": "bad"})
	if a.p != nil {
		t.Fatal("wrong password accepted")
	}
	g.message(a, M{"type": "join", "password": "lan-code", "team": "CT"})
	if a.p == nil || a.p.team != "CT" {
		t.Fatal("valid password or team failed")
	}
	b := &Peer{out: make(chan []byte, 64)}
	g.message(b, M{"type": "join", "password": "lan-code", "team": "CT"})
	if b.p == nil || b.p.team != "T" {
		t.Fatal("team balance failed")
	}
}
func TestInstantReloadAndDamage(t *testing.T) {
	g := Game{rules: MatchRules{InstantReload: true, DamagePercent: 150}, phase: "live"}
	a := g.make("a", "T", false)
	b := g.make("b", "CT", false)
	spawn(a, 0)
	spawn(b, 0)
	a.guns["pistol"].ammo = 2
	a.guns["pistol"].reserve = 3
	g.reload(a)
	if a.guns["pistol"].ammo != 5 || a.guns["pistol"].reserve != 0 || a.reload != 0 {
		t.Fatal("reload")
	}
	g.applyDamage(a, b, 20, false, now(), "pistol", Vec{}, Vec{})
	if b.hp != 70 {
		t.Fatal("damage", b.hp)
	}
	b.team = a.team
	g.applyDamage(a, b, 20, false, now(), "pistol", Vec{}, Vec{})
	if b.hp != 70 {
		t.Fatal("friendly blocked")
	}
	g.rules.FriendlyFire = true
	g.applyDamage(a, b, 100, false, now(), "pistol", Vec{}, Vec{})
	if b.alive || a.kills != 0 {
		t.Fatal("teamkill reward")
	}
}
func TestUtilityLimitsAndSmoke(t *testing.T) {
	configureMap("pit")
	defer configureMap("coast")
	g := Game{phase: "live", mode: "ffa", score: map[string]int{"T": 0, "CT": 0}}
	a := g.make("a", "T", false)
	b := g.make("b", "CT", false)
	spawn(a, 0)
	spawn(b, 0)
	a.V = V{3, 3}
	b.V = V{3, 5}
	a.yaw = 0
	a.pitch = 0
	t0 := now()
	g.useUtility(a, "smoke", t0)
	if len(g.utility) != 1 || a.utility["smoke"] != 0 {
		t.Fatal("smoke throw")
	}
	g.useUtility(a, "smoke", t0+1)
	if len(g.utility) != 1 {
		t.Fatal("duplicate smoke")
	}
	g.utility[0].Pos = Vec{3, .2, 4}
	g.tickUtility(t0 + 1)
	if !g.smokeBlocks(a, b, t0+1) {
		t.Fatal("smoke vision")
	}
	g.tickUtility(t0 + 11)
	if len(g.utility) != 0 {
		t.Fatal("smoke expiration")
	}
	g.utility = []Utility{{Kind: "flash", Pos: Vec{3, .3, 4}, At: t0, Owner: a.id}}
	g.tickUtility(t0 + 12)
	if b.flashUntil <= t0+12 {
		t.Fatal("flash")
	}
	g.utility = []Utility{{Kind: "frag", Pos: Vec{3, .3, 4}, At: t0, Owner: a.id}}
	g.tickUtility(t0 + 13)
	if b.hp >= 100 {
		t.Fatal("frag")
	}
	g.mode = "gungame"
	a.lastUtility = 0
	g.useUtility(a, "flash", t0+14)
	if len(g.utility) != 0 {
		t.Fatal("forced gun mode")
	}
}
func TestModifiedMovement(t *testing.T) {
	configureMap("pit")
	defer configureMap("coast")
	a := &Player{V: V{3, 3}, Grounded: true}
	b := &Player{V: V{3, 3}, Grounded: true, speedScale: 1.5, gravityScale: .5}
	physics(a, M{"forward": true, "jump": true}, false)
	physics(b, M{"forward": true, "jump": true}, false)
	if b.VY <= a.VY || math.Hypot(b.VX, b.VZ) <= math.Hypot(a.VX, a.VZ) {
		t.Fatal("modifiers")
	}
}

func TestMapVotingKeepsPlayers(t *testing.T) {
	initRooms("coast")
	defer configureMap("coast")
	game := &Game{mode: "tdm", phase: "match", end: now() - 1, score: map[string]int{"T": 0, "CT": 0}, peers: map[*Peer]bool{}}
	a := game.make("A", "T", false)
	b := game.make("B", "CT", false)
	pa := &Peer{p: a, out: make(chan []byte, 64)}
	pb := &Peer{p: b, out: make(chan []byte, 64)}
	game.peers[pa] = true
	game.peers[pb] = true
	rooms["vote-test"] = &Room{id: "vote-test", name: "Vote", mapID: "coast", game: game}
	game.vote(a, "pit")
	game.vote(b, "pit")
	tickRooms()
	if rooms["vote-test"].mapID != "pit" || game.phase != "live" || game.humans() != 2 || len(game.mapVotes) != 0 {
		t.Fatal("map vote transition")
	}
	for _, p := range []*Peer{pa, pb} {
		select {
		case f := <-p.out:
			if !strings.Contains(string(f), `"type":"mapChange"`) {
				t.Fatal("missing map update")
			}
		default:
			t.Fatal("missing message")
		}
	}
}
func TestKnifeOnlyAndTraining(t *testing.T) {
	configureMap("pit")
	defer configureMap("coast")
	g := Game{mode: "ffa", phase: "live", rules: normalizeRules(MatchRules{KnifeOnly: true, HeadOnly: true}, "ffa"), difficulty: "training"}
	a := g.make("A", "T", false)
	spawn(a, 0)
	g.ensureKnifeRules(a)
	if a.weapon != "knife" || g.rules.HeadOnly || g.rules.RandomLoadout {
		t.Fatal("knife rule")
	}
	g.buy(a, "rifle")
	if a.weapon != "knife" {
		t.Fatal("buy")
	}
	if len(g.botInput(a, now())) != 0 {
		t.Fatal("training bot")
	}
	g.useUtility(a, "frag", now())
	if len(g.utility) != 0 {
		t.Fatal("grenade in knife only")
	}
}
