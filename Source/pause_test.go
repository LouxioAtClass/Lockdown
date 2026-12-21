package main

import "testing"

func TestSoloPauseClock(t *testing.T) {
	initRooms("coast")
	game := &Game{mode: "zombies", score: map[string]int{}, peers: map[*Peer]bool{}}
	activateRoom(&Room{mapID: "opera", game: game})
	defer activate("coast")
	a := game.make("A", "T", false)
	game.start()
	game.z.Started = true
	game.z.Break = game.clock() + 5
	game.make("bot", "CT", true)
	peer := &Peer{p: a, out: make(chan []byte, 16)}
	game.message(peer, M{"type": "pause", "on": true})
	if game.pausedAt == 0 {
		t.Fatal("bots prevented pause")
	}
	game.pausedAt -= 9
	frozen := game.clock()
	game.tick()
	if game.clock() != frozen || game.z.Break == 0 {
		t.Fatal("clock moved")
	}
	game.message(&Peer{out: make(chan []byte, 8)}, M{"type": "join", "name": "B"})
	if game.pausedAt != 0 || game.clock()-frozen > .1 {
		t.Fatal("join failed to resume")
	}
	game.message(peer, M{"type": "pause", "on": true})
	if game.pausedAt != 0 {
		t.Fatal("multiplayer paused")
	}
}
