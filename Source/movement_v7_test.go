package main

import (
	"encoding/json"
	"math"
	"os"
	"os/exec"
	"strings"
	"testing"
)

func TestBhopChainAndAirControl(t *testing.T) {
	configureMap("garden")
	defer configureMap("coast")
	p := &Player{V: V{3, 3}, Grounded: true, VZ: 6.4}
	hops := 0
	maxv := 0.
	for i := 0; i < 280; i++ {
		// Recenter in free space: isolates acceleration from wall impacts.
		p.X, p.Z = 3, 3
		// Wish direction slightly forward of perpendicular to momentum, classic strafe.
		p.yaw = math.Atan2(p.VX, p.VZ) - math.Acos(math.Min(.95, 1.4/math.Max(1, math.Hypot(p.VX, p.VZ)))) + math.Pi/2
		// right direction = yaw + pi/2. Use left to get chosen angle.
		was := p.Grounded
		physics(p, M{"jump": true, "left": true}, false)
		if was && !p.Grounded {
			hops++
		}
		v := math.Hypot(p.VX, p.VZ)
		maxv = math.Max(maxv, v)
		if v > airMaxSpeed+.0001 {
			t.Fatal("cap", v)
		}
	}
	if hops < 5 || maxv < 11 {
		t.Fatal("bhop chain failed", hops, maxv)
	}
	t.Logf("%d consecutive hops; peak %.2f u/s", hops, maxv)
	p = &Player{V: V{3, 3}, Y: .8, VZ: 8, Grounded: false, yaw: .7}
	for i := 0; i < 8; i++ {
		physics(p, M{"forward": true}, false)
	}
	if p.VX < 1 || math.Abs(math.Hypot(p.VX, p.VZ)-8) > .0001 {
		t.Fatal("forward air control", p.VX, p.VZ)
	}
}
func TestMapSizesAndSpawns(t *testing.T) {
	defer configureMap("coast")
	dims := map[[2]int]bool{}
	for _, id := range []string{"coast", "desert", "harbor", "garden", "pit", "highlands", "suburb"} {
		configureMap(id)
		if dims[[2]int{mapW, mapH}] {
			t.Fatal("duplicate size")
		}
		dims[[2]int{mapW, mapH}] = true
		if len(walk) != mapW*mapH {
			t.Fatal("grid mismatch")
		}
		for _, team := range []string{"T", "CT"} {
			for i := 0; i < 12; i++ {
				p := &Player{team: team}
				spawn(p, i)
				if blocked(p.X, p.Z, .45) {
					t.Fatal("blocked spawn", id, team, i, p.V)
				}
				for _, s := range sites {
					if len(route(p.V, s)) == 0 {
						t.Fatal("site unreachable", id, team, i)
					}
				}
			}
		}
		t.Log(id, mapW, mapH, len(walls), "all 48 spawn-to-site paths")
	}
}
func TestBrowserPhysicsParity(t *testing.T) {
	if _, err := exec.LookPath("node"); err != nil {
		t.Skip("Node only needed for development tests")
	}
	defer configureMap("coast")
	type Sample struct {
		Map      M
		Start    M
		Inputs   []M
		Expected []M
	}
	samples := []Sample{}
	for _, id := range []string{"coast", "desert", "harbor", "garden", "pit", "highlands", "suburb", "relay", "opera"} {
		configureMap(id)
		for _, weapon := range []string{"pistol", "knife"} {
			p := &Player{V: V{3, 3}, Grounded: true, weapon: weapon}
			if id == "opera" {
				p.V = V{18, 51}
			}
			state := func() M {
				return M{"weapon": p.weapon, "x": p.X, "z": p.Z, "y": p.Y, "vx": p.VX, "vz": p.VZ, "vy": p.VY, "yaw": p.yaw, "grounded": p.Grounded, "crouch": p.Crouch}
			}
			sample := Sample{Map: mapPayload(), Start: state()}
			for i := 0; i < 180; i++ {
				m := M{"yaw": float64(i) * .09, "forward": i < 40 || i > 120, "left": i >= 40 && i < 80, "right": i >= 80 && i < 120, "jump": i > 8 && i < 150, "crouch": i >= 150}
				p.yaw = m["yaw"].(float64)
				physics(p, m, false)
				sample.Inputs = append(sample.Inputs, m)
				sample.Expected = append(sample.Expected, state())
			}
			samples = append(samples, sample)
		}
	}
	data, _ := json.Marshal(samples)
	f, err := os.CreateTemp("", "lockdown-parity-*.json")
	if err != nil {
		t.Fatal(err)
	}
	defer os.Remove(f.Name())
	f.Write(data)
	f.Close()
	cmd := exec.Command("node", "tests/movement.js", f.Name())
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatal(err, string(out))
	}
	t.Log(strings.TrimSpace(string(out)))
}

func TestFlexibleAirMovement(t *testing.T) {
	configureMap("garden")
	defer configureMap("coast")
	// Hold forward and turn the camera 70 degrees in mid-air. No artificial speed loss.
	p := &Player{V: V{3, 3}, Y: 2, VZ: 8, yaw: 1.2}
	for i := 0; i < 10; i++ {
		p.X, p.Z = 3, 3
		physics(p, M{"forward": true}, false)
	}
	angle := math.Atan2(p.VX, p.VZ)
	if angle < .65 || math.Hypot(p.VX, p.VZ) < 7.9 {
		t.Fatal("air steering", angle, p.VX, p.VZ)
	}
	// Counter-strafe must brake and reverse before landing.
	p = &Player{V: V{3, 3}, Y: 2, VZ: 8}
	for i := 0; i < 8; i++ {
		p.X, p.Z = 3, 3
		physics(p, M{"back": true}, false)
	}
	if p.VZ > -2 {
		t.Fatal("air reversal failed", p.VZ)
	}
	// Releasing all movement input must not introduce air friction.
	p = &Player{V: V{3, 3}, Y: 2, VX: 3, VZ: 7}
	for i := 0; i < 8; i++ {
		p.X, p.Z = 3, 3
		physics(p, M{}, false)
	}
	if math.Abs(p.VX-3) > 1e-8 || math.Abs(p.VZ-7) > 1e-8 {
		t.Fatal("air momentum lost", p.VX, p.VZ)
	}
	t.Logf("70 degree target: turned %.1f degrees in 250ms; braking and coasting passed", angle*180/math.Pi)
}

func TestVisualGeometry(t *testing.T) {
	if _, err := exec.LookPath("node"); err != nil {
		t.Skip("Node only needed for development tests")
	}
	defer configureMap("coast")
	maps := []M{}
	for _, id := range []string{"coast", "desert", "harbor", "garden", "pit", "highlands", "suburb"} {
		configureMap(id)
		maps = append(maps, mapPayload())
	}
	data, err := json.Marshal(maps)
	if err != nil {
		t.Fatal(err)
	}
	f, err := os.CreateTemp("", "lockdown-visuals-*.json")
	if err != nil {
		t.Fatal(err)
	}
	defer os.Remove(f.Name())
	if _, err = f.Write(data); err != nil {
		t.Fatal(err)
	}
	f.Close()
	out, err := exec.Command("node", "tests/visuals.js", f.Name()).CombinedOutput()
	if err != nil {
		t.Fatal(err, string(out))
	}
	t.Log(string(out))
}
