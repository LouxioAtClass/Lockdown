package main

import (
	"math"
	"math/rand"
)

// Each difficulty changes perception, reaction, tracking and shot dispersion;
// actual weapon damage, cover and hitboxes are identical to human players.
type botProfile struct {
	sight, halfFOV, reaction, reactionJitter, turn, pitchTurn, spread, aimError, shotMin, shotJitter, memory float64
}

func (g *Game) botSkill() botProfile {
	switch g.difficulty {
	case "easy":
		return botProfile{20, 0.95, .80, .40, 2.0, 1.6, .26, .14, .58, .42, 1.5}
	case "hard":
		return botProfile{28, 1.30, .32, .20, 4.2, 3.3, .085, .045, .25, .25, 3.0}
	default:
		return botProfile{24, 1.12, .52, .30, 3.1, 2.4, .16, .085, .40, .35, 2.2}
	}
}

type botBrain struct {
	routeBuf                      []V
	enemy                         string
	lastSeen, readyAt, nextPatrol float64
	remembered, patrol            V
	aimYaw, aimPitch              float64
	patrolSet                     bool
}

func angleDiff(a, b float64) float64 { return math.Atan2(math.Sin(a-b), math.Cos(a-b)) }
func approachAngle(from, to, step float64) float64 {
	return angleDiff(from+clamp(angleDiff(to, from), -step, step), 0)
}
func botCanSee(p, v *Player, s botProfile) bool {
	d := dist(p.V, v.V)
	if d > s.sight {
		return false
	}
	yaw := math.Atan2(v.X-p.X, v.Z-p.Z)
	if d > 2.0 && math.Abs(angleDiff(yaw, p.yaw)) > s.halfFOV {
		return false
	}
	return visiblePlayers(p, v)
}
func (g *Game) botPatrol(p *Player, t float64) V {
	ai := &p.ai
	if !ai.patrolSet || t >= ai.nextPatrol || dist(p.V, ai.patrol) < .9 {
		// Pick a traversable location, not a hidden opponent's exact position.
		for attempt := 0; attempt < 35; attempt++ {
			i := rand.Intn(len(walk))
			if !walk[i] {
				continue
			}
			v := V{float64(i%mapW) + .5, float64(i/mapW) + .5}
			if dist(p.V, v) < 5 {
				continue
			}
			ai.patrol = v
			ai.patrolSet = true
			break
		}
		if !ai.patrolSet {
			ai.patrol = sites[0]
			ai.patrolSet = true
		}
		ai.nextPatrol = t + 8 + rand.Float64()*5
		p.nextPath = 0
	}
	return ai.patrol
}
func (g *Game) botInput(p *Player, t float64) M {
	m := M{}
	if g.difficulty == "training" {
		return m
	}
	s := g.botSkill()
	ai := &p.ai
	var enemy *Player
	for _, v := range g.players {
		if !v.alive || !g.opponents(p, v) || !botCanSee(p, v, s) || g.smokeBlocks(p, v, t) || p.flashUntil > t {
			continue
		}
		// Prefer the current visible target instead of snapping between players.
		if v.id == ai.enemy {
			enemy = v
			break
		}
		if enemy == nil || dist(p.V, v.V) < dist(p.V, enemy.V) {
			enemy = v
		}
	}
	if enemy != nil {
		d := dist(p.V, enemy.V)
		if ai.enemy != enemy.id || t-ai.lastSeen > .15 {
			ai.enemy = enemy.id
			ai.readyAt = t + s.reaction + rand.Float64()*s.reactionJitter
			ai.aimYaw = (rand.Float64() - .5) * s.aimError
			ai.aimPitch = (rand.Float64() - .5) * s.aimError * .65
		}
		ai.lastSeen = t
		ai.remembered = enemy.V
		// Track the torso with finite turn speed. No instantaneous 180-degree aim.
		yaw := math.Atan2(enemy.X-p.X, enemy.Z-p.Z)
		pitch := math.Atan2(enemy.Y+height(enemy)*.53-eye(p), math.Max(d, .05))
		p.yaw = approachAngle(p.yaw, yaw+ai.aimYaw, s.turn*.025)
		p.pitch += clamp(pitch+ai.aimPitch-p.pitch, -s.pitchTurn*.025, s.pitchTurn*.025)
		aligned := math.Abs(angleDiff(yaw, p.yaw)) < .24 && math.Abs(pitch-p.pitch) < .22
		if t >= ai.readyAt && t >= p.botFire && aligned && p.reload == 0 {
			m["fire"] = true
			p.botFire = t + s.shotMin + rand.Float64()*s.shotJitter
			ai.aimYaw = (rand.Float64() - .5) * s.aimError
			ai.aimPitch = (rand.Float64() - .5) * s.aimError * .65
		}
		if a := p.guns[p.weapon]; a != nil && a.ammo == 0 {
			m["reload"] = true
		}
		if g.mode == "chamber" && p.guns[p.weapon] != nil && p.guns[p.weapon].ammo == 0 {
			m["fire"] = false
			m["forward"] = d > 1.25
			if d < 1.9 && aligned && t >= ai.readyAt {
				g.useUtility(p, "melee", t)
			}
		} else if p.weapon == "knife" {
			m["forward"] = d > 1.45
			if d > 1.9 {
				m["fire"] = false
			}
		} else if d > 12 {
			m["forward"] = true
		} else if d < 3 {
			m["back"] = true
		} else if g.difficulty != "easy" {
			wave := math.Sin(t*1.6 + float64(len(p.id))*2)
			if wave > .65 {
				m["left"] = true
			}
			if wave < -.65 {
				m["right"] = true
			}
		}
		return m
	}
	objective := (p.team == "T" && g.bomb.state == "carried" && g.bomb.carrier == p.id && site(p.V) != "") || (p.team == "CT" && g.bomb.state == "planted" && math.Abs(p.Y-g.bomb.Y) < 1.1 && dist(p.V, g.bomb.V) < 1.5)
	if objective {
		m["use"] = true
		return m
	}
	var target V
	level := 0.
	if g.bomb.state == "planted" || (g.bomb.state == "dropped" && p.team == "T") {
		target = g.bomb.V
		level = g.bomb.Y
	} else if p.team == "T" && g.bomb.state == "carried" && g.bomb.carrier == p.id {
		target = sites[g.round%len(sites)]
	} else if ai.enemy != "" && t-ai.lastSeen < s.memory {
		target = ai.remembered
	} else {
		ai.enemy = ""
		target = g.botPatrol(p, t)
	}
	if a := p.guns[p.weapon]; a != nil && a.ammo < weapons[p.weapon].mag/2 {
		m["reload"] = true
	}
	if t >= p.nextPath {
		p.path = routeInto(p.V, p.Y, target, level, ai.routeBuf)
		if p.path != nil {
			ai.routeBuf = p.path[:0]
		}
		p.nextPath = t + .65 + rand.Float64()*.4
	}
	for len(p.path) > 0 && dist(p.V, p.path[0]) < .38 {
		p.path = p.path[1:]
	}
	if len(p.path) > 0 {
		target = p.path[0]
	}
	if dist(p.V, target) > .22 {
		yaw := math.Atan2(target.X-p.X, target.Z-p.Z)
		p.yaw = approachAngle(p.yaw, yaw, s.turn*.025)
		p.pitch += clamp(-p.pitch, -.08, .08)
		if math.Abs(angleDiff(yaw, p.yaw)) < .65 {
			m["forward"] = true
		}
	}
	return m
}
