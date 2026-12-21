package main

import (
	"bufio"
	"crypto/sha1"
	"crypto/sha256"
	"crypto/subtle"
	"embed"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"math/rand"
	"net"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"
)

//go:embed public/*
var assets embed.FS

type M = map[string]any
type V struct{ X, Z float64 }
type Wall struct{ X, Z, W, D, H float64 }

// Each arena has its own dimensions, routes, spawn areas and objectives.
var mapName, mapTitle string
var mapW, mapH int
var walls []Wall
var materials []string
var sites []V
var spawns map[string][]V
var spawnYaw map[string]float64
var mapDescription string
var zones [][]any

func init() { configureMap("coast") }
func mapPayload() M {
	var ws []any
	for i, w := range walls {
		ws = append(ws, []any{w.X, w.Z, w.W, w.D, w.H, materials[i], underside(materials[i], w.H)})
	}
	ss := []M{}
	for i, v := range sites {
		ss = append(ss, M{"id": string(rune('A' + i)), "x": v.X, "z": v.Z, "r": 3.5})
	}
	payload := M{"w": mapW, "h": mapH, "name": mapName, "title": mapTitle, "walls": ws, "sites": ss, "description": mapDescription, "zones": zones, "spawns": spawns, "spawnYaw": spawnYaw}
	if mapName == "opera" || mapName == "relay" {
		payload["stations"] = outlets()
		hints := make([][2]int, 0)
		for _, i := range currentGrid().gates {
			hints = append(hints, [2]int{i, gatePrice(walls[i])})
		}
		payload["gateHints"] = hints
	}
	return payload
}

type Weapon struct {
	cost                        int
	damage, head, rate          float64
	mag, reserve                int
	reload, spread, move, reach float64
	auto                        bool
}

var weapons = map[string]Weapon{
	"launcher": {3300, 132, 1, 0.9, 1, 5, 2.55, 0, 0.055, 37, false},
	"breach":   {1850, 28, 1.4, 1.45, 6, 30, 0.48, 0.085, 0.065, 28, false},
	"legacy":   {600, 36, 2.4, 4, 10, 40, 1.42, .005, .068, 65, false},
	"swift":    {450, 24, 2.25, 6.5, 17, 48, 1.18, 0.009, 0.052, 51, false},
	"warden":   {750, 52, 2.2, 2.65, 6, 24, 1.85, 0.006, 0.084, 70, false},
	"deagle":   {0, 100, 1, 2, 1, 0, 1, 0.003, 0.061, 90, false},
	"knife":    {0, 68, 1, 1.54, 1, 0, 1, 0, 0, 2.55, false},
	"pistol":   {0, 30, 2.65, 4.5, 7, 48, 1.32, 0.006, 0.063, 62, false},
	"smg":      {1250, 25, 2.05, 10, 30, 120, 1.63, 0.012, 0.048, 58, true},
	"rifle":    {2700, 35, 2.9, 8, 30, 90, 2.05, 0.004, 0.092, 88, true},
	"sniper":   {4200, 171, 1.75, 0.93, 5, 20, 2.75, 0.001, 0.18, 114, false},
	"compact":  {950, 21, 2.05, 12.6, 25, 96, 1.4, 0.016, 0.039, 49, true},
	"carbine":  {2450, 34, 2.8, 9, 30, 100, 1.78, 0.005, 0.077, 80, true},
	"marksman": {3100, 87, 1.92, 2.85, 10, 48, 2.12, 0.002, 0.125, 99, false},
	"heavy":    {3500, 32, 2.25, 8.75, 100, 120, 3.25, 0.013, 0.112, 83, true},
}

type Gun struct{ ammo, reserve int }
type Drop struct {
	ID      int     `json:"id"`
	Weapon  string  `json:"weapon"`
	X       float64 `json:"x"`
	Y       float64 `json:"y"`
	Z       float64 `json:"z"`
	Ammo    int     `json:"ammo"`
	Reserve int     `json:"reserve"`
}
type Player struct {
	hurtAt                  map[string]float64
	z                       survivor
	hat, glove, title, suit string
	styles                  map[string]string
	safe                    V
	gunGameWeapon           string
	gunGameRemaining        []string
	pendingFireUntil        float64
	pendingFireWeapon       string
	manualReload            string
	V
	Y, VX, VZ, VY                                                      float64
	Crouch, Grounded                                                   bool
	id, name, team, weapon, primary, secondary, kind                   string
	bot, alive, latch, pendingFire                                     bool
	yaw, pitch, lastInput, lastShot, reload, action, nextPath, botFire float64
	hp, armor, money, kills, deaths, assists, headshotKills            int
	seq, inputSeq                                                      float64
	roundKills, roundDamage, roundObjective                            int
	lastDrop, respawnAt, protectedUntil                                float64
	streak, bestStreak                                                 int
	input                                                              M
	guns                                                               map[string]*Gun
	damage                                                             map[string]int
	path                                                               []V
	ai                                                                 botBrain
	utility                                                            map[string]int
	lastUtility, flashUntil                                            float64
	speedScale, gravityScale                                           float64
}

func (p *Player) sidearm() string {
	if p.secondary != "" {
		return p.secondary
	}
	return "pistol"
}

type Bomb struct {
	state, carrier, site string
	V
	Y, explode float64
}
type Peer struct {
	spare              chan []byte
	conn               net.Conn
	out                chan []byte
	p                  *Player
	rate               int
	rateTime, lastChat float64
}

func (g *Game) clock() float64 {
	if g.pausedAt != 0 {
		return g.pausedAt - g.skipped
	}
	return now() - g.skipped
}
func (g *Game) pause(on bool) {
	if on && g.humans() == 1 && g.phase != "match" {
		if g.pausedAt == 0 {
			g.pausedAt = now()
		}
	} else if g.pausedAt != 0 {
		g.skipped += now() - g.pausedAt
		g.pausedAt = 0
	}
}

type Game struct {
	snapshot                            snapshotScratch
	remix                               bool
	pausedAt, skipped, pauseUpdate      float64
	z                                   *survival
	broken                              map[int]bool
	doorReady                           float64
	nav                                 []bool
	crateDamage                         map[int]float64
	mu                                  sync.Mutex
	players                             []*Player
	framePlayers                        []actorState
	peers                               map[*Peer]bool
	next, round, target                 int
	phase, roundText                    string
	end, lastState                      float64
	score                               map[string]int
	bomb                                Bomb
	events                              []M
	drops                               []Drop
	nextDrop                            int
	history                             []M
	winTarget, buySeconds, roundSeconds int
	difficulty, mode                    string
	arcade                              bool
	rules                               MatchRules
	epoch                               int
	lastHostChange                      float64
	passwordHash                        [32]byte
	private                             bool
	utility                             []Utility
	mapVotes                            map[string]string
	bans                                map[string]bool
}

var g = Game{peers: map[*Peer]bool{}, phase: "waiting", score: map[string]int{"T": 0, "CT": 0}, bomb: Bomb{state: "none"}, target: 2, winTarget: 7, buySeconds: 7, roundSeconds: 85, difficulty: "easy"}

func now() float64                  { return float64(time.Now().UnixNano()) / 1e9 }
func clamp(x, a, b float64) float64 { return math.Max(a, math.Min(b, x)) }
func dist(a, b V) float64           { return math.Hypot(a.X-b.X, a.Z-b.Z) }
func blocked(x, z, r float64) bool {
	if x < r || z < r || x > float64(mapW)-r || z > float64(mapH)-r {
		return true
	}
	for _, i := range nearWalls(x, z) {
		w := walls[i]
		if wallGone(i) || underside(materials[i], w.H) >= 1.84 {
			continue
		}
		a := clamp(x, w.X-w.W/2, w.X+w.W/2)
		b := clamp(z, w.Z-w.D/2, w.Z+w.D/2)
		if (x-a)*(x-a)+(z-b)*(z-b) < r*r {
			return true
		}
	}
	return false
}
func move(p *Player, x, z float64) {
	if !blocked(p.X+x, p.Z, .34) {
		p.X += x
	}
	if !blocked(p.X, p.Z+z, .34) {
		p.Z += z
	}
}

// Movement is simulated at 40 Hz; clients only send input, never positions.
func overlaps(x, z, r float64, w Wall) bool {
	a := clamp(x, w.X-w.W/2, w.X+w.W/2)
	b := clamp(z, w.Z-w.D/2, w.Z+w.D/2)
	return (x-a)*(x-a)+(z-b)*(z-b) < r*r
}
func blockedAt(x, z, y float64) bool {
	if y < -.001 && groundHeight(x, z) == 0 {
		return true
	}
	grid := &currentGrid().contacts
	for _, i := range grid.at(x, z) {
		w := walls[i]
		if y < w.H-.001 && y+1.84 > grid.bottoms[i]+.001 && overlaps(x, z, .34, w) && !wallGone(i) {
			return true
		}
	}
	return false
}

