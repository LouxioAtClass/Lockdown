package main

import (
	"encoding/json"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
)

func arcadeTestGame(mode string) (*Game, *Player, *Player) {
	configureMap("pit")
	g := &Game{mode: mode, phase: "live", end: now() + 300, score: map[string]int{"T": 0, "CT": 0}, peers: map[*Peer]bool{}, winTarget: 8}
	a := g.make("A", "T", false)
	b := g.make("B", "T", false)
	spawn(a, 0)
	spawn(b, 1)
	g.arcadeEquip(a)
	g.arcadeEquip(b)
	a.V = V{2, 2}
	b.V = V{2, 4}
	a.yaw = 0
	a.pitch = 0
	return g, a, b
}
func TestArcadeSameTeamAndReward(t *testing.T) {
	g, a, b := arcadeTestGame("ffa")
	a.hp = 50
	b.hp = 1
	g.shoot(a, now(), false)
	if b.alive || a.kills != 1 || a.hp != 85 || a.streak != 1 || a.guns[a.weapon].ammo != weapons[a.weapon].mag || g.score["T"] != 0 {
		t.Fatal("FFA kill reward", a.kills, a.hp, b.hp)
	}
	if b.respawnAt-now() > .0+1.2 || b.respawnAt < now() {
		t.Fatal("respawn delay")
	}
	b.respawnAt = now() - 1
	g.tick()
	if !b.alive || b.protectedUntil <= now() || blocked(b.X, b.Z, .45) {
		t.Fatal("safe respawn")
	}
}
func TestGunGameProgression(t *testing.T) {
	g, a, b := arcadeTestGame("gungame")
	used := map[string]bool{}
	for i := 0; i < 8; i++ {
		if used[a.weapon] {
			t.Fatal("repeated after respawn", a.weapon)
		}
		used[a.weapon] = true
		previous := a.weapon
		spawn(b, 1)
		b.V = V{2, 4}
		b.hp = 1
		a.lastShot = 0
		// Apply a confirmed game hit directly so this test is deterministic across the random arsenal.
		g.applyDamage(a, b, 200, false, now(), a.weapon, Vec{2, 1, 4}, Vec{0, 0, 1})
		if a.kills != i+1 {
			t.Fatal("kill progression", i, a.kills)
		}
		if i < 7 && (a.weapon == previous || a.guns[a.weapon] == nil || len(a.guns) != 2 || a.guns["knife"] == nil || a.guns[a.weapon].ammo != weapons[a.weapon].mag) {
			t.Fatal("random swap", i, previous, a.weapon)
		}
		if i < 7 {
			current := a.weapon
			spawn(a, 0)
			g.arcadeEquip(a)
			if a.weapon != current {
				t.Fatal("respawn rerolled weapon")
			}
		}
	}
	g.tick()
	if g.phase != "match" || !strings.Contains(g.roundText, a.name) {
		t.Fatal("winner", g.roundText)
	}
}
func TestGunGameLock(t *testing.T) {
	g, a, _ := arcadeTestGame("gungame")
	p := &Peer{p: a}
	previous := a.weapon
	g.buy(a, "sniper")
	g.message(p, M{"type": "drop"})
	g.message(p, M{"type": "select", "id": "pistol"})
	g.message(p, M{"type": "pickup"})
	if a.weapon != previous || len(a.guns) != 2 || a.guns["knife"] == nil || len(g.drops) != 0 {
		t.Fatal("forced loadout bypass")
	}
}
func TestOneShotAndSpawnProtection(t *testing.T) {
	g, a, b := arcadeTestGame("instagib")
	a.pitch = -.18
	b.protectedUntil = now() + 10
	g.shoot(a, now(), false)
	if b.hp != 100 {
		t.Fatal("protection failed")
	}
	a.lastShot = 0
	b.protectedUntil = 0
	g.shoot(a, now(), false)
	if b.alive || a.kills != 1 {
		t.Fatal("body shot not lethal")
	}
}
func TestNewLobbyModes(t *testing.T) {
	initRooms("coast")
	defer configureMap("coast")
	for _, mode := range []string{"ffa", "gungame", "instagib", "tdm"} {
		w := httptest.NewRecorder()
		lobbyAPI(w, httptest.NewRequest("POST", "/api/lobbies", strings.NewReader(`{"map":"pit","mode":"`+mode+`","bots":2,"goal":20,"duration":120,"arcade":true}`)))
		if w.Code != 201 {
			t.Fatal(w.Code, w.Body.String())
		}
		var v M
		json.Unmarshal(w.Body.Bytes(), &v)
		r := findRoom(v["id"].(string))
		activate(r.mapID)
		p := r.game.make("Solo", "T", false)
		r.game.tick()
		if !p.alive || r.game.phase != "live" || r.game.bomb.state != "none" {
			t.Fatal(mode, "failed start")
		}
		if mode == "gungame" && r.game.goal() != 20 {
			t.Fatal("custom goal")
		}
		if mode == "tdm" && !r.game.arcade {
			t.Fatal("arcade option")
		}
	}
}

func TestGunGamePool(t *testing.T) {
	seen := map[string]bool{}
	for _, id := range gunGamePool {
		if _, ok := weapons[id]; !ok || id == "knife" || id == "deagle" {
			t.Fatal(id)
		}
		seen[id] = true
	}
	if len(seen) != len(weapons)-2 {
		t.Fatal("missing normal firearms")
	}
}

func TestGunGameCycles(t *testing.T) {
	for _, headOnly := range []bool{false, true} {
		g := &Game{mode: "gungame", rules: MatchRules{HeadOnly: headOnly}}
		size := len(gunGamePool)
		if headOnly {
			size--
		}
		players := []*Player{{}, {}}
		for cycle := 0; cycle < 100; cycle++ {
			seen := []map[string]bool{{}, {}}
			for i := 0; i < size; i++ {
				for j, p := range players {
					prev := p.gunGameWeapon
					g.advanceGunGame(p)
					id := p.gunGameWeapon
					if id == prev || seen[j][id] || (headOnly && id == "launcher") || !slices.Contains(gunGamePool, id) {
						t.Fatalf("headOnly=%v player=%d cycle=%d draw=%d previous=%q gun=%q", headOnly, j, cycle, i, prev, id)
					}
					seen[j][id] = true
				}
			}
		}
	}
}
