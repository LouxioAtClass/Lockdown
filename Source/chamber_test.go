package main

import (
	"net/http/httptest"
	"strings"
	"testing"
)

func TestChamber(t *testing.T) {
	g, a, b := arcadeTestGame("chamber")
	if !g.solo() || !g.forcedGun() || a.weapon != "deagle" || a.guns[a.weapon].ammo != 1 || a.guns[a.weapon].reserve != 0 {
		t.Fatal("loadout")
	}
	a.yaw = 3.14
	g.shoot(a, now(), false)
	if a.guns[a.weapon].ammo != 0 || a.kills != 0 {
		t.Fatal("miss")
	}
	g.reload(a)
	if a.reload != 0 || a.guns[a.weapon].ammo != 0 {
		t.Fatal("reload bypass")
	}
	a.yaw = 0
	a.pitch = 0
	b.V = V{2, 3}
	g.useUtility(a, "melee", now()+1)
	if b.alive || a.kills != 1 || a.guns[a.weapon].ammo != 1 {
		t.Fatal("melee recovery")
	}
	spawn(b, 1)
	g.arcadeEquip(b)
	b.V = V{2, 4}
	b.protectedUntil = 0
	a.lastShot = 0
	a.lastUtility = 0
	a.pitch = -.1
	g.shoot(a, now()+2, false)
	if b.alive || a.kills != 2 || a.guns[a.weapon].ammo != 1 {
		t.Fatal("shot reward")
	}
	g.buy(a, "rifle")
	if a.weapon != "deagle" {
		t.Fatal("purchase bypass")
	}
	r := normalizeRules(MatchRules{HeadOnly: true, InfiniteReserve: true, InstantReload: true, KnifeOnly: true, DamagePercent: 25, RandomLoadout: true}, "chamber")
	if r != (MatchRules{}) {
		t.Fatal(r)
	}
}
func TestChamberLobby(t *testing.T) {
	initRooms("coast")
	defer configureMap("coast")
	w := httptest.NewRecorder()
	lobbyAPI(w, httptest.NewRequest("POST", "/api/lobbies", strings.NewReader(`{"map":"pit","mode":"chamber","goal":20,"duration":240}`)))
	if w.Code != 201 {
		t.Fatal(w.Body.String())
	}
}