// A grounded actor may climb at most .305. Under a low deck the top of
// that range can hit the ceiling even while standing still. Only raise
// the head by the actual rise of the next tread when clearance is tight.
func moveBlocked(x, z, y float64, grounded bool) bool {
	if !blockedAt(x, z, y) {
		return false
	}
	if !grounded || mapName != "opera" || y < 1.44 {
		return true
	}
	stand := math.Max(y-.305, floorAtPoint(x, z, y))
	return blockedAt(x, z, stand)
}
func floorAt(p *Player, ceiling float64) float64 {
	return floorAtPoint(p.X, p.Z, ceiling)
}
func floorAtPoint(x, z, ceiling float64) float64 {
	floor := 0.
	if groundHeight(x, z) < 0 {
		floor = -100
	}
	for _, i := range currentGrid().contacts.at(x, z) {
		w := walls[i]
		if w.H <= ceiling+.001 && w.H > floor && overlaps(x, z, .34, w) && !wallGone(i) {
			floor = w.H
		}
	}
	return floor
}
func eye(p *Player) float64 {
	if p.Crouch {
		return p.Y + 1.04
	}
	return p.Y + 1.62
}
func height(p *Player) float64 {
	if p.Crouch {
		return 1.20
	}
	return 1.84
}

// Source-like projected acceleration. The air projection is capped, but acceleration
// uses the full wish speed, allowing lateral strafes to build and retain momentum.
const airMaxSpeed = 13.5

func physics(p *Player, m M, locked bool) {
	physicsAxes(p, axis(flag(m, "forward"), flag(m, "back")), axis(flag(m, "right"), flag(m, "left")), flag(m, "crouch"), flag(m, "walk"), flag(m, "jump"), locked)
}
func physicsAxes(p *Player, f, side float64, crouch, walking, jump, locked bool) {
	p.Crouch = crouch
	l := math.Max(1, math.Hypot(f, side))
	sn, cs := math.Sincos(p.yaw)
	wx, wz := (sn*f+cs*side)/l, (cs*f-sn*side)/l
	speed := 6.4
	if p.bot {
		speed = 5
	}
	if walking {
		speed = 2.9
	}
	if p.Crouch {
		speed = 2.5
	}
	if locked {
		wx, wz = 0, 0
		p.VX, p.VZ = 0, 0
	}
	scale, gravity := p.speedScale, p.gravityScale
	if scale <= 0 {
		scale = 1
	}
	if gravity <= 0 {
		gravity = 1
	}
	if p.weapon == "knife" {
		scale *= 1.30
	}
	speed *= scale
	// Five small substeps avoid coarse collision and acceleration changes at 40 Hz.
	const dt = .005

	contacts := &currentGrid().contacts
	for step := 0; step < 5; step++ {
		if p.Grounded && jump && !p.Crouch && !locked {
			if math.Hypot(p.VX, p.VZ) < .3 {
				p.VX, p.VZ = wx*speed*.82, wz*speed*.82
			}
			p.VY = 6.8
			p.Grounded = false
		}
		if p.Grounded {
			v := math.Hypot(p.VX, p.VZ)
			if v > 0 {
				k := math.Max(0, v-math.Max(v, 2)*6.5*dt) / v
				p.VX *= k
				p.VZ *= k
			}
		}
		if wx != 0 || wz != 0 {
			wish, acc := speed, 17.
			if !p.Grounded {
				wish = 3.2 * scale
				acc = 16
			}
			add := math.Min(wish-p.VX*wx-p.VZ*wz, acc*speed*dt)
			if add > 0 {
				p.VX += wx * add
				p.VZ += wz * add
			}
		}
		// Preserve momentum while steering in the requested direction. Lateral input
		// retains projected acceleration for speed-building strafes.
		if !p.Grounded && (wx != 0 || wz != 0) && !locked {
			v := math.Hypot(p.VX, p.VZ)
			if v > 0.001 {
				dot := (p.VX*wx + p.VZ*wz) / v
				if dot > 0 {
					turn := math.Atan2(wx*p.VZ-wz*p.VX, p.VX*wx+p.VZ*wz)
					rate := 5.5
					if side != 0 {
						rate = 2.6
					}
					limit := rate * dot * dt
					turn = clamp(turn, -limit, limit)
					c, s := math.Cos(turn), math.Sin(turn)
					p.VX, p.VZ = p.VX*c+p.VZ*s, p.VZ*c-p.VX*s
				}
			}
		}
		if cap := airMaxSpeed * scale; p.VX*p.VX+p.VZ*p.VZ > cap*cap {
			v := math.Hypot(p.VX, p.VZ)
			p.VX *= airMaxSpeed * scale / v
			p.VZ *= airMaxSpeed * scale / v
		}
		oldY := p.Y
		if !p.Grounded {
			p.VY -= 17.5 * dt * gravity
			p.Y += p.VY * dt
		}
		// Use the higher foot position on descent so landing edges don't stop momentum.
		collisionY := math.Max(oldY, p.Y)
		if !p.Grounded && p.VY > 0 {
			for _, i := range contacts.at(p.X, p.Z) {
				w := walls[i]
				if bottom := contacts.bottoms[i]; bottom > 0 && oldY+1.84 <= bottom+.001 && p.Y+1.84 > bottom && overlaps(p.X, p.Z, .34, w) {
					p.Y = bottom - 1.84
					p.VY = 0
					collisionY = p.Y
				}
			}
		}
		// Step onto treads only. Grounded players stay attached on the way down.
		if p.Grounded {
			collisionY += .305
		}
		// An empty contact cell with known ground needs no wall probes as
		// long as both axis steps remain inside it. The exact path handles
		// every edge crossing, staircase, prop and airborne landing.
		nx, nz := p.X+p.VX*dt, p.Z+p.VZ*dt
		if p.Grounded && p.Y == 0 {
			x, z := math.Floor(p.X), math.Floor(p.Z)
			i, j := int(x)+2, int(z)+2
			if nx >= x && nx < x+1 && nz >= z && nz < z+1 && uint(i) < uint(contacts.width) && uint(j) < uint(contacts.depth) {
				k := j*contacts.width + i
				if len(contacts.cells[k]) == 0 && contacts.solidFloor[k] {
					p.X, p.Z = nx, nz
					continue
				}
			}
		}
		if (!p.bot || groundHeight(nx, p.Z) >= 0) && !moveBlocked(nx, p.Z, collisionY, p.Grounded) {
			p.X = nx
		} else {
			p.VX = 0
		}
		if (!p.bot || groundHeight(p.X, nz) >= 0) && !moveBlocked(p.X, nz, collisionY, p.Grounded) {
			p.Z = nz
		} else {
			p.VZ = 0
		}
		if p.Grounded {
			floor := floorAt(p, p.Y+.305)
			if floor < p.Y-.305 {
				p.Grounded = false
			} else {
				p.Y = floor
			}
		} else if p.VY <= 0 {
			floor := floorAt(p, oldY)
			if p.Y <= floor {
				p.Y = floor
				p.VY = 0
				p.Grounded = true
			}
		}
	}
}
func site(p V) string {
	for i, s := range sites {
		if dist(p, s) <= 3.5 {
			return string(rune('A' + i))
		}
	}
	return ""
}

type Vec [3]float64

