package main

import (
	"encoding/json"
	"math"
	"os"
	"os/exec"
	"testing"
)

func TestRoundedArcadeHitVolumes(t *testing.T) {
	p := &Player{V: V{10, 10}}
	for _, tc := range []struct {
		name      string
		o         Vec
		head, hit bool
	}{
		{"center head", Vec{10, 1.66, 5}, true, true},
		{"empty head corner", Vec{10.22, 1.83, 5}, false, false},
		{"body", Vec{10, 1.15, 5}, false, true},
		{"near miss", Vec{10.4, 1.15, 5}, false, false},
		{"leg", Vec{10.13, .32, 5}, false, true}, {"between legs", Vec{10, .32, 5}, false, false},
	} {
		d, h := playerHit(p, tc.o, Vec{0, 0, 1}, 30)
		if (!math.IsInf(d, 1)) != tc.hit || (tc.hit && h != tc.head) {
			t.Fatal(tc.name, d, h)
		}
	}
	p.Crouch = true
	if d, _ := playerHit(p, Vec{10, 1.62, 5}, Vec{0, 0, 1}, 30); !math.IsInf(d, 1) {
		t.Fatal("standing shot hit crouched player")
	}
	p.Y = 2
	if d, h := playerHit(p, Vec{10, 3.05, 5}, Vec{0, 0, 1}, 30); math.IsInf(d, 1) || !h {
		t.Fatal("airborne crouched head missed")
	}
}
func TestHighlandsOpenMap(t *testing.T) {
	defer configureMap("coast")
	configureMap("highlands")
	if mapW != 86 || mapH != 68 {
		t.Fatal("size")
	}
	for _, w := range walls[len(walls)-4:] {
		if w.H > .5 {
			t.Fatal("closed skyline")
		}
	}
	if blockedAt(-1, 10, 4) {
		t.Fatal("invisible wall at cliff edge")
	}
	if wallRay(Vec{8, 1.62, 34}, Vec{0, 0, 1}, 20) < 20 {
		t.Fatal("open flank blocked")
	}
	if dest := os.Getenv("LOCKDOWN_MAP_EXPORT"); dest != "" {
		b, _ := json.Marshal(mapPayload())
		if err := os.WriteFile(dest, b, 0644); err != nil {
			t.Fatal(err)
		}
	}
	if _, e := exec.LookPath("node"); e == nil {
		f, e := os.CreateTemp("", "highlands*.json")
		if e != nil {
			t.Fatal(e)
		}
		defer os.Remove(f.Name())
		b, _ := json.Marshal([]M{mapPayload()})
		f.Write(b)
		f.Close()
		o, e := exec.Command("node", "tests/world_geometry.js", f.Name()).CombinedOutput()
		if e != nil {
			t.Fatal(e, string(o))
		}
		t.Log(string(o))
	}
}
