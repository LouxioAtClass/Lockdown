package main

import "testing"

func TestSidearmBufferedClick(t *testing.T) {
	g, a, b := arcadeTestGame("ffa")
	a.weapon = "pistol"
	a.guns["pistol"] = newGun("pistol")
	b.V = V{20, 20}
	base := now()
	a.lastShot = base - .12
	peer := &Peer{p: a}
	g.message(peer, M{"type": "input", "fire": true, "active": true})
	g.message(peer, M{"type": "input", "fire": false, "active": true})
	g.processFire(a, a.input, base+.01, false)
	if !a.pendingFire || a.guns["pistol"].ammo != weapons["pistol"].mag {
		t.Fatal("early click not buffered")
	}
	g.processFire(a, a.input, base+.12, false)
	if a.pendingFire || a.guns["pistol"].ammo != weapons["pistol"].mag-1 {
		t.Fatal("buffered click not fired")
	}
	g.processFire(a, a.input, base+.14, false)
	if a.guns["pistol"].ammo != weapons["pistol"].mag-1 {
		t.Fatal("duplicate shot")
	}
	g.message(peer, M{"type": "input", "fire": true, "active": true})
	g.message(peer, M{"type": "input", "fire": false, "active": false})
	if a.pendingFire {
		t.Fatal("inactive controls retained shot")
	}
}

func TestCustomSpawnAndHeadshotRules(t *testing.T) {
	g, a, b := arcadeTestGame("ffa")
	n := 0
	g.rules = normalizeRules(MatchRules{SpawnSeconds: &n, HeadshotPercent: 350}, "ffa")
	if g.spawnProtection() != 0 || g.headMultiplier(weapons["pistol"]) != 3.5 {
		t.Fatal("custom rules")
	}
	g.arcadeSpawn(b)
	if b.protectedUntil > now() {
		t.Fatal("zero protection")
	}
	n = 99
	g.rules = normalizeRules(MatchRules{SpawnSeconds: &n, HeadshotPercent: 999}, "ffa")
	if g.spawnProtection() != 5 || g.headMultiplier(weapons["pistol"]) != 5 {
		t.Fatal("rule bounds")
	}
	g.rules = MatchRules{}
	if g.spawnProtection() != 2 || g.headMultiplier(weapons["pistol"]) != weapons["pistol"].head {
		t.Fatal("defaults")
	}
	g.rules.HeadOnly = true
	g.buy(a, "launcher")
	if a.weapon == "launcher" {
		t.Fatal("explosive bought in headshot only")
	}
	for i := 0; i < 100; i++ {
		g.advanceGunGame(a)
		if a.gunGameWeapon == "launcher" {
			t.Fatal("explosive assigned in headshot only")
		}
	}
}

func TestArcadeLauncher(t *testing.T) {
	g, a, b := arcadeTestGame("ffa")
	g.buy(a, "launcher")
	if a.weapon != "launcher" {
		t.Fatal("purchase failed")
	}
	a.protectedUntil = now() + 2
	b.hp = 40
	start := now()
	g.shoot(a, start, false)
	if a.protectedUntil != 0 || a.guns["launcher"].ammo != 0 || len(g.utility) != 1 {
		t.Fatal("launch failed")
	}
	g.tickUtility(start + .2)
	if !b.alive {
		t.Fatal("premature burst")
	}
	g.tickUtility(start + 1)
	if b.alive || a.kills != 1 || len(g.utility) != 0 {
		t.Fatal("burst failed", b.hp, a.kills, len(g.utility))
	}
}
