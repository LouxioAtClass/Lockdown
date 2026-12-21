package main

import "math"

// Tighter cells for the 0.34 m movement probes. Keep the coarse grid for
// paths, rays and wide searches. Wall IDs remain local to the active map.
type contactGrid struct {
	width, depth int
	cells        [][]int
	bottoms      []float64
	solidFloor   []bool
}

func (c *contactGrid) build() {
	c.width, c.depth = mapW+4, mapH+4
	c.cells = make([][]int, c.width*c.depth)
	c.bottoms = make([]float64, len(walls))
	// Mark only whole cells entirely inside one ground rectangle. Exact
	// boundaries, ledges, water, overlapping zones and holes keep the slow path.
	c.solidFloor = make([]bool, len(c.cells))
	for _, zone := range zones {
		x, z, w, d := zone[0].(float64), zone[1].(float64), zone[2].(float64), zone[3].(float64)
		for j := max(0, 2+int(math.Ceil(z-d*.5))); j < min(c.depth, 2+int(math.Floor(z+d*.5))); j++ {
			for i := max(0, 2+int(math.Ceil(x-w*.5))); i < min(c.width, 2+int(math.Floor(x+w*.5))); i++ {
				c.solidFloor[j*c.width+i] = true
			}
		}
	}
	for i, w := range walls {
		m := materials[i]
		if m == "void" || m == "rim" {
			continue
		}
		c.bottoms[i] = underside(m, w.H)
		x0, x1 := max(0, int(math.Floor(w.X-w.W*.5-.35))+2), min(c.width-1, int(math.Floor(w.X+w.W*.5+.35))+2)
		z0, z1 := max(0, int(math.Floor(w.Z-w.D*.5-.35))+2), min(c.depth-1, int(math.Floor(w.Z+w.D*.5+.35))+2)
		for z := z0; z <= z1; z++ {
			for x := x0; x <= x1; x++ {
				j := z*c.width + x
				c.cells[j] = append(c.cells[j], i)
			}
		}
	}
}
func (c *contactGrid) at(x, z float64) []int {
	i, j := int(math.Floor(x))+2, int(math.Floor(z))+2
	if uint(i) >= uint(c.width) || uint(j) >= uint(c.depth) {
		return nil
	}
	return c.cells[j*c.width+i]
}

// Only the private gameplay state is encoded per recipient. Prompt geometry,
// shop locations, derived counts and camera history live in the browser.
type privateWave struct {
	Run      Talent          `json:"run"`
	Tiers    map[string]int  `json:"tiers"`
	Waiting  bool            `json:"waiting"`
	Dual     map[string]bool `json:"dual"`
	Forged   map[string]bool `json:"forged"`
	Blade    bool            `json:"blade"`
	Perks    map[string]bool `json:"perks"`
	Progress float64         `json:"progress"`
}
type inventoryState struct {
	ID         string         `json:"id"`
	Money      int            `json:"money"`
	Armor      int            `json:"armor"`
	Ammo       int            `json:"ammo"`
	Reserve    int            `json:"reserve"`
	Primary    any            `json:"primary"`
	Secondary  string         `json:"secondary"`
	ReloadAt   float64        `json:"reloadAt"`
	Action     float64        `json:"action"`
	Kind       string         `json:"actionKind"`
	Seq        float64        `json:"seq"`
	RespawnAt  float64        `json:"respawnAt"`
	Utility    map[string]int `json:"utility"`
	FlashUntil float64        `json:"flashUntil"`
}
type privateState struct {
	Events []M            `json:"events"`
	Vote   string         `json:"myVote"`
	You    inventoryState `json:"you"`
}
