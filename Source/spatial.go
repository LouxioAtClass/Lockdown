package main

import "math"

// Static cells are shared by rooms. Test destructible IDs against the active room.
type rayBounds struct {
	id     int
	lo, hi Vec
}
type spatialCell struct{ actors, rays []int }
type spatialGrid struct {
	encoded      []byte // immutable map payload, built before accepting clients
	lanes        []laneSet
	contacts     contactGrid
	source       []Wall
	width, depth int
	cells        []spatialCell
	bounds       []rayBounds
	gates        []int
	props        []int
	theatre      *theatreGraph
}

var geometry *spatialGrid

func tile(v float64) int { return int(math.Floor(v * .25)) }
func (g *spatialGrid) at(x, z int) *spatialCell {
	x++
	z++
	if uint(x) >= uint(g.width) || uint(z) >= uint(g.depth) {
		return nil
	}
	return &g.cells[z*g.width+x]
}

// A nonzero underside is sent to the browser for matching head clearance.
func underside(kind string, h float64) float64 {
	switch kind {
	case "bridge":
		return h - .32
	case "flight":
		return 3.6
	case "boxseats", "booth":
		return 7.2
	case "rail":
		return h - .8
	case "arch":
		return 3.3
	case "crown":
		return 6.7
	}
	return 0
}
func buildGrid() *spatialGrid {
	g := &spatialGrid{source: walls, width: mapW/4 + 4, depth: mapH/4 + 4}
	g.contacts.build()
	g.cells = make([]spatialCell, g.width*g.depth)
	for i, w := range walls {
		m := materials[i]
		if propHP[m] > 0 {
			g.props = append(g.props, i)
		}
		if m == "gate" {
			g.gates = append(g.gates, i)
		}
		if m == "rim" {
			continue
		}
		a, b := Vec{w.X - w.W/2, underside(m, w.H), w.Z - w.D/2}, Vec{w.X + w.W/2, w.H, w.Z + w.D/2}
		first := len(g.bounds)
		if m == "breach" {
			top := a
			top[1] = 3.15
			g.bounds = append(g.bounds, rayBounds{i, top, b})
			b[1] = .78
		}
		if m != "void" {
			g.bounds = append(g.bounds, rayBounds{i, a, b})
		}
		for x := tile(a[0] - .5); x <= tile(b[0]+.5); x++ {
			for z := tile(a[2] - .5); z <= tile(b[2]+.5); z++ {
				if c := g.at(x, z); c != nil {
					c.actors = append(c.actors, i)
					for j := first; j < len(g.bounds); j++ {
						c.rays = append(c.rays, j)
					}
				}
			}
		}
	}
	return g
}
func currentGrid() *spatialGrid {
	if geometry == nil || len(geometry.source) != len(walls) || (len(walls) > 0 && &geometry.source[0] != &walls[0]) {
		geometry = buildGrid()
	}
	return geometry
}
func nearWalls(x, z float64) []int {
	if c := currentGrid().at(tile(x), tile(z)); c != nil {
		return c.actors
	}
	return nil
}

// Traverse X/Z cells in ray order. Return before crossing the next boundary
// if we already hit something closer. Sills and lintels have distinct bounds.
func rayAxis(v, d float64, k int) (int, float64, float64) {
	if math.Abs(d) < 1e-8 {
		return 0, math.Inf(1), math.Inf(1)
	}
	if d < 0 {
		return -1, (float64(4*k) - v) / d, -4 / d
	}
	return 1, (float64(4*k+4) - v) / d, 4 / d
}
func (g *spatialGrid) cast(o, d Vec, limit float64) float64 {
	x, z := tile(o[0]), tile(o[2])
	sx, tx, dx := rayAxis(o[0], d[0], x)
	sz, tz, dz := rayAxis(o[2], d[2], z)
	for {
		if c := g.at(x, z); c != nil {
			for _, idx := range c.rays {
				box := &g.bounds[idx]
				if !wallGone(box.id) {
					if h := ray(o, d, box.lo, box.hi, limit); h < limit {
						limit = h
					}
				}
			}
		} else if (x < -1 && sx <= 0) || (z < -1 && sz <= 0) || (x >= g.width-1 && sx >= 0) || (z >= g.depth-1 && sz >= 0) {
			break
		}
		if tx >= limit && tz >= limit {
			break
		}
		if tx < tz {
			x += sx
			tx += dx
		} else {
			z += sz
			tz += dz
		}
	}
	return limit
}
