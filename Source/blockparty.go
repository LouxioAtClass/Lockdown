package main

import "math"

// A shared radial pulse for the arcade world. Sample the closest height on
// the avatar's centre line, then check actual cover at three heights.
func (g *Game) pulse(kind string, origin Vec, radius, power float64, owner *Player, t float64) {
	g.emit("utilityBurst", M{"kind": kind, "pos": origin, "radius": radius})
	if g.phase != "live" || (owner == nil && kind != "charge") {
		return
	}
	for _, v := range g.players {
		if !v.alive || v == owner || g.phase != "live" {
			continue
		}
		y := clamp(origin[1], v.Y+.16, eye(v))
		dest := Vec{v.X, y, v.Z}
		dx, dy, dz := v.X-origin[0], y-origin[1], v.Z-origin[2]
		d2 := dx*dx + dy*dy + dz*dz
		if d2 >= radius*radius {
			continue
		}
		exposed := 0.
		for _, sample := range [3]float64{y, v.Y + height(v)*.52, eye(v)} {
			if clearLine(origin, Vec{v.X, sample, v.Z}) {
				exposed++
			}
		}
		if exposed == 0 {
			continue
		}
		d := math.Sqrt(d2)
		dmg := power * math.Min(1, (1-d/radius)*1.28) * exposed / 3
		dir := Vec{dx / math.Max(d, .1), .8, dz / math.Max(d, .1)}
		if owner != nil {
			g.applyDamage(owner, v, dmg, false, t, kind, dest, dir)
		} else if v.protectedUntil <= t {
			v.hp = max(0, v.hp-int(math.Round(dmg)))
			g.emit("hit", M{"victim": v.id, "id": "", "weapon": kind, "pos": dest, "dir": dir, "fatal": v.hp == 0, "head": false})
			if v.hp == 0 {
				g.environmentDeath(v, t, kind, "La charge")
			}
		}
	}
}

func (g *Game) environmentDeath(p *Player, t float64, kind, label string) {
	if !p.alive {
		return
	}
	if !g.undead() && (kind == "fall" || kind == "splash") {
		var credit *Player
		for _, q := range g.players {
			if g.opponents(q, p) && p.damage[q.id] >= 25 && t-p.hurtAt[q.id] <= 10 && (credit == nil || p.damage[q.id] > p.damage[credit.id]) {
				credit = q
			}
		}
		if credit != nil {
			p.protectedUntil = 0
			g.applyDamage(credit, p, 10000, false, t, kind, Vec{p.X, p.Y, p.Z}, Vec{0, -1, 0})
			if !p.alive {
				return
			}
		}
	}
	if g.undead() {
		p.losePerks()
	}
	p.alive = false
	p.hp = 0
	p.deaths++
	p.streak = 0
	p.action = 0
	p.reload = 0
	p.pendingFire = false
	p.kind = ""
	g.drop(p)
	if g.respawns() {
		p.respawnAt = t + 2
		if g.solo() || g.arcade {
			p.respawnAt = t + 1.1
		}
	}
	g.emit("kill", M{"killer": label, "killerId": "", "team": "", "weapon": kind, "victim": p.name, "victimId": p.id, "head": false})
}

func (g *Game) checkEdge(p *Player, t float64) bool {
	if p.Grounded && p.Y >= 0 && groundHeight(p.X, p.Z) == 0 {
		p.safe = p.V
	}
	if p.Y >= -.04 {
		return false
	}
	floor := groundHeight(p.X, p.Z)
	if p.Y > math.Min(-.32, math.Max(floor, -5.5)) {
		return false
	}
	kind, label := "fall", "La gravité"
	if mapName == "garden" || mapName == "harbor" || mapName == "coast" || mapName == "suburb" {
		kind, label = "splash", "Le grand bain"
	}
	g.emit("plunge", M{"pos": Vec{p.X, math.Max(floor, p.Y), p.Z}, "kind": kind, "victim": p.id})
	g.environmentDeath(p, t, kind, label)
	return true
}

func (g *Game) advanceReload(p *Player, t float64) {
	if p.reload == 0 || t < p.reload {
		return
	}
	p.reload = 0
	a := p.guns[p.weapon]
	if a == nil {
		return
	}
	w := p.stats(p.weapon)
	n := min(w.mag-a.ammo, a.reserve)
	if p.weapon == "breach" {
		n = min(n, 1)
	}
	if n <= 0 {
		return
	}
	a.ammo += n
	a.reserve -= n
	if g.rules.InfiniteReserve {
		a.reserve = w.reserve
	}
	if p.weapon == "breach" && a.ammo < w.mag && a.reserve > 0 {
		p.reload = t + w.reload
	}
}

// Continuous velocity response. Match this curve in shared.js for the reticle.
func shotSpread(p *Player, w Weapon, rapid bool) float64 {
	s := clamp((math.Hypot(p.VX, p.VZ)-.25)/5.75, 0, 1)
	spread := w.spread + w.move*s*s
	if rapid && w.auto {
		spread += .011
	}
	if !p.Grounded {
		return spread + .105
	}
	if p.Crouch {
		spread *= .62
	}
	return spread
}

func partyHat(id string) string {
	switch id {
	case "ducky", "sprout", "ears", "crown", "antenna":
		return id
	}
	return "plain"
}
