package main

import (
	"math"
	"math/rand"
)

// Arcade weapon balance; all damage is authoritative on the server.
func shotDamage(id string, w Weapon, distance float64) float64 {
	falloff := .23
	if id == "sniper" || id == "marksman" {
		falloff = .10
	}
	return w.damage * math.Max(.72, 1-distance/w.reach*falloff)
}

func isSidearm(id string) bool { return id == "pistol" || id == "legacy" || id == "swift" || id == "warden" }

// Rounded arcade hit volumes follow the standing/crouched character envelope.
// The old square head and full-height body boxes registered empty corner hits.
func ellipsoidRay(o, d, center, radii Vec, limit float64) float64 {
	a, b, c := 0., 0., -1.
	for i := 0; i < 3; i++ {
		x := (o[i] - center[i]) / radii[i]
		v := d[i] / radii[i]
		a += v * v
		b += x * v
		c += x * x
	}
	if c <= 0 {
		return 0
	}
	disc := b*b - a*c
	if a <= 1e-12 || disc < 0 {
		return math.Inf(1)
	}
	t := (-b - math.Sqrt(disc)) / a
	if t < 0 || t >= limit {
		return math.Inf(1)
	}
	return t
}
func playerHit(q *Player, o, d Vec, limit float64) (float64, bool) {
	// Work in the target's facing coordinates so side views are not as wide as front views.
	c, s := math.Cos(q.yaw), math.Sin(q.yaw)
	x, z := o[0]-q.X, o[2]-q.Z
	localO := Vec{x*c - z*s, o[1] - q.Y, x*s + z*c}
	localD := Vec{d[0]*c - d[2]*s, d[1], d[0]*s + d[2]*c}
	headY, headZ, torsoY, torsoH, legY, legH := 1.66, 0., 1.12, .43, .44, .46
	if q.Crouch {
		headY, headZ, torsoY, torsoH, legY, legH = 1.05, .08, .66, .30, .30, .31
	}
	if q.z.infected {
		headY = 1.56
		headZ = .23
	}
	h := ellipsoidRay(localO, localD, Vec{0, headY, headZ}, Vec{.205, .20, .20}, limit)
	b := ellipsoidRay(localO, localD, Vec{0, torsoY, headZ * .55}, Vec{.286, torsoH, .205}, limit)
	for _, side := range []float64{-.13, .13} {
		b = math.Min(b, ellipsoidRay(localO, localD, Vec{side, legY, 0}, Vec{.121, legH, .16}, limit))
	}
	return math.Min(h, b), h <= b
}
func (g *Game) traceShot(p *Player, o, d Vec, reach float64) (float64, *Player, bool) {
	best := wallRay(o, d, reach)
	var v *Player
	head := false
	for _, q := range g.players {
		if q == p || !q.alive || (g.undead() && p.team == q.team) {
			continue
		}
		distance, isHead := playerHit(q, o, d, best)
		if distance < best {
			best = distance
			v = q
			head = isHead
		}
	}
	return best, v, head
}

// Fictional arcade scatter weapon: one ammo consumed, one network shot event,
// aggregate damage per victim to avoid duplicate kill rewards.
func (g *Game) breachShot(p *Player, t, spread float64, w Weapon) {
	type contact struct {
		damage   float64
		head     bool
		pos, dir Vec
	}
	shotWeapon := p.weapon
	hits := map[*Player]contact{}
	o := Vec{p.X, eye(p), p.Z}
	traces := []Vec{}
	impact := false
	for i := 0; i < 6; i++ {
		angle := float64(i)*2.4 + rand.Float64()*.45
		radius := math.Sqrt(float64(i)/6) * spread * .55
		y, b := p.yaw+math.Cos(angle)*radius, p.pitch+math.Sin(angle)*radius
		d := Vec{math.Sin(y) * math.Cos(b), math.Sin(b), math.Cos(y) * math.Cos(b)}
		dist, v, head := g.traceShot(p, o, d, w.reach)
		end := Vec{o[0] + d[0]*dist, o[1] + d[1]*dist, o[2] + d[2]*dist}
		traces = append(traces, end)
		if i == 0 {
			impact = v == nil && dist < w.reach
		}
		if v == nil && dist < w.reach {
			g.hitProp(o, d, dist, w.damage, p, t)
		}
		if v == nil || (!g.opponents(p, v) && !g.rules.FriendlyFire) || v.protectedUntil > t || (g.rules.HeadOnly && !head) {
			continue
		}
		c := hits[v]
		dmg := w.damage * math.Max(.26, 1-dist/w.reach*.88)
		if head {
			dmg *= g.headMultiplier(w)
		}
		c.damage += dmg
		if head || !c.head {
			c.pos = end
			c.dir = d
		}
		c.head = c.head || head
		hits[v] = c
	}
	g.emit("shot", M{"id": p.id, "hand": p.shotSide(), "weapon": p.weapon, "from": o, "yaw": p.yaw, "pitch": p.pitch, "crouch": p.Crouch, "impact": impact, "to": traces[0], "pellets": traces})
	for _, v := range g.players {
		if c, ok := hits[v]; ok {
			g.applyDamage(p, v, c.damage, c.head, t, shotWeapon, c.pos, c.dir)
		}
	}
}
