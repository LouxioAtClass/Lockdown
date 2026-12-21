package main

import "testing"

func TestV214BreachArmoredCloseKill(t *testing.T) {
	g, p, q := arcadeTestGame("ffa")
	p.V = V{3, 3}
	q.V = V{3, 4.5}
	p.yaw = 0
	p.pitch = -.2
	p.weapon = "breach"
	p.guns["breach"] = newGun("breach")
	q.hp = 100
	q.armor = 100
	q.protectedUntil = 0
	g.events = nil
	g.shoot(p, now()+1, false)
	if q.alive || p.kills != 1 || p.guns["breach"].ammo != weapons["breach"].mag {
		t.Fatal("expected close-range armored kill and arcade reward", q.hp, p.kills)
	}
	hits := 0
	for _, e := range g.events {
		if e["type"] == "hit" {
			hits++
			if e["fatal"] != true {
				t.Fatal("missing fatal flag")
			}
		}
	}
	if hits != 1 {
		t.Fatal("scatter damage must aggregate", hits)
	}
}
func TestV214SniperBalance(t *testing.T) {
	for _, id := range []string{"sniper", "marksman"} {
		g, p, q := arcadeTestGame("ffa")
		q.hp = 100
		q.armor = 100
		q.protectedUntil = 0
		w := weapons[id]
		dmg := shotDamage(id, w, w.reach)
		ti := now() + 1
		g.applyDamage(p, q, dmg, false, ti, id, Vec{}, Vec{})
		if id == "sniper" {
			if q.alive {
				t.Fatal("LANCE should kill armored target at max game range", q.hp)
			}
		} else {
			if !q.alive {
				t.Fatal("SABLE must not one-shot body")
			}
			g.applyDamage(p, q, dmg, false, ti, id, Vec{}, Vec{})
			if q.alive {
				t.Fatal("SABLE should kill in two body hits", q.hp)
			}
		}
	}
}
func TestV214FatalHeadEvent(t *testing.T) {
	g, p, q := arcadeTestGame("ffa")
	q.protectedUntil = 0
	g.events = nil
	g.applyDamage(p, q, 1, true, now(), "pistol", Vec{}, Vec{})
	g.applyDamage(p, q, 1000, true, now(), "pistol", Vec{}, Vec{})
	seen := 0
	for _, e := range g.events {
		if e["type"] == "hit" {
			seen++
			if e["head"] != true || e["fatal"] != (seen == 2) {
				t.Fatal("incorrect headshot or fatal metadata", e)
			}
		}
	}
	if seen != 2 || p.headshotKills != 1 {
		t.Fatal("headshot stats regression")
	}
}
