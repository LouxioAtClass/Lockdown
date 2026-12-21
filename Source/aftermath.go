package main

import (
	"math"
	"sort"
)

// Stable wall indices are never recycled during a round. Navigation changes
// are per room: the catalog's original walk mask stays immutable.
var activeDestruction *Game

func activateRoom(r *Room) {
	activate(r.mapID)
	activeDestruction = r.game
	if r.game.nav != nil {
		walk = r.game.nav
	}
}
func (g *Game) resetProps() {
	if g.z != nil {
		g.z.flow.until = 0
	}
	g.broken = nil
	g.crateDamage = nil
	g.nav = nil
	g.doorReady = 0
	if activeDestruction == g && maps[mapName].walk != nil {
		walk = maps[mapName].walk
	}
}
func wallGone(i int) bool { return activeDestruction != nil && activeDestruction.broken[i] }
func (g *Game) brokenIDs() []int {
	ids := make([]int, 0, len(g.broken))
	for i, gone := range g.broken {
		if gone {
			ids = append(ids, i)
		}
	}
	sort.Ints(ids)
	return ids
}
func (g *Game) refreshNav(w Wall) {
	if g != activeDestruction || len(walk) != mapW*mapH {
		return
	}
	if g.nav == nil {
		g.nav = append([]bool(nil), walk...)
	}
	for z := max(0, int(w.Z-w.D/2)-1); z <= min(mapH-1, int(w.Z+w.D/2)+1); z++ {
		for x := max(0, int(w.X-w.W/2)-1); x <= min(mapW-1, int(w.X+w.W/2)+1); x++ {
			g.nav[z*mapW+x] = !blocked(float64(x)+.5, float64(z)+.5, .45)
		}
	}
	walk = g.nav
	for _, q := range g.players {
		if q.bot {
			q.nextPath = 0
		}
	}
}
func (g *Game) useDoor(p *Player, t float64) {
	if g.phase != "live" || !p.alive || t < g.doorReady || p.Y > 1.9 {
		return
	}
	for i, w := range walls {
		if materials[i] != "door" || !overlaps(p.X, p.Z, 1.9, w) {
			continue
		}
		dx, dz := w.X-p.X, w.Z-p.Z
		nearest := Vec{clamp(p.X, w.X-w.W/2, w.X+w.W/2), 1.2, clamp(p.Z, w.Z-w.D/2, w.Z+w.D/2)}
		if !clearLine(Vec{p.X, eye(p), p.Z}, nearest) {
			continue
		}
		if g.broken == nil {
			g.broken = map[int]bool{}
		}
		if g.broken[i] {
			for _, q := range g.players {
				if q.alive && overlaps(q.X, q.Z, .46, w) {
					return
				}
			}
			if (g.bomb.state == "planted" || g.bomb.state == "dropped") && overlaps(g.bomb.X, g.bomb.Z, .4, w) {
				return
			}
			for _, d := range g.drops {
				if overlaps(d.X, d.Z, .2, w) {
					return
				}
			}
			delete(g.broken, i)
		} else {
			g.broken[i] = true
		}
		g.doorReady = t + .55
		g.refreshNav(w)
		g.emit("door", M{"index": i, "open": g.broken[i], "pos": Vec{p.X + dx, 1.2, p.Z + dz}})
		return
	}
}

var propHP = map[string]float64{"crate": 90, "board": 55, "glass": 1, "cell": 36, "lamp": 1}

func (g *Game) damageCrate(i int, damage float64) { g.damageProp(i, damage, nil, 0) }
func (g *Game) damageProp(i int, damage float64, owner *Player, t float64) {
	if i < 0 || i >= len(walls) || g.broken[i] || damage <= 0 {
		return
	}
	kind := materials[i]
	hp := propHP[kind]
	if hp == 0 {
		return
	}
	if g.crateDamage == nil {
		g.crateDamage = map[int]float64{}
	}
	g.crateDamage[i] += damage
	if g.crateDamage[i] < hp {
		return
	}
	if g.broken == nil {
		g.broken = map[int]bool{}
	}
	g.broken[i] = true
	w := walls[i]
	g.refreshNav(w)
	// Objects left on a broken prop must settle on the next surface.
	if g.bomb.state == "dropped" || g.bomb.state == "planted" {
		g.bomb.Y = floorAt(&Player{V: g.bomb.V}, g.bomb.Y)
	}
	for i := range g.drops {
		d := &g.drops[i]
		d.Y = floorAt(&Player{V: V{d.X, d.Z}}, d.Y)
	}
	pos := Vec{w.X, w.H * .5, w.Z}
	g.emit("propBreak", M{"index": i, "material": kind, "pos": pos, "size": Vec{w.W, w.H, w.D}})
	if kind != "cell" {
		return
	}
	// Arcade power cells pulse once. Marking the cell first bounds chain reactions.
	g.pulse("cell", pos, 4.5, 96, owner, t)
	g.blastProps(pos, owner, t)
}
func (g *Game) hitCrate(o, d Vec, distance, damage float64) {
	g.hitProp(o, d, distance, damage, nil, 0)
}
func (g *Game) hitProp(o, d Vec, distance, damage float64, owner *Player, t float64) {
	for _, i := range nearWalls(o[0]+d[0]*distance, o[2]+d[2]*distance) {
		w := walls[i]
		if g.broken[i] || propHP[materials[i]] == 0 {
			continue
		}
		h := ray(o, d, Vec{w.X - w.W/2, 0, w.Z - w.D/2}, Vec{w.X + w.W/2, w.H, w.Z + w.D/2}, distance+.002)
		if math.Abs(h-distance) < .002 {
			g.damageProp(i, damage, owner, t)
			return
		}
	}
}
func (g *Game) blastCrates(p Vec) { g.blastProps(p, nil, 0) }
func (g *Game) blastProps(p Vec, owner *Player, t float64) {
	targets := []int{}
	for _, i := range currentGrid().props {
		w := walls[i]
		if g.broken[i] || propHP[materials[i]] == 0 {
			continue
		}
		dx := clamp(p[0], w.X-w.W/2, w.X+w.W/2) - p[0]
		dz := clamp(p[2], w.Z-w.D/2, w.Z+w.D/2) - p[2]
		dy := clamp(p[1], 0, w.H) - p[1]
		l := math.Sqrt(dx*dx + dy*dy + dz*dz)
		if l > 3.8 || l > .08 && wallRay(p, Vec{dx / l, dy / l, dz / l}, l) < l-.08 {
			continue
		}
		targets = append(targets, i)
	}
	for _, i := range targets {
		g.damageProp(i, 100, owner, t)
	}
}
