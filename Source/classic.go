package main

import (
	"math"
	"math/rand"
)

// A boarded breach slows only the horde emerging here. These are not walls
// in the navigation mesh and cannot cut players off from a room.
type Breach struct {
	V
	NX, NZ float64
	Planks int
	next   float64
}

func (g *Game) addBreach(v V) {
	for _, b := range g.z.Boards {
		if b.V == v {
			return
		}
	}
	n := V{}
	if mapName == "opera" {
		n = inward(v)
	}
	g.z.Boards = append(g.z.Boards, Breach{V: v, Planks: 3, NX: n.X, NZ: n.Z})
}
func (g *Game) nearBreach(p *Player) int {
	if !p.alive || p.Y > .9 {
		return -1
	}
	for i, b := range g.z.Boards {
		if b.Planks < 3 && dist(p.V, b.V) < 2.25 && clearLine(Vec{p.X, eye(p), p.Z}, Vec{b.X, 1, b.Z}) {
			return i
		}
	}
	return -1
}
func (g *Game) repair(p *Player, t float64, held bool) {
	if held && g.nearOutlet(p) < 0 {
		if gate, _ := g.nearGate(p); gate < 0 {
			if i := g.nearBreach(p); i >= 0 {
				if p.z.repairAt == 0 {
					p.z.repairAt = t + .65
				}
				if t >= p.z.repairAt {
					p.z.repairAt = t + .65
					g.z.Boards[i].Planks++
					if p.z.repaired < 8 {
						p.z.repaired++
						p.money += 10
					}
					g.emit("plank", M{"pos": Vec{g.z.Boards[i].X, 1, g.z.Boards[i].Z}})
				}
				return
			}
		}
	}
	p.z.repairAt = 0
}
func (g *Game) heldBack(p *Player, t float64) bool {
	if p.z.breach == 0 || g.z == nil {
		return false
	}
	b := &g.z.Boards[p.z.breach-1]
	if mapName == "opera" {
		p.ai.nextPatrol = t + 6
		p.yaw = math.Atan2(b.NX, b.NZ)
		if p.z.outside > 2.13 {
			p.z.outside = math.Max(2.13, p.z.outside-.025*(2.4+math.Min(2, float64(g.round)*.14)))
		} else if b.Planks == 0 || p.z.outside < 2.13 {
			p.z.outside = math.Max(0, p.z.outside-.065)
			p.Y = .83 * math.Min(1, math.Min((2.13-p.z.outside)*4, p.z.outside*1.25))
			if p.z.outside == 0 {
				p.z.breach = 0
				p.safe = b.V
				p.ai.remembered = b.V
				p.nextPath = 0
			}
		} else if t >= b.next {
			b.next = t + .87
			b.Planks--
			g.emit("plank", M{"pos": Vec{b.X, 1, b.Z}})
		}
		p.X = b.X - b.NX*p.z.outside
		p.Z = b.Z - b.NZ*p.z.outside
		return true
	}
	if b.Planks == 0 {
		p.z.breach = 0
		return false
	}
	if t >= b.next {
		b.next = t + 1.05
		b.Planks--
		g.emit("plank", M{"pos": Vec{b.X, 1, b.Z}})
	}
	p.ai.nextPatrol = t + 6
	return true
}

// Swap only display positions. Station numbers, payloads and prices stay stable.
func (g *Game) moveBox() {
	z := g.z
	z.rolls++
	if z.rolls < 4 || z.rolls < 7 && rand.Intn(3) != 0 {
		return
	}
	box := -1
	var pool []int
	for i, s := range z.Shops {
		if s.ID == "box" {
			box = i
		}
		if s.ID == "smg" || s.ID == "rifle" || s.ID == "breach" || s.ID == "twins" {
			v := V{s.X + s.NX, s.Z + s.NZ}
			if len(routeLevels(spawns["T"][0], 0, v, s.Y)) > 0 {
				pool = append(pool, i)
			}
		}
	}
	if box < 0 || len(pool) == 0 {
		return
	}
	other := pool[rand.Intn(len(pool))]
	if z.Layout == nil {
		z.Layout = make([]int, len(z.Shops))
		for i := range z.Layout {
			z.Layout[i] = i
		}
	}
	z.Layout[box], z.Layout[other] = z.Layout[other], z.Layout[box]
	a, b := &z.Shops[box], &z.Shops[other]
	a.Y, b.Y = b.Y, a.Y
	a.X, b.X = b.X, a.X
	a.Z, b.Z = b.Z, a.Z
	a.NX, b.NX = b.NX, a.NX
	a.NZ, b.NZ = b.NZ, a.NZ
	z.rolls = 0
	z.Moves++
	g.emit("notice", M{"text": "La caisse a déménagé · Repère le faisceau doré"})
}
func (g *Game) teamAmmo() {
	for _, q := range g.players {
		if !q.bot {
			for id, a := range q.guns {
				a.reserve = q.stats(id).reserve
			}
		}
	}
}

