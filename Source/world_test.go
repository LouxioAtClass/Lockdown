package main

import "testing"

func TestWorldBuildingPassages(t *testing.T) {
	defer configureMap("coast")
	for _, tc := range []struct {
		name                 string
		x, start, end, wallX float64
	}{
		{"coast", 13, 6, 14, 9.5}, {"coast", 39.5, 22, 29, 37}, {"desert", 19.5, 7, 14, 15}, {"harbor", 9, 8, 21, 7.25},
	} {
		configureMap(tc.name)
		for z := tc.start; z <= tc.end; z += .125 {
			if blocked(tc.x, z, .34) {
				t.Fatalf("%s passage blocked at %.2f, %.2f", tc.name, tc.x, z)
			}
		}
		if len(route(V{tc.x, tc.start}, V{tc.x, tc.end})) == 0 {
			t.Fatalf("%s bot route blocked", tc.name)
		}
		if d := wallRay(Vec{tc.x, 1.5, tc.start}, Vec{0, 0, 1}, tc.end-tc.start); d < tc.end-tc.start-.001 {
			t.Fatalf("%s ray obstructed: %v", tc.name, d)
		}
		if !blocked(tc.wallX, (tc.start+tc.end)/2, .34) && tc.name == "harbor" {
			t.Fatal("missing cargo side collision")
		}
		if tc.name != "harbor" && wallRay(Vec{tc.wallX, 1.5, tc.start}, Vec{0, 0, 1}, tc.end-tc.start) >= tc.end-tc.start-.001 {
			t.Fatal("missing courtyard wall collision")
		}
	}
}
