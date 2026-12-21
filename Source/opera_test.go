package main

import "testing"

func TestOpera(t *testing.T) {
	initRooms("coast")
	defer activate("coast")
	g := &Game{mode: "zombies", score: map[string]int{}}
	activateRoom(&Room{mapID: "opera", game: g})
	p := g.make("test", "T", false)
	g.start()
	if len(g.z.entrances) != 4 {
		t.Fatal("start", g.z.entrances)
	}
	for i, c := range g.z.Shops {
		p.Y = c.Y
		p.V = V{c.X + .86*c.NX, c.Z + .86*c.NZ}
		if g.nearOutlet(p) != i || blocked(p.X, p.Z, .35) {
			t.Errorf("panel %v", c)
		}
	}
	p.Y = 0
	p.money = 20000
	for _, v := range []V{{28, 40}, {28, 12}, {12, 23}, {44, 23}} {
		p.V = v
		if !g.openGate(p) {
			t.Errorf("gate %v", v)
		}
	}
	if len(g.z.entrances) != 14 {
		t.Fatal("full", g.z.entrances)
	}
	for _, c := range g.z.Shops {
		if len(routeLevels(spawns["T"][0], 0, V{c.X + c.NX, c.Z + c.NZ}, c.Y)) == 0 {
			t.Errorf("route %v", c)
		}
	}
	g.purchase(p, outlet{ID: "pair"})
	g.purchase(p, outlet{ID: "twins"})
	if p.stats("pistol").mag != 14 || p.stats("twins").mag != 4 {
		t.Fatal("dual")
	}
	p.weapon = "pistol"
	g.purchase(p, outlet{ID: "rifle"})
	if p.secondary != "rifle" || p.primary != "twins" {
		t.Fatal("swap")
	}
	p.z.perks["health"] = true
	p.hp = 0
	p.alive = false
	g.downPlayer(p, 10)
	p.stand(11)
	if p.hp != 100 || p.primary != "twins" {
		t.Fatal("revive")
	}
	p.money = 1000
	g.returnPlayer(p, 0)
	if p.weapon != "pistol" || p.money != 750 || p.primary != "" || len(p.guns) != 2 {
		t.Fatal("death")
	}
}

func TestEncoreJoinAndReach(t *testing.T) {
	initRooms("coast")
	defer activate("coast")
	g := &Game{mode: "zombies", score: map[string]int{}}
	activateRoom(&Room{mapID: "opera", game: g})
	a := g.make("Test", "T", false)
	g.start()
	g.z.Started = true
	g.z.Queue = 1
	sock := &Peer{out: make(chan []byte, 8)}
	g.message(sock, M{"type": "join", "name": "tEst"})
	if sock.p != nil {
		t.Fatal("duplicate nickname admitted")
	}
	g.message(sock, M{"type": "join", "name": "AnotherSurvivorLongName", "suit": "#993366", "styles": M{"rifle": "#aabbee", "smg": "#bogus!"}})
	b := sock.p
	if b == nil || b.alive || !b.z.waiting || len(b.name) != 16 || b.suit != "#993366" || b.styles["rifle"] != "#aabbee" || b.styles["smg"] != "" {
		t.Fatal("late arrival or dyes", b)
	}
	g.z.Queue = 0
	g.waveTick(1)
	if !b.alive || b.z.waiting || b.weapon != "pistol" {
		t.Fatal("late spectator must enter at break")
	}
	a.protectedUntil = 0
	a.V = V{28, 48}
	a.Y = 1.25
	b.V = V{30, 50}
	q := g.make("Ghoul", "CT", true)
	spawn(q, 0)
	q.V = V{28, 47}
	g.ghoul(q, 3)
	if a.hp >= 100 {
		t.Fatal("reachable raised survivor not hit")
	}
	a.z.perks["regen"] = true
	a.alive = false
	g.downPlayer(a, 5)
	b.V = a.V
	b.Y = a.Y
	for i := 0; i < 119; i++ {
		g.survive(b, M{"use": true}, 5+.025*float64(i))
	}
	if a.alive {
		t.Fatal("early revival")
	}
	g.survive(b, M{"use": true}, 8)
	if !a.alive || len(a.z.perks) != 0 {
		t.Fatal("revival failed")
	}
}

func TestEncoreFall(t *testing.T) {
	initRooms("coast")
	g := &Game{mode: "tdm", score: map[string]int{}}
	a := g.make("a", "T", false)
	b := g.make("b", "T", false)
	v := g.make("v", "CT", false)
	spawn(a, 0)
	spawn(b, 1)
	spawn(v, 0)
	g.applyDamage(a, v, 29, false, 1, "pistol", Vec{}, Vec{})
	g.applyDamage(b, v, 36, false, 2, "pistol", Vec{}, Vec{})
	g.environmentDeath(v, 5, "fall", "")
	if a.assists != 1 || b.kills != 1 || v.deaths != 1 || b.headshotKills != 0 {
		t.Fatal("incorrect attribution", a.assists, b.kills, v.deaths)
	}
	spawn(v, 0)
	g.applyDamage(b, v, 45, false, 8, "pistol", Vec{}, Vec{})
	g.environmentDeath(v, 19, "splash", "")
	if b.kills != 1 {
		t.Fatal("expired credit")
	}
}
