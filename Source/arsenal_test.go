package main

import "testing"

func TestExpandedArsenal(t *testing.T) {
	configureMap("pit")
	for _, id := range []string{"compact", "carbine", "marksman", "heavy"} {
		t.Run(id, func(t *testing.T) {
			g := Game{phase: "buy", mode: "bomb"}
			p := g.make("buyer", "T", false)
			spawn(p, 0)
			p.money = 0
			g.buy(p, id)
			if p.guns[id] != nil {
				t.Fatal("unaffordable purchase")
			}
			w := weapons[id]
			p.money = w.cost + 50
			g.buy(p, id)
			if p.primary != id || p.weapon != id || p.money != 50 || p.guns[id].ammo != w.mag {
				t.Fatal("purchase mismatch")
			}
			if !g.dropPrimary(p) || p.weapon != "pistol" {
				t.Fatal("drop mismatch")
			}
			g.phase = "live"
			if !g.pickup(p) || p.weapon != id {
				t.Fatal("pickup mismatch")
			}
			before := p.guns[id].ammo
			g.shoot(p, now()+1, false)
			if p.guns[id].ammo != before-1 {
				t.Fatal("shot mismatch")
			}
			g.mode = "ffa"
			g.arcadeEquip(p)
			if p.guns[id].ammo != w.mag {
				t.Fatal("respawn ammo mismatch")
			}
		})
	}
}
