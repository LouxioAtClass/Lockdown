package main

import (
	"math"
	"testing"
)

func TestRound(t *testing.T) {
	configureMap("coast")
	g := Game{score: map[string]int{"T": 0, "CT": 0}, phase: "waiting", peers: map[*Peer]bool{}, target: 0}
	a := g.make("a", "T", false)
	b := g.make("b", "CT", false)
	g.tick()
	if g.phase != "buy" || !a.alive || !b.alive {
		t.Fatal("buy")
	}
	g.buy(a, "armor")
	if a.money != 150 || a.armor != 100 {
		t.Fatal("purchase")
	}
	g.end = now() - 1
	g.tick()
	if g.phase != "live" {
		t.Fatal("live")
	}
	a.V = sites[0]
	a.input = M{"use": true}
	a.lastInput = now()
	for i := 0; i < 121; i++ {
		g.tick()
	}
	if g.bomb.state != "planted" {
		t.Fatal("plant", g.bomb)
	}
	b.V = a.V
	b.input = M{"use": true}
	b.lastInput = now()
	for i := 0; i < 201; i++ {
		g.tick()
	}
	if g.score["CT"] != 1 || g.phase != "post" {
		t.Fatal("defuse")
	}
	g.end = now() - 1
	g.tick()
	if g.round != 2 || g.phase != "buy" {
		t.Fatal("next round")
	}
}

func TestWaitingWithoutBots(t *testing.T) {
	g := Game{score: map[string]int{"T": 0, "CT": 0}, phase: "waiting", peers: map[*Peer]bool{}, target: 0}
	a := g.make("one", "T", false)
	g.tick()
	if g.phase != "waiting" || a.alive || g.score["T"] != 0 {
		t.Fatal("solo lobby should wait")
	}
	b := g.make("two", "CT", false)
	g.tick()
	if g.phase != "buy" || !a.alive || !b.alive {
		t.Fatal("two players should start")
	}
	g.remove(b)
	g.tick()
	if g.phase != "waiting" || a.alive {
		t.Fatal("should return to lobby")
	}
}

func TestHitAndWall(t *testing.T) {
	g := Game{phase: "live"}
	a := g.make("a", "T", false)
	b := g.make("b", "CT", false)
	spawn(a, 0)
	spawn(b, 0)
	a.V = V{2, 2}
	b.V = V{2, 5}
	a.yaw = 0
	a.pitch = 0
	a.guns["rifle"] = newGun("rifle")
	a.weapon = "rifle"
	g.shoot(a, now(), false)
	if b.hp >= 100 || a.guns["rifle"].ammo != 29 {
		t.Fatal("hit failed")
	}
	b.hp = 100
	b.alive = true
	a.V = V{9.5, 4}
	b.V = V{9.5, 10}
	a.lastShot = 0
	g.shoot(a, now(), false)
	if b.hp != 100 {
		t.Fatal("shot passed through wall")
	}
}

func TestQuickClick(t *testing.T) {
	g := Game{score: map[string]int{"T": 0, "CT": 0}, phase: "live", end: now() + 100, peers: map[*Peer]bool{}}
	a := g.make("a", "T", false)
	b := g.make("b", "CT", false)
	spawn(a, 0)
	spawn(b, 0)
	p := &Peer{p: a}
	g.message(p, M{"type": "input", "fire": true})
	g.message(p, M{"type": "input", "fire": false})
	g.tick()
	if a.guns["pistol"].ammo != weapons["pistol"].mag-1 {
		t.Fatal("short click lost")
	}
	g.tick()
	if a.guns["pistol"].ammo != weapons["pistol"].mag-1 {
		t.Fatal("duplicate shot")
	}
}

