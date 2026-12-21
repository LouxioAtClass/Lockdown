package main

import "math/rand"

type MatchRules struct {
	SpawnSeconds    *int `json:"spawnSeconds"`
	HeadshotPercent int  `json:"headshotPercent"`
	KnifeOnly       bool `json:"knifeOnly"`
	SpeedPercent    int  `json:"speedPercent"`
	GravityPercent  int  `json:"gravityPercent"`
	InstantReload   bool `json:"instantReload"`
	FriendlyFire    bool `json:"friendlyFire"`
	DamagePercent   int  `json:"damagePercent"`
	HeadOnly        bool `json:"headOnly"`
	InfiniteReserve bool `json:"infiniteReserve"`
	RandomLoadout   bool `json:"randomLoadout"`
}

func normalizeRules(r MatchRules, mode string) MatchRules {
	if r.SpawnSeconds != nil {
		v := max(0, min(5, *r.SpawnSeconds))
		r.SpawnSeconds = &v
	}
	if r.HeadshotPercent != 0 {
		r.HeadshotPercent = max(100, min(500, r.HeadshotPercent))
	}
	if r.SpeedPercent != 0 {
		r.SpeedPercent = max(50, min(200, r.SpeedPercent))
		if r.SpeedPercent == 100 {
			r.SpeedPercent = 0
		}
	}
	if r.GravityPercent != 0 {
		r.GravityPercent = max(25, min(200, r.GravityPercent))
		if r.GravityPercent == 100 {
			r.GravityPercent = 0
		}
	}
	if r.DamagePercent != 0 {
		r.DamagePercent = max(25, min(200, r.DamagePercent))
		if r.DamagePercent == 100 {
			r.DamagePercent = 0
		}
	}
	if mode == "instagib" || mode == "chamber" {
		r.DamagePercent = 0
	}
	if mode == "ffa" || mode == "gungame" || (mode == "instagib" || mode == "chamber") {
		r.FriendlyFire = false
	}
	if mode != "ffa" && mode != "tdm" {
		r.RandomLoadout = false
	}
	if mode == "instagib" || mode == "chamber" {
		r.HeadOnly = false
	}
	if mode == "gungame" || (mode == "instagib" || mode == "chamber") {
		r.KnifeOnly = false
	}
	if r.KnifeOnly {
		r.RandomLoadout = false
		r.HeadOnly = false
	}
	if mode == "chamber" {
		r.InfiniteReserve = false
		r.InstantReload = false
	}
	return r
}
func (g *Game) randomLoadout(p *Player) {
	if !g.rules.RandomLoadout || g.forcedGun() {
		return
	}
	pool := []string{"rifle", "smg", "sniper", "pistol", "compact", "carbine", "marksman", "heavy", "breach", "swift", "legacy", "warden", "knife", "launcher"}
	if g.rules.HeadOnly {
		pool = pool[:len(pool)-1]
		pool = pool[:len(pool)-1]
	}
	id := pool[rand.Intn(len(pool))]
	p.primary = ""
	p.secondary = ""
	p.guns = map[string]*Gun{"pistol": newGun("pistol"), "knife": newGun("knife")}
	if isSidearm(id) && id != "pistol" {
		delete(p.guns, "pistol")
		p.secondary = id
		p.guns[id] = newGun(id)
	} else if id != "pistol" && id != "knife" {
		p.primary = id
		p.guns[id] = newGun(id)
	}
	p.weapon = id
	p.reload = 0
}

func (g *Game) ensureKnifeRules(p *Player) {
	if !g.rules.KnifeOnly {
		return
	}
	if p.weapon != "knife" {
		p.weapon = "knife"
		p.primary = ""
		p.guns = map[string]*Gun{"knife": newGun("knife")}
		p.reload = 0
	}
}

// Nil preserves the default for older lobby clients. Zero explicitly disables protection.
func (g *Game) spawnProtection() float64 {
	if g.rules.SpawnSeconds != nil {
		return float64(*g.rules.SpawnSeconds)
	}
	return 2
}
func (g *Game) headMultiplier(w Weapon) float64 {
	if g.rules.HeadshotPercent > 0 {
		return float64(g.rules.HeadshotPercent) / 100
	}
	return w.head
}
