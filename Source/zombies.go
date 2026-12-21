package main

import (
	"math"
	"math/rand"
)

// All run state is owned by one lobby. Only the shop geometry and wave
// counters are shared with clients. No price or target is client supplied.
type outlet struct {
	ID              string
	Cost            int
	X, Z, NX, NZ, Y float64
}
type survival struct {
	flow pursuit
	Show
	Drop      *supplyDrop
	Double    float64
	count     int
	Power     bool
	entrances []V
	Shops     []outlet `json:"-"`
	Layout    []int    `json:"Layout,omitempty"`
	Queue     int
	Break     float64
	Started   bool
	next      float64
}

// Seconds on the room clock. Pausing freezes both deadlines.
const (
	zombieBiteCooldown  = 1.25
	survivorHitCooldown = .75
)

type survivor struct {
	nextZombieHit    float64
	pathBuf          [6]V
	prey             *Player
	stalls           int
	outside          float64
	shocked          float64
	repairAt         float64
	repaired, breach int
	Talent
	tiers                       map[string]int
	slam                        float64
	dual, forged                map[string]bool
	blade, waiting, infected    bool
	perks                       map[string]bool
	down, regen, heal, progress float64
	revive                      string
	held, tap                   bool
}

func (g *Game) undead() bool { return g.mode == "zombies" }
func (g *Game) survivors() []*Player {
	all := g.players[:0]
	for _, p := range g.players {
		if !p.bot {
			all = append(all, p)
		}
	}
	return all
}
func outlets() []outlet {
	if mapName == "opera" {
		return operaShops()
	}
	if mapName == "relay" {
		return []outlet{
			{"smg", 650, 1.1, 6, 1, 0, 0}, {"health", 1200, 32.9, 6, -1, 0, 0}, {"rifle", 1450, 21, 1.1, 0, 1, 0}, {"rescue", 1400, 5, 26.9, 0, -1, 0}, {"breach", 950, 10, 12.9, 0, -1, 0}, {"power", 2200, 32.9, 18, -1, 0, 0}, {"box", 800, 1.1, 20, 1, 0, 0}, {"regen", 1000, 13.9, 25, -1, 0, 0}, {"grid", 0, 24, 26.9, 0, -1, 0}, {"forge", 3000, 17, 14.1, 0, 1, 0}, {"pair", 650, 6, 1.1, 0, 1, 0}, {"blade", 1100, 32.9, 10, -1, 0, 0}, {"twins", 1400, 9, 14.1, 0, 1, 0},
		}
	}
	// Choose exposed wall faces beside navigable tiles. The first buy is
	// close to the survivor spawn. Spread the rest across the map.
	var candidates []outlet
	for i, w := range walls {
		if materials[i] == "void" || materials[i] == "bridge" || w.H < 1.85 || propHP[materials[i]] > 0 || materials[i] == "door" {
			continue
		}
		for _, n := range []V{{1, 0}, {-1, 0}, {0, 1}, {0, -1}} {
			length := w.W
			if n.X != 0 {
				length = w.D
			}
			for off := -length/2 + .87; off <= length/2-.83; off += 1.65 {
				x, z := w.X+n.X*(w.W/2+.11)+n.Z*off, w.Z+n.Z*(w.D/2+.11)+n.X*off
				a, b := x+n.X*.86, z+n.Z*.86
				if groundHeight(a, b) < 0 || blocked(a, b, .44) || !clearLine(Vec{a, 1.3, b}, Vec{x, 1.3, z}) {
					continue
				}
				candidates = append(candidates, outlet{"", 0, x, z, n.X, n.Z, 0})
			}
		}
	}
	var chosen []outlet
	for _, def := range []struct {
		id   string
		cost int
	}{{"smg", 650}, {"health", 1200}, {"rifle", 1450}, {"rescue", 1400}, {"breach", 950}, {"power", 2200}, {"box", 800}, {"regen", 1000}, {"forge", 3000}, {"pair", 650}, {"blade", 1100}, {"twins", 1400}} {
		best, score := -1, -1e9
		for i, c := range candidates {
			v := V{c.X, c.Z}
			d := 1e5
			if len(chosen) == 0 {
				d = -dist(v, spawns["T"][0])
			}
			for _, p := range chosen {
				d = math.Min(d, dist(v, V{p.X, p.Z}))
			}
			if d > score {
				best, score = i, d
			}
		}
		if best < 0 {
			break
		}
		shop := candidates[best]
		shop.ID = def.id
		shop.Cost = def.cost
		chosen = append(chosen, shop)
		candidates = append(candidates[:best], candidates[best+1:]...)
	}
	return chosen
}
func (g *Game) startHorde() {
	g.players = g.survivors()
	g.resetProps()
	g.utility = nil
	g.bomb = Bomb{state: "none"}
	g.phase = "live"
	g.round = 1
	g.end = 0
	g.roundText = ""
	g.z = &survival{Show: Show{Remix: g.remix}, Shops: outlets(), Power: mapName != "relay" && mapName != "opera"}
	if mapName == "relay" || mapName == "opera" {
		g.updateEntrances()
	}
	for i, p := range g.players {
		g.newSurvivor(p, i)
	}
}
func (g *Game) newSurvivor(p *Player, i int) {
	p.team = "T"
	p.primary = ""
	p.secondary = ""
	p.armor = 0
	p.money = 750
	p.z = survivor{Talent: Talent{Charge: 35}, tiers: map[string]int{}, perks: map[string]bool{}, dual: map[string]bool{}, forged: map[string]bool{}}
	spawn(p, i)
	p.protectedUntil = g.clock() + 3
}
func (p *Player) fullHP() int {
	if p.z.perks["health"] {
		return 175 + 25*p.z.Build["vital"]
	}
	return 100 + 25*p.z.Build["vital"]
}
func (p *Player) stand(t float64) {
	p.z.down = 0
	p.z.nextZombieHit = 0
	p.z.progress = 0
	p.z.held = false
	p.z.tap = false
	p.z.revive = ""
	p.alive = true
	p.hp = p.fullHP()
	p.protectedUntil = t + 3
	p.damage = map[string]int{}
	p.reload = 0
	p.pendingFire = false
}
func (g *Game) nearOutlet(p *Player) int {
	best, d := -1, 2.45
	for i, c := range g.z.Shops {
		dx, dz := p.X-c.X, p.Z-c.Z
		if dx*c.NX+dz*c.NZ < 0 || math.Abs(p.Y-c.Y) > .9 {
			continue
		}
		if l := math.Hypot(dx, dz); l < d && clearLine(Vec{p.X, eye(p), p.Z}, Vec{c.X, c.Y + 1.3, c.Z}) {
			best, d = i, l
		}
	}
	return best
}
func (g *Game) trade(p *Player) {
	if !p.alive || g.phase != "live" || g.z == nil {
		return
	}
	i := g.nearOutlet(p)
	if i < 0 {
		return
	}
	g.purchase(p, g.z.Shops[i])
}
func (g *Game) rescueTarget(p *Player, t float64) *Player {
	for _, q := range g.players {
		if !q.bot && !q.alive && q.z.down > t && dist(p.V, q.V) < 2.35 && math.Abs(p.Y-q.Y) < 1.2 && clearLine(Vec{p.X, eye(p), p.Z}, Vec{q.X, q.Y + .55, q.Z}) {
			return q
		}
	}
	return nil
}
func (g *Game) survive(p *Player, m M, t float64) {
	held := flag(m, "use")
	tap := p.z.tap
	p.z.tap = false
	var target *Player
	if held || tap {
		target = g.rescueTarget(p, t)
	}
	if held && target != nil {
		if target.id != p.z.revive {
			p.z.revive = target.id
			p.z.progress = 0
		}
		p.z.progress += .025
		if p.z.progress >= 2.99 {
			target.stand(t)
			p.z.progress = 0
			p.assists++
			p.money += 50
			g.emit("notice", M{"text": target.name + " est de retour !"})
		}
	} else {
		p.z.progress = 0
		p.z.revive = ""
		if target == nil && (tap || (held && !p.z.held)) {
			if !g.openGate(p) {
				if i := g.nearOutlet(p); i >= 0 {
					g.purchase(p, g.z.Shops[i])
				} else {
					g.startArc(p, t)
				}
			}
		}
	}
	g.repair(p, t, held && target == nil)
	p.z.held = held
	if flag(m, "active") && !g.z.Started {
		g.z.Started = true
		g.z.Break = t + 10
	}
	if t >= p.z.regen && t >= p.z.heal && p.hp < p.fullHP() {
		rate := 2
		if p.z.perks["regen"] {
			rate = 6
		}
		p.hp = min(p.fullHP(), p.hp+rate)
		p.z.heal = t + .25
	}
}

