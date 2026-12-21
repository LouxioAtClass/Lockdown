package main

import "math"

// A single bounded input buffer for semi-auto sidearms. No repeated shots from
// holding a button, no queued shots across a weapon switch or inactive input.
func (g *Game) processFire(p *Player, m M, t float64, blocked bool) {
	fire := flag(m, "fire")
	w := p.stats(p.weapon)
	edge := fire && (w.auto || !p.latch || p.bot)
	queued := p.pendingFire && p.pendingFireWeapon == p.weapon && t <= p.pendingFireUntil && t-p.lastInput < .25
	p.latch = fire
	if blocked || (!edge && !queued) {
		p.pendingFire = false
		return
	}
	a := p.guns[p.weapon]
	// Only retain a real click while a sidearm's short cooldown is ending.
	// Reload, utility lockout, empty magazine and inactive controls never queue shots.
	if queued && !p.bot && (isSidearm(p.weapon) || p.weapon == "deagle") && a != nil && a.ammo > 0 && p.reload == 0 && t-p.lastUtility >= .28 && t-p.lastShot < 1/w.rate && p.lastShot+1/w.rate <= p.pendingFireUntil {
		return
	}
	p.pendingFire = false
	g.shoot(p, t, math.Hypot(p.VX, p.VZ) > 1)
}

// Empty notifications may lag a completed reload by several snapshots. A
// notification can never refill a partially used magazine or a different gun.
func (g *Game) requestReload(p *Player, m M) {
	manual := p.manualReload == p.weapon && p.manualReload != ""
	p.manualReload = ""
	if m == nil || p.reload != 0 {
		return
	}
	if p.bot && flag(m, "reload") || manual {
		g.reload(p)
		return
	}
	if a := p.guns[p.weapon]; a != nil && a.ammo == 0 && str(m, "emptyReload") == p.weapon {
		g.reload(p)
	}
}
