package main

import "math"

// Orphée • ground / dress circle / upper circle & fly gallery.
// Z increases from the scene shop to the public entrance. Every coordinate
// describes a gameplay solid except the purely decorative render pass.
var operaSpawns = []V{
	{16, 55}, {23, 55}, {33, 55}, {40, 55}, // vestibule
	{2, 16}, {2, 30}, {2, 43}, {54, 16}, {54, 30}, {54, 43}, // service wings
	{14, 12}, {42, 12}, {20, 2}, {36, 2}, // stage doors and scene shop
}

func inward(v V) V {
	switch {
	case v.Z == 55:
		return V{0, -1}
	case v.Z == 12 || v.Z == 2:
		return V{0, 1}
	case v.X < 28:
		return V{1, 0}
	}
	return V{-1, 0}
}
func operaShops() []outlet {
	return []outlet{
		{"smg", 650, 12.14, 50, 1, 0, 0}, {"health", 1200, 1.14, 35, 1, 0, 0},
		{"rifle", 1450, 11.14, 26, 1, 0, 0}, {"rescue", 1400, 43.86, 50, -1, 0, 0},
		{"breach", 950, 23, 39.14, 0, 1, 0}, {"power", 2200, 54.86, 26, -1, 0, 0},
		{"box", 800, 34, 37.86, 0, -1, 3.6}, {"regen", 1000, 11.14, 14.5, 1, 0, 3.6},
		{"grid", 0, 24, 1.14, 0, 1, 0}, {"forge", 3000, 28, 37.86, 0, -1, 7.2},
		{"pair", 650, 28, 55.86, 0, -1, 0}, {"blade", 1100, 5, 48.86, 0, -1, 0},
		{"twins", 1400, 51, 48.86, 0, -1, 0},
	}
}

type operaRect func(x, z, X, Z, h float64, m string)

