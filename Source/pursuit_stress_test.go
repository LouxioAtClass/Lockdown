package main

import "testing"

func TestHighSpeed40(t *testing.T) {
	g, p := theatre(t, false)
	p.money = 99999
	for _, v := range []V{{28, 40}, {28, 12}, {12, 23}, {44, 23}, {13, 44}, {43, 44}} {
		p.V = v
		g.openGate(p)
	}
	p.protectedUntil = 0
	g.round = 24
	for _, dest := range []struct {
		v V
		y float64
	}{{V{28, 41}, 3.6}, {V{28, 35}, 7.2}, {V{28, 16}, 7.2}, {V{28, 16}, .9}, {V{28, 35}, 0}, {V{34, 36.6}, 3.6}} {
		for _, v := range operaSpawns {
			g.players = g.players[:1]
			g.z.flow.until = 0
			p.V = dest.v
			p.Y = dest.y
			p.hp = 100
			// Each independent route restarts its simulation clock at zero.
			p.z.nextZombieHit = 0
			q := g.make("Traqueur", "CT", true)
			spawn(q, 0)
			q.V = v
			q.weapon = "knife"
			q.ai.nextPatrol = 6
			q.ai.remembered = v
			for k := 0; k < 1400 && q.alive && p.hp == 100; k++ {
				g.ghoul(q, float64(k)/40)
			}
			if p.hp == 100 {
				t.Errorf("miss %v -> %v at %.2f %.2f h %.2f alive %v", v, dest, q.X, q.Z, q.Y, q.alive)
			}
		}
	}
}
