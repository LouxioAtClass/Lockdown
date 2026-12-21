package main

import (
	"math"
	"testing"
)

func TestHavocWalkBothWays(t *testing.T) {
	defer configureMap("coast")
	for _, tt := range []struct {
		name         string
		x, z, length float64
		alongZ       bool
	}{
		{"harbor", 16, 32, 22, false}, {"pit", 5, 15, 22, false}, {"garden", 9, 8, 28, false},
		{"garden", 23, 14, 18, true}, {"coast", 12, 20.75, 21, false}, {"desert", 34.7, 6, 25, true}, {"highlands", 21, 34, 44, false},
	} {
		configureMap(tt.name)
		for _, sign := range []float64{-1, 1} {
			start := -.76
			if sign < 0 {
				start = tt.length + .76
			}
			p := &Player{V: V{tt.x, tt.z}, Grounded: true}
			if tt.alongZ {
				p.Z += start
				if sign < 0 {
					p.yaw = math.Pi
				}
			} else {
				p.X += start
				p.yaw = sign * math.Pi / 2
			}
			peak := 0.
			reached := false
			for k := 0; k < 400; k++ {
				physics(p, M{"forward": true}, false)
				peak = math.Max(peak, p.Y)
				progress := p.X - tt.x
				if tt.alongZ {
					progress = p.Z - tt.z
				}
				if (progress > tt.length+.46 && sign > 0) || (progress < -.46 && sign < 0) {
					reached = true
					break
				}
			}
			if !reached || peak != 3.3 || p.Y != 0 {
				t.Errorf("%s %g start %g,%g peak %v at %+v height %v", tt.name, sign, tt.x, tt.z, peak, p.V, p.Y)
			}
		}
	}
}

func TestHavocDeckAndWater(t *testing.T) {
	configureMap("harbor")
	defer configureMap("coast")
	if blockedAt(17, 18, 0) || blockedAt(17, 18, 4) || floorAt(&Player{V: V{17, 18}}, 0) >= 0 || !clearLine(Vec{17, 1.6, 12}, Vec{17, 1.6, 23.5}) {
		t.Fatal("water boundary must allow sight across the channel")
	}
	if !clearLine(Vec{26, 1.6, 28}, Vec{26, 1.6, 34.5}) || clearLine(Vec{26, 1.6, 32}, Vec{26, 5, 32}) {
		t.Fatal("skywalk underpass")
	}
	p := &Player{V: V{26, 32}, Grounded: true}
	peak := 0.
	for i := 0; i < 60; i++ {
		physics(p, M{"jump": i == 0}, false)
		peak = math.Max(peak, p.Y)
	}
	if math.Abs(peak-1.14) > .001 || p.Y != 0 || !p.Grounded {
		t.Fatal("low ceiling", peak, p.Y)
	}
	for _, dir := range []float64{1, -1} {
		p.Z = 31.5 - dir*2.8
		p.yaw = math.Acos(dir)
		for i := 0; i < 37; i++ {
			physics(p, M{"forward": true}, false)
		}
		if (p.Z-31.5)*dir < 2 || p.Y != 0 {
			t.Fatal("underpass obstructed", p.V, p.Y)
		}
	}
}

func TestHavocRoomAndDoor(t *testing.T) {
	oldMaps, oldRooms, oldMode := maps, rooms, g.mode
	defer func() { maps, rooms, g.mode = oldMaps, oldRooms, oldMode; configureMap("coast") }()
	initRooms("harbor")
	p := &Player{V: V{25, 15}, alive: true}
	q := &Player{V: V{25, 18}, alive: true}
	r := &Room{mapID: "harbor", game: &Game{phase: "live", players: []*Player{p, q}}}
	other := &Room{mapID: "harbor", game: &Game{phase: "live"}}
	activateRoom(r)
	idx := 16*mapW + 25
	if walk[idx] || !blockedAt(25, 16.1, 0) {
		t.Fatal("expected solid door")
	}
	r.game.useDoor(p, 1)
	if !walk[idx] || blockedAt(25, 16.1, 0) {
		t.Fatal("door did not open")
	}
	q.Z = 16.1
	r.game.useDoor(p, 2)
	if !walk[idx] {
		t.Fatal("door crushed an occupant")
	}
	q.Z = 18
	r.game.useDoor(q, 3)
	if walk[idx] {
		t.Fatal("cannot close from opposite side")
	}
	r.game.useDoor(q, 4)
	for i, m := range materials {
		if m == "glass" {
			r.game.damageProp(i, 1, p, 4)
		}
	}
	if blockedAt(22, 16.1, 0) || !walk[idx-3] {
		t.Fatal("glass not cleared")
	}
	activateRoom(other)
	if !blockedAt(22, 16.1, 0) || walk[idx] || walk[idx-3] {
		t.Fatal("shared destruction")
	}
	activateRoom(r)
	if blockedAt(22, 16.1, 0) || !walk[idx] {
		t.Fatal("lost state")
	}
	r.game.resetProps()
	if !blockedAt(22, 16.1, 0) || walk[idx] || len(r.game.brokenIDs()) != 0 {
		t.Fatal("round reset failed")
	}
}

func TestHavocPulse(t *testing.T) {
	configureMap("coast")
	defer configureMap("coast")
	walls = []Wall{{2, 2, .9, .9, 1.3}, {5, 2, .9, .9, 1.3}, {7, 2, 1, .6, 1}, {5, 3.1, 3, .6, 3}, {5, 4.2, 1, .6, 1}}
	materials = []string{"cell", "cell", "board", "stone", "lamp"}
	game := &Game{}
	activeDestruction = game
	game.damageProp(0, 36, nil, 0)
	if !game.broken[0] || !game.broken[1] || !game.broken[2] || game.broken[4] || len(game.events) != 5 {
		t.Fatal("bad chain or occlusion", game.events)
	}
}

func TestHavocRouteLevels(t *testing.T) {
	configureMap("harbor")
	defer configureMap("coast")
	p := V{27, 32}
	if path := routeLevels(p, 0, p, 3.3); len(path) < 15 {
		t.Fatalf("must reach a staircase before changing levels: %v", path)
	}
	if path := route(V{27, 29}, V{27, 34}); len(path) != 5 {
		t.Fatalf("underpass should be direct: %v", path)
	}
	if d := wallRay(Vec{17, 2, 16}, Vec{0, -1, 0}, 12); math.Abs(d-3.24) > .00001 {
		t.Fatal("wrong water level", d)
	}
	if d := wallRay(Vec{17, 2, 11}, Vec{0, -1, 0}, 12); math.Abs(d-2) > .00001 {
		t.Fatal("wrong quay level", d)
	}
	g := &Game{bomb: Bomb{state: "carried", carrier: "A"}}
	g.drop(&Player{V: p, id: "A", Y: 3.3})
	if g.bomb.Y != 3.3 {
		t.Fatal("objective fell through the deck")
	}
}
