package main

import (
	"math"
	"sync"
)

// The height transitions between tiles never change during play. Only
// ground destinations consult the current room's door / destruction mask.
// Keep the original east, west, south, north order for tied shortest paths.
type laneSet struct {
	to    [8]uint16
	count uint8
}

func buildLanes() []laneSet {
	n := len(walk)
	// Max catalogue size 86 x 68 x 2. Guard against silent truncation.
	if n > 32768 {
		panic("navigation grid exceeds 16-bit indices")
	}
	size := n
	for _, h := range upper {
		if h > 0 {
			size = 2 * n
			break
		}
	}
	lanes := make([]laneSet, size)
	for v := range lanes {
		h := 0.
		i := v % n
		if v >= n {
			h = upper[i]
			if h == 0 {
				continue
			}
		}
		edges := &lanes[v]
		for _, j := range [4]int{i + 1, i - 1, i + mapW, i - mapW} {
			if j < 0 || j >= n || absDiff(i%mapW, j%mapW) > 1 {
				continue
			}
			if h <= .61 {
				edges.to[edges.count] = uint16(j)
				edges.count++
			}
			if upper[j] > 0 && math.Abs(h-upper[j]) <= .61 {
				edges.to[edges.count] = uint16(j + n)
				edges.count++
			}
		}
	}
	return lanes
}

// Searches own their scratch until reconstruction completes. Returned
// waypoints never alias a pooled queue or a different bot's path.
type laneSearch struct{ prev, queue []int }

var searches = sync.Pool{New: func() any { return &laneSearch{} }}

func floodLanes(start, end int) *laneSearch {
	grid := currentGrid()
	if grid.lanes == nil {
		grid.lanes = buildLanes()
	}
	edges := grid.lanes
	b := searches.Get().(*laneSearch)
	if cap(b.prev) < len(edges) {
		b.prev = make([]int, len(edges))
		b.queue = make([]int, 0, len(edges))
	} else {
		b.prev = b.prev[:len(edges)]
		clear(b.prev)
		b.queue = b.queue[:0]
	}
	b.prev[start] = start + 1
	b.queue = append(b.queue, start)
	n := len(walk)
	for head := 0; head < len(b.queue); head++ {
		v := b.queue[head]
		e := &edges[v]
		for _, k := range e.to[:e.count] {
			j := int(k)
			if b.prev[j] != 0 || j < n && !walk[j] {
				continue
			}
			b.prev[j] = v + 1
			if j == end {
				return b
			}
			b.queue = append(b.queue, j)
		}
	}
	return b
}
func lanePath(start, end int, buf []V) []V {
	if start < 0 || end < 0 || start == end {
		return nil
	}
	b := floodLanes(start, end)
	defer searches.Put(b)
	if b.prev[end] == 0 {
		return nil
	}
	count := 0
	for i := end; i != start; i = b.prev[i] - 1 {
		count++
	}
	if cap(buf) < count {
		buf = make([]V, count)
	} else {
		buf = buf[:count]
	}
	for i := end; i != start; i = b.prev[i] - 1 {
		t := i % len(walk)
		count--
		buf[count] = V{float64(t%mapW) + .5, float64(t/mapW) + .5}
	}
	return buf
}
