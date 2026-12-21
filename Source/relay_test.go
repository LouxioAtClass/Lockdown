package main

import "testing"

func TestRelay(t *testing.T) {
	initRooms("coast")
	defer activate("coast")
	g := &Game{mode: "zombies", score: map[string]int{}}
	r := &Room{mapID: "relay", game: g}
	activateRoom(r)
	p := g.make("test", "T", false)
	g.start()
	if len(g.z.entrances) != 4 {
		t.Fatal("entrances", g.z.entrances)
	}
	for i, c := range g.z.Shops {
		p.V = V{c.X + .86*c.NX, c.Z + .86*c.NZ}
		if g.nearOutlet(p) != i || blocked(p.X, p.Z, .35) {
			t.Errorf("panel %v", c)
		}
	}
	p.V = V{13, 7}
	if !g.openGate(p) || p.money != 250 || len(g.z.entrances) != 7 {
		t.Fatal("open", g.z.entrances)
	}
	p.money = 5000
	p.V = V{32, 6}
	g.trade(p)
	if p.z.perks["health"] {
		t.Fatal("no power")
	}
	p.V = V{27, 12}
	g.openGate(p)
	p.V = V{24, 26}
	g.trade(p)
	if !g.z.Power || len(g.z.entrances) != 10 {
		t.Fatal("power", g.z.entrances)
	}
	p.V = V{32, 6}
	g.trade(p)
	if p.hp != 175 {
		t.Fatal("perk")
	}
	p.V = V{16, 20}
	g.openGate(p)
	if len(g.z.entrances) != 13 {
		t.Fatal("final", g.z.entrances)
	}
	g.start()
	if !blocked(14.5, 7, .3) || len(g.z.entrances) != 4 || g.z.Power {
		t.Fatal("reset")
	}
}

func TestRelayRewards(t *testing.T) {
	initRooms("coast")
	defer activate("coast")
	g := &Game{mode: "zombies", score: map[string]int{}}
	activateRoom(&Room{mapID: "relay", game: g})
	p := g.make("test", "T", false)
	g.start()
	p.money = 6000
	p.V = V{2, 6}
	g.trade(p)
	p.V = V{17, 15}
	g.trade(p)
	if p.z.forged[p.weapon] {
		t.Fatal("offline upgrade")
	}
	g.z.Power = true
	g.trade(p)
	if !p.z.forged[p.weapon] || p.money != 2350 {
		t.Fatal("upgrade")
	}
	p.guns[p.primary].reserve = 0
	g.z.Drop = &supplyDrop{V: p.V, Until: 25, Kind: "ammo"}
	g.supplies(5)
	if p.guns[p.primary].reserve == 0 {
		t.Fatal("ammo")
	}
	g.z.Drop = &supplyDrop{V: p.V, Until: 25, Kind: "double"}
	g.supplies(6)
	q := g.make("infected", "CT", true)
	spawn(q, 0)
	g.applyDamage(p, q, 10, false, 7, p.primary, Vec{}, Vec{})
	if p.money != 2360 || q.hp != 77 {
		t.Fatal(p.money, q.hp)
	}
	p.V = V{10, 12}
	g.trade(p)
	if p.z.forged[p.weapon] {
		t.Fatal("transfer")
	}
}
