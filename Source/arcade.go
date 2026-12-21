package main

import (
	"math"
	"math/rand"
	"sort"
)

// Normal arsenal only; the special one-bullet Desert Eagle remains chamber-exclusive.

var gunGamePool = []string{"pistol", "swift", "legacy", "warden", "compact", "smg", "carbine", "rifle", "marksman", "heavy", "sniper", "breach", "launcher"}

func (g *Game) solo() bool {
	return g.mode == "ffa" || g.mode == "gungame" || g.mode == "instagib" || g.mode == "chamber"
}
func (g *Game) respawns() bool { return g.mode == "tdm" || g.solo() }
func (g *Game) forcedGun() bool {
	return g.mode == "gungame" || g.mode == "instagib" || g.mode == "chamber"
}
func (g *Game) opponents(a, b *Player) bool { return a != b && (g.solo() || a.team != b.team) }
func (g *Game) arcadeEquip(p *Player) {
	g.dmEquip(p)
	if g.forcedGun() {
		id := "sniper"
		if g.mode == "chamber" {
			id = "deagle"
		}
		if g.mode == "gungame" {
			if p.gunGameWeapon == "" {
				g.advanceGunGame(p)
			}
			id = p.gunGameWeapon
		}
		p.primary = ""
		p.secondary = ""
		if isSidearm(id) {
			p.secondary = id
		} else {
			p.primary = id
		}
		p.guns = map[string]*Gun{id: newGun(id), "knife": newGun("knife")}
		p.weapon = id
		p.reload = 0
		p.pendingFire = false
		p.armor = 0
	} else if p.primary == "" {
		p.primary = "rifle"
		p.weapon = "rifle"
		p.guns["rifle"] = newGun("rifle")
	}
}

// Sample clear ground across the arena, not just the team spawn boxes.
// Prefer out-of-sight points far from opponents, and never overlap a player.
func (g *Game) arcadeSpawn(p *Player) {
	best := spawns[p.team][0]
	score := -1e9
	candidates := append(append([]V{}, spawns["T"]...), spawns["CT"]...)
	for z := 2; z < mapH-1; z += 3 {
		for x := 2; x < mapW-1; x += 3 {
			candidates = append(candidates, V{float64(x) + .5, float64(z) + .5})
		}
	}
	for _, v := range candidates {
		if blocked(v.X, v.Z, .48) {
			continue
		}
		nearest := 25.
		seen := 0
		occupied := false
		for _, q := range g.players {
			if q == p || !q.alive {
				continue
			}
			d := dist(v, q.V)
			if d < 1.4 {
				occupied = true
				break
			}
			nearest = math.Min(nearest, d)
			if d < 26 && visible(v, q.V) {
				seen++
			}
		}
		if occupied {
			continue
		}
		s := nearest - float64(seen)*6 + rand.Float64()*4
		if s > score {
			best = v
			score = s
		}
	}
	spawn(p, 0)
	p.V = best
	p.safe = best
	p.yaw = math.Atan2(float64(mapW)/2-p.X, float64(mapH)/2-p.Z)
	g.arcadeEquip(p)
	g.randomLoadout(p)
	p.protectedUntil = g.clock() + g.spawnProtection()
}
func (g *Game) soloFinish() {
	players := append([]*Player{}, g.players...)
	sort.SliceStable(players, func(i, j int) bool { return players[i].kills > players[j].kills })
	g.roundText = "ÉGALITÉ"
	if len(players) > 0 && (len(players) == 1 || players[0].kills > players[1].kills) {
		g.roundText = players[0].name + " — victoire"
	}
	g.phase = "match"
	g.end = g.clock() + matchVoteSeconds
	g.emit("result", M{"why": g.roundText})
}
func (g *Game) rewardKill(p *Player, t float64) {
	p.streak++
	p.bestStreak = max(p.bestStreak, p.streak)
	if g.solo() || g.arcade {
		p.hp = min(100, p.hp+35)
		if a := p.guns[p.weapon]; a != nil {
			w := weapons[p.weapon]
			a.ammo = w.mag
			a.reserve = w.reserve
			p.reload = 0
		}
	}
	if g.mode == "chamber" {
		if a := p.guns["deagle"]; a != nil {
			a.ammo = 1
			a.reserve = 0
		}
	}
	if g.mode == "gungame" && p.kills < g.goal() {
		g.advanceGunGame(p)
		g.arcadeEquip(p)
		p.lastShot = t
		g.emit("level", M{"id": p.id, "weapon": p.weapon, "level": p.kills + 1})
	}
	if g.respawns() {
		g.emit("streak", M{"id": p.id, "count": p.streak})
	}
}

func (g *Game) advanceGunGame(p *Player) {
	if len(p.gunGameRemaining) == 0 {
		for _, id := range gunGamePool {
			if !g.rules.HeadOnly || id != "launcher" {
				p.gunGameRemaining = append(p.gunGameRemaining, id)
			}
		}
		pool := p.gunGameRemaining
		rand.Shuffle(len(pool), func(i, j int) { pool[i], pool[j] = pool[j], pool[i] })
		// Draw from the end. Avoid the previous cycle's last gun on refill.
		last := len(pool) - 1
		if last > 0 && pool[last] == p.gunGameWeapon {
			i := rand.Intn(last)
			pool[i], pool[last] = pool[last], pool[i]
		}
	}
	last := len(p.gunGameRemaining) - 1
	p.gunGameWeapon = p.gunGameRemaining[last]
	p.gunGameRemaining = p.gunGameRemaining[:last]
}
