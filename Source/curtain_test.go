package main

import "testing"

func theatre(t *testing.T, remix bool) (*Game, *Player) {
	initRooms("coast")
	t.Cleanup(func() { activate("coast") })
	g := &Game{mode: "zombies", remix: remix, score: map[string]int{}}
	activateRoom(&Room{mapID: "opera", game: g})
	p := g.make("Fran", "T", false)
	g.start()
	g.z.Started = true
	return g, p
}
func TestClassicShow(t *testing.T) {
	g, p := theatre(t, false)
	g.waveTick(5)
	if g.round != 2 || len(p.z.Offer) > 0 {
		t.Fatal("classic draft")
	}
	p.z.Charge = 100
	g.curtainAction(p, "pulse", 6)
	if p.z.Charge != 100 {
		t.Fatal("remix ability in classic")
	}
	g.round = 4
	g.waveTick(18)
	if g.players[1].name != "Traqueur" {
		t.Fatal("pack")
	}
	p.guns["pistol"].reserve = 0
	g.z.Queue = 0
	g.players[1].alive = false
	g.waveTick(20)
	if p.guns["pistol"].reserve != p.stats("pistol").reserve {
		t.Fatal("pack bonus")
	}
	g.round = 6
	g.curtainAction(p, "vote", 21)
	g.waveTick(33)
	if g.z.Exit != 0 || g.z.Goal != "" {
		t.Fatal("classic must be endless")
	}
}
func TestTheatreEconomy(t *testing.T) {
	g, p := theatre(t, false)
	b := &g.z.Boards[0]
	b.Planks = 1
	p.V = b.V
	g.repair(p, 10, true)
	g.repair(p, 11, true)
	if b.Planks != 2 || p.money != 760 {
		t.Fatal("repair", b, p.money)
	}
	g.z.Queue = 1
	g.spawnGhoul(12)
	v := g.players[1]
	v.z.breach = 1
	v.z.outside = 2.13 // already at the sill
	if !g.heldBack(v, 13) || b.Planks != 1 {
		t.Fatal("barricade")
	}
	p.V = V{28, 40}
	g.openGate(p)
	p.money = 2000
	g.startArc(p, 15)
	if p.money != 2000 {
		t.Fatal("offline")
	}
	g.z.Power = true
	g.startArc(p, 16)
	g.startArc(p, 17)
	if p.money != 1350 {
		t.Fatal("cooldown", p.money)
	}
	v.V = V{28, 38.5}
	g.stageFX(18)
	if v.alive {
		t.Fatal("arc")
	}
	g.z.rolls = 6
	before := p.money
	g.spin(p, 800, 20)
	g.spin(p, 800, 21)
	if p.money != before-800 || p.primary != "" || g.z.Reel == nil {
		t.Fatal("reel")
	}
	g.spin(p, 800, 22)
	if p.primary == "" || g.z.Moves != 1 || g.z.Reel != nil {
		t.Fatal("accept")
	}
	p.money = 20000
	for i := 0; i < 4; i++ {
		g.purchase(p, outlet{ID: "forge", Cost: 3000})
	}
	if p.money != 6500 || p.z.tiers[p.weapon] != 3 {
		t.Fatal("workshop cap")
	}
}
func TestRemixShow(t *testing.T) {
	g, p := theatre(t, true)
	g.waveTick(5)
	if len(p.z.Offer) != 3 {
		t.Fatal("offer")
	}
	pick := p.z.Offer[0]
	g.curtainAction(p, "cheat", 6)
	if len(p.z.Offer) != 3 {
		t.Fatal("invalid pick")
	}
	g.curtainAction(p, pick, 6)
	g.curtainAction(p, pick, 6)
	if p.z.Build[pick] != 1 || len(p.z.Offer) != 0 {
		t.Fatal("double draft")
	}
	g.returnPlayer(p, 0)
	if p.z.Build[pick] != 1 {
		t.Fatal("lost talent")
	}
	g.round = 6
	q := g.make("Syd", "T", false)
	g.newSurvivor(q, 1)
	g.curtainAction(p, "vote", 7)
	g.waveTick(8)
	if g.z.Votes != 1 || g.z.Quorum != 2 {
		t.Fatal("majority")
	}
	g.curtainAction(q, "vote", 9)
	g.waveTick(18)
	if g.z.Exit != 53 || g.round != 5 {
		t.Fatal("escape clock", g.z.Exit)
	}
	p.z.Charge = 100
	g.curtainAction(p, "pulse", 19)
	if p.z.Charge != 0 {
		t.Fatal("pulse")
	}
	g.waveTick(53)
	if g.phase != "match" || !g.z.Escaped || len(g.players) != 2 || g.score["T"] != 5 {
		t.Fatal("win")
	}
	g.reset()
	if g.z.Escaped || g.round != 1 || len(p.z.Build) > 0 || !g.z.Remix {
		t.Fatal("reset")
	}
}
func TestWarnAndDodge(t *testing.T) {
	g, p := theatre(t, true)
	g.round = 5
	g.z.Queue = 1
	g.spawnGhoul(8)
	v := g.players[1]
	p.protectedUntil = 0
	v.z.breach = 0
	v.V = p.V
	v.X += 3
	g.ghoul(v, 11)
	if len(g.z.Warnings) != 1 {
		t.Fatal("windup")
	}
	p.X += 6
	g.encore(13)
	if p.hp != 100 {
		t.Fatal("dodge")
	}
	g.z.Warnings = []danger{{14, Vec{p.X, .1, p.Z}, 3, v}}
	g.encore(14)
	if p.hp != 62 || len(g.z.Warnings) != 0 {
		t.Fatal("shock", p.hp)
	}
}
func TestFulgure(t *testing.T) {
	g, p := theatre(t, false)
	var pack []*Player
	for i := 0; i < 5; i++ {
		v := g.make("Mordu", "CT", true)
		spawn(v, 0)
		v.V = V{24 + float64(i), 53}
		pack = append(pack, v)
	}
	g.chain(p, pack[0], 20)
	for i, v := range pack {
		if (i == 0 || i == 4) != (v.hp == 100) {
			t.Fatal("chain", i, v.hp)
		}
	}
}
