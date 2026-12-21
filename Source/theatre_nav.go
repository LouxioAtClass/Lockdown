package main

import "math"

// Multiple walkable surfaces can occupy the very same X/Z. The catalogue
// stores the graph once; a room only owns its gate bits and flow field.
type theatreNode struct {
	V
	y     float64
	gate  int
	links [4]int
	count int
}
type theatreGraph struct {
	nodes []theatreNode
	cells [][]int
}

func buildTheatreGraph() *theatreGraph {
	net := &theatreGraph{cells: make([][]int, mapW*mapH)}
	for k := range net.cells {
		x, z := float64(k%mapW)+.5, float64(k/mapW)+.5
		if groundHeight(x, z) < 0 {
			continue
		}
		ids := nearWalls(x, z)
		floors := []float64{0}
		for _, i := range ids {
			switch materials[i] {
			case "step", "flight", "bridge", "stage":
				if overlaps(x, z, .34, walls[i]) {
					floors = append(floors, walls[i].H)
				}
			}
		}
	level:
		for _, y := range floors {
			for _, n := range net.cells[k] {
				if math.Abs(net.nodes[n].y-y) < .01 {
					continue level
				}
			}
			gate := -1
			for _, i := range ids {
				w, m := walls[i], materials[i]
				if y >= w.H-.001 || y+1.84 <= underside(m, w.H)+.001 || !overlaps(x, z, .36, w) {
					continue
				}
				if m == "gate" {
					gate = i
					continue
				}
				continue level
			}
			net.cells[k] = append(net.cells[k], len(net.nodes))
			net.nodes = append(net.nodes, theatreNode{V: V{x, z}, y: y, gate: gate})
		}
	}
	for i := range net.nodes {
		p := &net.nodes[i]
		k := int(p.Z)*mapW + int(p.X)
		for _, adj := range []int{k - mapW, k + mapW, k - 1, k + 1} {
			if adj < 0 || adj >= len(net.cells) || absDiff(k%mapW, adj%mapW) > 1 {
				continue
			}
			for _, j := range net.cells[adj] {
				q := net.nodes[j]
				if math.Abs(q.y-p.y) > .305 {
					// A .6 change is legal only across two half-treads.
					mid := Player{V: V{(p.X + q.X) * .5, (p.Z + q.Z) * .5}}
					h := floorAt(&mid, min(p.y, q.y)+.305)
					if h < max(p.y, q.y)-.305 {
						continue
					}
				}
				if math.Abs(q.y-p.y) > .601 {
					continue
				}
				// Do not join cells across a thin balustrade.
				ok := true
				for _, id := range nearWalls((p.X+q.X)*.5, (p.Z+q.Z)*.5) {
					w := walls[id]
					if materials[id] == "rail" && math.Abs(w.H-.8-p.y) < .6 && overlaps((p.X+q.X)*.5, (p.Z+q.Z)*.5, .34, w) {
						ok = false
						break
					}
				}
				if ok {
					p.links[p.count] = j
					p.count++
					break
				}
			}
		}
	}
	return net
}
func (n *theatreGraph) nearest(v V, y float64) int {
	x, z := int(math.Floor(v.X)), int(math.Floor(v.Z))
	best, d := -1, 1e6
	for r := 0; r <= 3; r++ {
		for i := max(0, z-r); i <= min(mapH-1, z+r); i++ {
			for j := max(0, x-r); j <= min(mapW-1, x+r); j++ {
				if r > 0 && i != z-r && i != z+r && j != x-r && j != x+r {
					continue
				}
				for _, idx := range n.cells[i*mapW+j] {
					p := &n.nodes[idx]
					if p.gate >= 0 && !wallGone(p.gate) {
						continue
					}
					dx, dz, dy := p.X-v.X, p.Z-v.Z, p.y-y
					cost := dx*dx + dz*dz + dy*dy*1.4
					if cost < d {
						best, d = idx, cost
					}
				}
			}
		}
		if best >= 0 && d < .6+float64(r*r) {
			break
		}
	}
	return best
}
func (f *pursuit) begin(size int) {
	if len(f.next) != size {
		f.next = make([]int, size)
		f.prey = make([]*Player, size)
		f.queue = make([]int, 0, size)
	}
	// Reset only nodes visited by the last search.
	for _, i := range f.queue {
		f.next[i] = 0
		f.prey[i] = nil
	}
	f.queue = f.queue[:0]
}
func (f *pursuit) seed(i int, p *Player) {
	if i >= 0 && f.next[i] == 0 {
		f.next[i] = i + 1
		f.prey[i] = p
		f.queue = append(f.queue, i)
	}
}
func (n *theatreGraph) flood(f *pursuit, end int) {
	for k := 0; k < len(f.queue); k++ {
		i := f.queue[k]
		if i == end {
			return
		}
		node := &n.nodes[i]
		for _, j := range node.links[:node.count] {
			if f.next[j] != 0 {
				continue
			}
			gate := n.nodes[j].gate
			if gate >= 0 && !wallGone(gate) {
				continue
			}
			f.next[j] = i + 1
			f.prey[j] = f.prey[i]
			f.queue = append(f.queue, j)
		}
	}
}
func (n *theatreGraph) path(f *pursuit, i, limit int, path []V) []V {
	for i >= 0 && len(path) < limit && f.next[i] > 0 && f.next[i] != i+1 {
		i = f.next[i] - 1
		path = append(path, n.nodes[i].V)
	}
	return path
}
func (n *theatreGraph) route(a V, ay float64, b V, by float64) []V {
	start, end := n.nearest(a, ay), n.nearest(b, by)
	if start < 0 || end < 0 {
		return nil
	}
	var f pursuit
	f.begin(len(n.nodes))
	f.seed(end, nil)
	n.flood(&f, start)
	return n.path(&f, start, len(n.nodes), nil)
}
func (g *Game) theatreHunt(p *Player, t float64, n *theatreGraph) (*Player, []V) {
	f := &g.z.flow
	if t >= f.until || len(f.next) != len(n.nodes) {
		if g.refreshGoals(n, len(n.nodes), t, .19) {
			n.flood(f, -1)
		}
	}
	i := n.nearest(p.V, p.Y)
	if i < 0 || f.prey[i] == nil || !f.prey[i].alive {
		return nil, nil
	}
	return f.prey[i], n.path(f, i, 6, p.z.pathBuf[:0])
}
