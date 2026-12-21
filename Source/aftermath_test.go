package main

import "testing"

func TestAftermathCrateIsolation(t *testing.T) {
	configureMap("coast")
	defer configureMap("coast")
	i := -1
	for j, m := range materials {
		if m == "crate" {
			i = j
			break
		}
	}
	if i < 0 {
		t.Fatal("no crate")
	}
	a, b := &Game{}, &Game{}
	w := walls[i]
	activeDestruction = a
	if !blockedAt(w.X, w.Z, 0) {
		t.Fatal("intact crate not solid")
	}
	a.damageCrate(i, 45)
	if a.broken[i] {
		t.Fatal("premature break")
	}
	a.damageCrate(i, 45)
	if !a.broken[i] || blockedAt(w.X, w.Z, 0) {
		t.Fatal("broken crate still solid")
	}
	if len(a.brokenIDs()) != 1 || len(a.events) != 1 {
		t.Fatal("missing synchronization")
	}
	activeDestruction = b
	if !blockedAt(w.X, w.Z, 0) {
		t.Fatal("other lobby affected")
	}
	activeDestruction = a
	a.broken = nil
	if !blockedAt(w.X, w.Z, 0) {
		t.Fatal("reset failed")
	}
}
func TestAftermathRayAndBlast(t *testing.T) {
	configureMap("coast")
	defer configureMap("coast")
	walls = []Wall{{5, 5, 2, 2, 2}, {10, 5, 1, 2, 3}}
	materials = []string{"crate", "stone"}
	a := &Game{}
	activeDestruction = a
	o, d := Vec{1, 1, 5}, Vec{1, 0, 0}
	if wallRay(o, d, 20) != 3 {
		t.Fatal("intact ray")
	}
	a.hitCrate(o, d, 3, 90)
	if wallRay(o, d, 20) != 8.5 {
		t.Fatal("broken ray")
	}
	a.broken = nil
	a.crateDamage = nil
	a.blastCrates(Vec{3, 1, 5})
	if !a.broken[0] || a.broken[1] {
		t.Fatal("blast destruction")
	}
}
