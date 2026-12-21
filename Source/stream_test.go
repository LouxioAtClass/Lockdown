package main

import (
	"bytes"
	"encoding/json"
	"testing"
)

func TestSnapshotFrameSizesAndRecycling(t *testing.T) {
	peer := Peer{spare: make(chan []byte, 2)}
	for _, n := range []int{0, 125, 126, 127, 4096, 4095, 65535, 65536, 65537, 920} {
		data := bytes.Repeat([]byte{byte(n)}, n)
		msg := peer.packSnapshot(data)
		if !bytes.Equal(msg, frame(1, data)) {
			t.Fatalf("invalid length or data for %d", n)
		}
		peer.recycle(msg)
	}
}
func TestSnapshotQueueIsolation(t *testing.T) {
	g, a := theatre(t, false)
	b := g.make("Blue", "T", false)
	pa := &Peer{p: a, out: make(chan []byte, 4), spare: make(chan []byte, 2)}
	pb := &Peer{p: b, out: make(chan []byte, 4), spare: make(chan []byte, 2)}
	g.peers = map[*Peer]bool{pa: true, pb: true}
	a.money = 1717
	b.money = 44
	g.events = []M{{"type": "pickup", "id": a.id, "text": "only A"}}
	g.broadcast(11)
	a.money = 2222
	b.money = 33
	g.events = []M{{"type": "pickup", "id": b.id, "text": "only B"}}
	g.broadcast(12)
	for _, p := range []*Peer{pa, pb} {
		for i := 0; i < 2; i++ {
			msg := <-p.out
			var got struct {
				Time   float64
				You    inventoryState
				Horde  struct{ Wave json.RawMessage }
				Events []M
			}
			if msg[1] != 126 || json.Unmarshal(msg[4:], &got) != nil || len(got.Horde.Wave) == 0 {
				t.Fatal("malformed horde snapshot")
			}
			if got.You.ID != p.p.id || got.Time != 11+float64(i) {
				t.Fatal("already queued frame changed")
			}
			expected := []int{1717, 2222}
			if p == pb {
				expected = []int{44, 33}
			}
			if got.You.Money != expected[i] {
				t.Fatal("wrong private inventory")
			}
			want := (i == 0) == (p == pa)
			if (len(got.Events) > 0) != want || want && got.Events[0]["id"] != p.p.id {
				t.Fatal("event privacy")
			}
			p.recycle(msg)
		}
	}
}
func TestFloorShortcutsStayInsideGround(t *testing.T) {
	initRooms("coast")
	defer activate("coast")
	for name := range maps {
		activate(name)
		c := currentGrid().contacts
		for k, solid := range c.solidFloor {
			if !solid {
				continue
			}
			for _, dx := range []float64{0, .5, .999999} {
				for _, dz := range []float64{0, .5, .999999} {
					x, z := float64(k%c.width-2)+dx, float64(k/c.width-2)+dz
					if groundHeight(x, z) != 0 {
						t.Fatalf("invalid ground shortcut %s %v %v", name, x, z)
					}
				}
			}
		}
	}
}
func BenchmarkOperaWriteAndRecycle(b *testing.B) {
	g := crowdedTheatre(b)
	for p := range g.peers {
		p.spare = make(chan []byte, 2)
	}
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		g.broadcast(10)
		for p := range g.peers {
			p.recycle(<-p.out)
		}
	}
}
