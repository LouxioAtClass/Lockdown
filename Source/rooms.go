package main

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"math"
	"net/http"
	"strings"
	"time"
)

// All game operations run under g.mu. Map data is immutable after construction;
// the active map is selected before each room operation. No room shares players/events.
type mapData struct {
	grid        *spatialGrid
	walls       []Wall
	materials   []string
	sites       []V
	walk        []bool
	upper       []float64
	w, h        int
	spawns      map[string][]V
	yaw         map[string]float64
	description string
	zones       [][]any
	title       string
}
type Room struct {
	id, name, mapID string
	game            *Game
	lastOccupied    time.Time
}

var maps map[string]mapData
var rooms map[string]*Room

func compatibleMap(id, mode string) bool {
	_, exists := maps[id]
	return exists && ((id == "opera" || id == "relay") == (mode == "zombies"))
}
func initRooms(defaultMap string) {
	maps = map[string]mapData{}
	for _, id := range []string{"coast", "desert", "harbor", "garden", "pit", "highlands", "suburb", "relay", "opera"} {
		configureMap(id)
		maps[id] = mapData{geometry, walls, materials, sites, walk, upper, mapW, mapH, spawns, spawnYaw, mapDescription, zones, mapTitle}
	}
	g.mode = "bomb"
	if !compatibleMap(defaultMap, g.mode) {
		defaultMap = "coast"
	}
	rooms = map[string]*Room{"default": {"default", "Partie rapide", defaultMap, &g, time.Now()}}
	activate(defaultMap)
}
func activate(id string) {
	activeDestruction = nil
	geometry = maps[id].grid
	if mapName == id {
		walk = maps[id].walk
		upper = maps[id].upper
		return
	}
	m := maps[id]
	upper = m.upper
	walls, materials, sites, walk, mapTitle, mapName = m.walls, m.materials, m.sites, m.walk, m.title, id
	mapW, mapH, spawns, spawnYaw, mapDescription, zones = m.w, m.h, m.spawns, m.yaw, m.description, m.zones
}
func findRoom(id string) *Room {
	if id == "" {
		id = "default"
	}
	return rooms[id]
}
func totalPeers() int {
	n := 0
	for _, r := range rooms {
		n += len(r.game.peers)
	}
	return n
}
func tickRooms() {
	for id, r := range rooms {
		if r.game.humans() > 0 {
			r.lastOccupied = time.Now()
		}
		if id != "default" && time.Since(r.lastOccupied) > 60*time.Second {
			for peer := range r.game.peers {
				if peer.conn != nil {
					peer.conn.Close()
				}
			}
			delete(rooms, id)
			continue
		}
		if len(r.game.peers) > 0 || len(r.game.players) > 0 {
			activateRoom(r)
			if r.game.phase == "match" && r.game.clock() >= r.game.end && r.game.ready() {
				next := r.game.nextMap(r.mapID)
				if next != r.mapID {
					r.mapID = next
					r.game.resetProps()
					r.game.crateDamage = nil
					activateRoom(r)
					for peer := range r.game.peers {
						sendMap(peer, "mapChange", "")
					}
				}
			}
			r.game.tick()
		}
	}
}
func roomInfo(r *Room) M {
	return M{"remix": r.game.remix, "id": r.id, "name": r.name, "map": r.mapID, "mode": r.game.mode, "humans": r.game.humans(), "bots": r.game.target, "phase": r.game.phase, "goal": r.game.goal(), "duration": r.game.liveTime(), "difficulty": r.game.difficulty, "arcade": r.game.arcade, "private": r.game.private, "rules": r.game.rules}
}
func lobbyAPI(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	if r.Method == "GET" {
		g.mu.Lock()
		list := make([]M, 0, len(rooms))
		for _, room := range rooms {
			list = append(list, roomInfo(room))
		}
		g.mu.Unlock()
		json.NewEncoder(w).Encode(list)
		return
	}
	if r.Method != "POST" {
		http.Error(w, "Method not allowed", 405)
		return
	}
	// Reject cross-origin browser submissions to the LAN server.
	if origin := r.Header.Get("Origin"); origin != "" && origin != "http://"+r.Host && origin != "https://"+r.Host {
		http.Error(w, "Origin refused", 403)
		return
	}
	var v struct {
		Remix                                 bool
		Name, Map, Mode, Difficulty, Password string
		Bots, Goal, Duration                  int
		Arcade                                bool
		Rules                                 MatchRules
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&v) != nil {
		http.Error(w, "Paramètres invalides", 400)
		return
	}
	if !compatibleMap(v.Map, v.Mode) {
		http.Error(w, "Carte indisponible pour ce mode", 400)
		return
	}
	if v.Mode != "bomb" && v.Mode != "elimination" && v.Mode != "tdm" && v.Mode != "ffa" && v.Mode != "gungame" && v.Mode != "instagib" && v.Mode != "chamber" && v.Mode != "zombies" {
		http.Error(w, "Mode inconnu", 400)
		return
	}
	if v.Difficulty != "easy" && v.Difficulty != "hard" && v.Difficulty != "normal" && v.Difficulty != "training" {
		v.Difficulty = "easy"
	}
	name := trim(strings.TrimSpace(v.Name), 32)
	if name == "" {
		name = "Partie personnalisée"
	}
	g.mu.Lock()
	defer g.mu.Unlock()
	if len(rooms) >= 8 {
		http.Error(w, "Limite de 8 lobbies atteinte", 503)
		return
	}
	var key [6]byte
	if _, err := rand.Read(key[:]); err != nil {
		http.Error(w, "Erreur interne", 500)
		return
	}
	id := hex.EncodeToString(key[:])
	for rooms[id] != nil {
		if _, err := rand.Read(key[:]); err != nil {
			http.Error(w, "Erreur interne", 500)
			return
		}
		id = hex.EncodeToString(key[:])
	}
	goal := max(1, min(16, v.Goal))
	duration := max(30, min(240, v.Duration))
	if v.Mode == "tdm" || v.Mode == "ffa" || v.Mode == "gungame" || v.Mode == "instagib" || v.Mode == "chamber" {
		goal = max(10, min(100, v.Goal))
		duration = max(60, min(900, v.Duration))
	}
	if v.Mode == "gungame" {
		goal = max(5, min(100, v.Goal))
		if v.Goal == 0 {
			goal = 8
		}
	}
	game := &Game{peers: map[*Peer]bool{}, phase: "waiting", score: map[string]int{"T": 0, "CT": 0}, bomb: Bomb{state: "none"}, target: max(0, min(5, v.Bots)), winTarget: goal, buySeconds: 5, roundSeconds: duration, difficulty: v.Difficulty, mode: v.Mode, remix: v.Remix && v.Mode == "zombies", arcade: v.Arcade && v.Mode == "tdm", rules: normalizeRules(v.Rules, v.Mode)}
	if game.undead() {
		game.target = 0
		game.difficulty = "normal"
		game.rules = normalizeRules(MatchRules{}, v.Mode)
	}
	if len(v.Password) > 64 {
		http.Error(w, "Mot de passe trop long", 400)
		return
	}
	if v.Password != "" {
		game.private = true
		game.passwordHash = sha256.Sum256([]byte(v.Password))
	}
	room := &Room{id, name, v.Map, game, time.Now()}
	rooms[id] = room
	w.WriteHeader(201)
	json.NewEncoder(w).Encode(roomInfo(room))
}
func (g *Game) dmEquip(p *Player) {
	p.money = 16000
	p.armor = 100
	if p.primary == "" && p.bot {
		p.primary = "rifle"
	}
	if p.primary != "" {
		p.weapon = p.primary
		p.guns[p.primary] = newGun(p.primary)
	}
}
func (g *Game) dmSpawn(p *Player) {
	// Choose the team spawn with the greatest distance to living opponents.
	best, score := 0, -1.
	for i := 0; i < len(spawns[p.team]); i++ {
		q := &Player{team: p.team}
		spawn(q, i)
		if blocked(q.X, q.Z, .34) {
			continue
		}
		v := 100.
		for _, other := range g.players {
			if other == p || !other.alive {
				continue
			}
			d := dist(q.V, other.V)
			if other.team == p.team {
				if d < .8 {
					v = -1
				}
			} else {
				v = math.Min(v, d)
			}
		}
		if v > score {
			best, score = i, v
		}
	}
	spawn(p, best)
	g.dmEquip(p)
	g.randomLoadout(p)
	p.protectedUntil = g.clock() + g.spawnProtection()
}
func (g *Game) dmFinish() {
	winner := "T"
	if g.score["CT"] > g.score["T"] {
		winner = "CT"
	}
	g.roundText = "ATTAQUANTS — victoire"
	if winner == "CT" {
		g.roundText = "DÉFENSEURS — victoire"
	}
	if g.score["T"] == g.score["CT"] {
		g.roundText = "ÉGALITÉ"
	}
	g.phase = "match"
	g.end = g.clock() + matchVoteSeconds
	g.emit("result", M{"why": g.roundText})
}