func ray(o, d, a, b Vec, limit float64) float64 {
	lo, hi := 0., limit
	for i := 0; i < 3; i++ {
		if math.Abs(d[i]) < 1e-8 {
			if o[i] < a[i] || o[i] > b[i] {
				return math.Inf(1)
			}
			continue
		}
		x, y := (a[i]-o[i])/d[i], (b[i]-o[i])/d[i]
		if x > y {
			x, y = y, x
		}
		lo = math.Max(lo, x)
		hi = math.Min(hi, y)
		if lo > hi {
			return math.Inf(1)
		}
	}
	return lo
}
func groundHeight(x, z float64) float64 {
	// Fractional shore cells and exact outer edges retain the inclusive
	// rectangle test below. The interior is already certified at map load.
	if geometry != nil && len(zones) > 2 {
		c := &geometry.contacts
		i, j := int(math.Floor(x))+2, int(math.Floor(z))+2
		if uint(i) < uint(c.width) && uint(j) < uint(c.depth) && c.solidFloor[j*c.width+i] {
			return 0
		}
	}

	if len(zones) == 0 {
		return 0
	}
	for _, r := range zones {
		if math.Abs(x-r[0].(float64)) <= r[2].(float64)/2 && math.Abs(z-r[1].(float64)) <= r[3].(float64)/2 {
			return 0
		}
	}
	switch mapName {
	case "harbor":
		return -1.24
	case "garden":
		return -.32
	case "highlands":
		return -7.92
	case "desert":
		return -5
	case "pit":
		return -20
	default:
		return -1.6
	}
}
func wallRay(o, d Vec, limit float64) float64 {
	limit = currentGrid().cast(o, d, limit)
	if d[1] < 0 && o[1] >= 0 {
		t := -o[1] / d[1]
		if t < limit {
			y := groundHeight(o[0]+t*d[0], o[2]+t*d[2])
			limit = math.Min(limit, (y-o[1])/d[1])
		}
	}
	return limit
}
func visible(a, b V) bool {
	x, y, z := b.X-a.X, 1.35-1.62, b.Z-a.Z
	l := math.Sqrt(x*x + y*y + z*z)
	return wallRay(Vec{a.X, 1.62, a.Z}, Vec{x / l, y / l, z / l}, l) >= l-.1
}
func visiblePlayers(a, b *Player) bool {
	x, y, z := b.X-a.X, b.Y+height(b)*.67-eye(a), b.Z-a.Z
	l := math.Sqrt(x*x + y*y + z*z)
	if l < .01 {
		return true
	}
	return wallRay(Vec{a.X, eye(a), a.Z}, Vec{x / l, y / l, z / l}, l) >= l-.1
}
func (g *Game) emit(t string, m M) {
	m["type"] = t
	g.events = append(g.events, m)
	if len(g.events) > 100 {
		g.events = g.events[1:]
	}
}
func (g *Game) humans() int {
	n := 0
	for _, p := range g.players {
		if !p.bot {
			n++
		}
	}
	return n
}
func (g *Game) team(t string) []*Player {
	a := []*Player{}
	for _, p := range g.players {
		if p.team == t {
			a = append(a, p)
		}
	}
	return a
}
func (g *Game) alive(t string) int {
	n := 0
	for _, p := range g.players {
		if p.team == t && p.alive {
			n++
		}
	}
	return n
}
func (g *Game) make(name, t string, bot bool) *Player {
	g.next++
	p := &Player{id: strconv.Itoa(g.next), name: name, team: t, bot: bot, hp: 100, money: 800, weapon: "pistol", guns: map[string]*Gun{}, damage: map[string]int{}}
	g.players = append(g.players, p)
	return p
}
func (g *Game) remove(p *Player) {
	if !p.bot {
		g.pause(false)
	}
	delete(g.mapVotes, p.id)
	g.drop(p)
	if !g.undead() && g.phase == "live" && p.alive {
		g.dropPrimary(p)
	}
	for i, x := range g.players {
		if x == p {
			g.players = append(g.players[:i], g.players[i+1:]...)
			break
		}
	}
}
func (g *Game) bots() {
	if g.undead() {
		return
	}
	for _, t := range []string{"T", "CT"} {
		n := 0
		bs := []*Player{}
		for _, p := range g.team(t) {
			if p.bot {
				bs = append(bs, p)
			} else {
				n++
			}
		}
		d := max(0, g.target-n)
		for len(bs) > d {
			g.remove(bs[len(bs)-1])
			bs = bs[:len(bs)-1]
		}
		for len(bs) < d && g.humans() > 0 {
			bs = append(bs, g.make("BOT "+[]string{"Echo", "Rook", "Nova", "Sable", "Vex", "Ghost", "Iris", "Hex", "Axel", "Mako"}[g.next%10], t, true))
		}
	}
}
func newGun(id string) *Gun { w := weapons[id]; return &Gun{w.mag, w.reserve} }
func spawn(p *Player, i int) {
	spots := spawns[p.team]
	p.V = spots[i%len(spots)]
	p.safe = p.V
	p.yaw = math.Atan2(float64(mapW)/2-p.X, float64(mapH)/2-p.Z)
	p.pitch = 0
	p.Y, p.VX, p.VZ, p.VY = 0, 0, 0, 0
	p.Crouch, p.Grounded = false, true
	p.hp = 100
	p.alive = true
	p.manualReload = ""
	p.input = nil
	p.lastInput = 0
	p.lastShot = 0
	p.reload = 0
	p.latch = false
	p.pendingFire = false
	p.action = 0
	p.kind = ""
	p.path = nil
	p.nextPath = 0
	p.botFire = 0
	p.ai = botBrain{}
	p.damage = map[string]int{}
	p.hurtAt = map[string]float64{}
	p.roundKills, p.roundDamage, p.roundObjective = 0, 0, 0
	p.lastDrop = 0
	p.respawnAt = 0
	p.protectedUntil = 0
	p.streak = 0
	p.utility = map[string]int{"frag": 1, "smoke": 1, "flash": 1}
	p.lastUtility = 0
	p.flashUntil = 0
	p.guns = map[string]*Gun{p.sidearm(): newGun(p.sidearm()), "knife": newGun("knife")}
	p.weapon = p.sidearm()
	if p.primary != "" {
		p.guns[p.primary] = newGun(p.primary)
		p.weapon = p.primary
	}
}
func (g *Game) start() {
	if g.undead() {
		g.startHorde()
		return
	}
	g.resetProps()
	g.crateDamage = nil
	g.utility = nil
	g.bots()
	g.round++
	g.phase = "buy"
	g.end = g.clock() + float64(g.buyTime())
	g.drops = nil
	g.roundText = ""
	g.bomb = Bomb{state: "carried"}
	for _, t := range []string{"T", "CT"} {
		for i, p := range g.team(t) {
			spawn(p, i)
		}
	}
	for _, p := range g.team("T") {
		if g.bomb.carrier == "" || !p.bot {
			g.bomb.carrier = p.id
		}
		if !p.bot {
			break
		}
	}
	if g.mode == "elimination" || g.respawns() {
		g.bomb = Bomb{state: "none"}
	}
	if g.respawns() {
		g.phase = "live"
		g.end = g.clock() + float64(g.liveTime())
		for _, p := range g.players {
			if g.solo() {
				g.arcadeSpawn(p)
			} else {
				g.dmEquip(p)
				g.randomLoadout(p)
				p.protectedUntil = g.clock() + g.spawnProtection()
			}
		}
	}
	for _, p := range g.players {
		if p.bot && !g.respawns() {
			if p.money >= 2700 && p.primary == "" {
				g.buy(p, "rifle")
			} else if p.money >= 1250 && p.primary == "" {
				g.buy(p, "smg")
			}
			if p.armor < 40 {
				g.buy(p, "armor")
			}
		}
	}
	for _, p := range g.players {
		g.ensureKnifeRules(p)
	}
	g.emit("round", M{"round": g.round})
}
func (g *Game) reset() {
	g.mapVotes = nil
	g.epoch++
	g.score = map[string]int{"T": 0, "CT": 0}
	g.round = 0
	g.history = nil
	g.drops = nil
	for _, p := range g.players {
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
		p.armor = 0
	}
	g.start()
}
func (g *Game) buyTime() int {
	if g.buySeconds > 0 {
		return g.buySeconds
	}
	return 12
}
func (g *Game) liveTime() int {
	if g.roundSeconds > 0 {
		return g.roundSeconds
	}
	return 105
}
func (g *Game) goal() int {
	if g.winTarget > 0 {
		return g.winTarget
	}
	return 7
}
func (g *Game) finish(t, why string) {
	if g.phase != "live" {
		return
	}
	g.score[t]++
	var mvp *Player
	for _, p := range g.team(t) {
		if mvp == nil || p.roundKills*100+p.roundDamage+p.roundObjective*300 > mvp.roundKills*100+mvp.roundDamage+mvp.roundObjective*300 {
			mvp = p
		}
	}
	mvpName := ""
	if mvp != nil && mvp.roundKills+mvp.roundDamage+mvp.roundObjective > 0 {
		mvpName = mvp.name
	}
	g.history = append(g.history, M{"round": g.round, "winner": t, "why": why, "mvp": mvpName})
	g.roundText = "DÉFENSEURS — " + why
	if t == "T" {
		g.roundText = "ATTAQUANTS — " + why
	}
	for _, p := range g.players {
		n := 1900
		if p.team == t {
			n = 3250
		}
		p.money = min(16000, p.money+n)
		if !p.alive {
			p.primary = ""
			p.secondary = ""
			p.armor = 0
			p.guns = map[string]*Gun{}
		}
	}
	g.phase = "post"
	g.end = g.clock() + 3
	if g.score[t] >= g.goal() {
		g.phase = "match"
		g.end = g.clock() + matchVoteSeconds
	}
	g.emit("result", M{"winner": t, "why": why, "mvp": mvpName})
}
func (g *Game) buy(p *Player, id string) {
	if id == "launcher" && g.rules.HeadOnly {
		return
	}
	if g.forcedGun() || g.rules.KnifeOnly || id == "knife" || id == "deagle" {
		return
	}
	if (g.phase != "buy" && !(g.respawns() && g.phase == "live")) || !p.alive {
		return
	}
	if id == "armor" {
		if p.armor < 100 && p.money >= 650 {
			p.money -= 650
			p.armor = 100
		}
		return
	}
	w, ok := weapons[id]
	if !ok || (isSidearm(id) && p.sidearm() == id) || p.primary == id || (!g.respawns() && p.money < w.cost) {
		return
	}
	if !g.respawns() {
		p.money -= w.cost
	}
	if isSidearm(id) {
		delete(p.guns, p.sidearm())
		p.secondary = id
	} else {
		delete(p.guns, p.primary)
		p.primary = id
	}
	p.weapon = id
	p.guns[id] = newGun(id)
	p.reload = 0
}
func (g *Game) reload(p *Player) {
	if !g.rules.InstantReload {
		reload(p, g.clock())
		return
	}
	a := p.guns[p.weapon]
	if !p.alive || a == nil {
		return
	}
	w := p.stats(p.weapon)
	if g.rules.InfiniteReserve {
		a.reserve = w.reserve
	}
	n := min(w.mag-a.ammo, a.reserve)
	if n > 0 {
		a.ammo += n
		a.reserve -= n
	}
	p.reload = 0
}
func reload(p *Player, t float64) {
	a := p.guns[p.weapon]
	w := p.stats(p.weapon)
	if p.alive && a != nil && a.ammo < w.mag && a.reserve > 0 && p.reload == 0 {
		p.reload = t + w.reload
	}
}
func (g *Game) drop(p *Player) {
	if g.bomb.state == "carried" && g.bomb.carrier == p.id {
		at, y := p.V, floorAt(p, p.Y)
		if y < 0 {
			at = p.safe
			y = 0
			if groundHeight(at.X, at.Z) < 0 || blocked(at.X, at.Z, .34) {
				at = spawns["T"][0]
			}
		}
		g.bomb = Bomb{state: "dropped", V: at, Y: y}
		g.emit("notice", M{"text": "La charge est au sol."})
	}
}

