package main

import "testing"

// Compare the small movement index to an exhaustive scan on each floor
// and both sides of wall boundaries on all nine maps.
func TestContactCellsMatchSolids(t *testing.T) {
	initRooms("coast")
	defer activate("coast")
	for name := range maps {
		activate(name)
		for i := 0; i < 2400; i++ {
			x := float64((i*2347)%(100*mapW)) * .01
			z := float64((i*3251)%(100*mapH)) * .01
			y := []float64{0, .305, 1.3, 1.9, 3.6, 3.905, 7.2, 7.505}[i%8]
			floor := 0.
			if groundHeight(x, z) < 0 {
				floor = -100
			}
			blocked := false
			for id, w := range walls {
				kind := materials[id]
				if kind == "rim" || kind == "void" || !overlaps(x, z, .34, w) {
					continue
				}
				if y+1.84 > underside(kind, w.H)+.001 && y < w.H-.001 {
					blocked = true
				}
				if w.H > floor && w.H <= y+.001 {
					floor = w.H
				}
			}
			if blocked != blockedAt(x, z, y) || floor != floorAtPoint(x, z, y) {
				t.Fatalf("%s position %f %f floor %f", name, x, z, y)
			}
		}
	}
}
func TestOperaCachedHunt(t *testing.T) {
	g, p := theatre(t, false)
	q := g.make("Bitten", "CT", true)
	spawn(q, 0)
	q.V = V{28, 35}
	p.V = V{28, 40}
	p.money = 10000
	if target, _ := g.hunt(q, 1); target != nil {
		t.Fatal("closed door")
	}
	if !g.openGate(p) {
		t.Fatal("purchase")
	}
	if target, _ := g.hunt(q, 1.01); target != p {
		t.Fatal("door invalidation")
	}
	p.V = V{28, 35}
	for _, y := range []float64{0, 3.6, 7.2, 3.6, 0} {
		p.Y = y
		g.hunt(q, g.z.flow.until+.1)
		f := &g.z.flow
		n := geometry.theatre.nearest(p.V, y)
		if n < 0 || len(f.goals) != 1 || f.goals[0].node != n || f.next[n] != n+1 {
			t.Fatal("floor invalidation", y)
		}
	}
	p.alive = false
	if target, _ := g.hunt(q, g.z.flow.until+.1); target != nil || len(g.z.flow.queue) != 0 {
		t.Fatal("stale survivor")
	}
}
