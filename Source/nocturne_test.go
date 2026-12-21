package main

import (
	"math"
	"testing"
)

func TestResumeUnderLoad(t *testing.T) {
	g, p := theatre(t, false)
	peer := &Peer{p: p}
	g.message(peer, M{"type": "pause", "on": true})
	for i := 0; i < 250; i++ {
		g.message(peer, M{"type": "input"})
	}
	if g.pausedAt == 0 {
		t.Fatal("lost pause")
	}
	g.message(peer, M{"type": "pause", "on": false})
	if g.pausedAt != 0 {
		t.Fatal("resume lost")
	}
}
func TestOperaWindows(t *testing.T) {
	g, p := theatre(t, false)
	p.money = 50000
	for _, v := range []V{{28, 40}, {28, 12}, {12, 23}, {44, 23}} {
		p.V = v
		g.openGate(p)
	}
	if len(g.z.Boards) != 14 {
		t.Fatal("board count")
	}
	for i, b := range g.z.Boards {
		n := inward(b.V)
		d := Vec{-n.X, 0, -n.Z}
		for _, h := range []float64{.3, 1.4, 3.6} {
			l := wallRay(Vec{b.X, h, b.Z}, d, 4)
			if (h == 1.4) != (l >= 3.99) {
				t.Errorf("opening %v at %v ray %v", b, h, l)
			}
		}
		g.z.entrances = []V{b.V}
		g.z.Queue = 1
		g.spawnGhoul(10)
		q := g.players[len(g.players)-1]
		if q.z.breach != i+1 || dist(q.V, b.V) < 5 {
			t.Fatal("not outside")
		}
		high := 0.
		for step := 0; step < 300 && q.z.breach > 0; step++ {
			g.heldBack(q, 10+float64(step)/40)
			high = math.Max(high, q.Y)
		}
		if q.z.breach != 0 || q.V != b.V || q.Y != 0 || high < .75 || blockedAt(q.X, q.Z, 0) {
			t.Error("landing", b)
		}
	}
}
func TestPursuitDeck(t *testing.T) {
	for _, s := range []struct {
		start, end V
		y          float64
	}{
		{V{23, 53}, V{28, 42}, 3.6}, {V{28, 41}, V{16.5, 19.5}, 3.6}, {V{25, 20}, V{28, 35}, 7.2},
		{V{27, 53}, V{4, 46}, 0}, {V{23, 53}, V{52, 46}, 0}, {V{2, 30}, V{28, 16}, 7.2},
		{V{54, 30}, V{13, 29}, 7.2}, {V{20, 2}, V{28, 15}, .9},
	} {
		g, p := theatre(t, false)
		p.money = 50000
		for _, v := range []V{{28, 40}, {28, 12}, {12, 23}, {44, 23}} {
			p.V = v
			g.openGate(p)
		}
		p.V = s.end
		p.Y = s.y
		p.protectedUntil = 0
		q := g.make("Bitten", "CT", true)
		spawn(q, 0)
		q.V = s.start
		q.weapon = "knife" // Same movement loadout as spawnGhoul.
		q.ai.nextPatrol = 6
		q.ai.remembered = q.V
		for k := 0; k < 1800 && q.alive && p.hp == 100; k++ {
			g.ghoul(q, float64(k)/40)
		}
		if p.hp == 100 {
			t.Errorf("missed %v at %v %v, alive %v", s, q.V, q.Y, q.alive)
		}
	}
}
