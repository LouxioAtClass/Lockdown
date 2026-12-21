package main

import "testing"

func TestAlternatingView(t *testing.T) {
	for _, id := range []string{"pistol", "swift", "legacy", "warden", "twins"} {
		p := &Player{weapon: id, guns: map[string]*Gun{}}
		p.z.perks = map[string]bool{}
		if id != "twins" && p.shotSide() != 0 {
			t.Fatal("single has second hand")
		}
		p.z.dual = map[string]bool{id: id != "twins"}
		p.refill(id)
		for i := 0; i < 4; i++ {
			p.guns[id].ammo--
			if p.shotSide() != 1-2*(i%2) {
				t.Fatal("wrong side", id, i)
			}
		}
	}
}
