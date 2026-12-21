package main

import "math"

// Zones tile the playable footprint. Gaps only block bot navigation, so
// the two sides of the docks, gorges and roof cuts can see across them.
func configureMap(name string) {
	activeDestruction = nil
	walls, materials, zones = nil, nil, nil
	mapName = name
	spawns = map[string][]V{}
	spawnYaw = map[string]float64{}
	grid := func(x, z, dx, dz, rx, rz float64) []V {
		out := []V{}
		for i := 0; i < 12; i++ {
			out = append(out, V{x + float64(i%6)*dx + float64(i/6)*rx, z + float64(i%6)*dz + float64(i/6)*rz})
		}
		return out
	}
	add := func(x, z, X, Z, h float64, m string) {
		walls = append(walls, Wall{(x + X) / 2, (z + Z) / 2, X - x, Z - z, h})
		materials = append(materials, m)
	}
	land := func(x, z, X, Z float64, m string) {
		zones = append(zones, []any{(x + X) / 2, (z + Z) / 2, X - x, Z - z, m})
	}
	// Raised deck spanning an open ground-level passage, with a stair at each end.
	span := func(x, z, length, width float64, alongZ bool) {
		put := func(lo, hi, h float64, m string) {
			if alongZ {
				add(x, z+lo, x+width, z+hi, h, m)
			} else {
				add(x+lo, z, x+hi, z+width, h, m)
			}
		}
		for i := 0; i < 10; i++ {
			a := float64(i) * .65
			b := float64(i+1) * .65
			h := float64(i+1) * .3
			put(a, b, h, "step")
			put(length-b, length-a, h, "step")
		}
		put(6.5, length-6.5, 3.3, "bridge")
	}
	pod := func(x, z float64) { add(x-.46, z-.46, x+.46, z+.46, 1.26, "cell") }
	lamp := func(x, z float64) { add(x-.17, z-.17, x+.17, z+.17, 2.65, "lamp") }
	courtyard := func(x, z, X, Z, h float64, m string) {
		mid := (x + X) / 2
		add(x, z, x+.55, Z, h, m)
		add(X-.55, z, X, Z, h, m)
		for _, s := range []float64{z, Z - .55} {
			add(x+.55, s, mid-1.5, s+.55, h, m)
			add(mid+1.5, s, X-.55, s+.55, h, m)
		}
	}
	spawnYaw["T"], spawnYaw["CT"] = math.Pi/2, -math.Pi/2
	switch name {
	case "opera":
		housePlan(add, land)
	case "relay":
		mapW, mapH = 34, 28
		mapTitle = "RELAY / Station 09"
		mapDescription = "Station souterraine hors tension. Déverrouille les sas, rejoins le générateur au sud-est et rétablis le courant pour alimenter les atouts."
		spawns["T"] = grid(3, 4, 1.55, 0, 0, 1.35)
		spawns["CT"] = grid(19, 19, 1.8, 0, 0, 1.35)
		spawnYaw["T"] = .63
		sites = []V{}
		land(0, 0, 34, 28, "cargo")
		add(0, 0, 34, 1, 5, "concrete")
		add(0, 27, 34, 28, 5, "concrete")
		add(0, 1, 1, 27, 5, "concrete")
		add(33, 1, 34, 27, 5, "concrete")
		add(14, 1, 15, 6, 5, "concrete")
		add(14, 6, 15, 9, 5, "gate")
		add(14, 9, 15, 19, 5, "concrete")
		add(14, 19, 15, 22, 5, "gate")
		add(14, 22, 15, 27, 5, "concrete")
		add(1, 13, 5, 14, 5, "concrete")
		add(5, 13, 8, 14, 5, "gate")
		add(8, 13, 14, 14, 5, "concrete")
		add(15, 13, 26, 14, 5, "concrete")
		add(26, 13, 29, 14, 5, "gate")
		add(29, 13, 33, 14, 5, "concrete")
		add(6, 7, 9, 8.5, 1.15, "desk")
		add(11, 10, 12, 11, 5, "pillar")
		for _, x := range []float64{19, 23, 27} {
			add(x, 4, x+1.5, 8, 2.65, "rack")
		}
		add(4, 18, 7, 20, 1.15, "desk")
		add(9, 21, 11, 24, 2.65, "rack")
		add(3, 23, 4, 24, 5, "pillar")
		add(21, 18, 26, 21, 2.5, "turbine")
		add(28, 23, 30, 24, 1.15, "desk")
		for _, x := range []float64{18, 29} {
			add(x, 16, x+1, 17, 5, "pillar")
		}
	case "suburb":
		mapW, mapH = 46, 36
		mapTitle = "SUBURB / Duck Creek"
		mapDescription = "Quartier flottant, bungalows en menthe et corail, camion de crème glacée et canard géant. Les deux terrasses donnent sur le rond-point."
		spawns["T"] = grid(2, 6, 0, 4.6, 2, 0)
		spawns["CT"] = grid(44, 30, 0, -4.6, -2, 0)
		sites = []V{{20, 6}, {26, 30}}
		land(0, 4, 7, 32, "lawn")
		land(7, 1, 18, 35, "lawn")
		land(18, 0, 28, 36, "street")
		land(28, 1, 39, 35, "lawn")
		land(39, 4, 46, 32, "lawn")
		// Half-turn symmetry. Both porches face the circle. Each loft can
		// also be approached on foot from a separate backyard staircase.
		for side := 0; side < 2; side++ {
			put := func(x, z, X, Z, h float64, mat string) {
				if side == 1 {
					add(46-X, 36-Z, 46-x, 36-z, h, mat)
				} else {
					add(x, z, X, Z, h, mat)
				}
			}
			paint := "mint"
			if side == 1 {
				paint = "coral"
			}
			put(7, 9, 15, 9.5, 3, paint)
			put(7, 17.5, 15, 18, 3, paint)
			for _, x := range []float64{7, 14.5} {
				put(x, 9.5, x+.5, 12, 3, paint)
				put(x, 15, x+.5, 17.5, 3, paint)
			}
			put(7, 9, 15, 18, 3.32, "bridge")
			for n := 0; n < 10; n++ {
				a := float64(n) * .65
				put(9, 2.5+a, 12, 3.15+a, float64(n+1)*.302, "step")
			}
			put(15, 9, 17, 12, 3.32, "bridge")
			put(7, 23, 12, 26, 2.35, "shed")
			put(11, 29, 16, 30, 1.35, "hedge")
			put(7, 18, 7.35, 21, 1.36, "board")
			put(11, 12, 11.35, 15, 2.34, "glass")
			put(16, 19, 17, 24, 1.3, "hedge")
			put(19, 10, 21.5, 14, 2.3, "van")
			put(22, 4, 25, 5, 1.18, "crate")
			put(5, 28, 5.8, 28.8, 3.8, "blossom")
			put(16, 5, 16.8, 5.8, 3.8, "blossom")
			put(13, 22, 13.8, 22.8, 1.3, "cell")
			put(18, 26, 18.3, 26.3, 2.7, "lamp")
		}
		add(21, 16, 25, 20, 2.82, "duck")
	case "harbor":
		mapW, mapH = 54, 64
		mapTitle = "HARBOR / Tidebreaker"
		mapDescription = "Deux quais, un cargo amarré et six passerelles au-dessus de l’eau. La coursive en hauteur traverse le pont du navire."
		spawns["T"] = grid(5, 3, 6.4, 0, 0, 2)
		spawns["CT"] = grid(49, 61, -6.4, 0, 0, -2)
		spawnYaw["T"], spawnYaw["CT"] = 0, math.Pi
		sites = []V{{13, 32}, {41, 32}}
		land(0, 0, 48, 13, "quay")
		land(6, 51, 54, 64, "quay")
		for _, x := range []float64{6, 21, 39} {
			land(x, 13, x+6, 23, "pier")
		}
		for _, x := range []float64{9, 27, 42} {
			land(x, 41, x+6, 51, "pier")
		}
		land(3, 23, 47, 41, "deck")
		land(47, 25, 50, 39, "deck")
		land(50, 28, 52, 36, "deck")
		add(7, 9, 7.55, 20, 2.8, "containerRed")
		add(10.45, 9, 11, 20, 2.8, "containerRed")
		add(14, 7, 20, 10, 2.75, "containerBlue")
		add(28, 8, 36, 11, 2.75, "containerRed")
		add(39, 7, 41, 10, 1.15, "crate")
		add(3, 7, 5, 10, 1.3, "crate")
		add(21, 16, 23.7, 16.3, 2.35, "glass")
		add(23.7, 16, 27, 16.3, 2.35, "door")
		add(3.5, 26, 7, 38, 6.3, "wheelhouse")
		add(15, 24, 19, 28, 2.7, "containerBlue")
		add(13, 36, 21, 39, 2.7, "containerRed")
		add(32, 24, 38, 27, 2.7, "containerRed")
		add(35, 36, 39, 40, 2.7, "containerBlue")
		add(43, 27, 45, 28.8, 1.2, "crate")
		span(16, 30, 22, 4, false)
		add(30.2, 34.7, 33, 35, 1.28, "board")
		add(23, 25, 25, 27, 1.2, "crate")
		add(42, 44, 44.2, 44.3, 1.35, "board")
		add(12, 53, 20, 56, 2.75, "containerRed")
		add(24, 53, 28, 56, 1.2, "crate")
		add(34, 54, 41, 57, 2.75, "containerBlue")
		add(45, 52, 49, 52.3, 1.25, "board")
		pod(20.7, 26)
		pod(21.6, 28.7)
		pod(34, 37)
		pod(13.1, 9)
		pod(29, 54)
		lamp(12.6, 12)
		lamp(42, 52)
		lamp(47, 34)
	case "pit":
		mapW, mapH = 32, 30
		mapTitle = "THE PIT / Skywalk"
		mapDescription = "Toits décalés, vide central et triple accès à la passerelle. Boucle courte au-dessus de la ville."
		spawns["T"] = grid(2, 4, 0, 3.8, 1.6, 0)
		spawns["CT"] = grid(30, 26, 0, -3.8, -1.6, 0)
		sites = []V{{19.8, 4.5}, {16, 25}}
		land(0, 2, 9, 27, "roof")
		land(23, 3, 32, 28, "roof")
		land(9, 0, 23, 9, "roof")
		land(9, 21, 23, 30, "roof")
		land(9, 13, 23, 17, "grate")
		land(12, 9, 18, 13, "roof")
		land(14, 17, 18, 21, "roof")
		span(5, 13, 22, 4, false)
		// Third entrance to the Skywalk. Keep a street-level bypass on its west side.
		for i := 0; i < 10; i++ {
			z := 2.5 + float64(i)*.65
			add(13.8, z, 17.4, z+.65, float64(i+1)*.3, "step")
		}
		add(13.8, 9, 17.4, 13, 3.3, "bridge")
		add(5, 6, 8, 10, 2.4, "vent")
		add(24, 20, 27, 24, 2.4, "vent")
		add(7, 20, 10, 23, 1.3, "crate")
		add(22, 7, 25, 10, 1.3, "crate")
		add(18, 7, 22, 7.3, 1.4, "board")
		add(10, 22.7, 14, 23, 1.4, "board")
		pod(6, 19)
		pod(26, 11)
		lamp(10, 13.5)
		lamp(22, 16.5)
	case "desert":
		mapW, mapH = 68, 37
		mapTitle = "DUNES / Switchback"
		mapDescription = "Canyon en S, viaduc de pierre et raccourci à travers les ruines. Les falaises découpent le terrain."
		spawns["T"] = grid(3, 4, 0, 3.2, 2, 0)
		spawns["CT"] = grid(65, 33, 0, -3.2, -2, 0)
		sites = []V{{17, 25}, {51, 11}}
		land(0, 0, 11, 24, "sand")
		land(11, 3, 25, 31, "sand")
		land(25, 10, 32, 37, "sand")
		land(32, 3, 39, 34, "path")
		land(39, 0, 45, 26, "sand")
		land(45, 6, 57, 34, "sand")
		land(57, 13, 68, 37, "sand")
		courtyard(12, 8, 27, 13, 3.6, "sandstone")
		add(7, 14, 15, 18, 5, "rock")
		add(16, 18, 24, 21, 3.3, "rock")
		add(23, 23, 27, 29, 5.8, "rock")
		add(28, 10, 32, 15, 4.5, "rock")
		add(37, 21, 41, 26, 4.2, "rock")
		add(43, 15, 51, 18, 4.8, "rock")
		add(50, 20, 61, 24, 5.5, "rock")
		add(54, 10, 56.5, 15, 3.2, "sandstone")
		span(33, 6, 25, 3.4, true)
		add(27, 17, 33, 20, 3.3, "bridge")
		add(26.2, 16.8, 27, 20.2, 3.3, "rock")
		add(29, 16.5, 29.7, 17, 3.2, "pierStone")
		add(29, 20, 29.7, 20.5, 3.2, "pierStone")
		add(17, 15, 19, 17, 1.2, "crate")
		add(43, 20, 45, 22, 1.3, "crate")
		add(50, 27, 53, 29, 1.35, "crate")
		add(25, 17, 25.3, 20, 2.3, "board")
		add(9, 6, 9.3, 10, 1.4, "board")
		pod(20, 16)
		pod(49, 26)
		pod(46.4, 26.7)
		lamp(14, 14)
		lamp(46, 14)
	case "garden":
		mapW, mapH = 46, 46
		mapTitle = "GARDEN / Lotus"
		mapDescription = "Quatre jardins reliés par un cloître suspendu. Bassins, serres vitrées et chemins à travers les haies."
		spawns["T"] = grid(3, 3, 2.35, 0, 0, 2)
		spawns["CT"] = grid(43, 43, -2.35, 0, 0, -2)
		spawnYaw["T"], spawnYaw["CT"] = math.Pi/4, -3*math.Pi/4
		sites = []V{{9, 35}, {37, 11}}
		land(0, 0, 18, 18, "grass")
		land(28, 28, 46, 46, "grass")
		land(1, 28, 18, 45, "grass")
		land(28, 1, 45, 18, "grass")
		land(18, 6, 28, 12, "path")
		land(18, 34, 28, 40, "path")
		land(6, 18, 12, 28, "path")
		land(34, 18, 40, 28, "path")
		land(18, 14, 28, 32, "stone")
		land(20, 12, 26, 14, "path")
		land(20, 32, 26, 34, "path")
		land(14, 18, 18, 28, "stone")
		land(12, 21, 14, 25, "path")
		land(32, 21, 34, 25, "path")
		land(28, 18, 32, 28, "stone")
		span(9, 6.3, 28, 3.4, false)
		span(21, 14, 18, 4, true)
		// The east and west entrances remain open at ground level.
		add(4, 11, 8, 14, 1.45, "hedge")
		add(9, 10, 11, 16, 1.65, "hedge")
		add(35, 30, 37, 36, 1.65, "hedge")
		add(38, 32, 42, 35, 1.45, "hedge")
		add(12, 30, 16, 32, 1.55, "hedge")
		add(30, 14, 34, 16, 1.55, "hedge")
		add(14.6, 12, 16.6, 14, 1, "crate")
		add(30, 32, 32, 34, 1, "crate")
		for _, q := range []V{{3, 8}, {7, 6.5}, {40, 4}, {41, 15}, {5, 31}, {5, 41}, {38, 39}, {43, 33}} {
			add(q.X-.35, q.Z-.35, q.X+.35, q.Z+.35, 4.2, "blossom")
		}
		add(16, 16, 18, 17.6, 3.5, "column")
		add(28, 28.4, 30, 30, 3.5, "column")
		add(16, 28, 17.6, 30, 3.5, "column")
		add(28.4, 16, 30, 18, 3.5, "column")
		add(7, 23, 10, 23.25, 1.35, "board")
		add(36, 22.75, 39, 23, 1.35, "board")
		lamp(17, 15)
		lamp(29, 31)
		pod(12.8, 14.2)
		pod(33, 31.6)
	case "highlands":
		mapW, mapH = 86, 68
		mapTitle = "HIGHLANDS / Rift"
		mapDescription = "Crête sur deux niveaux, ravin glaciaire et sentiers qui bifurquent autour des ruines."
		spawns["T"] = grid(4, 9, 0, 4.5, 2, 0)
		spawns["CT"] = grid(82, 59, 0, -4.5, -2, 0)
		sites = []V{{60, 15}, {28, 53}}
		land(0, 4, 12, 57, "grass")
		land(12, 0, 26, 64, "grass")
		land(26, 6, 37, 68, "grass")
		land(37, 9, 49, 18, "stone")
		land(37, 29, 49, 39, "path")
		land(37, 51, 49, 58, "stone")
		land(49, 0, 64, 62, "grass")
		land(64, 6, 75, 68, "grass")
		land(75, 15, 86, 65, "grass")
		span(21, 31, 44, 6, false)
		for _, x := range []float64{35, 51} {
			for _, z := range []float64{31.3, 36.7} {
				add(x-.48, z-.3, x+.48, z+.3, 2.98, "pierStone")
			}
		}
		for _, q := range []V{{11, 26}, {19, 31}, {23, 48}, {30, 17}, {30, 60}, {34, 54}, {54, 6}, {61, 31}, {57, 38}, {68, 27}, {74, 42}, {76, 54}} {
			add(q.X-.3, q.Z-.3, q.X+.3, q.Z+.3, 5.9, "fir")
		}
		add(14, 11, 24, 15, 4.6, "rock")
		add(21, 15, 24, 20, 4.3, "rock")
		add(29, 20, 34, 26, 2.4, "rock")
		add(51, 41, 57, 46, 3.7, "rock")
		add(60, 49, 67, 56, 4.9, "rock")
		add(66, 44, 71, 51, 5.8, "rock")
		add(15, 39, 20, 45, 3.3, "sandstone")
		add(20, 44, 25, 45, 3.3, "sandstone")
		add(25, 44, 29, 45, 2.8, "door")
		add(59, 22, 63, 27, 3.4, "sandstone")
		add(63, 22, 67, 23, 2.25, "glass")
		add(67, 22, 72, 23, 3.35, "sandstone")
		add(34, 9, 36, 13, 1.2, "crate")
		add(50, 54, 53, 57, 1.25, "crate")
		add(16, 28, 19, 30, 1.3, "crate")
		add(30, 48, 34, 50, 1.4, "board")
		add(52, 15, 54, 20, 1.35, "board")
		add(70, 31, 73, 34, 1.2, "crate")
		pod(33, 14)
		pod(54, 53)
		lamp(35, 38)
		lamp(51, 30)
	default:
		mapName = "coast"
		mapW, mapH = 52, 42
		mapTitle = "COSTA / Bellavista"
		mapDescription = "Bourg en bord de mer, terrasses, cours traversantes et pont piéton au-dessus du marché."
		spawns["T"] = grid(3, 11, 0, 4, 2, 0)
		spawns["CT"] = grid(49, 31, 0, -4, -2, 0)
		sites = []V{{39, 8}, {40, 34}}
		land(0, 0, 8, 35, "stone")
		land(8, 4, 20, 41, "stone")
		land(20, 0, 32, 37, "path")
		land(32, 4, 45, 42, "stone")
		land(45, 7, 52, 36, "stone")
		courtyard(8, 7, 18, 13, 4.4, "plaster")
		courtyard(35, 23, 44, 28, 3.6, "plaster")
		add(8, 26, 16, 34, 5.5, "blue")
		add(21, 2, 26, 13, 5.2, "plaster")
		add(28, 24, 32, 36, 4.6, "blue")
		add(35, 14, 45, 18, 5.6, "plaster")
		add(17, 27, 22, 30, 2.4, "stone")
		span(12, 19, 21, 3.5, false)
		// The market balcony wraps a corner, with two open stalls below.
		add(18.5, 22.5, 26.5, 26, 3.3, "bridge")
		for _, x := range []float64{18.8, 26.2} {
			for _, z := range []float64{19.3, 25.7} {
				add(x-.23, z-.23, x+.23, z+.23, 2.98, "pierStone")
			}
		}
		add(22, 15, 25, 18, 1.3, "crate")
		add(30, 7, 32, 10, 1.15, "crate")
		add(42, 5, 44, 7, 1.15, "crate")
		add(35, 31, 37, 33, 1.3, "crate")
		add(33, 24, 33.25, 28, 2.45, "board")
		add(12, 15, 14, 16.4, .8, "planter")
		add(43, 29, 45, 30.4, .8, "planter")
		pod(21, 16)
		pod(34, 32)
		lamp(18, 13.4)
		lamp(34.5, 23)
	}
	// Compress identical void runs over consecutive rows to keep collision cheap.
	gaps := map[[2]int]int{}
	for j := 0; j < mapH; j++ {
		inside := func(i int) bool {
			for _, z := range zones {
				if math.Abs(float64(i)+.5-z[0].(float64)) < z[2].(float64)/2 && math.Abs(float64(j)+.5-z[1].(float64)) < z[3].(float64)/2 {
					return true
				}
			}
			return false
		}
		for i := 0; i < mapW; {
			if inside(i) {
				i++
				continue
			}
			lo := i
			for i < mapW && !inside(i) {
				i++
			}
			key := [2]int{lo, i}
			if k, ok := gaps[key]; ok && walls[k].Z+walls[k].D*.5 == float64(j) {
				walls[k].D++
				walls[k].Z += .5
			} else {
				gaps[key] = len(walls)
				add(float64(lo), float64(j), float64(i), float64(j+1), 32, "void")
			}
		}
	}
	w, h := float64(mapW), float64(mapH)
	add(-1, -1, w+1, 0, .18, "rim")
	add(-1, h, w+1, h+1, .18, "rim")
	add(-1, 0, 0, h, .18, "rim")
	add(w, 0, w+1, h, .18, "rim")
	geometry = buildGrid()
	upper = make([]float64, mapW*mapH)
	walk = make([]bool, mapW*mapH)
	for i := range walk {
		x, z := float64(i%mapW)+.5, float64(i/mapW)+.5
		for _, j := range nearWalls(x, z) {
			w := walls[j]
			if (materials[j] == "step" || materials[j] == "bridge") && math.Abs(x-w.X) <= w.W*.5+.001 && math.Abs(z-w.Z) <= w.D*.5+.001 {
				upper[i] = math.Max(upper[i], w.H)
			}
		}
		walk[i] = !blocked(float64(i%mapW)+.5, float64(i/mapW)+.5, .45)
	}
	if name == "opera" {
		geometry.theatre = buildTheatreGraph()
	} else {
		geometry.lanes = buildLanes()
	}
}
