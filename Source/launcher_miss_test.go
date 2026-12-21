package main

import "testing"

func TestLauncherMissAlwaysBursts(t *testing.T) {
	for _, aim := range []struct {
		name  string
		pitch float64
		yaw   float64
	}{
		{"empty lane", 0, 1.57}, {"sky", 1.1, 1.57}, {"ground", -.9, 0},
	} {
		t.Run(aim.name, func(t *testing.T) {
			g, a, b := arcadeTestGame("ffa")
			b.alive = false
			g.buy(a, "launcher")
			a.pitch, a.yaw = aim.pitch, aim.yaw
			start := now()
			g.shoot(a, start, false)
			if len(g.utility) != 1 {
				t.Fatal("missing projectile")
			}
			u := g.utility[0]
			if u.Pos[0] < 0 || u.Pos[0] > float64(mapW) || u.Pos[2] < 0 || u.Pos[2] > float64(mapH) || u.Pos[1] < 0 {
				t.Fatal("outside map", u.Pos)
			}
			g.tickUtility(start + .2)
			if len(g.utility) != 1 {
				t.Fatal("early removal")
			}
			g.tickUtility(start + 1)
			g.tickUtility(start + 2)
			count := 0
			for _, e := range g.events {
				if e["type"] == "utilityBurst" && e["kind"] == "launcher" {
					count++
				}
			}
			if count != 1 || len(g.utility) != 0 {
				t.Fatal("expected exactly one burst", count, len(g.utility))
			}
		})
	}
}
func TestLauncherFullQueueDoesNotConsumeAmmo(t *testing.T) {
	g, a, _ := arcadeTestGame("ffa")
	g.buy(a, "launcher")
	g.utility = make([]Utility, 64)
	g.shoot(a, now(), false)
	if a.guns["launcher"].ammo != 1 {
		t.Fatal("ammo lost")
	}
}