// Private fields only. broadcast encodes wave once for the entire lobby.
func (g *Game) hordeState(p *Player) *privateWave {
	return &privateWave{Run: p.z.Talent, Tiers: p.z.tiers, Waiting: p.z.waiting, Dual: p.z.dual, Forged: p.z.forged, Blade: p.z.blade, Perks: p.z.perks, Progress: p.z.progress}
}
func (g *Game) spawnGhoul(t float64) {
	spot := spawns["CT"][0]
	best := -1e6
	for i := 0; len(g.z.entrances) == 0 && i < 60; i++ {
		j := rand.Intn(len(walk))
		if !walk[j] {
			continue
		}
		v := V{float64(j%mapW) + .5, float64(j/mapW) + .5}
		d := 1e5
		for _, p := range g.players {
			if p.alive && !p.bot {
				d = math.Min(d, dist(p.V, v))
			}
		}
		score := -math.Abs(d-15) + rand.Float64()*3
		if d < 8 {
			score -= 50
		}
		if score > best {
			best = score
			spot = v
		}
	}
	if len(g.z.entrances) > 0 {
		best = -1
		for _, v := range g.z.entrances {
			d := 16.
			for _, q := range g.players {
				if q.alive && !q.bot {
					d = math.Min(d, dist(q.V, v))
				}
			}
			score := d + rand.Float64()*6
			if mapName == "opera" {
				for _, q := range g.players {
					if q.bot && q.alive && q.z.breach > 0 && g.z.Boards[q.z.breach-1].V == v {
						score -= 6
					}
				}
			}
			if score > best {
				best = score
				spot = v
			}
		}
	}
	p := g.make("Mordu", "CT", true)
	p.z.infected = true
	spawn(p, 0)
	if mapName == "opera" || g.z.Event != "Traqueurs" {
		for i, b := range g.z.Boards {
			if b.V == spot && (mapName == "opera" || b.Planks > 0) {
				if mapName == "opera" {
					p.z.outside = 5.6
					spot.X -= b.NX * 5.6
					spot.Z -= b.NZ * 5.6
					p.yaw = math.Atan2(b.NX, b.NZ)
				}
				p.z.breach = i + 1
				if b.next < t {
					g.z.Boards[i].next = t + .55
				}
			}
		}
	}
	p.V = spot
	p.safe = spot
	p.weapon = "knife"
	p.hp = 65 + g.round*15 + g.round*g.round/3
	p.ai.remembered = spot
	p.ai.nextPatrol = t + 6
	p.botFire = t + .65
	boss := g.round%5 == 0 && g.z.Queue == 1
	if !boss && g.round >= 3 && rand.Intn(5) == 0 {
		p.name = "Sprinteur"
		p.hp = p.hp * 3 / 4
	}
	if boss {
		p.name = "Blindé"
		p.hp *= 4
	}
	if !boss {
		switch g.z.Event {
		case "Ruée":
			p.name = "Sprinteur"
			p.hp = p.hp * 4 / 5
		case "Carapace":
			p.armor = 40 + 8*g.round
		case "Essaim":
			p.hp = p.hp * 2 / 3
		}
		if (g.z.Event == "Contagion" && g.z.Queue%3 == 0) || (g.remix && g.round >= 6 && rand.Intn(9) == 0) {
			p.name = "Instable"
		}
	} else {
		p.z.slam = t + 2
	}
	if g.z.Event == "Traqueurs" {
		p.name = "Traqueur"
		p.hp = p.hp * 2 / 3
	}
	g.z.Queue--
	g.z.next = t + math.Max(.33, 1.18-.055*float64(g.round))
}
func (g *Game) ghoul(p *Player, t float64) {
	if p.flashUntil > t || g.heldBack(p, t) {
		return
	}
	var target *Player
	best := 1e6
	for _, q := range g.players {
		if q.bot || !q.alive {
			continue
		}
		if d := dist(q.V, p.V) + math.Abs(q.Y-p.Y); d < best {
			target = q
			best = d
		}
	}
	if target == nil {
		return
	}
	// Prefer a nearby visible survivor. Otherwise follow the closest reachable route.
	if best > 1.65 || !visiblePlayers(p, target) {
		if t >= p.nextPath || p.z.prey == nil || !p.z.prey.alive {
			p.z.prey, p.path = g.hunt(p, t)
			p.nextPath = t + .24 + rand.Float64()*.12
		}
		if p.z.prey != nil {
			target = p.z.prey
			best = dist(p.V, target.V) + math.Abs(p.Y-target.Y)
		}
	}
	if t >= p.ai.nextPatrol {
		if dist(p.V, p.ai.remembered) < .38 && best > 1.8 {
			p.z.stalls++
			p.nextPath = 0
			p.VX = 0
			p.VZ = 0
			if p.z.stalls >= 3 {
				p.alive = false
				g.z.Queue++
				return
			}
		} else {
			p.z.stalls = 0
		}
		p.ai.remembered = p.V
		p.ai.nextPatrol = t + 2.5
	}
	if p.name == "Blindé" && g.z != nil && t >= p.z.slam && best < 11 && visiblePlayers(p, target) {
		p.z.slam = t + 5
		g.z.Warnings = append(g.z.Warnings, danger{t + 2, Vec{target.X, target.Y + .08, target.Z}, 3.8, p})
	}
	planar := dist(p.V, target.V)
	close := planar < 1.62 && math.Abs(p.Y-target.Y) < 1.85 && visiblePlayers(p, target)
	if close && target.Y-p.Y > .4 {
		p.yaw = math.Atan2(target.X-p.X, target.Z-p.Z)
	}
	if close && t >= p.botFire && target.protectedUntil <= t && t >= target.z.nextZombieHit {
		p.botFire = t + zombieBiteCooldown
		dmg := min(62, 18+2*g.round)
		if p.name == "Blindé" {
			dmg += 18
		}
		old := target.hp
		g.applyDamage(p, target, float64(dmg), false, t, "bite", Vec{target.X, eye(target), target.Z}, Vec{0, 1, 0})
		if old > 0 && !target.alive {
			g.downPlayer(target, t)
		}
	}
	if close {
		p.path = nil
		p.nextPath = 0
	}
	reachPoint := .43
	if mapName == "opera" {
		reachPoint = .19
	}
	for len(p.path) > 0 && dist(p.V, p.path[0]) < reachPoint {
		p.path = p.path[1:]
	}
	dest := target.V
	if len(p.path) > 0 && !close {
		dest = p.path[0]
		// Straight graph runs need no swept shortcut checks. Stop at bends.
		if mapName == "opera" && len(p.path) > 1 {
			dx, dz := p.path[1].X-dest.X, p.path[1].Z-dest.Z
			if math.Abs((p.X-dest.X)*dz-(p.Z-dest.Z)*dx) < .32 {
				for _, v := range p.path[1:] {
					if v.X-dest.X != dx || v.Z-dest.Z != dz {
						break
					}
					dest = v
				}
			}
		}
		// Cut bends only when the actor fits along the entire shortcut.
		if p.Y < .05 && mapName != "opera" {
			for _, v := range p.path[1:] {
				if dist(v, p.V) > 3.2 {
					break
				}
				ok := true
				for i := 1; i <= 10; i++ {
					k := float64(i) / 10
					x, z := p.X+(v.X-p.X)*k, p.Z+(v.Z-p.Z)*k
					if blockedAt(x, z, .01) || groundHeight(x, z) < 0 {
						ok = false
						break
					}
				}
				if !ok {
					break
				}
				dest = v
			}
		}
	}
	if mapName == "opera" && len(p.path) > 0 {
		// Square off a bend if a door jamb blocks the diagonal into it.
		dx, dz := dest.X-p.X, dest.Z-p.Z
		if math.Abs(dx) > .035 && math.Abs(dz) > .035 {
			if math.Abs(dz) < .51 && moveBlocked(p.X+math.Copysign(.15, dx), p.Z, p.Y+.305, true) {
				dest.X = p.X
			}
			if math.Abs(dx) < .51 && moveBlocked(p.X, p.Z+math.Copysign(.15, dz), p.Y+.305, true) {
				dest.Z = p.Z
			}
		}
	}
	p.yaw = math.Atan2(dest.X-p.X, dest.Z-p.Z)
	p.speedScale = math.Min(.78, .31+.025*float64(g.round))
	if p.name == "Traqueur" {
		p.speedScale = 1.02
	}
	if p.name == "Sprinteur" {
		p.speedScale += .21
	}
	if p.name == "Blindé" {
		p.speedScale *= .8
	}
	physicsAxes(p, axis(!close && p.flashUntil < t, false), 0, false, false, !close && (p.z.stalls > 0 || planar < 2.4 && target.Y-p.Y > .3 && target.Y-p.Y < 1.7), false)
	// Separate overlapping neighbors without displacing survivors or crossing walls.
	for _, q := range g.players {
		if q.z.breach > 0 || q == p || !q.bot || !q.alive || math.Abs(q.Y-p.Y) > .7 {
			continue
		}
		dx, dz := p.X-q.X, p.Z-q.Z
		d2 := dx*dx + dz*dz
		if d2 >= .74*.74 {
			continue
		}
		d := math.Sqrt(d2)
		if d < .001 {
			dx = .001
			d = .001
		}
		f := math.Min(.06, (.74-d)*.32) / d
		x, z := p.X+dx*f, p.Z+dz*f
		if !blockedAt(x, z, p.Y) && groundHeight(x, z) >= 0 {
			p.X = x
			p.Z = z
		}
	}
	if p.Y < -.35 {
		p.alive = false
		g.z.Queue++
	}
}
func (g *Game) waveTick(t float64) {
	g.supplies(t)
	if g.alive("T") == 0 {
		g.phase = "match"
		g.end = t + matchVoteSeconds
		g.roundText = "Vague terminée"
		g.utility = nil
		g.score["CT"] = g.round
		g.players = g.survivors()
		return
	}
	g.stageFX(t)
	if g.encore(t) || g.alive("T") == 0 {
		return
	}
	kept := g.players[:0]
	for _, p := range g.players {
		if !p.bot || p.alive {
			kept = append(kept, p)
		}
	}
	g.players = kept
	if !g.z.Started {
		return
	}
	if g.z.Break > 0 {
		if t < g.z.Break {
			return
		}
		g.z.Break = 0
		g.z.Queue = 4 + 2*g.round + (3+g.round/3)*(g.humans()-1)
		g.openAct(t)
		g.z.next = t
		g.emit("notice", M{"text": "Ils arrivent !"})
	}
	if g.z.Queue > 0 && g.alive("CT") < min(16, 8+2*g.humans()) && t >= g.z.next {
		g.spawnGhoul(t)
		if g.z.Exit > 0 || g.z.Event == "Essaim" {
			g.z.next = t + .38
		}
	}
	if g.z.Queue == 0 && g.alive("CT") == 0 && len(g.z.Warnings) == 0 {
		win := g.z.Need > 0 && g.z.Done >= g.z.Need
		if win {
			g.z.Won++
		}
		g.round++
		g.z.Quorum = g.humans()/2 + 1
		g.z.Break = t + 12
		for i, p := range g.players {
			returned := !p.alive
			if returned {
				g.returnPlayer(p, i)
			}
			if !returned {
				p.money += 100
			}
			if win {
				p.money += 250
			}
			if g.remix && g.round%2 == 0 {
				p.draft()
			}
			p.hp = p.fullHP()
			p.utility["frag"] = 1
			if a := p.guns["pistol"]; a != nil {
				a.reserve = max(a.reserve, p.stats("pistol").reserve/2)
			}
		}
		if g.z.Event == "Traqueurs" {
			g.teamAmmo()
			g.emit("notice", M{"text": "Meute éliminée · Munitions au maximum"})
		} else if win {
			g.emit("notice", M{"text": "Défi réussi · +250 points par joueur"})
		} else {
			g.emit("notice", M{"text": "Quartier nettoyé !"})
		}
	}
}

