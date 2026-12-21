package main

import (
	"math"
	"math/rand"
	"testing"
)

func TestBurstReloadBurst(t *testing.T) {
	game, p, _ := arcadeTestGame("ffa")
	peer := &Peer{p: p}
	p.weapon = "rifle"
	p.yaw = math.Pi // Keep the FFA kill reward from refilling this test magazine.
	p.guns["rifle"] = newGun("rifle")
	a := p.guns[p.weapon]
	a.ammo = 1
	t0 := now()
	game.shoot(p, t0, false)
	if a.ammo != 0 {
		t.Fatal("last shot missing")
	}
	stale := M{"type": "input", "active": true, "emptyReload": "rifle", "fire": true}
	game.message(peer, stale)
	game.requestReload(p, stale)
	if p.reload == 0 {
		t.Fatal("reload missing")
	}
	t1 := p.reload + .01
	game.advanceReload(p, t1)
	for k := 0; k < 3; k++ {
		game.message(peer, stale)
		game.requestReload(p, stale)
		game.processFire(p, stale, t1+float64(k)*.15, false)
		if p.reload != 0 || a.ammo != weapons["rifle"].mag-k-1 {
			t.Fatalf("stale auto, shot %d, %+v", k, a)
		}
	}
	manual := M{"type": "input", "active": true, "reload": true}
	game.message(peer, manual)
	game.requestReload(p, manual)
	if p.reload == 0 {
		t.Fatal("tactical reload missing")
	}
	t1 = p.reload + 1
	game.advanceReload(p, t1)
	game.shoot(p, t1, false)
	game.message(peer, manual)
	game.requestReload(p, manual)
	if p.reload != 0 {
		t.Fatal("R held down started another reload")
	}
	release := M{"type": "input", "active": true}
	game.message(peer, release)
	game.message(peer, manual)
	game.message(peer, release)
	game.requestReload(p, release)
	if p.reload == 0 {
		t.Fatal("short R tap lost")
	}
}
func TestRayIndex40(t *testing.T) {
	initRooms("coast")
	defer activate("coast")
	rng := rand.New(rand.NewSource(400))
	for name := range maps {
		activate(name)
		for i := 0; i < 3500; i++ {
			o := Vec{rng.Float64()*float64(mapW+10) - 5, rng.Float64() * 10, rng.Float64()*float64(mapH+10) - 5}
			d := Vec{rng.Float64()*2 - 1, rng.Float64() - .5, rng.Float64()*2 - 1}
			if i%4 == 0 {
				d[i%3] = 0
			}
			want := 120.
			for _, b := range geometry.bounds {
				want = math.Min(want, ray(o, d, b.lo, b.hi, want))
			}
			if got := geometry.cast(o, d, 120); math.Abs(got-want) > 1e-8 {
				t.Fatalf("%s ray %v %v got %g want %g", name, o, d, got, want)
			}
		}
	}
}

// All 14 windows must have a way to reach every floor once the theatre is open.
func TestAllEntrancesAndStoreys(t *testing.T) {
	g, p := theatre(t, false)
	p.money = 99999
	for _, v := range []V{{28, 40}, {28, 12}, {12, 23}, {44, 23}, {13, 44}, {43, 44}} {
		p.V = v
		if !g.openGate(p) {
			t.Fatalf("gate %v", v)
		}
	}
	n := geometry.theatre
	for _, dest := range []struct {
		v V
		y float64
	}{{V{28, 41}, 3.6}, {V{28, 35}, 7.2}, {V{28, 16}, 7.2}, {V{28, 16}, .9}, {V{28, 35}, 0}} {
		var f pursuit
		f.begin(len(n.nodes))
		f.seed(n.nearest(dest.v, dest.y), p)
		n.flood(&f, -1)
		for _, v := range operaSpawns {
			i := n.nearest(v, 0)
			if i < 0 || f.next[i] == 0 {
				t.Errorf("window %v -> %v", v, dest)
			}
		}
	}
}
func TestWalkAllStairs(t *testing.T) {
	theatre(t, false)
	for _, a := range []struct{ x, z, base, dir float64 }{
		{18, 50.8, 0, -1}, {38, 50.8, 0, -1}, {14, 26.2, 0, 1}, {42, 26.2, 0, 1},
		{12.5, 21.8, 0, -1}, {43.5, 21.8, 0, -1}, {14.5, 20.2, 3.6, 1}, {41.5, 20.2, 3.6, 1},
	} {
		p := &Player{V: V{a.x, a.z}, Grounded: true, weapon: "pistol", Y: a.base}
		if a.dir < 0 {
			p.yaw = math.Pi
		}
		for k := 0; k < 48; k++ {
			physics(p, M{"forward": true}, false)
		}
		if math.Abs(p.Y-a.base-3.6) > .005 || !p.Grounded || (p.Z-a.z)*a.dir < 6.9 {
			t.Errorf("stairs %v ended at %v %g", a, p.V, p.Y)
		}
	}
}

func TestDuckUnderLanding(t *testing.T) {
	theatre(t, false)
	// The fourth half-tread overlaps the edge of the dress circle.
	// Its fifth neighbour is too high. The actor must be able to walk back out.
	p := &Player{V: V{14.05, 19.36}, Grounded: true, weapon: "pistol", Y: 1.2}
	if !moveBlocked(p.X, 19.30, 1.505, true) {
		t.Fatal("climbed into balcony")
	}
	for k := 0; k < 19; k++ {
		physics(p, M{"forward": true}, false)
	}
	if p.Z < 21.5 || p.Y > .01 {
		t.Fatalf("wedged at %v y=%g", p.V, p.Y)
	}
}
