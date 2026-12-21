package main

import (
	"math"
	"testing"
)

func botFixture(difficulty string) (*Game, *Player, *Player) {
	configureMap("pit")
	// Isolate perception and aim tests from actual map cover.
	walls = nil
	g := &Game{difficulty: difficulty, mode: "ffa", phase: "live"}
	p := g.make("bot", "T", true)
	q := g.make("human", "CT", false)
	spawn(p, 0)
	spawn(q, 0)
	p.V = V{5, 5}
	q.V = V{5, 12}
	p.yaw = 0
	return g, p, q
}
func TestBotReactionAndCadence(t *testing.T) {
	for _, d := range []string{"easy", "normal", "hard"} {
		g, p, q := botFixture(d)
		s := g.botSkill()
		_ = q
		start := 100.
		if flag(g.botInput(p, start), "fire") {
			t.Fatal(d, "instant shot")
		}
		if p.ai.readyAt < start+s.reaction || p.ai.readyAt > start+s.reaction+s.reactionJitter {
			t.Fatal(d, "reaction bounds")
		}
		ready := p.ai.readyAt
		first := -1.
		for x := start + .025; x < ready+1; x += .025 {
			if flag(g.botInput(p, x), "fire") {
				first = x
				break
			}
		}
		if first < ready {
			t.Fatal(d, "early shot or never fired", first, ready)
		}
		if p.botFire < first+s.shotMin {
			t.Fatal(d, "shot cadence")
		}
		if flag(g.botInput(p, first+.025), "fire") {
			t.Fatal(d, "immediate followup")
		}
	}
}
func TestBotVisionAndMemory(t *testing.T) {
	g, p, q := botFixture("easy")
	s := g.botSkill()
	q.V = V{5, 1}
	if botCanSee(p, q, s) {
		t.Fatal("sees behind")
	}
	q.V = V{5, 12}
	walls = []Wall{{5, 8, 3, 1, 3}}
	if botCanSee(p, q, s) {
		t.Fatal("sees through wall")
	}
	walls = nil
	g.botInput(p, 100)
	remember := p.ai.remembered
	walls = []Wall{{5, 8, 3, 1, 3}}
	q.V = V{5.4, 14}
	if flag(g.botInput(p, 100.2), "fire") || p.ai.remembered != remember {
		t.Fatal("tracks or shoots unseen player")
	}
	walls = nil
	g.botInput(p, 100.4)
	if p.ai.readyAt < 100.4+s.reaction {
		t.Fatal("missing reacquisition delay")
	}
	spawn(p, 0)
	if p.ai.enemy != "" || p.botFire != 0 {
		t.Fatal("stale bot state")
	}
}
func TestBotTurnLimitAndDifficulty(t *testing.T) {
	g, p, q := botFixture("easy")
	q.V = V{9, 12}
	s := g.botSkill()
	old := p.yaw
	g.botInput(p, 100)
	if math.Abs(angleDiff(p.yaw, old)) > s.turn*.025+1e-9 {
		t.Fatal("instant turn")
	}
	g.difficulty = "normal"
	n := g.botSkill()
	g.difficulty = "hard"
	h := g.botSkill()
	if !(s.reaction > n.reaction && n.reaction > h.reaction && s.spread > n.spread && n.spread > h.spread && s.shotMin > n.shotMin && n.shotMin > h.shotMin) {
		t.Fatal("difficulty progression")
	}
}
