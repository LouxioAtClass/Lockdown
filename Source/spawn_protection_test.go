package main

import "testing"

func TestDefaultSpawnProtection(t *testing.T) {
	for _, mode := range []string{"tdm", "ffa", "gungame", "instagib", "chamber", "bomb", "elimination"} {
		t.Run(mode, func(t *testing.T) {
			configureMap("pit")
			g := &Game{mode: mode, phase: "live", score: map[string]int{"T": 0, "CT": 0}, peers: map[*Peer]bool{}, winTarget: 20, end: now() + 120}
			a := g.make("A", "T", false)
			b := g.make("B", "CT", false)
			before := now()
			g.start()
			if !g.respawns() {
				g.end = now() - 1
				before = now()
				g.tick()
			}
			if !b.alive || b.protectedUntil < before+2 || b.protectedUntil > now()+2 {
				t.Fatal("initial protection duration", b.protectedUntil-before)
			}
			if g.respawns() {
				before = now()
				if g.solo() {
					g.arcadeSpawn(b)
				} else {
					g.dmSpawn(b)
				}
				if b.protectedUntil < before+2 || b.protectedUntil > now()+2 {
					t.Fatal("respawn protection duration")
				}
			}
			deadline := b.protectedUntil
			g.applyDamage(a, b, 10, false, deadline-.01, "pistol", Vec{}, Vec{})
			if b.hp != 100 {
				t.Fatal("damaged during protection")
			}
			g.applyDamage(a, b, 10, false, deadline+.01, "pistol", Vec{}, Vec{})
			if b.hp >= 100 {
				t.Fatal("still protected after deadline")
			}
		})
	}
}

func TestSpawnProtectionEndsWhenAttacking(t *testing.T) {
	g, a, _ := arcadeTestGame("ffa")
	a.protectedUntil = now() + 1
	g.shoot(a, now(), false)
	if a.protectedUntil != 0 {
		t.Fatal("shooting did not cancel protection")
	}
	a.protectedUntil = now() + 1
	g.useUtility(a, "melee", now())
	if a.protectedUntil != 0 {
		t.Fatal("melee did not cancel protection")
	}
}
