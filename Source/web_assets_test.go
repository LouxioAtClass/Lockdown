package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestEmbeddedRevalidation(t *testing.T) {
	assets := webAssets()
	for _, path := range []string{"/", "/play", "/client.js", "/vote-opera.jpg", "/Inter_400Regular.woff"} {
		r := httptest.NewRequest("GET", path, nil)
		a := httptest.NewRecorder()
		assets(a, r)
		tag := a.Header().Get("ETag")
		if tag == "" || a.Code != 200 || a.Body.Len() == 0 {
			t.Fatal("asset", path, a.Code)
		}
		r.Header.Set("If-None-Match", tag)
		b := httptest.NewRecorder()
		assets(b, r)
		if b.Code != 304 || b.Body.Len() != 0 {
			t.Fatal("revalidation", path, b.Code)
		}
	}
}
func TestCatalogKeepsRoomActive(t *testing.T) {
	initRooms("coast")
	mux := http.NewServeMux()
	mapEndpoints(mux)
	room := &Room{mapID: "opera", game: &Game{mode: "zombies", broken: map[int]bool{2: true}}}
	activateRoom(room)
	defer activate("coast")
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, httptest.NewRequest("GET", "/api/maps", nil))
	var all map[string]M
	if json.Unmarshal(rr.Body.Bytes(), &all) != nil || len(all) != len(maps) || all["opera"]["name"] != "opera" {
		t.Fatal("wrong maps")
	}
	if mapName != "opera" || activeDestruction != room.game || !wallGone(2) {
		t.Fatal("lobby preview modified live match")
	}
}
