package main

import "testing"

// Fixed workloads, independent of any user's map settings or map vote.
func BenchmarkBroadcast24(b *testing.B) {
	initRooms("coast")
	game := &Game{mode: "zombies", phase: "live", score: map[string]int{}, peers: map[*Peer]bool{}}
	activateRoom(&Room{mapID: "relay", game: game})
	for i := 0; i < 4; i++ {
		p := game.make("Survivor", "T", false)
		game.peers[&Peer{p: p, out: make(chan []byte, 2)}] = true
	}
	game.start()
	for i := 0; i < 20; i++ {
		game.spawnGhoul(4)
	}
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		game.broadcast(10)
		for c := range game.peers {
			select {
			case <-c.out:
			default:
				b.Fatal("missing frame")
			}
		}
	}
}
func BenchmarkCloseSight(b *testing.B) {
	configureMap("relay")
	defer configureMap("coast")
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		visible(V{float64(i%30) + 1, 6}, V{float64(i%30) + 3, 8})
	}
}
