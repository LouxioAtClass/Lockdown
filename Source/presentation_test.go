package main

import (
	"bytes"
	"encoding/json"
	"os/exec"
	"testing"
)

// These probes check the display code against the authoritative interaction
// routines. Node is only needed during development.
func TestPromptParity(t *testing.T) {
	if _, err := exec.LookPath("node"); err != nil {
		t.Skip("Node unavailable")
	}
	initRooms("coast")
	defer activate("coast")
	for _, id := range []string{"opera", "relay"} {
		g := &Game{mode: "zombies", remix: true, score: map[string]int{}}
		activateRoom(&Room{mapID: id, game: g})
		p := g.make("Fran", "T", false)
		q := g.make("Sol", "T", false)
		g.start()
		p.z.Build = map[string]int{"vital": 2}
		p.z.perks["health"] = true
		g.z.Queue = 5
		for i := range g.z.Boards {
			g.z.Boards[i].Planks = 1
		}
		var cases []M
		probe := func(x, z, y float64) {
			p.V = V{x, z}
			p.Y = y
			p.Crouch = len(cases)%2 == 1
			gate, cost := g.nearGate(p)
			rev, shop := "", -1
			if p.alive {
				if v := g.rescueTarget(p, 3); v != nil {
					rev = v.name
				} else {
					shop = g.nearOutlet(p)
				}
			}
			expect := M{"revive": rev, "near": shop, "gate": gate, "gateCost": cost, "arc": g.nearArc(p), "board": g.nearBreach(p), "maxHP": p.fullHP(), "left": g.z.Queue + g.alive("CT")}
			actor := func(a *Player) actorState {
				return actorState{Name: a.name, X: a.X, Y: a.Y, Z: a.Z, Crouch: a.Crouch, Alive: a.alive, Team: a.team, Down: a.z.down}
			}
			// Freeze each wave and set of broken walls before the next simulated purchase.
			data, err := json.Marshal(M{"players": []actorState{actor(p), actor(q)}, "time": 3, "broken": g.brokenIDs(), "wave": g.z, "horde": g.hordeState(p), "expected": expect, "shops": g.z.Shops})
			if err != nil {
				t.Fatal(err)
			}
			cases = append(cases, M{"data": json.RawMessage(data)})
		}
		for _, shop := range g.z.Shops {
			for _, h := range []float64{0, 3.6, 7.2} {
				probe(shop.X+shop.NX, shop.Z+shop.NZ, h)
				probe(shop.X-shop.NX, shop.Z-shop.NZ, h)
			}
		}
		for _, v := range g.z.Boards {
			probe(v.X, v.Z, 0)
		}
		p.money = 99999
		for _, i := range currentGrid().gates {
			w := walls[i]
			probe(w.X, w.Z, 0)
			g.openGate(p)
			g.z.Power = true
			probe(w.X, w.Z, 0)
		}
		// Simulate a relocated mystery box and a late join, with no preceding frame.
		g.z.rolls = 7
		g.moveBox()
		if g.z.Moves == 0 {
			t.Fatal("expected a box move", id)
		}
		for _, shop := range g.z.Shops {
			probe(shop.X+shop.NX, shop.Z+shop.NZ, shop.Y)
		}
		q.alive = false
		q.z.down = 8
		q.V = p.V
		q.Y = p.Y
		probe(p.X, p.Z, p.Y)
		p.alive = false
		probe(p.X, p.Z, p.Y)
		payload, err := json.Marshal(M{"map": mapPayload(), "cases": cases})
		if err != nil {
			t.Fatal(err)
		}
		cmd := exec.Command("node", "tests/presentation.js")
		cmd.Stdin = bytes.NewReader(payload)
		out, err := cmd.CombinedOutput()
		if err != nil {
			t.Fatalf("%s %v %s", id, err, out)
		}
		t.Log(string(out))
	}
}