// Dropped items are server-owned; clients never choose their ammo or coordinates.
func (g *Game) dropPrimary(p *Player) bool {
	if p.primary == "" || p.guns[p.primary] == nil {
		return false
	}
	id := p.primary
	a := p.guns[id]
	g.nextDrop++
	g.drops = append(g.drops, Drop{g.nextDrop, id, p.X, floorAt(p, p.Y), p.Z, a.ammo, a.reserve})
	if len(g.drops) > 64 {
		g.drops = g.drops[len(g.drops)-64:]
	}
	delete(p.guns, id)
	p.primary = ""
	if p.weapon == id {
		p.weapon = p.sidearm()
		p.reload = 0
		p.pendingFire = false
		p.latch = flag(p.input, "fire")
	}
	return true
}
func (g *Game) pickup(p *Player) bool {
	if g.phase != "live" || !p.alive || !p.Grounded {
		return false
	}
	best, nearest := -1, 1.5
	for i, d := range g.drops {
		length := math.Hypot(d.X-p.X, d.Z-p.Z)
		if length < nearest && math.Abs(p.Y-d.Y) < .6 && !blockedAt(d.X, d.Z, d.Y) {
			if length > .001 && wallRay(Vec{p.X, p.Y + .1, p.Z}, Vec{(d.X - p.X) / length, 0, (d.Z - p.Z) / length}, length) < length-.03 {
				continue
			}
			best, nearest = i, length
		}
	}
	if best < 0 {
		return false
	}
	d := g.drops[best]
	g.drops = append(g.drops[:best], g.drops[best+1:]...)
	g.dropPrimary(p)
	p.primary = d.Weapon
	p.weapon = d.Weapon
	p.guns[d.Weapon] = &Gun{d.Ammo, d.Reserve}
	p.reload = 0
	p.pendingFire = false
	p.latch = flag(p.input, "fire")
	g.emit("pickup", M{"id": p.id, "weapon": d.Weapon})
	return true
}
func (g *Game) shoot(p *Player, t float64, moving bool) {
	if p.weapon == "knife" {
		g.useUtility(p, "melee", t)
		return
	}
	if g.rules.KnifeOnly {
		return
	}
	w := p.stats(p.weapon)
	a := p.guns[p.weapon]
	if a != nil && a.ammo > 0 && p.weapon == "breach" && t-p.lastShot >= 1/w.rate && t-p.lastUtility >= .28 {
		p.reload = 0
	}
	if a == nil || p.reload != 0 || t-p.lastUtility < .28 || t-p.lastShot < 1/w.rate {
		return
	}
	if g.rules.InfiniteReserve {
		a.reserve = w.reserve
	}
	if a.ammo <= 0 {
		g.reload(p)
		return
	}
	// Do not consume ammunition for a projectile that cannot be queued.
	if p.weapon == "launcher" && len(g.utility) >= 64 {
		return
	}
	a.ammo--
	previousShot := p.lastShot
	p.lastShot = t
	p.protectedUntil = 0
	spread := shotSpread(p, w, t-previousShot < .23)
	if p.bot {
		spread += g.botSkill().spread
	}
	if p.weapon == "launcher" {
		g.launchOrb(p, t, w, spread)
		return
	}
	if p.weapon == "breach" || p.weapon == "twins" {
		g.breachShot(p, t, spread, w)
		return
	}
	y, b := p.yaw+(rand.Float64()-.5)*spread, p.pitch+(rand.Float64()-.5)*spread
	d := Vec{math.Sin(y) * math.Cos(b), math.Sin(b), math.Cos(y) * math.Cos(b)}
	o := Vec{p.X, eye(p), p.Z}
	best, v, head := g.traceShot(p, o, d, w.reach)
	g.emit("shot", M{"id": p.id, "hand": p.shotSide(), "weapon": p.weapon, "from": o, "yaw": p.yaw, "pitch": p.pitch, "crouch": p.Crouch, "impact": best < w.reach && v == nil, "to": Vec{o[0] + d[0]*best, o[1] + d[1]*best, o[2] + d[2]*best}})
	if v == nil {
		if best < w.reach {
			g.hitProp(o, d, best, w.damage, p, t)
		}
		return
	}
	dmg := shotDamage(p.weapon, w, best)
	if head {
		dmg *= g.headMultiplier(w)
	}
	g.applyDamage(p, v, dmg, head, t, p.weapon, Vec{o[0] + d[0]*best, o[1] + d[1]*best, o[2] + d[2]*best}, d)
	if g.undead() && !p.bot && v.bot && p.weapon == "warden" {
		g.chain(p, v, t)
	}

}
func (g *Game) applyDamage(p, v *Player, dmg float64, head bool, t float64, shotWeapon string, pos, d Vec) {
	if v == nil || !v.alive || v == p || (!g.opponents(p, v) && !g.rules.FriendlyFire) || v.protectedUntil > t || (g.rules.HeadOnly && !head && shotWeapon != "fall" && shotWeapon != "splash") || dmg <= 0 {
		return
	}
	if g.undead() {
		if !p.bot && v.bot && g.z != nil && t < g.z.Instant && v.name != "Blindé" {
			dmg = 1e7
		}
		if p.bot {
			// Resolve the entire horde against one timer per survivor. Rejected
			// hits must not consume armour or postpone health regeneration.
			if !v.bot && (shotWeapon == "bite" || shotWeapon == "shock") {
				if t < v.z.nextZombieHit {
					return
				}
				v.z.nextZombieHit = t + survivorHitCooldown
				v.z.regen = t + 4
				if shotWeapon == "bite" && v.z.perks["regen"] {
					v.z.regen = t + 2
				}
			}
			dmg *= 1 - .12*float64(v.z.Build["armor"])
		} else {
			dmg *= 1 + .15*float64(p.z.Build["force"])
			if head {
				dmg *= 1 + .35*float64(p.z.Build["crit"])
			}
			if shotWeapon == "knife" || shotWeapon == "melee" {
				dmg *= 1 + .65*float64(p.z.Build["blade"])
			}
		}
	}
	if g.undead() && !p.bot && p.z.forged[shotWeapon] {
		dmg *= 2.25 + 1.25*float64(max(0, p.z.tiers[shotWeapon]-1))
	}
	if g.undead() && !p.bot && p.z.perks["power"] {
		dmg *= 1.38
	}
	if g.rules.DamagePercent > 0 {
		dmg *= float64(g.rules.DamagePercent) / 100
	}
	if v.armor > 0 {
		r := math.Min(float64(v.armor), dmg*.35)
		v.armor = max(0, v.armor-int(math.Ceil(r)))
		dmg -= r
	}
	if g.mode == "instagib" || g.mode == "chamber" {
		dmg = 1000
	}
	n := min(v.hp, max(1, int(math.Round(dmg))))
	v.hp = max(0, v.hp-n)
	v.damage[p.id] += n
	if v.hurtAt == nil {
		v.hurtAt = map[string]float64{}
	}
	v.hurtAt[p.id] = t
	bonus := 1
	if g.undead() && !p.bot {
		if g.z != nil && t < g.z.Double {
			bonus = 2
		}
		if v.damage[p.id] == n {
			p.money += 5 * bonus
		}
	}
	p.roundDamage += n
	g.emit("hit", M{"id": p.id, "victim": v.id, "head": head, "weapon": shotWeapon, "fatal": v.hp == 0, "damage": n, "pos": pos, "dir": d})
	if v.hp == 0 {
		if g.respawns() && !v.bot {
			// The client worker keeps the last 24 public poses. Only send the exact final pose.
			g.emit("deathcam", M{"id": v.id, "killer": p.name, "killerId": p.id, "weapon": p.weapon, "final": cameraPose(p)})
		}
		v.alive = false
		v.deaths++
		v.streak = 0
		if g.respawns() {
			v.respawnAt = t + 2
			if g.solo() || g.arcade {
				v.respawnAt = t + 1.1
			}
			if !g.solo() && g.opponents(p, v) {
				g.score[p.team]++
			}
		}
		v.action = 0
		v.reload = 0
		g.drop(v)
		if !g.undead() && !g.respawns() {
			g.dropPrimary(v)
		}
		if g.opponents(p, v) {
			p.kills++
			if head {
				p.headshotKills++
			}
			p.roundKills++
			g.rewardKill(p, t)
			if g.undead() {
				if !p.bot {
					p.money += 50 * bonus
					if g.z != nil && v.bot {
						g.concertKill(p, v, head, shotWeapon, t)
						g.z.count++
						if g.z.count%5 == 0 && g.z.Drop == nil {
							kind := []string{"ammo", "instant", "double", "repair"}[rand.Intn(4)]
							if kind == "repair" && len(g.z.Boards) == 0 {
								kind = "ammo"
							}
							g.z.Drop = &supplyDrop{V: v.V, Y: v.Y, Until: t + 20, Kind: kind}
						}
					}
					if head {
						p.money += 25 * bonus
					}
				}
			} else {
				p.money = min(16000, p.money+300)
			}
		} else {
			p.streak = 0
			p.money = max(0, p.money-300)
		}
		for _, a := range g.players {
			if a != p && g.opponents(a, v) && v.damage[a.id] >= 25 && t-v.hurtAt[a.id] <= 10 {
				a.assists++
			}
		}
		g.emit("kill", M{"killer": p.name, "killerId": p.id, "victim": v.name, "victimId": v.id, "team": p.team, "weapon": shotWeapon, "head": head})
		if g.solo() && p.kills >= g.goal() {
			g.soloFinish()
		}
	}
}

