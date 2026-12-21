package main

import "testing"

func TestZombieBiteRecovery(t *testing.T) {
	g, p := theatre(t, false)
	p.protectedUntil = 0
	add := func(dx float64) *Player {
		z := g.make("Bitten", "CT", true)
		spawn(z, 0)
		z.V = p.V
		z.X += dx
		z.weapon = "knife"
		z.ai.nextPatrol = 100
		return z
	}
	a, b := add(1), add(-1)
	g.ghoul(a, 10)
	hp := p.hp
	if hp >= 100 || a.botFire != 11.25 {
		t.Fatal("first bite", hp, a.botFire)
	}
	g.ghoul(b, 10)
	g.ghoul(b, 10.725)
	if p.hp != hp || p.z.regen != 14 {
		t.Fatal("stacked bites")
	}
	g.ghoul(a, 11)
	if p.hp != hp {
		t.Fatal("early repeat")
	}
	g.ghoul(a, 11.25)
	if p.hp >= hp {
		t.Fatal("bite should be ready")
	}
}
func TestHordeRecoveryPerSurvivor(t *testing.T) {
	g, p := theatre(t, true)
	q := g.make("Sol", "T", false)
	g.newSurvivor(q, 1)
	a := g.make("Armored", "CT", true)
	hit := func(v *Player, when float64, weapon string) {
		g.applyDamage(a, v, 20, false, when, weapon, Vec{}, Vec{})
	}
	p.protectedUntil = 10
	q.protectedUntil = 0
	hit(p, 9.9, "bite")
	if p.z.nextZombieHit != 0 {
		t.Fatal("spawn shield consumed cooldown")
	}
	hit(p, 10, "shock")
	hit(q, 10, "bite")
	if p.hp != 80 || q.hp != 80 {
		t.Fatal("shared across players", p.hp, q.hp)
	}
	p.armor = 30
	hit(p, 10.725, "bite")
	if p.hp != 80 || p.armor != 30 || p.z.regen != 14 {
		t.Fatal("blocked hit side effect")
	}
	hit(p, 10.75, "bite")
	hp := p.hp
	hit(p, 10.76, "shock")
	if hp >= 80 || p.hp != hp {
		t.Fatal("shock stacked or recovery extended")
	}
}
