package main

import (
	"math"
	"math/rand"
)

// Arcade equipment: deliberately simple, server-authoritative game effects.
type Utility struct {
	Kind  string  `json:"kind"`
	Owner string  `json:"-"`
	Pos   Vec     `json:"pos"`
	Start Vec     `json:"start"`
	At    float64 `json:"at"`
	Until float64 `json:"until"`
}

func (g *Game) useUtility(p *Player, kind string, t float64) {
	if g.phase != "live" || !p.alive || (g.forcedGun() && !(kind == "melee" && (g.mode == "chamber" || p.weapon == "knife"))) || t-p.lastUtility < .65 || p.kind != "" {
		return
	}
	if kind == "melee" {
		p.lastUtility = t
		p.protectedUntil = 0
		o := Vec{p.X, eye(p), p.Z}
		d := Vec{math.Sin(p.yaw) * math.Cos(p.pitch), math.Sin(p.pitch), math.Cos(p.yaw) * math.Cos(p.pitch)}
		best := wallRay(o, d, weapons["knife"].reach)
		var victim *Player
		for _, q := range g.players {
			if q == p || !q.alive || (g.undead() && p.team == q.team) {
				continue
			}
			h := ray(o, d, Vec{q.X - .38, q.Y, q.Z - .38}, Vec{q.X + .38, q.Y + height(q), q.Z + .38}, best)
			if h < best {
				best = h
				victim = q
			}
		}
		g.emit("utilityUse", M{"id": p.id, "kind": kind})
		if victim != nil {
			damage := weapons["knife"].damage
			if g.undead() {
				damage = 95
				if p.z.blade {
					damage = 410
				}
			}
			g.applyDamage(p, victim, damage, false, t, "melee", Vec{o[0] + d[0]*best, o[1] + d[1]*best, o[2] + d[2]*best}, d)
		}
		return
	}
	if g.rules.KnifeOnly {
		return
	}
	if p.utility[kind] <= 0 || len(g.utility) >= 64 {
		return
	}
	p.utility[kind]--
	p.lastUtility = t
	p.protectedUntil = 0
	o := Vec{p.X, eye(p), p.Z}
	d := Vec{math.Sin(p.yaw) * math.Cos(p.pitch), math.Sin(p.pitch), math.Cos(p.yaw) * math.Cos(p.pitch)}
	reach := math.Max(0, wallRay(o, d, 9)-.25)
	target := Vec{o[0] + d[0]*reach, o[1] + d[1]*reach, o[2] + d[2]*reach}
	target[0] = clamp(target[0], .4, float64(mapW)-.4)
	target[2] = clamp(target[2], .4, float64(mapH)-.4)
	q := &Player{V: V{target[0], target[2]}}
	target[1] = math.Max(groundHeight(q.X, q.Z), floorAt(q, math.Max(.1, target[1]))) + .18
	g.utility = append(g.utility, Utility{Kind: kind, Owner: p.id, Pos: target, Start: o, At: t + .58})
	g.emit("utilityUse", M{"id": p.id, "kind": kind})
}
func clearLine(a, b Vec) bool {
	d := Vec{b[0] - a[0], b[1] - a[1], b[2] - a[2]}
	l := math.Sqrt(d[0]*d[0] + d[1]*d[1] + d[2]*d[2])
	if l < .1 {
		return true
	}
	for i := range d {
		d[i] /= l
	}
	return wallRay(a, d, l) >= l-.08
}
func (g *Game) tickUtility(t float64) {
	kept := g.utility[:0]
	for _, u := range g.utility {
		if u.Until > 0 {
			if t < u.Until {
				kept = append(kept, u)
			}
			continue
		}
		if t < u.At {
			kept = append(kept, u)
			continue
		}
		if u.Kind == "smoke" {
			u.Until = t + 9
			kept = append(kept, u)
			continue
		}
		if u.Kind == "flash" {
			g.emit("utilityBurst", M{"kind": u.Kind, "pos": u.Pos})
			for _, p := range g.players {
				if p.alive {
					d := math.Hypot(p.X-u.Pos[0], p.Z-u.Pos[2])
					if d < 10 && clearLine(u.Pos, Vec{p.X, eye(p), p.Z}) {
						p.flashUntil = math.Max(p.flashUntil, t+1.8*(1-d/12))
					}
				}
			}
			continue
		}
		var owner *Player
		for _, p := range g.players {
			if p.id == u.Owner {
				owner = p
				break
			}
		}
		if u.Kind == "frag" {
			g.pulse(u.Kind, u.Pos, 5.5, 110, owner, t)
		} else if u.Kind == "launcher" {
			g.pulse(u.Kind, u.Pos, 6, weapons["launcher"].damage, owner, t)
		} else {
			continue
		}
		g.blastProps(u.Pos, owner, t)
	}
	g.utility = kept
}
func (g *Game) smokeBlocks(a, b *Player, t float64) bool {
	for _, u := range g.utility {
		if u.Kind != "smoke" || u.Until <= t {
			continue
		}
		dx, dz := b.X-a.X, b.Z-a.Z
		l := dx*dx + dz*dz
		if l < .001 {
			continue
		}
		k := clamp(((u.Pos[0]-a.X)*dx+(u.Pos[2]-a.Z)*dz)/l, 0, 1)
		if math.Hypot(a.X+dx*k-u.Pos[0], a.Z+dz*k-u.Pos[2]) < 2.6 {
			return true
		}
	}
	return false
}

// Fictional arcade energy grenade. Endpoint and effect are game units only.
func (g *Game) launchOrb(p *Player, t float64, w Weapon, spread float64) {
	if len(g.utility) >= 64 {
		return
	}
	o := Vec{p.X, eye(p), p.Z}
	yaw, pitch := p.yaw+(rand.Float64()-.5)*spread, p.pitch+(rand.Float64()-.5)*spread
	d := Vec{math.Sin(yaw) * math.Cos(pitch), math.Sin(pitch), math.Cos(yaw) * math.Cos(pitch)}
	distance, _, _ := g.traceShot(p, o, d, w.reach)
	// Even an empty-sky shot has a finite endpoint inside the arena.
	for _, axis := range []int{0, 2} {
		bound := float64(mapW)
		if axis == 2 {
			bound = float64(mapH)
		}
		if d[axis] > 0 {
			distance = math.Min(distance, (bound-.12-o[axis])/d[axis])
		}
		if d[axis] < 0 {
			distance = math.Min(distance, (.12-o[axis])/d[axis])
		}
	}
	distance = math.Max(0, distance-.10)
	end := Vec{o[0] + d[0]*distance, o[1] + d[1]*distance, o[2] + d[2]*distance}
	end[1] = math.Max(.12, end[1])
	g.utility = append(g.utility, Utility{Kind: "launcher", Owner: p.id, Pos: end, Start: o, At: t + .58})
	g.emit("shot", M{"id": p.id, "weapon": "launcher", "from": o, "yaw": p.yaw, "pitch": p.pitch, "crouch": p.Crouch, "impact": false, "to": end})
}