func TestMovementJumpCrouchAndHop(t *testing.T) {
	p := &Player{V: V{2, 2}, Grounded: true}
	physics(p, M{"jump": true, "forward": true}, false)
	if p.Grounded || p.Y <= 0 || p.VY <= 0 {
		t.Fatal("jump failed")
	}
	apex := 0.
	landed := false
	for i := 0; i < 70; i++ {
		physics(p, M{}, false)
		if p.Y > apex {
			apex = p.Y
		}
		if p.Grounded {
			landed = true
			break
		}
	}
	if !landed || apex < 1.2 || p.Y != 0 {
		t.Fatal("landing", apex, p.Y)
	}
	p.V = V{2, 2}
	p.VX = 0
	p.VZ = 0
	for i := 0; i < 15; i++ {
		physics(p, M{"forward": true, "crouch": true, "jump": true}, false)
	}
	if !p.Crouch || !p.Grounded || eye(p) != 1.04 || p.VZ > 2.50001 {
		t.Fatal("crouch", p)
	}
	p.V = V{2, 2}
	p.VX = 4
	p.VZ = 0
	physics(p, M{"jump": true, "forward": true}, false)
	if math.Hypot(p.VX, p.VZ) < 3.99 {
		t.Fatal("lost jump momentum")
	}
	for i := 0; i < 100; i++ {
		p.V = V{24, 5}
		p.yaw += .1
		physics(p, M{"jump": true, "right": true}, false)
		if p.VX*p.VX+p.VZ*p.VZ > (airMaxSpeed+.01)*(airMaxSpeed+.01) {
			t.Fatal("speed cap")
		}
	}
}
func TestCrouchedAndAirborneHitboxes(t *testing.T) {
	g := Game{phase: "live"}
	a := g.make("a", "T", false)
	b := g.make("b", "CT", false)
	spawn(a, 0)
	spawn(b, 0)
	a.V = V{2, 2}
	b.V = V{2, 5}
	b.Crouch = true
	a.yaw = 0
	a.pitch = 0
	g.shoot(a, now(), false)
	if b.hp != 100 {
		t.Fatal("standing-height shot hit crouched target")
	}
	a.Crouch = true
	a.lastShot = 0
	g.shoot(a, now(), false)
	if b.hp == 100 {
		t.Fatal("crouched shot missed")
	}
	found := false
	for _, e := range g.events {
		if e["type"] == "hit" && e["pos"] != nil && e["dir"] != nil {
			found = true
		}
	}
	if !found {
		t.Fatal("missing blood effect event")
	}
	b.Crouch = false
	b.Y = 1.3
	b.hp = 100
	b.alive = true
	a.Crouch = false
	a.lastShot = 0
	g.shoot(a, now(), false)
	if b.hp == 100 {
		t.Fatal("airborne legs should be hittable")
	}
}

func TestOpenMaps(t *testing.T) {
	defer configureMap("coast")
	for _, name := range []string{"coast", "desert", "harbor", "garden", "pit", "highlands", "suburb"} {
		configureMap(name)
		if len(walls) != len(materials) {
			t.Fatal("material mismatch")
		}
		for _, team := range []string{"T", "CT"} {
			for i := 0; i < 12; i++ {
				p := &Player{team: team}
				spawn(p, i)
				if blocked(p.X, p.Z, .34) {
					t.Fatal(name, team, i, "blocked spawn")
				}
				for _, s := range sites {
					if blocked(s.X, s.Z, .34) || len(route(p.V, s)) == 0 {
						t.Fatal(name, team, "unreachable site", s)
					}
				}
			}
		}
	}
}
func TestDropPickup(t *testing.T) {
	g := Game{phase: "live"}
	a := g.make("a", "T", false)
	b := g.make("b", "CT", false)
	spawn(a, 0)
	spawn(b, 0)
	a.V = V{2, 2}
	a.Y = 1.1
	b.V = V{2.5, 2}
	a.primary = "rifle"
	a.weapon = "rifle"
	a.guns["rifle"] = &Gun{17, 30}
	if !g.dropPrimary(a) || a.weapon != "pistol" || len(g.drops) != 1 || g.drops[0].Y != 0 {
		t.Fatal("drop failed")
	}
	if !g.pickup(b) || b.weapon != "rifle" || b.guns["rifle"].ammo != 17 || len(g.drops) != 0 {
		t.Fatal("pickup failed")
	}
}
func TestRoundHistory(t *testing.T) {
	g := Game{phase: "live", score: map[string]int{"T": 0, "CT": 0}, winTarget: 1}
	p := g.make("MVP", "T", false)
	p.roundKills = 2
	g.finish("T", "test")
	if g.phase != "match" || len(g.history) != 1 || g.history[0]["mvp"] != "MVP" {
		t.Fatal("match history")
	}
}

func TestShotVisualPose(t *testing.T) {
	g := Game{phase: "live"}
	p := g.make("shooter", "T", false)
	spawn(p, 0)
	p.yaw = .45
	p.pitch = .25
	p.Crouch = true
	p.Y = .5
	g.shoot(p, now(), false)
	for _, e := range g.events {
		if e["type"] == "shot" {
			if e["yaw"] != p.yaw || e["pitch"] != p.pitch || e["crouch"] != true {
				t.Fatal("missing visual pose", e)
			}
			if e["from"].(Vec)[1] != eye(p) {
				t.Fatal("authoritative origin changed")
			}
			return
		}
	}
	t.Fatal("missing shot event")
}
