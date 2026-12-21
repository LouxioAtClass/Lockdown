package main

import "encoding/hex"

func validDye(id string) bool {
	if len(id) != 7 || id[0] != '#' {
		return false
	}
	_, err := hex.DecodeString(id[1:])
	return err == nil
}

// Accept only the game's catalog keys. No custom asset data or profile stats.
func (p *Player) appearance(m M) {
	p.suit = ""
	if c := str(m, "suit"); validDye(c) {
		p.suit = c
	}
	p.hat = partyHat(str(m, "hat"))
	p.glove = "stock"
	switch id := str(m, "glove"); id {
	case "gum", "olive", "slate", "crimson":
		p.glove = id
	}
	p.title = ""
	switch id := str(m, "title"); id {
	case "debut", "victory", "veteran", "sharpshooter", "streak", "century", "master", "champion":
		p.title = id
	}
	p.styles = map[string]string{}
	styles, _ := m["styles"].(M)
	for w := range weapons {
		switch id := str(styles, w); id {
		case "pop", "soda", "oxide", "arctic", "night", "gold", "hazard", "phantom", "prestige":
			p.styles[w] = id
		default:
			if validDye(id) {
				p.styles[w] = id
			}
		}
	}
}