func housePlan(add operaRect, land func(float64, float64, float64, float64, string)) {
	mapW, mapH = 56, 58
	mapTitle = "ORPHÉE / Les trois couronnes"
	mapDescription = "Montez les escaliers du foyer. Explorez le parterre, le balcon et le poulailler. Courant en coulisses, forge au deuxième étage."
	sites = []V{}
	spawnYaw["T"] = math.Pi
	for i := 0; i < 12; i++ {
		spawns["T"] = append(spawns["T"], V{23 + float64(i%6)*2, 52 + float64(i/6)*1.4})
		spawns["CT"] = append(spawns["CT"], V{22 + float64(i%6)*2, 3 + float64(i/6)*2})
	}
	land(16, 0, 40, 10, "scene")
	land(0, 10, 11, 49, "costume")
	land(45, 10, 56, 49, "workshop")
	land(11, 10, 45, 39, "hall")
	land(11, 39, 45, 57, "marble")
	wall := func(x, z, X, Z float64) { add(x, z, X, Z, 13, "theatre") }
	// Window panels, ordered along the wall. Render and collision both leave a
	// shooting aperture from .78 to 3.15. Actors enter through the vault animation.
	exterior := func(x, z, X, Z float64) {
		for _, v := range operaSpawns {
			n := inward(v)
			u, h := v.X-1.5*n.X, v.Z-1.5*n.Z
			if u < x || u > X || h < z || h > Z {
				continue
			}
			if n.Z != 0 {
				wall(x, z, u-1.15, Z)
				add(u-1.15, z, u+1.15, Z, 13, "breach")
				x = u + 1.15
			} else {
				wall(x, z, X, h-1.15)
				add(x, h-1.15, X, h+1.15, 13, "breach")
				z = h + 1.15
			}
		}
		wall(x, z, X, Z)
	}
	gate := func(x, z, X, Z float64, both bool) {
		height, m := 3.3, "arch"
		if both {
			height, m = 6.7, "crown"
		}
		add(x, z, X, Z, height, "gate")
		add(x, z, X, Z, 13, m)
	}
	exterior(16, 0, 40, 1)
	wall(16, 1, 17, 10)
	wall(39, 1, 40, 10)
	exterior(0, 10, 26, 11)
	gate(26, 10, 30, 11, false)
	exterior(30, 10, 56, 11)
	exterior(0, 11, 1, 49)
	exterior(55, 11, 56, 49)
	wall(1, 49, 11, 50)
	wall(45, 49, 55, 50)
	exterior(11, 56, 45, 57)
	wall(11, 38, 25, 39)
	gate(25, 38, 31, 39, true)
	wall(31, 38, 45, 39)
	for _, x := range []float64{10, 45} {
		wall(x, 11, x+1, 21)
		gate(x, 21, x+1, 25, false)
		wall(x, 25, x+1, 38)
	}
	for _, x := range []float64{11, 44} {
		wall(x, 39, x+1, 42)
		gate(x, 42, x+1, 46, false)
		wall(x, 46, x+1, 56)
	}
	// Wood stage, a broad apron, and stairs on all four approaches.
	add(19, 12.5, 37, 18.5, .9, "stage")
	for i := 0; i < 3; i++ {
		d := float64(i) * .5
		h := .3 * float64(i+1)
		add(19, 19.5-d, 37, 20-d, h, "step")
		add(24, 11+d, 32, 11.5+d, h, "step")
		add(17.5+d, 13, 18+d, 17, h, "step")
		add(38-d, 13, 38.5-d, 17, h, "step")
	}
	for _, x := range []float64{16.2, 38} {
		add(x, 17.5, x+1.8, 19.4, 3.28, "drape")
	}
	// Two seating blocks with a centre aisle, side aisles and cross aisle.
	for _, z := range []float64{22, 24, 26, 29, 31} {
		for _, x := range []float64{19, 30} {
			add(x, z, x+7, z+.78, 1.04, "seats")
		}
	}
	floor := func(x, z, X, Z, y float64) { add(x, z, X, Z, y, "bridge") }
	rail := func(x, z, X, Z, y float64) { add(x, z, X, Z, y+.8, "rail") }
	stair := func(x, z, w, base, dir float64) {
		m := "step"
		if base > 0 {
			m = "flight"
		}
		for i := 0; i < 12; i++ {
			a := z + dir*float64(i)*.5
			b := a + dir*.5
			add(x, min(a, b), x+w, max(a, b), base+.30*float64(i+1), m)
		}
	}
	// A split stair rises from the ticket hall to the bar, which overlooks
	// the foyer and leads straight through the upper pair of house doors.
	floor(12, 39, 44, 44, 3.6)
	stair(16, 50, 4, 0, -1)
	stair(36, 50, 4, 0, -1)
	rail(12, 43.78, 16, 44, 3.6)
	rail(20, 43.78, 36, 44, 3.6)
	rail(40, 43.78, 44, 44, 3.6)
	add(24, 46, 32, 47.35, 1.16, "ticket")
	for _, x := range []float64{14, 41} {
		add(x, 51, x+1, 52, 10, "post")
	}
	// Dress circle, side boxes and two stairways up from the stalls.
	floor(11, 33, 45, 38, 3.6)
	// The threshold alone crosses the partition, under the upper doors.
	floor(25, 38, 31, 39, 3.6)
	// Short return flights at the stage doors let pursuers come up from
	// backstage instead of always running to the rear of the house.
	for _, x := range []float64{11, 38} {
		floor(x, 13, x+7, 15, 3.6)
		floor(x, 21, x+7, 27, 3.6)
	}
	floor(14, 15, 18, 21, 3.6)
	floor(38, 15, 42, 21, 3.6)
	stair(11, 21, 3, 0, -1)
	stair(42, 21, 3, 0, -1)
	floor(16, 27, 18, 33, 3.6)
	floor(38, 27, 40, 33, 3.6)
	floor(11, 27, 12, 33, 3.6)
	floor(44, 27, 45, 33, 3.6)
	floor(18, 31.5, 21, 33, 3.6)
	floor(35, 31.5, 38, 33, 3.6)
	stair(12, 27, 4, 0, 1)
	stair(40, 27, 4, 0, 1)
	rail(21, 33, 35, 33.20, 3.6)
	for _, x := range []float64{17.8, 38} {
		rail(x, 14, x+.2, 23, 3.6)
		rail(x, 25, x+.2, 31, 3.6)
	}
	for _, x := range []float64{11, 38} {
		rail(x, 13, x+7, 13.2, 3.6)
	}
	// The second stair pair climbs away from the stage to the upper circle.
	// A narrower overhead circuit runs to the fly loft and over the stage.
	stair(13, 21, 3, 3.6, 1)
	stair(40, 21, 3, 3.6, 1)
	floor(12, 27, 16, 30, 7.2)
	floor(40, 27, 44, 30, 7.2)
	// Recessed centre lets the audience below see the proscenium.
	floor(11, 30, 19, 33, 7.2)
	floor(37, 30, 45, 33, 7.2)
	floor(11, 33, 45, 38, 7.2)
	floor(16, 15, 19, 30, 7.2)
	floor(37, 15, 40, 30, 7.2)
	floor(19, 15, 37, 17.5, 7.2)
	rail(19, 33, 37, 33.19, 7.2)
	rail(18.8, 30, 19, 33, 7.2)
	rail(37, 30, 37.2, 33, 7.2)
	rail(16, 15, 40, 15.17, 7.2)
	rail(19, 17.3, 25, 17.5, 7.2)
	rail(31, 17.3, 37, 17.5, 7.2)
	for _, x := range []float64{18.8, 37} {
		rail(x, 17.5, x+.2, 23, 7.2)
		rail(x, 25, x+.2, 29, 7.2)
	}
	for _, x := range []float64{22, 33} {
		add(x, 35.75, x+1, 38, 10.4, "booth")
	}
	for _, x := range []float64{13, 36} {
		add(x, 34, x+7, 34.75, 8.24, "boxseats")
	}
	// Independent loops through wardrobe, loading bay and rehearsal suite.
	for _, x := range []float64{1, 46} {
		wall(x, 22, x+4, 23)
		wall(x+7, 34, x+9, 35)
		add(x+3, 26, x+5, 30, 2.3, "rack")
		add(x+4, 38, x+6, 41, 1.3, "desk")
		add(x+3, 14, x+6, 15.5, 1.35, "desk")
	}
	add(20, 5, 23, 7, 2.4, "rack")
	add(32, 4, 36, 5.5, 1.15, "desk")
}
