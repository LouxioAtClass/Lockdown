package main

import "math"

// One reverse flood for the whole horde. Ground and balcony nodes at the
// same X/Z are separate, and only survivors on reachable paths seed routes.
type theatreGoal struct {
	node   int
	player *Player
}
type pursuit struct {
	graph       *theatreGraph
	goals       []theatreGoal
	until       float64
	next, queue []int
	prey        []*Player
}

func huntNode(p *Player) int {
	i := int(math.Floor(p.Z))*mapW + int(math.Floor(p.X))
	if i >= 0 && i < len(walk) && walk[i] {
		return i
	}
	return cell(p.V)
}
func (g *Game) hunt(p *Player, t float64) (*Player, []V) {
	n := len(walk)
	if n == 0 || g.z == nil {
		return nil, nil
	}
	if mapName == "opera" && geometry.theatre != nil {
		return g.theatreHunt(p, t, geometry.theatre)
	}
	f := &g.z.flow
	// Relay has no second storey. The active walk mask already contains
	// purchased gates. A change of gates or survivor cells invalidates the field.
	if t >= f.until || len(f.next) != n {
		if g.refreshGoals(nil, n, t, .2) {
			for k := 0; k < len(f.queue); k++ {
				i := f.queue[k]
				for _, j := range [4]int{i - mapW, i + mapW, i - 1, i + 1} {
					if j < 0 || j >= n || !walk[j] || f.next[j] != 0 || absDiff(i%mapW, j%mapW) > 1 {
						continue
					}
					f.next[j] = i + 1
					f.prey[j] = f.prey[i]
					f.queue = append(f.queue, j)
				}
			}
		}
	}
	i := huntNode(p)
	if i < 0 || i >= n || f.prey[i] == nil || !f.prey[i].alive {
		return nil, nil
	}
	target := f.prey[i]
	path := p.z.pathBuf[:0]
	for len(path) < cap(path) && f.next[i] != i+1 {
		i = f.next[i] - 1
		path = append(path, V{float64(i%mapW) + .5, float64(i/mapW) + .5})
	}
	return target, path
}
func absDiff(a, b int) int {
	if a > b {
		return a - b
	}
	return b - a
}

func (g *Game) refreshGoals(n *theatreGraph, size int, t, delay float64) bool {
	f := &g.z.flow
	// An unchanged ordered list of survivor nodes and open gates yields
	// exactly the same reverse flood. Gate purchases zero the deadline.
	changed := f.until == 0 || f.graph != n || len(f.next) != size
	count := 0
	for _, q := range g.players {
		if q.bot || !q.alive {
			continue
		}
		var id int
		if n != nil {
			id = n.nearest(q.V, q.Y)
		} else {
			id = huntNode(q)
		}
		goal := theatreGoal{id, q}
		if count >= len(f.goals) {
			f.goals = append(f.goals, goal)
			changed = true
		} else if f.goals[count] != goal {
			f.goals[count] = goal
			changed = true
		}
		count++
	}
	if count < len(f.goals) {
		clear(f.goals[count:])
		f.goals = f.goals[:count]
		changed = true
	}
	f.until = t + delay
	if changed {
		f.graph = n
		f.begin(size)
		for _, goal := range f.goals {
			f.seed(goal.node, goal.player)
		}
	}
	return changed
}
