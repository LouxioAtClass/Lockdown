package main

import "testing"

func TestV21Sidearms(t *testing.T) {
	configureMap("pit")
	g := Game{phase: "buy", mode: "bomb"}
	p := g.make("buyer", "T", false)
	spawn(p, 0)
	p.money = 10000
	g.buy(p, "rifle")
	g.buy(p, "swift")
	if p.primary != "rifle" || p.sidearm() != "swift" || p.guns["rifle"] == nil || p.guns["pistol"] != nil {
		t.Fatal("separate slots")
	}
	g.buy(p, "warden")
	if p.guns["swift"] != nil || p.guns["warden"] == nil {
		t.Fatal("secondary replacement")
	}
	spawn(p, 0)
	if p.guns["warden"] == nil || p.guns["rifle"] == nil {
		t.Fatal("round persistence")
	}
	p.weapon = "rifle"
	if !g.dropPrimary(p) || p.weapon != "warden" {
		t.Fatal("drop fallback")
	}
	g.mode = "chamber"
	g.arcadeEquip(p)
	g.buy(p, "swift")
	if p.weapon != "deagle" || len(p.guns) != 2 || p.guns["knife"] == nil {
		t.Fatal("chamber bypass")
	}
}
func TestV21Scatter(t *testing.T) {
	configureMap("pit")
	g := Game{phase: "live", mode: "ffa"}
	p := g.make("shooter", "T", false)
	q := g.make("target", "CT", false)
	spawn(p, 0)
	spawn(q, 0)
	p.V = V{3, 3}
	q.V = V{3, 4.5}
	p.yaw = 0
	p.pitch = -.2
	p.weapon = "breach"
	p.guns["breach"] = newGun("breach")
	q.hp = 1000
	q.protectedUntil = 0
	q.armor = 0
	g.events = nil
	g.shoot(p, now()+1, false)
	if p.guns["breach"].ammo != 5 {
		t.Fatal("ammo")
	}
	shots, hits := 0, 0
	for _, e := range g.events {
		if e["type"] == "shot" {
			shots++
			if len(e["pellets"].([]Vec)) != 6 {
				t.Fatal("pellets")
			}
		}
		if e["type"] == "hit" {
			hits++
		}
	}
	if shots != 1 || hits != 1 || q.hp >= 1000 {
		t.Fatal("aggregation", shots, hits, q.hp)
	}
}

func TestLegacySidearm(t *testing.T) {
	g := Game{mode: "bomb", phase: "buy"}
	p := g.make("buyer", "T", false)
	spawn(p, 0)
	if p.sidearm() != "pistol" {
		t.Fatal("starter changed")
	}
	p.money = 5000
	g.buy(p, "rifle")
	before := p.money
	g.buy(p, "legacy")
	if p.sidearm() != "legacy" || p.primary != "rifle" || p.money != before-600 || p.guns["legacy"].ammo != 10 {
		t.Fatal("legacy purchase")
	}
	g.mode = "zombies"
	g.z = &survival{}
	g.newSurvivor(p, 0)
	p.equipSurvival("legacy")
	g.purchase(p, outlet{ID: "pair", Cost: 650})
	if !p.paired() || p.guns["legacy"].ammo != 20 || p.guns["pistol"] == nil {
		t.Fatal("paired Legacy")
	}
}
