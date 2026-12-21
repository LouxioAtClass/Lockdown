package main

import (
	"net"
	"sort"
)

const matchVoteSeconds = 20

// Lobby-local votes and bans are deliberately ephemeral; no external accounts.
func (g *Game) vote(p *Player, id string) {
	if p == nil || p.bot || g.phase != "match" {
		return
	}
	if !compatibleMap(id, g.mode) {
		return
	}
	if g.mapVotes == nil {
		g.mapVotes = map[string]string{}
	}
	g.mapVotes[p.id] = id
}
func (g *Game) voteCounts() map[string]int {
	out := map[string]int{}
	for _, p := range g.players {
		if !p.bot {
			if id := g.mapVotes[p.id]; compatibleMap(id, g.mode) {
				out[id]++
			}
		}
	}
	return out
}
func (g *Game) nextMap(current string) string {
	counts := g.voteCounts()
	best := current
	score := counts[current]
	keys := []string{}
	for id := range counts {
		keys = append(keys, id)
	}
	sort.Strings(keys)
	for _, id := range keys {
		if counts[id] > score {
			best = id
			score = counts[id]
		}
	}
	return best
}
func peerIP(p *Peer) string {
	if p == nil || p.conn == nil {
		return ""
	}
	host, _, err := net.SplitHostPort(p.conn.RemoteAddr().String())
	if err != nil {
		return ""
	}
	if ip := net.ParseIP(host); ip != nil {
		return ip.String()
	}
	return ""
}
func (g *Game) banned(p *Peer) bool { ip := peerIP(p); return ip != "" && g.bans[ip] }
func (g *Game) moderate(peer *Peer, m M) {
	if peer.p == nil || peer.p != g.host() {
		return
	}
	kind := str(m, "type")
	if kind == "clearBans" {
		g.bans = nil
		send(peer, M{"type": "notice", "text": "Bannissements du lobby effacés."})
		return
	}
	for target := range g.peers {
		if target.p == nil || target == peer || target.p.id != str(m, "id") || target.conn == nil {
			continue
		}
		if kind == "banPlayer" {
			ip := peerIP(target)
			if ip == "" || ip == peerIP(peer) {
				send(peer, M{"type": "error", "text": "Impossible de bannir une adresse partagée avec l’hôte."})
				return
			}
			if g.bans == nil {
				g.bans = map[string]bool{}
			}
			if len(g.bans) >= 64 {
				send(peer, M{"type": "error", "text": "Limite de bannissements atteinte."})
				return
			}
			g.bans[ip] = true
		}
		target.conn.Close()
		return
	}
}

type CameraPose struct {
	X     float64 `json:"x"`
	Y     float64 `json:"y"`
	Z     float64 `json:"z"`
	Yaw   float64 `json:"yaw"`
	Pitch float64 `json:"pitch"`
}

func cameraPose(p *Player) CameraPose { return CameraPose{p.X, eye(p), p.Z, p.yaw, p.pitch} }