var walk []bool
var upper []float64

func cell(v V) int {
	a, b := int(clamp(math.Floor(v.X), 0, float64(mapW-1))), int(clamp(math.Floor(v.Z), 0, float64(mapH-1)))
	i := b*mapW + a
	if walk[i] {
		return i
	}
	// Visit concentric rings until the nearest possible tile centre in
	// the next ring cannot win. Preserve row-major tie breaking.
	best, dd := -1, math.Inf(1)
	for r := 1; r < max(mapW, mapH); r++ {
		for z := max(0, b-r); z <= min(mapH-1, b+r); z++ {
			for x := max(0, a-r); x <= min(mapW-1, a+r); x++ {
				if absDiff(z, b) != r && absDiff(x, a) != r {
					continue
				}
				j := z*mapW + x
				if !walk[j] {
					continue
				}
				dx, dz := v.X-(float64(x)+.5), v.Z-(float64(z)+.5)
				if d := dx*dx + dz*dz; d < dd || d == dd && j < best {
					best, dd = j, d
				}
			}
		}
		if dd < float64(r*r) {
			break
		}
	}
	return best
}

// Each X/Z tile can contain both a street and an overhead path. The
// layers connect only at a landing. Destruction updates the street mask.
func route(a, b V) []V                                 { return routeLevels(a, 0, b, 0) }
func routeLevels(a V, ay float64, b V, by float64) []V { return routeInto(a, ay, b, by, nil) }
func routeInto(a V, ay float64, b V, by float64, buf []V) []V {
	if mapName == "opera" && geometry.theatre != nil {
		return geometry.theatre.route(a, ay, b, by)
	}
	n := len(walk)
	if n == 0 {
		return nil
	}
	index := func(v V, y float64) int {
		i := int(v.Z)*mapW + int(v.X)
		if i >= 0 && i < n && len(upper) == n && upper[i] > 0 && y > .15 && math.Abs(upper[i]-y) < .7 {
			return n + i
		}
		return cell(v)
	}
	start, end := index(a, ay), index(b, by)
	return lanePath(start, end, buf)
}
func flag(m M, k string) bool  { b, _ := m[k].(bool); return b }
func str(m M, k string) string { s, _ := m[k].(string); return s }
func axis(a, b bool) float64 {
	n := 0.
	if a {
		n++
	}
	if b {
		n--
	}
	return n
}
func (g *Game) tick() {
	if g.pausedAt != 0 {
		if g.humans() != 1 {
			g.pause(false)
		} else {
			if now()-g.pauseUpdate > .09 {
				g.pauseUpdate = now()
				g.broadcast(g.clock())
			}
			return
		}
	}
	t := g.clock()
	if g.humans() == 0 {
		if g.phase != "waiting" || len(g.players) > 0 {
			g.phase = "waiting"
			g.resetProps()
			g.crateDamage = nil
			g.score = map[string]int{"T": 0, "CT": 0}
			g.round = 0
			g.players = nil
			g.bomb = Bomb{state: "none"}
			g.events = nil
			g.drops = nil
			g.history = nil
			g.utility = nil
		}
		return
	}
	if !g.ready() {
		if g.phase != "waiting" {
			g.clearWaiting()
			g.epoch++
		}
		if t-g.lastState >= .045 {
			g.lastState = t
			g.broadcast(t)
		}
		return
	}
	if g.phase == "waiting" {
		g.reset()
	}
	switch {
	case g.phase == "buy" && t >= g.end:
		g.phase = "live"
		g.end = t + float64(g.liveTime())
		for _, p := range g.players {
			if p.alive {
				p.protectedUntil = t + g.spawnProtection()
			}
		}
		g.emit("notice", M{"text": "La manche commence !"})
	case g.phase == "post" && t >= g.end:
		g.start()
	case g.phase == "match" && t >= g.end:
		g.reset()
	}
	if g.phase == "live" {
		g.tickUtility(t)
		if g.respawns() {
			for _, p := range g.players {
				if !p.alive && p.respawnAt <= t {
					if g.solo() {
						g.arcadeSpawn(p)
					} else {
						g.dmSpawn(p)
					}
				}
			}
		}
		for _, p := range g.players {
			g.ensureKnifeRules(p)
			if !p.alive || g.phase != "live" {
				continue
			}
			var m M
			if g.undead() && p.bot {
				g.ghoul(p, t)
				continue
			}
			if p.bot {
				m = g.botInput(p, t)
			} else if t-p.lastInput < .25 {
				m = p.input
			}
			if g.rules.InfiniteReserve {
				for id, a := range p.guns {
					a.reserve = p.stats(id).reserve
				}
			}
			g.advanceReload(p, t)
			if g.undead() {
				g.survive(p, m, t)
			}
			kind := ""
			if flag(m, "use") && p.Grounded {
				if p.team == "T" && g.bomb.state == "carried" && g.bomb.carrier == p.id && site(p.V) != "" {
					kind = "plant"
				}
				if p.team == "CT" && g.bomb.state == "planted" && math.Abs(p.Y-g.bomb.Y) < 1.1 && dist(p.V, g.bomb.V) < 1.55 {
					kind = "defuse"
				}
			}
			p.speedScale = float64(g.rules.SpeedPercent) / 100
			p.gravityScale = float64(g.rules.GravityPercent) / 100
			physics(p, m, kind != "")
			if g.checkEdge(p, t) {
				continue
			}
			if !p.bot && m != nil {
				p.seq = p.inputSeq
			}
			g.requestReload(p, m)
			g.processFire(p, m, t, kind != "")
			if g.bomb.state == "dropped" && p.team == "T" && math.Abs(p.Y-g.bomb.Y) < 1.1 && dist(p.V, g.bomb.V) < 1.1 {
				g.bomb = Bomb{state: "carried", carrier: p.id}
				g.emit("notice", M{"text": p.name + " a récupéré la charge."})
			}
			if kind != p.kind {
				p.kind = kind
				p.action = 0
			}
			if kind != "" {
				p.action += .025
				if kind == "plant" && p.action >= 3 {
					g.bomb = Bomb{state: "planted", V: p.V, Y: p.Y, site: site(p.V), explode: t + 38}
					p.money = min(16000, p.money+300)
					p.roundObjective++
					g.emit("notice", M{"text": "Charge posée sur " + g.bomb.site + " !"})
					p.action = 0
					p.kind = ""
				}
				if kind == "defuse" && p.action >= 5 {
					p.money = min(16000, p.money+300)
					p.roundObjective++
					g.finish("CT", "Charge désamorcée")
					p.action = 0
					p.kind = ""
				}
			}
		}
		if g.phase == "live" {
			switch {
			case g.undead():
				g.waveTick(t)
			case g.solo():
				for _, p := range g.players {
					if p.kills >= g.goal() {
						g.soloFinish()
						break
					}
				}
				if g.phase == "live" && t >= g.end {
					g.soloFinish()
				}
			case g.mode == "tdm":
				if g.score["T"] >= g.goal() || g.score["CT"] >= g.goal() || t >= g.end {
					g.dmFinish()
				}
			case g.mode == "elimination" && t >= g.end:
				a, b := g.alive("T"), g.alive("CT")
				if a > b {
					g.finish("T", "Plus de survivants")
				} else if b > a {
					g.finish("CT", "Plus de survivants")
				} else {
					g.roundText = "ÉGALITÉ"
					g.phase = "post"
					g.end = t + 3
					g.emit("result", M{"why": "Égalité"})
				}
			case g.bomb.state == "planted" && t >= g.bomb.explode:
				g.pulse("charge", Vec{g.bomb.X, g.bomb.Y + .35, g.bomb.Z}, 10, 195, nil, t)
				g.finish("T", "Charge explosée")
			case g.alive("CT") == 0:
				g.finish("T", "Équipe adverse éliminée")
			case g.alive("T") == 0 && g.bomb.state != "planted":
				g.finish("CT", "Équipe adverse éliminée")
			case t >= g.end && g.bomb.state != "planted":
				g.finish("CT", "Temps écoulé")
			}
		}
	}
	if t-g.lastState >= .045 {
		g.lastState = t
		g.broadcast(t)
	}
}