// A single shared box avoids two simultaneous buyers taking the same roll.
type Reel struct {
	Owner, Item  string
	Ready, Until float64
}

func (g *Game) spin(p *Player, cost int, t float64) {
	if r := g.z.Reel; r != nil {
		if r.Owner == p.id && t >= r.Ready && t < r.Until {
			p.equipSurvival(r.Item)
			g.z.Reel = nil
			g.moveBox()
			g.emit("receipt", M{"id": p.id, "item": r.Item, "cost": 0})
		}
		return
	}
	if p.money < cost {
		return
	}
	var available []string
	for _, v := range []string{"compact", "heavy", "carbine", "rifle", "breach", "sniper", "marksman", "launcher", "swift", "legacy", "warden", "twins"} {
		if p.guns[v] == nil {
			available = append(available, v)
		}
	}
	if len(available) == 0 {
		return
	}
	p.money -= cost
	g.z.Reel = &Reel{p.id, available[rand.Intn(len(available))], t + 1.4, t + 11.4}
	g.emit("receipt", M{"id": p.id, "item": "box", "cost": cost})
}

type ArcGate struct {
	X, Z, W, D, Until, Ready float64
	owner                    *Player
}

func (g *Game) nearArc(p *Player) int {
	if !g.z.Power || !p.alive || p.Y > 1 {
		return -1
	}
	for i, a := range g.z.Arcs {
		if overlaps(p.X, p.Z, 1.5, Wall{a.X, a.Z, a.W, a.D, 2}) {
			return i
		}
	}
	return -1
}
func (g *Game) startArc(p *Player, t float64) {
	i := g.nearArc(p)
	if i < 0 || p.money < 650 || g.z.Break > 0 || t < g.z.Arcs[i].Ready {
		return
	}
	a := &g.z.Arcs[i]
	p.money -= 650
	a.owner = p
	a.Until = t + 12
	a.Ready = t + 55
	g.emit("door", M{"pos": Vec{a.X, .9, a.Z}})
}
func (g *Game) stageFX(t float64) {
	z := g.z
	if z.Reel != nil && t >= z.Reel.Until {
		z.Reel = nil
		g.moveBox()
	}
	for i := range z.Arcs {
		a := &z.Arcs[i]
		if a.owner == nil {
			continue
		}
		if t >= a.Until {
			a.owner = nil
			continue
		}
		for _, v := range g.players {
			if !v.bot || !v.alive || v.Y > 1.2 || v.z.shocked > t || !overlaps(v.X, v.Z, .45, Wall{a.X, a.Z, a.W, a.D, 2}) {
				continue
			}
			v.z.shocked = t + 1
			damage := float64(v.hp) * 2
			if v.name == "Blindé" {
				damage = 75
			}
			g.applyDamage(a.owner, v, damage, false, t, "arc", Vec{v.X, v.Y + 1, v.Z}, Vec{0, 1, 0})
		}
	}
}

// The box-only Warden becomes Fulgure in survival. A discharge jumps to
// nearby targets in sequence, with a fresh line-of-sight check at every hop.
func (g *Game) chain(p, first *Player, t float64) {
	from := first
	path := []Vec{{from.X, from.Y + 1, from.Z}}
	seen := map[*Player]bool{first: true}
	for i := 0; i < 3+p.z.tiers["warden"]; i++ {
		var best *Player
		reach := 4.5
		for _, q := range g.players {
			if !q.bot || !q.alive || seen[q] {
				continue
			}
			d := dist(from.V, q.V)
			if d < reach && visiblePlayers(from, q) {
				best = q
				reach = d
			}
		}
		if best == nil {
			break
		}
		pos := Vec{best.X, best.Y + 1, best.Z}
		path = append(path, pos)
		seen[best] = true
		g.applyDamage(p, best, float64(72+6*g.round), false, t, "warden", pos, Vec{0, 1, 0})
		from = best
	}
	if len(path) > 1 {
		g.emit("chain", M{"path": path})
	}
}