// Entrances become active only when their room connects to reception.
func (g *Game) updateEntrances() {
	g.z.entrances = nil
	points := []V{{2, 2}, {12, 2}, {2, 11}, {13, 11}, {17, 2}, {32, 11}, {17, 11}, {2, 16}, {12, 26}, {2, 26}, {16, 25}, {31, 16}, {32, 26}}
	if mapName == "opera" {
		points = operaSpawns
		// One traversal per door opening, not one per window.
		if net := geometry.theatre; net != nil {
			var f pursuit
			f.begin(len(net.nodes))
			f.seed(net.nearest(spawns["T"][0], 0), nil)
			net.flood(&f, -1)
			for _, v := range points {
				if i := net.nearest(v, 0); i >= 0 && f.next[i] > 0 {
					g.z.entrances = append(g.z.entrances, v)
					g.addBreach(v)
				}
			}
			return
		}
	}
	// Relay has one ground layer. All thirteen entry tests share one flood.
	start := cell(spawns["T"][0])
	if start < 0 {
		return
	}
	f := floodLanes(start, -1)
	defer searches.Put(f)
	for _, v := range points {
		if i := cell(v); i >= 0 && i != start && f.prev[i] != 0 {
			g.z.entrances = append(g.z.entrances, v)
			g.addBreach(v)
		}
	}
}
func gatePrice(w Wall) int {
	if mapName == "opera" {
		if w.Z >= 37 {
			return 500
		}
		if w.Z < 17 {
			return 1250
		}
		return 850
	}
	if w.X > 15 || w.Z > 14 {
		return 1000
	}
	return 500
}
func (g *Game) nearGate(p *Player) (int, int) {
	if (mapName == "relay" || mapName == "opera") && p.alive {
		for _, i := range currentGrid().gates {
			w := walls[i]
			if p.Y < w.H && !g.broken[i] && overlaps(p.X, p.Z, 1.95, w) {
				return i, gatePrice(w)
			}
		}
	}
	return -1, 0
}
func (g *Game) openGate(p *Player) bool {
	i, cost := g.nearGate(p)
	if i < 0 {
		return false
	}
	if p.money >= cost {
		p.money -= cost
		if g.broken == nil {
			g.broken = map[int]bool{}
		}
		g.broken[i] = true
		w := walls[i]
		g.z.Arcs = append(g.z.Arcs, ArcGate{X: w.X, Z: w.Z, W: w.W, D: w.D})
		g.refreshNav(walls[i])
		g.z.flow.until = 0
		g.updateEntrances()
		g.emit("notice", M{"text": p.name + " a ouvert un sas."})
		g.emit("door", M{"index": i, "open": true, "pos": Vec{walls[i].X, 1.2, walls[i].Z}})
	}
	return true
}

