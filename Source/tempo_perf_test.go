package main

import "testing"

// Four survivors enable the full 16-infected limit. Run against the same
// open theatre geometry for both releases, independent of spawn randomness.
func crowdedTheatre(b *testing.B) *Game {
	initRooms("coast")
	b.Cleanup(func() { activate("coast") })
	g := &Game{mode: "zombies", phase: "live", score: map[string]int{}, peers: map[*Peer]bool{}}
	activateRoom(&Room{mapID: "opera", game: g})
	for i := 0; i < 4; i++ {
		p := g.make("Survivor", "T", false)
		g.peers[&Peer{p: p, out: make(chan []byte, 2)}] = true
	}
	g.start()
	p := g.players[0]
	p.money = 99000
	for _, v := range []V{{28, 40}, {28, 12}, {12, 23}, {44, 23}, {13, 44}, {43, 44}} {
		p.V = v
		g.openGate(p)
	}
	for i, q := range g.players {
		q.V = V{26.5 + float64(i), 35}
		q.Y = 7.2
		q.protectedUntil = 1e10
	}
	for i := 0; i < 16; i++ {
		q := g.make("Sprinteur", "CT", true)
		spawn(q, 0)
		q.weapon = "knife"
		q.V = V{26.5 + float64(i%4), 22 + float64(i/4)}
		q.ai.remembered = q.V
		q.ai.nextPatrol = 6
	}
	return g
}
func BenchmarkOperaPursuit(b *testing.B) {
	g := crowdedTheatre(b)
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		for _, q := range g.players[4:] {
			g.hunt(q, float64(i)*.25)
		}
	}
}
func BenchmarkOperaMovement(b *testing.B) {
	g := crowdedTheatre(b)
	positions := make([]Player, 16)
	for i, q := range g.players[4:] {
		positions[i] = *q
	}
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if i%80 == 0 {
			for j, q := range g.players[4:] {
				*q = positions[j]
			}
		}
		for _, q := range g.players[4:] {
			g.ghoul(q, float64(i)/40)
		}
	}
}
func BenchmarkOperaBroadcast(b *testing.B) {
	g := crowdedTheatre(b)
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		g.broadcast(10)
		for c := range g.peers {
			select {
			case data := <-c.out:
				if i == 0 {
					b.ReportMetric(float64(len(data)), "bytes/recipient")
				}
			default:
				b.Fatal("missing frame")
			}
		}
	}
}
