package main

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
)

// The Go encoder caches a struct's field metadata. Keeping this descriptor
// typed avoids rebuilding and sorting a map of boxed fields every tick.
type roomSnapshot struct {
	Type       string         `json:"type"`
	Paused     bool           `json:"paused"`
	Epoch      int            `json:"epoch"`
	Host       string         `json:"host"`
	BotTarget  int            `json:"botTarget"`
	Difficulty string         `json:"difficulty"`
	Rules      MatchRules     `json:"rules"`
	Mode       string         `json:"mode"`
	Time       float64        `json:"time"`
	Phase      string         `json:"phase"`
	Round      int            `json:"round"`
	EndAt      float64        `json:"endAt"`
	Score      map[string]int `json:"score"`
	Bomb       M              `json:"bomb"`
	RoundText  string         `json:"roundText"`
	Players    []actorState   `json:"players"`
	Broken     []int          `json:"broken"`
	Drops      []Drop         `json:"drops"`
	Utility    []Utility      `json:"utility"`
	History    []M            `json:"history"`
	Votes      map[string]int `json:"votes"`
	Goal       int            `json:"goal"`
}

// Reuse encoder space while holding the room lock. Only complete, separately
// owned websocket frames ever cross into the socket writer goroutine.
type snapshotScratch struct {
	bytes.Buffer
	encoder *json.Encoder
	header  roomSnapshot
	private privateState
}

func (s *snapshotScratch) writeJSON(v any) bool {
	if s.encoder == nil {
		s.encoder = json.NewEncoder(&s.Buffer)
	}
	if s.encoder.Encode(v) != nil {
		return false
	}
	s.Truncate(s.Len() - 1) // Encoder appends a line feed.
	return true
}
func (s *snapshotScratch) release() {
	s.header = roomSnapshot{}
	s.private = privateState{}
	if s.Cap() > 128<<10 {
		*s = snapshotScratch{}
	} else {
		s.Reset()
	}
}

// Two slots cover the normal case plus one overlapping write. A slow client
// can never block the simulation waiting for a free slot. The socket owns
// the frame until Write returns, even when other players have left.
func (p *Peer) packSnapshot(data []byte) []byte {
	header := 2
	if len(data) >= 126 {
		header = 4
	}
	if len(data) > 65535 {
		header = 10
	}
	size := len(data) + header
	var msg []byte
	select {
	case msg = <-p.spare:
	default:
	}
	if cap(msg) < size {
		capacity := size
		if p.spare != nil && size <= 65536 {
			capacity = (size + 1023) &^ 1023
		}
		msg = make([]byte, size, capacity)
	} else {
		msg = msg[:size]
	}
	msg[0] = 129
	switch header {
	case 2:
		msg[1] = byte(len(data))
	case 4:
		msg[1] = 126
		binary.BigEndian.PutUint16(msg[2:4], uint16(len(data)))
	case 10:
		msg[1] = 127
		binary.BigEndian.PutUint64(msg[2:10], uint64(len(data)))
	}
	copy(msg[header:], data)
	return msg
}
func (p *Peer) recycle(msg []byte) {
	if cap(msg) < 1024 || cap(msg) > 65536 {
		return
	}
	select {
	case p.spare <- msg[:0]:
	default:
	}
}