type supplyDrop struct {
	V
	Y, Until float64
	Kind     string
}

func (g *Game) supplies(t float64) {
	d := g.z.Drop
	if d == nil {
		return
	}
	if t >= d.Until {
		g.z.Drop = nil
		return
	}
	for _, p := range g.players {
		if p.bot || !p.alive || dist(p.V, d.V) > 1.45 || math.Abs(d.Y-p.Y) > 1.3 || !clearLine(Vec{p.X, eye(p), p.Z}, Vec{d.X, d.Y + .7, d.Z}) {
			continue
		}
		g.z.Drop = nil
		if d.Kind == "instant" {
			g.z.Instant = t + 20
			g.emit("notice", M{"text": "Coup fatal · 20 secondes"})
			return
		}
		if d.Kind == "repair" {
			for i := range g.z.Boards {
				g.z.Boards[i].Planks = 3
			}
			for _, q := range g.players {
				if !q.bot {
					q.money += 100
				}
			}
			g.emit("notice", M{"text": "Barricades réparées · +100 points"})
			return
		}
		if d.Kind == "ammo" {
			for _, q := range g.players {
				if !q.bot {
					for id, a := range q.guns {
						a.reserve = q.stats(id).reserve
					}
				}
			}
			g.emit("notice", M{"text": "Réserves de toute l’équipe remplies"})
		} else {
			g.z.Double = t + 20
			g.emit("notice", M{"text": "Points doublés pendant 20 secondes"})
		}
		return
	}
}
