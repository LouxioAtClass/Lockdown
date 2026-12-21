package main

// Match equipment lives on the server. The two survival slots accept the same
// catalog, regardless of the primary/secondary restrictions of competitive play.
var twins = Weapon{1400, 38, 1.35, 3.5, 4, 40, 2.15, .162, .083, 17, false}

func (p *Player) stats(id string) Weapon {
	w := weapons[id]
	if p.z.perks == nil {
		return w
	}
	switch id {
	case "twins":
		w = twins
	case "pistol":
		w.damage = 38
		w.head = 2.7
	case "smg", "compact":
		w.damage *= 1.28
	case "rifle", "carbine", "heavy":
		w.damage *= 1.48
	case "breach":
		w.damage = 39
		w.head = 1.65
		w.spread = .084
	case "marksman", "sniper":
		w.damage *= 1.96
	case "swift", "legacy", "warden":
		w.damage *= 1.35
	}
	if p.z.dual[id] {
		w.mag *= 2
		w.reserve *= 2
		w.rate *= 1.72
		w.spread += .048
		w.move += .035
		w.reload *= 1.28
		w.auto = true
	}
	return w
}
func (p *Player) refill(id string) {
	w := p.stats(id)
	p.guns[id] = &Gun{w.mag, w.reserve}
}
func (p *Player) selected() string {
	if p.weapon == "knife" {
		if p.primary != "" {
			return p.primary
		}
		return p.sidearm()
	}
	return p.weapon
}
func (p *Player) equipSurvival(id string) {
	if p.guns[id] == nil {
		old := ""
		if p.primary == "" {
			p.primary = id
		} else if p.selected() == p.sidearm() {
			old = p.sidearm()
			p.secondary = id
		} else {
			old = p.primary
			p.primary = id
		}
		if old != "" {
			delete(p.guns, old)
			delete(p.z.dual, old)
			delete(p.z.forged, old)
			delete(p.z.tiers, old)
		}
	}
	p.weapon = id
	p.refill(id)
	p.reload = 0
	p.pendingFire = false
}
func (g *Game) purchase(p *Player, s outlet) {
	id, cost := s.ID, s.Cost

	sel := p.selected()
	if id == "grid" {
		if !g.z.Power {
			g.z.Power = true
			g.emit("notice", M{"text": "Courant rétabli · Atouts et atelier en ligne"})
		}
		return
	}
	if id == "box" {
		g.spin(p, cost, g.clock())
		return
	} else if p.guns[id] != nil {
		cost = 250
	}
	if id == "forge" {
		cost += 1500 * p.z.tiers[sel]
	}
	if p.money < cost {
		return
	}
	if _, gun := weapons[id]; gun || id == "twins" {
		p.equipSurvival(id)
	} else if id == "pair" {
		if !isSidearm(sel) || p.z.dual[sel] {
			return
		}
		p.z.dual[sel] = true
		p.equipSurvival(sel)
	} else if id == "blade" {
		if p.z.blade {
			return
		}
		p.z.blade = true
	} else if id == "forge" {
		if !g.z.Power || p.z.tiers[sel] >= 3 {
			return
		}
		if p.z.tiers == nil {
			p.z.tiers = map[string]int{}
		}
		p.z.tiers[sel]++
		p.z.forged[sel] = true
		p.equipSurvival(sel)
	} else {
		if !g.z.Power || p.z.perks[id] {
			return
		}
		p.z.perks[id] = true
		if id == "health" {
			p.hp = p.fullHP()
		}
	}
	p.money -= cost

	g.emit("receipt", M{"id": p.id, "item": id, "cost": cost})
}
func (p *Player) losePerks() {
	p.z.perks = map[string]bool{}
	p.z.progress = 0
	p.z.revive = ""
}
func (g *Game) downPlayer(p *Player, t float64) {
	rescue := p.z.perks["rescue"]
	p.losePerks()
	if rescue {
		p.stand(t)
		g.emit("notice", M{"text": p.name + " a utilisé sa réanimation."})
	} else {
		p.z.down = t + 24
	}
}
func (g *Game) returnPlayer(p *Player, i int) {
	points := p.money * 3 / 4
	if p.z.waiting {
		points = 750 + min(1800, 100*(g.round-1))
	}
	build := p.z.Talent
	g.newSurvivor(p, i)
	p.z.Talent = build
	p.money = points
}

// The shot carries the side even if several inputs share one snapshot.
func (p *Player) paired() bool { return p.weapon == "twins" || p.z.dual[p.weapon] }
func (p *Player) shotSide() int {
	if !p.paired() {
		return 0
	}
	if a := p.guns[p.weapon]; a != nil && a.ammo%2 == 0 {
		return -1
	}
	return 1
}
