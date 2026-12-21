package main

import "testing"

func TestZombies(t *testing.T) {
	defer configureMap("coast")
	for _, name := range []string{"pit", "highlands", "coast", "suburb", "desert", "harbor", "garden"} {
		configureMap(name)
		g := &Game{mode: "zombies", score: map[string]int{}, peers: map[*Peer]bool{}}
		p := g.make("Foo", "T", false)
		g.start()
		if !g.ready() || len(g.z.Shops) != 12 {
			t.Fatalf("%s %d ready=%t", name, len(g.z.Shops), g.ready())
		}
		for i, s := range g.z.Shops {
			p.V = V{s.X + .86*s.NX, s.Z + .86*s.NZ}
			if g.nearOutlet(p) != i {
				t.Errorf("%s inaccessible %v", name, s)
			}
			if i == 0 {
				g.survive(p, M{"active": true, "use": true}, 1)
				if p.primary != "smg" || p.money != 100 {
					t.Fatal(p.primary, p.money)
				}
			}
		}
		g.waveTick(12)
		if g.alive("CT") != 1 || g.z.Queue != 5 {
			t.Fatal("wave")
		}
		q := g.make("Bar", "T", false)
		g.newSurvivor(q, 1)
		q.V = p.V
		q.alive = false
		q.z.down = 30
		for i := 0; i < 120; i++ {
			g.survive(p, M{"use": true}, 12+float64(i)/40)
		}
		if !q.alive {
			t.Fatal("revive")
		}
		g.players = g.survivors()
		g.z.Queue = 0
		g.waveTick(15)
		if g.round != 2 || g.z.Break != 27 {
			t.Fatal("break")
		}
		p.alive = false
		q.alive = false
		g.waveTick(16)
		if g.phase != "match" {
			t.Fatal("wipe")
		}
	}
}

func TestHordeProgression(t *testing.T) {
	configureMap("pit")
	defer configureMap("coast")
	g := &Game{mode: "zombies", score: map[string]int{}, peers: map[*Peer]bool{}}
	p := g.make("A", "T", false)
	g.start()
	p.money = 10000
	for _, i := range []int{0, 0, 1, 1, 3, 5, 7} {
		c := g.z.Shops[i]
		p.V = V{c.X + .86*c.NX, c.Z + .86*c.NZ}
		g.trade(p)
	}
	if p.money != 10000-650-250-1200-1400-2200-1000 || p.hp != 175 {
		t.Fatal("sale or duplicate charge", p.money, p.hp)
	}
	g.round = 5
	g.z.Started = true
	g.z.Queue = 1
	g.spawnGhoul(10)
	q := g.players[1]
	if q.name != "Armored" || q.hp < 500 {
		t.Fatal("boss")
	}
	hp := q.hp
	g.applyDamage(p, q, 20, false, 10, "pistol", Vec{}, Vec{})
	if hp-q.hp != 28 {
		t.Fatal("perk damage")
	}
	p.protectedUntil = 0
	p.hp = 1
	q.V = p.V
	g.ghoul(q, 12)
	if !p.alive || p.hp != 100 || p.z.perks["rescue"] {
		t.Fatal("self revive")
	}
	g.applyDamage(p, q, 1000, true, 14, "pistol", Vec{}, Vec{})
	if q.alive || p.kills != 1 || p.headshotKills != 1 {
		t.Fatal("kill")
	}
	g.waveTick(15)
	if g.round != 6 {
		t.Fatal("next wave")
	}
}

func TestWallInputEdges(t *testing.T) {
	configureMap("pit")
	defer configureMap("coast")
	g := &Game{mode: "zombies", score: map[string]int{}, peers: map[*Peer]bool{}}
	p := g.make("A", "T", false)
	g.start()
	p.money = 2000
	peer := &Peer{p: p}
	c := g.z.Shops[0]
	p.V = V{c.X + .86*c.NX, c.Z + .86*c.NZ}
	press := func(held bool) { g.message(peer, M{"type": "input", "active": true, "use": held}) }
	press(true)
	press(false)
	g.survive(p, p.input, now())
	if p.money != 1350 || p.primary != "smg" {
		t.Fatal("missed brief tap")
	}
	for i := 0; i < 35; i++ {
		press(true)
		g.survive(p, p.input, now())
	}
	if p.money != 1100 {
		t.Fatal("repeat billing", p.money)
	}
}
func TestPartyAppearance(t *testing.T) {
	p := &Player{}
	p.appearance(M{"hat": "ducky", "glove": "gum", "title": "debut", "styles": M{"rifle": "pop", "invalid": "pop", "heavy": "bogus"}})
	if p.hat != "ducky" || p.glove != "gum" || p.title != "debut" || len(p.styles) != 1 || p.styles["rifle"] != "pop" {
		t.Fatal("appearance")
	}
	p.appearance(M{"glove": "bad", "title": "bad"})
	if p.glove != "stock" || p.title != "" || len(p.styles) > 0 {
		t.Fatal("appearance reset")
	}
}