type actorState struct {
	Id             string  `json:"id"`
	Name           string  `json:"name"`
	Dual           bool    `json:"dual,omitempty"`
	PairReload     float64 `json:"pairReload,omitempty"`
	Hat            string  `json:"hat,omitempty"`
	Suit           string  `json:"suit,omitempty"`
	Glove          string  `json:"glove,omitempty"`
	Skin           string  `json:"skin,omitempty"`
	Title          string  `json:"title,omitempty"`
	Team           string  `json:"team"`
	Bot            bool    `json:"bot"`
	X              float64 `json:"x"`
	Z              float64 `json:"z"`
	Y              float64 `json:"y"`
	Vx             float64 `json:"vx,omitempty"`
	Vz             float64 `json:"vz,omitempty"`
	Vy             float64 `json:"vy,omitempty"`
	Grounded       bool    `json:"grounded"`
	Crouch         bool    `json:"crouch,omitempty"`
	Yaw            float64 `json:"yaw"`
	Pitch          float64 `json:"pitch,omitempty"`
	Hp             int     `json:"hp"`
	Alive          bool    `json:"alive"`
	Down           float64 `json:"down,omitempty"`
	Kills          int     `json:"kills,omitempty"`
	Headshots      int     `json:"headshots,omitempty"`
	Deaths         int     `json:"deaths,omitempty"`
	Assists        int     `json:"assists,omitempty"`
	Weapon         string  `json:"weapon"`
	Streak         int     `json:"streak,omitempty"`
	BestStreak     int     `json:"bestStreak,omitempty"`
	Protected      bool    `json:"protected,omitempty"`
	ProtectedUntil float64 `json:"protectedUntil,omitempty"`
}

