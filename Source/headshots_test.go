package main

import (
	"bytes"
	"testing"
)

func TestHeadshotKillStats(t *testing.T) {
	g, a, b := arcadeTestGame("ffa")
	t0 := now()
	b.protectedUntil = 0
	g.applyDamage(a, b, 1, true, t0, "pistol", Vec{}, Vec{})
	if a.headshotKills != 0 || a.kills != 0 {
		t.Fatal("nonlethal head hit counted")
	}
	g.applyDamage(a, b, 1000, true, t0, "pistol", Vec{}, Vec{})
	if a.headshotKills != 1 || a.kills != 1 {
		t.Fatal("headshot kill missing")
	}
	g.applyDamage(a, b, 1000, true, t0, "pistol", Vec{}, Vec{})
	if a.headshotKills != 1 {
		t.Fatal("duplicate kill")
	}
	g.arcadeSpawn(b)
	b.protectedUntil = 0
	g.applyDamage(a, b, 1000, false, t0, "pistol", Vec{}, Vec{})
	if a.headshotKills != 1 || a.kills != 2 {
		t.Fatal("body kill affected HS")
	}
	peer := &Peer{p: a, out: make(chan []byte, 4)}
	g.peers[peer] = true
	g.broadcast(t0)
	if packet := <-peer.out; !bytes.Contains(packet, []byte(`"headshots":1`)) {
		t.Fatal("missing network statistic")
	}
	g.reset()
	if a.headshotKills != 0 || a.kills != 0 {
		t.Fatal("reset failed")
	}
	a.headshotKills = 2
	a.kills = 3
	g.clearWaiting()
	if a.headshotKills != 0 || a.kills != 0 {
		t.Fatal("waiting reset failed")
	}
}
func TestFriendlyHeadshotExcluded(t *testing.T) {
	g, a, b := arcadeTestGame("tdm")
	g.rules.FriendlyFire = true
	b.protectedUntil = 0
	g.applyDamage(a, b, 1000, true, now(), "pistol", Vec{}, Vec{})
	if b.alive || a.headshotKills != 0 || a.kills != 0 {
		t.Fatal("team kill counted as HS")
	}
}
