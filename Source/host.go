package main

// The first connected human controls this lobby. Ownership follows the oldest
// remaining human when the host disconnects. Never trust a client-supplied ID.
func (g *Game) host() *Player {
	for _, p := range g.players {
		if !p.bot {
			return p
		}
	}
	return nil
}
func (g *Game) ready() bool {
	if g.humans() == 0 {
		return false
	}
	if g.undead() {
		return true
	}
	if g.target > 0 {
		return true
	}
	if g.solo() {
		return g.humans() >= 2
	}
	return len(g.team("T")) > 0 && len(g.team("CT")) > 0
}
func (g *Game) hostCommand(peer *Peer, m M, t float64) {
	if peer.p == nil || peer.p != g.host() {
		send(peer, M{"type": "error", "text": "Seul l’hôte du lobby peut modifier la partie."})
		return
	}
	if t-g.lastHostChange < 2 {
		send(peer, M{"type": "error", "text": "Patiente avant de modifier la partie à nouveau."})
		return
	}
	switch str(m, "type") {
	case "configureBots":
		if g.undead() {
			return
		}
		n, ok := m["target"].(float64)
		difficulty := str(m, "difficulty")
		if !ok || n < 0 || n > 5 || n != float64(int(n)) || (difficulty != "easy" && difficulty != "normal" && difficulty != "hard" && difficulty != "training") {
			send(peer, M{"type": "error", "text": "Paramètres de bots invalides."})
			return
		}
		if int(n) == g.target && difficulty == g.difficulty {
			return
		}
		g.target = int(n)
		g.difficulty = difficulty
	case "restartMatch":
	default:
		return
	}
	g.lastHostChange = t
	// Restart consistently rather than awarding a victory for removing a bot.
	g.phase = "waiting"
	g.bomb = Bomb{state: "none"}
	g.events = nil
	g.drops = nil
	g.bots()
	if g.ready() {
		g.reset()
	} else {
		g.clearWaiting()
		g.epoch++
	}
	g.emit("notice", M{"text": "L’hôte a redémarré le match."})
	g.broadcast(t)
}
func (g *Game) clearWaiting() {
	g.resetProps()
	g.crateDamage = nil
	g.utility = nil
	g.mapVotes = nil
	g.phase = "waiting"
	g.end = 0
	g.round = 0
	g.drops = nil
	g.history = nil
	g.roundText = ""
	g.score = map[string]int{"T": 0, "CT": 0}
	g.bomb = Bomb{state: "none"}
	for _, p := range g.players {
		spawn(p, 0)
		p.alive = false
		p.input = nil
		p.money = 800
		p.kills = 0
		p.headshotKills = 0
		p.gunGameWeapon = ""
		p.gunGameRemaining = nil
		p.deaths = 0
		p.assists = 0
		p.bestStreak = 0
		p.primary = ""
		p.secondary = ""
		p.weapon = "pistol"
		p.armor = 0
		p.guns = map[string]*Gun{"pistol": newGun("pistol")}
	}
}