func (g *Game) broadcast(t float64) {
	list := g.framePlayers[:0]
	hostID := ""
	if h := g.host(); h != nil {
		hostID = h.id
	}
	for _, p := range g.players {
		pairReload := 0.
		if p.paired() {
			pairReload = p.reload
		}
		list = append(list, actorState{
			Id:             p.id,
			Name:           p.name,
			Dual:           p.paired(),
			PairReload:     pairReload,
			Hat:            p.hat,
			Suit:           p.suit,
			Glove:          p.glove,
			Skin:           p.styles[p.weapon],
			Title:          p.title,
			Team:           p.team,
			Bot:            p.bot,
			X:              p.X,
			Z:              p.Z,
			Y:              p.Y,
			Vx:             p.VX,
			Vz:             p.VZ,
			Vy:             p.VY,
			Grounded:       p.Grounded,
			Crouch:         p.Crouch,
			Yaw:            p.yaw,
			Pitch:          p.pitch,
			Hp:             p.hp,
			Alive:          p.alive,
			Down:           p.z.down,
			Kills:          p.kills,
			Headshots:      p.headshotKills,
			Deaths:         p.deaths,
			Assists:        p.assists,
			Weapon:         p.weapon,
			Streak:         p.streak,
			BestStreak:     p.bestStreak,
			Protected:      p.protectedUntil > t,
			ProtectedUntil: p.protectedUntil,
		})
	}
	g.framePlayers = list
	b := M{"state": g.bomb.state}
	switch g.bomb.state {
	case "carried":
		b["carrier"] = g.bomb.carrier
	case "dropped", "planted":
		b["x"] = g.bomb.X
		b["y"] = g.bomb.Y
		b["z"] = g.bomb.Z
		if g.bomb.state == "planted" {
			b["site"] = g.bomb.site
			b["explodeAt"] = g.bomb.explode
		}
	}
	e := g.events
	if e == nil {
		e = []M{}
	}
	scratch := &g.snapshot
	defer scratch.release()
	scratch.header = roomSnapshot{
		Type: "state", Paused: g.pausedAt != 0, Epoch: g.epoch, Host: hostID,
		BotTarget: g.target, Difficulty: g.difficulty, Rules: g.rules, Mode: g.mode,
		Time: t, Phase: g.phase, Round: g.round, EndAt: g.end, Score: g.score,
		Bomb: b, RoundText: g.roundText, Players: list, Broken: g.brokenIDs(),
		Drops: g.drops, Utility: g.utility, History: g.history, Votes: g.voteCounts(), Goal: g.goal(),
	}
	if !scratch.writeJSON(&scratch.header) {
		return
	}
	scratch.Truncate(scratch.Len() - 1)
	wave := g.undead() && g.z != nil
	if wave {
		scratch.WriteString(`,"horde":{"wave":`)
		if !scratch.writeJSON(g.z) {
			return
		}
	} else {
		scratch.WriteString(`,"horde":null`)
	}
	commonEnd := scratch.Len()
	for peer := range g.peers {
		p := peer.p
		if p == nil {
			continue
		}
		a := p.guns[p.weapon]
		if a == nil {
			a = &Gun{}
		}
		var primary any
		secondary := p.sidearm()
		if g.forcedGun() {
			secondary = p.secondary
		}
		if p.primary != "" {
			primary = p.primary
		}
		// Team-only chat and private pickup notifications never leave their intended audience.
		privateEvents := make([]M, 0, len(e))
		for _, event := range e {
			if event["type"] == "chat" && event["scope"] == "team" && event["team"] != p.team {
				continue
			}
			if (event["type"] == "pickup" || event["type"] == "streak" || event["type"] == "level" || event["type"] == "deathcam") && event["id"] != p.id {
				continue
			}
			privateEvents = append(privateEvents, event)
		}
		// Retain the common prefix and overwrite only the private suffix.
		scratch.Truncate(commonEnd)
		if wave {
			if !scratch.writeJSON(g.hordeState(p)) {
				continue
			}
			scratch.Bytes()[commonEnd] = ','
		}
		start := scratch.Len()
		scratch.private = privateState{Events: privateEvents, Vote: g.mapVotes[p.id], You: inventoryState{
			ID: p.id, Money: p.money, Armor: p.armor, Ammo: a.ammo, Reserve: a.reserve, Primary: primary, Secondary: secondary, ReloadAt: p.reload, Action: p.action, Kind: p.kind, Seq: p.seq, RespawnAt: p.respawnAt, Utility: p.utility, FlashUntil: p.flashUntil,
		}}
		if scratch.writeJSON(&scratch.private) {
			scratch.Bytes()[start] = ','
			queue(peer, peer.packSnapshot(scratch.Bytes()))
		}
	}
	g.events = nil
}
func trim(s string, n int) string {
	r := []rune(strings.TrimSpace(s))
	if len(r) > n {
		r = r[:n]
	}
	return string(r)
}
func (g *Game) message(peer *Peer, m M) {
	t := g.clock()
	// Packet accounting must keep advancing while simulation time is frozen.
	real := now()
	if real-peer.rateTime >= 1 {
		peer.rateTime = real
		peer.rate = 0
	}
	peer.rate++
	if peer.rate > 110 && !(g.pausedAt != 0 && peer.p != nil && str(m, "type") == "pause" && !flag(m, "on")) {
		return
	}
	if str(m, "type") == "join" && peer.p == nil {
		if g.banned(peer) {
			send(peer, M{"type": "error", "text": "Tu es banni de ce lobby."})
			return
		}
		if g.private {
			candidate := sha256.Sum256([]byte(str(m, "password")))
			if subtle.ConstantTimeCompare(candidate[:], g.passwordHash[:]) != 1 {
				send(peer, M{"type": "error", "text": "Mot de passe incorrect."})
				return
			}
		}
		if g.humans() >= 12 {
			send(peer, M{"type": "error", "text": "Serveur complet."})
			return
		}
		name := trim(strings.Map(func(r rune) rune {
			if r < 32 || r == '<' || r == '>' {
				return -1
			}
			return r
		}, str(m, "name")), 16)
		if name == "" {
			name = fmt.Sprintf("Joueur%d", g.next+1)
		}
		for _, q := range g.players {
			if strings.EqualFold(q.name, name) {
				send(peer, M{"type": "error", "text": "Pseudo déjà pris. Choisis un autre nom."})
				return
			}
		}
		a, b := 0, 0
		for _, p := range g.players {
			if !p.bot {
				if p.team == "T" {
					a++
				} else {
					b++
				}
			}
		}
		team := "T"
		if a > b {
			team = "CT"
		}
		requested := str(m, "team")
		if !g.solo() && ((requested == "T" && a <= b) || (requested == "CT" && b <= a)) {
			team = requested
		}
		if g.undead() {
			team = "T"
		}
		g.pause(false)
		p := g.make(name, team, false)
		p.appearance(m)
		spawn(p, 0)
		p.alive = false
		peer.p = p
		if g.undead() && g.phase == "live" {
			g.newSurvivor(p, g.humans()-1)
			if g.z != nil && g.z.Started && g.z.Break == 0 {
				p.alive = false
				p.hp = 0
				p.z.waiting = true
			}
		}
		sendMap(peer, "welcome", p.id)
		if g.respawns() && g.phase == "live" {
			g.bots()
			if g.solo() {
				g.arcadeSpawn(p)
			} else {
				g.dmSpawn(p)
			}
		}
		if g.phase == "buy" {
			g.bots()
			for i := 0; i < len(spawns[team]); i++ {
				spawn(p, i)
				free := true
				for _, q := range g.team(team) {
					if q != p && q.alive && dist(p.V, q.V) < .75 {
						free = false
						break
					}
				}
				if free && !blocked(p.X, p.Z, .34) {
					break
				}
			}
			if team == "T" && g.mode != "elimination" {
				for _, q := range g.players {
					if q.id == g.bomb.carrier && q.bot {
						g.bomb.carrier = p.id
					}
				}
				if g.bomb.state == "dropped" {
					g.bomb = Bomb{state: "carried", carrier: p.id}
				}
			}
		}
		g.ensureKnifeRules(p)
		if g.undead() {
			g.emit("notice", M{"text": name + " rejoint les survivants."})
		} else {
			g.emit("notice", M{"text": name + " a rejoint " + team + "."})
		}
		return
	}
	p := peer.p
	if p == nil {
		return
	}
	kind := str(m, "type")
	if kind == "pause" {
		g.pause(flag(m, "on"))
		p.manualReload = ""
		p.input = nil
		p.pendingFire = false
		p.latch = false
		return
	}
	if g.pausedAt != 0 && kind != "ping" && kind != "hat" && kind != "chat" && kind != "restartMatch" && kind != "configureBots" {
		return
	}
	switch kind {
	case "zaction":
		g.curtainAction(p, str(m, "id"), t)
	case "door":
		g.useDoor(p, t)
	case "utility":
		g.useUtility(p, str(m, "kind"), t)
	case "hat":
		p.appearance(m)
	case "voteMap":
		g.vote(p, str(m, "map"))
	case "kickPlayer", "banPlayer", "clearBans":
		g.moderate(peer, m)
	case "rematch":
		if p == g.host() && g.phase == "match" {
			g.reset()
		}
	case "configureBots", "restartMatch":
		g.hostCommand(peer, m, t)
	case "input":
		// Keep one manual edge even when key-up arrives in the same tick.
		if flag(m, "reload") && !flag(p.input, "reload") && p.alive && g.phase == "live" && p.reload == 0 {
			p.manualReload = p.weapon
		}
		if active, ok := m["active"].(bool); ok && !active {
			p.manualReload = ""
		}
		if v, ok := m["yaw"].(float64); ok {
			p.yaw = math.Remainder(v, 2*math.Pi)
		}
		if v, ok := m["pitch"].(float64); ok {
			p.pitch = clamp(v, -1.35, 1.35)
		}
		if active, ok := m["active"].(bool); ok && !active {
			p.pendingFire = false
		} else if g.phase == "live" && p.alive && flag(m, "fire") && !flag(p.input, "fire") {
			p.pendingFire = true
			p.pendingFireUntil = t + .15
			p.pendingFireWeapon = p.weapon
		}
		// Preserve quick taps even if both input packets arrive between two ticks.
		if g.undead() && p.alive && g.phase == "live" {
			if flag(m, "use") && !flag(p.input, "use") && g.rescueTarget(p, t) == nil {
				p.z.tap = true
			}
		}
		p.input = m
		p.lastInput = t
		if v, ok := m["seq"].(float64); ok {
			p.inputSeq = v
		}
	case "buy":
		g.buy(p, str(m, "id"))
	case "select":
		id := str(m, "id")
		if (!g.forcedGun() || id == "knife" || id == p.primary || id == p.secondary) && (!g.rules.KnifeOnly || id == "knife") && p.alive && p.guns[id] != nil && id != p.weapon {
			p.weapon = id
			p.manualReload = ""
			p.reload = 0
			p.latch = flag(p.input, "fire")
			p.pendingFire = false
			p.lastShot = math.Max(p.lastShot, t+.18-1/p.stats(id).rate)
		}
	case "drop":
		if g.undead() {
			return
		}
		if !g.forcedGun() && !g.rules.KnifeOnly && p.alive && g.phase == "live" && t-p.lastDrop > .35 {
			p.lastDrop = t
			g.dropPrimary(p)
		}
	case "pickup":
		if g.undead() {
			return
		}
		if !g.forcedGun() && !g.rules.KnifeOnly && p.alive && g.phase == "live" && t-p.lastDrop > .35 {
			p.lastDrop = t
			g.pickup(p)
		}
	case "ping":
		if n, ok := m["nonce"].(float64); ok {
			send(peer, M{"type": "pong", "nonce": n})
		}
	case "chat":
		if t-peer.lastChat >= .7 {
			peer.lastChat = t
			if s := trim(str(m, "text"), 160); s != "" {
				scope := "all"
				if !g.solo() && str(m, "scope") == "team" {
					scope = "team"
				}
				g.emit("chat", M{"name": p.name, "team": p.team, "text": s, "scope": scope})
			}
		}
	}
}
func frame(op byte, b []byte) []byte {
	h := []byte{128 | op}
	n := len(b)
	if n < 126 {
		h = append(h, byte(n))
	} else if n <= 65535 {
		h = append(h, 126, byte(n>>8), byte(n))
	} else {
		h = append(h, 127, 0, 0, 0, 0, byte(n>>24), byte(n>>16), byte(n>>8), byte(n))
	}
	return append(h, b...)
}
func queue(p *Peer, b []byte) {
	select {
	case p.out <- b:
	default:
		if p.conn != nil {
			p.conn.Close()
		}
	}
}
func send(p *Peer, m M) {
	b, e := json.Marshal(m)
	if e == nil {
		queue(p, frame(1, b))
	}
}
func readFrame(r *bufio.Reader) (byte, []byte, error) {
	h := make([]byte, 2)
	if _, e := io.ReadFull(r, h); e != nil {
		return 0, nil, e
	}
	if h[0]&128 == 0 || h[0]&112 != 0 || h[1]&128 == 0 {
		return 0, nil, fmt.Errorf("invalid frame")
	}
	n := int(h[1] & 127)
	if n == 126 {
		b := make([]byte, 2)
		if _, e := io.ReadFull(r, b); e != nil {
			return 0, nil, e
		}
		n = int(binary.BigEndian.Uint16(b))
	} else if n == 127 {
		return 0, nil, fmt.Errorf("too large")
	}
	op := h[0] & 15
	if n > 8192 || (op >= 8 && n > 125) {
		return 0, nil, fmt.Errorf("too large")
	}
	mask := make([]byte, 4)
	if _, e := io.ReadFull(r, mask); e != nil {
		return 0, nil, e
	}
	b := make([]byte, n)
	if _, e := io.ReadFull(r, b); e != nil {
		return 0, nil, e
	}
	for i := range b {
		b[i] ^= mask[i%4]
	}
	return op, b, nil
}
func ws(w http.ResponseWriter, r *http.Request) {
	if origin := r.Header.Get("Origin"); origin != "" {
		u, err := url.Parse(origin)
		if err != nil || !strings.EqualFold(u.Host, r.Host) || (u.Scheme != "http" && u.Scheme != "https") {
			http.Error(w, "Origin refused", 403)
			return
		}
	}
	key := r.Header.Get("Sec-WebSocket-Key")
	if !strings.EqualFold(r.Header.Get("Upgrade"), "websocket") || key == "" || r.Header.Get("Sec-WebSocket-Version") != "13" {
		http.Error(w, "WebSocket required", 400)
		return
	}
	g.mu.Lock()
	room := findRoom(r.URL.Query().Get("room"))
	if room == nil {
		g.mu.Unlock()
		http.Error(w, "Lobby introuvable", 404)
		return
	}
	if len(room.game.peers) >= 24 || totalPeers() >= 96 {
		g.mu.Unlock()
		http.Error(w, "Full", 503)
		return
	}
	c, rw, e := w.(http.Hijacker).Hijack()
	if e != nil {
		g.mu.Unlock()
		return
	}
	p := &Peer{conn: c, spare: make(chan []byte, 2), out: make(chan []byte, 64)}
	room.game.peers[p] = true
	g.mu.Unlock()
	defer func() {
		c.Close()
		g.mu.Lock()
		delete(room.game.peers, p)
		activateRoom(room)
		if p.p != nil {
			room.game.remove(p.p)
			room.game.emit("notice", M{"text": p.p.name + " a quitté."})
		}
		if room.id != "default" && room.game.humans() == 0 && p.p != nil {
			for other := range room.game.peers {
				if other.conn != nil {
					other.conn.Close()
				}
			}
			delete(rooms, room.id)
		}
		close(p.out)
		g.mu.Unlock()
	}()
	h := sha1.Sum([]byte(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"))
	c.SetWriteDeadline(time.Now().Add(5 * time.Second))
	fmt.Fprintf(rw, "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: %s\r\n\r\n", base64.StdEncoding.EncodeToString(h[:]))
	if rw.Flush() != nil {
		return
	}
	go func() {
		defer c.Close()
		for b := range p.out {
			c.SetWriteDeadline(time.Now().Add(5 * time.Second))
			if _, e := c.Write(b); e != nil {
				return
			}
			p.recycle(b)
		}
	}()
	c.SetReadDeadline(time.Now().Add(90 * time.Second))
	for {
		op, b, e := readFrame(rw.Reader)
		if e != nil {
			return
		}
		switch op {
		case 8:
			return
		case 9:
			queue(p, frame(10, b))
		case 10:
			c.SetReadDeadline(time.Now().Add(90 * time.Second))
		case 1:
			var m M
			if json.Unmarshal(b, &m) == nil {
				g.mu.Lock()
				activateRoom(room)
				room.game.message(p, m)
				joined := p.p != nil
				g.mu.Unlock()
				if joined {
					c.SetReadDeadline(time.Now().Add(90 * time.Second))
				}
			}
		default:
			return
		}
	}
}

var tickMaxMs float64
var tickCount uint64

func main() {
	configureMap(strings.ToLower(os.Getenv("LOCKDOWN_MAP")))
	for i := range walk {
		walk[i] = !blocked(float64(i%mapW)+.5, float64(i/mapW)+.5, .45)
	}
	if s := os.Getenv("BOTS_PER_TEAM"); s != "" {
		if n, e := strconv.Atoi(s); e == nil {
			g.target = max(0, min(5, n))
		}
	}
	for _, opt := range []struct {
		key    string
		dest   *int
		lo, hi int
	}{{"WIN_ROUNDS", &g.winTarget, 1, 16}, {"BUY_SECONDS", &g.buySeconds, 5, 30}, {"ROUND_SECONDS", &g.roundSeconds, 30, 240}} {
		if n, e := strconv.Atoi(os.Getenv(opt.key)); e == nil {
			*opt.dest = max(opt.lo, min(opt.hi, n))
		}
	}
	if d := os.Getenv("BOT_DIFFICULTY"); d == "easy" || d == "normal" || d == "hard" {
		g.difficulty = d
	}
	port := os.Getenv("PORT")
	if len(os.Args) > 1 {
		port = os.Args[1]
	}
	if port == "" {
		port = "8080"
	}
	initRooms(mapName)
	mux := http.NewServeMux()
	mux.HandleFunc("/api/lobbies", lobbyAPI)
	mapEndpoints(mux)
	mux.HandleFunc("/ws", ws)
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		g.mu.Lock()
		defer g.mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		room := findRoom(r.URL.Query().Get("room"))
		if room == nil {
			http.NotFound(w, r)
			return
		}
		game := room.game
		json.NewEncoder(w).Encode(M{"ok": true, "humans": game.humans(), "phase": game.phase, "round": game.round, "score": game.score, "goal": game.goal(), "bots": game.target, "version": "44.1", "map": room.mapID, "mode": game.mode, "tickMaxMs": tickMaxMs, "tickCount": tickCount})
	})
	mux.HandleFunc("/", webAssets())
	bind := os.Getenv("BIND_IP")
	l, e := net.Listen("tcp", net.JoinHostPort(bind, port))
	if e != nil {
		fmt.Println(e)
		return
	}
	fmt.Println("\nLOCKDOWN 44.1 // KEYSTONE // LOBBIES")
	if bind == "" || bind == "0.0.0.0" || bind == "::" {
		fmt.Println("Local: http://localhost:" + port)
	} else {
		fmt.Println("Interface: http://" + net.JoinHostPort(bind, port))
	}
	interfaces, _ := net.Interfaces()
	for _, it := range interfaces {
		if bind != "" && bind != "0.0.0.0" && bind != "::" {
			break
		}
		if it.Flags&net.FlagUp == 0 || it.Flags&net.FlagLoopback != 0 {
			continue
		}
		addrs, _ := it.Addrs()
		for _, a := range addrs {
			if x, ok := a.(*net.IPNet); ok && x.IP.To4() != nil && !x.IP.IsLoopback() {
				fmt.Printf("%-20s http://%s:%s\n", it.Name, x.IP.String(), port)
			}
		}
	}

	fmt.Printf("Equipe: %d avec bots | Objectif: %d | Difficulte: %s | Ctrl+C pour arreter\n", g.target, g.goal(), g.difficulty)
	go func() {
		ticker := time.NewTicker(25 * time.Millisecond)
		defer ticker.Stop()
		for range ticker.C {
			start := time.Now()
			g.mu.Lock()
			tickRooms()
			tickMaxMs = math.Max(tickMaxMs, float64(time.Since(start).Microseconds())/1000)
			tickCount++
			g.mu.Unlock()
		}
	}()
	go func() {
		for range time.Tick(20 * time.Second) {
			g.mu.Lock()
			for _, room := range rooms {
				for p := range room.game.peers {
					queue(p, frame(9, nil))
				}
			}
			g.mu.Unlock()
		}
	}()
	srv := http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	fmt.Println(srv.Serve(l))
}
