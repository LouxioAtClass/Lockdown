package main

import "testing"

var routeResult []V
var groundResult float64

func BenchmarkRotation(b *testing.B) {
	initRooms("coast")
	defer activate("coast")
	for _, id := range []string{"coast", "desert", "garden", "harbor", "highlands", "pit", "suburb", "relay", "opera"} {
		activate(id)
		b.Run(id+"/route", func(b *testing.B) {
			a, z := spawns["T"], spawns["CT"]
			b.ReportAllocs()
			for i := 0; i < b.N; i++ {
				routeResult = route(a[i%len(a)], z[i%len(z)])
			}
		})
		b.Run(id+"/ground", func(b *testing.B) {
			var samples [1024]V
			for i := range samples {
				samples[i] = V{float64(i*73%mapW) + .31, float64(i*23%mapH) + .59}
			}
			b.ResetTimer()
			for i := 0; i < b.N; i++ {
				v := samples[i&1023]
				groundResult = groundHeight(v.X, v.Z)
			}
		})
	}
}
