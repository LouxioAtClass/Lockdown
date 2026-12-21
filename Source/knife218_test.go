package main

import (
	"math"
	"testing"
)

func TestKnifeAllModes218(t *testing.T) {
	defer configureMap("coast")
	for _, mode := range []string{"bomb", "elimination", "tdm", "ffa", "gungame", "instagib", "chamber"} {
		g, a, _ := arcadeTestGame(mode)
		if !g.respawns() {
			spawn(a, 0)
		}
		prev := a.weapon
		peer := &Peer{p: a}
		g.message(peer, M{"type": "select", "id": "knife"})
		if a.weapon != "knife" {
			t.Fatal(mode, "knife unavailable")
		}
		g.message(peer, M{"type": "select", "id": prev})
		if a.weapon != prev {
			t.Fatal(mode, "cannot switch back")
		}
	}
}
func TestKnifeSpeed218(t *testing.T) {
	configureMap("pit")
	defer configureMap("coast")
	for _, air := range []bool{false, true} {
		a := &Player{V: V{3, 3}, Grounded: !air, weapon: "pistol"}
		b := &Player{V: V{3, 3}, Grounded: !air, weapon: "knife"}
		if air {
			a.Y = 2
			b.Y = 2
			a.VZ = 20
			b.VZ = 20
		}
		for i := 0; i < 40; i++ {
			a.V = V{3, 3}
			b.V = V{3, 3}
			if air {
				a.Y = 2
				b.Y = 2
				a.VY = 0
				b.VY = 0
			}
			physics(a, M{"forward": !air}, false)
			physics(b, M{"forward": !air}, false)
		}
		av, bv := math.Hypot(a.VX, a.VZ), math.Hypot(b.VX, b.VZ)
		if math.Abs(bv/av-1.3) > 1e-6 {
			t.Fatal(air, av, bv)
		}
		t.Log(air, av, bv)
	}
}
func TestForcedKnifeKill218(t *testing.T) {
	defer configureMap("coast")
	for _, mode := range []string{"gungame", "instagib", "chamber"} {
		g, a, b := arcadeTestGame(mode)
		prev := a.weapon
		a.guns[prev].ammo = 0
		b.V = V{2, 3}
		b.hp = 1
		g.message(&Peer{p: a}, M{"type": "select", "id": "knife"})
		g.shoot(a, now()+1, false)
		if b.alive || a.kills != 1 {
			t.Fatal(mode, "knife kill")
		}
		if mode == "chamber" && a.guns["deagle"].ammo != 1 {
			t.Fatal("missing bullet")
		}
		if mode == "gungame" && (a.weapon == prev || a.weapon == "knife" || a.guns["knife"] == nil) {
			t.Fatal("bad progression")
		}
	}
}
