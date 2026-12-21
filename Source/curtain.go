package main

import (
	"math"
	"math/rand"
)

// Public wave data and private per-player picks. Timers use the room clock,
// so a solo pause freezes warnings, cooldowns and the escape countdown.
type Show struct {
	Reel                           *Reel
	Arcs                           []ArcGate
	Remix                          bool
	Boards                         []Breach
	Instant                        float64
	Moves, rolls                   int
	Event, Goal                    string
	Done, Need, Won, Votes, Quorum int
	Exit                           float64
	Escaped                        bool
	Warnings                       []danger
}
type danger struct {
	At     float64
	Pos    Vec
	Radius float64
	source *Player
}
type Talent struct {
	Build  map[string]int
	Offer  []string
	Charge int
	Voted  bool
}

var talents = []string{"force", "vital", "leech", "echo", "armor", "crit", "cash", "scavenge", "blade"}

func (p *Player) draft() {
	if len(p.z.Offer) > 0 {
		return
	}
	for _, i := range rand.Perm(len(talents)) {
		id := talents[i]
		if p.z.Build[id] < 3 {
			p.z.Offer = append(p.z.Offer, id)
		}
		if len(p.z.Offer) == 3 {
			break
		}
	}
}
func (g *Game) curtainAction(p *Player, id string, t float64) {
	if !g.remix || !g.undead() || g.z == nil || g.phase != "live" || !p.alive || p.bot {
		return
	}
	z := g.z
	switch id {
	case "vote":
		if z.Break > t && g.round > 1 && (g.round-1)%5 == 0 {
			p.z.Voted = !p.z.Voted
		}
	case "pulse":
		if p.z.Charge < 100 || z.Break > 0 {
			return
		}
		p.z.Charge = 0
		g.emit("nova", M{"pos": Vec{p.X, p.Y + .09, p.Z}})
		for _, v := range g.players {
			if !v.bot || !v.alive || dist(p.V, v.V) > 7 || !visiblePlayers(p, v) {
				continue
			}
			v.flashUntil = t + 2.8
			v.ai.nextPatrol = t + 7
			g.applyDamage(p, v, float64(60+9*g.round), false, t, "pulse", Vec{v.X, v.Y + 1, v.Z}, Vec{0, 1, 0})
		}
	default:
		for _, key := range p.z.Offer {
			if key == id && p.z.Build[id] < 3 {
				if p.z.Build == nil {
					p.z.Build = make(map[string]int)
				}
				p.z.Build[id]++
				p.z.Offer = nil
				if id == "vital" {
					p.hp += 25
				}
				return
			}
		}
	}
}
func (g *Game) concertKill(p, v *Player, head bool, weapon string, t float64) {
	z := g.z
	b := p.z.Build
	if weapon == "melee" || weapon == "knife" {
		p.money += 35
	}

	if g.remix && weapon != "pulse" && weapon != "arc" {
		p.z.Charge = min(100, p.z.Charge+11+4*b["echo"])
	}
	p.money += 10 * b["cash"]
	if p.alive && weapon != "arc" {
		p.hp = min(p.fullHP(), p.hp+3*b["leech"])
	}
	if p.kills%3 == 0 && b["scavenge"] > 0 {
		for k, a := range p.guns {
			if k != "knife" {
				r := p.stats(k).reserve
				a.reserve = min(r, a.reserve+max(1, r*b["scavenge"]/12))
			}
		}
	}
	if z.Done < z.Need && (z.Goal == "Précision" && head || z.Goal == "Corps à corps" && (weapon == "knife" || weapon == "melee") || z.Goal == "Dernier recours" && isSidearm(weapon) || z.Goal == "À distance" && dist(p.V, v.V) >= 7) {
		z.Done++
	}
	if v.name == "Instable" {
		z.Warnings = append(z.Warnings, danger{t + 1.65, Vec{v.X, v.Y + .08, v.Z}, 3.5, v})
	}
}
func (g *Game) openAct(t float64) {
	z := g.z
	z.Event = ""
	for _, p := range g.players {
		p.z.repaired = 0
	}
	if g.round%5 == 4 {
		z.Event = "Traqueurs"
		z.Goal = ""
		z.Need = 0
		z.Queue = 3 + g.round/2 + g.humans()*2
		return
	}
	if !g.remix {
		if g.round%5 == 0 {
			z.Event = "Blindé"
		}
		return
	}
	if g.round%5 == 0 {
		z.Event = "Blindé"
	} else if g.round%2 == 0 {
		z.Event = []string{"Ruée", "Carapace", "Contagion", "Essaim"}[rand.Intn(4)]
	}
	z.Goal = []string{"Précision", "Corps à corps", "Dernier recours", "À distance"}[rand.Intn(4)]
	z.Need = 2 + z.Queue/8
	if z.Goal == "Corps à corps" {
		z.Need = 1 + z.Queue/14
	}
	z.Done = 0
	if z.Event == "Essaim" {
		z.Queue += z.Queue / 2
	}
	if z.Votes >= z.Quorum && z.Quorum > 0 && g.round > 1 && (g.round-1)%5 == 0 {
		g.round--
		z.Exit = t + 35
		z.Event = "Extraction"
		z.Goal = ""
		z.Need = 0
	}
	for _, p := range g.players {
		p.z.Voted = false
	}
	z.Votes = 0
}
func (g *Game) encore(t float64) bool {
	z := g.z
	if z.Exit > 0 {
		if t >= z.Exit {
			z.Escaped = true
			g.score["T"] = g.round
			g.phase = "match"
			g.end = t + matchVoteSeconds
			g.roundText = "Extraction réussie"
			g.utility = nil
			g.players = g.survivors()
			z.Warnings = nil
			z.Queue = 0
			return true
		}
		z.Queue = 2
	} else if z.Break > 0 {
		z.Quorum = g.humans()/2 + 1
		z.Votes = 0
		for _, p := range g.players {
			if !p.bot && p.z.Voted {
				z.Votes++
			}
		}
	}
	keep := z.Warnings[:0]
	for _, w := range z.Warnings {
		if t < w.At {
			keep = append(keep, w)
			continue
		}
		g.emit("nova", M{"pos": w.Pos, "danger": true})
		for _, q := range g.players {
			if q.bot || !q.alive || q.protectedUntil > t || dist(V{w.Pos[0], w.Pos[2]}, q.V) > w.Radius || math.Abs(q.Y-w.Pos[1]) > 2 {
				continue
			}
			origin := *w.source
			origin.V = V{w.Pos[0], w.Pos[2]}
			origin.Y = w.Pos[1]
			if !visiblePlayers(&origin, q) {
				continue
			}
			g.applyDamage(w.source, q, 38, false, t, "shock", Vec{q.X, eye(q), q.Z}, Vec{0, 1, 0})
			if !q.alive {
				g.downPlayer(q, t)
			}
		}
	}
	z.Warnings = keep
	return false
}
