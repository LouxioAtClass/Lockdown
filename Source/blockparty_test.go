package main

import "testing"

func TestBlockParty(t *testing.T) {
	configureMap("harbor")
	defer configureMap("coast")
	p := &Player{V: V{17, 12}, Grounded: true, alive: true, id: "a", weapon: "breach", guns: map[string]*Gun{"breach": {3, 9}}}
	g := &Game{mode: "bomb", phase: "live", bomb: Bomb{state: "carried", carrier: "a"}}
	for i := 0; i < 60 && p.alive; i++ {
		physics(p, M{"forward": true}, false)
		g.checkEdge(p, 12)
	}
	if p.alive || p.deaths != 1 || g.bomb.state != "dropped" || groundHeight(g.bomb.X, g.bomb.Z) < 0 {
		t.Fatal("edge", p.Y, g.bomb)
	}
	p.alive = true
	p.Grounded = true
	p.VX = 0
	p.VZ = 0
	w := weapons["rifle"]
	still := shotSpread(p, w, false)
	p.Crouch = true
	if shotSpread(p, w, false) >= still {
		t.Fatal("crouch")
	}
	p.Crouch = false
	p.VX = 5
	if shotSpread(p, w, false) <= still {
		t.Fatal("moving")
	}
	p.reload = 10
	g.advanceReload(p, 10)
	if p.guns["breach"].ammo != 4 || p.reload == 0 {
		t.Fatal("first shell")
	}
	g.advanceReload(p, 11)
	g.advanceReload(p, 12)
	if *p.guns["breach"] != (Gun{6, 6}) || p.reload != 0 {
		t.Fatal("shell count")
	}
}
func TestPartyRadius(t *testing.T) {
	configureMap("harbor")
	defer configureMap("coast")
	a := &Player{team: "T", id: "a", alive: true}
	g := &Game{phase: "live", players: []*Player{a}}
	for _, x := range []float64{11, 14, 17} {
		g.players = append(g.players, &Player{V: V{x, 3}, id: "b", team: "CT", alive: true, hp: 100, damage: map[string]int{}})
	}
	g.pulse("frag", Vec{10, .3, 3}, 6, 80, a, 5)
	if !(g.players[1].hp < g.players[2].hp && g.players[2].hp < 100 && g.players[3].hp == 100) {
		t.Fatal("falloff")
	}
}
