package main

import (
	"math"
	"testing"
)

func BenchmarkPartyMovement(b *testing.B) {
	configureMap("suburb")
	defer configureMap("coast")
	p := Player{Grounded: true}
	m := M{"forward": true}
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if i%12 == 0 {
			p.V = V{3, 8}
			p.Grounded = true
			p.VY = 0
			p.Y = 0
			p.yaw = math.Pi / 2
		}
		physics(&p, m, false)
	}
}
func BenchmarkPartySight(b *testing.B) {
	configureMap("harbor")
	defer configureMap("coast")
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		visible(V{float64(i%40) + 3, 5}, V{24, 56})
	}
}
