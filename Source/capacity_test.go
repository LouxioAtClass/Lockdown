package main

import "testing"

func TestNocturneCapacities(t *testing.T) {
	g := Game{}
	for id, base := range map[string]int{
		"pistol": 7, "swift": 17, "legacy": 10, "warden": 6,
		"compact": 25, "smg": 30, "carbine": 30, "rifle": 30,
		"marksman": 10, "sniper": 5, "heavy": 100, "breach": 6,
		"launcher": 1, "deagle": 1, "twins": 4,
	} {
		if id != "twins" && newGun(id).ammo != base {
			t.Errorf("%s initial capacity != %d", id, base)
		}
		if id == "deagle" { // Chamber awards its round on elimination.
			continue
		}
		p := &Player{weapon: id, guns: map[string]*Gun{}}
		p.z.perks = map[string]bool{}
		for _, paired := range []bool{false, true} {
			if paired && !isSidearm(id) {
				continue
			}
			want := base
			if paired {
				want *= 2
			}
			p.z.dual = map[string]bool{id: paired}
			p.refill(id)
			a := p.guns[id]
			if a.ammo != want {
				t.Errorf("%s paired=%t refill %d, want %d", id, paired, a.ammo, want)
			}
			reserve := a.reserve
			a.ammo--
			p.reload = 1
			g.advanceReload(p, 2)
			if a.ammo != want || a.reserve != reserve-1 || p.reload != 0 {
				t.Errorf("%s paired=%t partial reload: %+v", id, paired, a)
			}
		}
	}
}
