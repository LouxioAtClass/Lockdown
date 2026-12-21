package main

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"path"
	"time"
)

// Only public files are exposed. The two HTML entry points keep their
// original routes. Browsers revalidate with a content hash on every version.
func webAssets() http.HandlerFunc {
	type entry struct{ filename, mime, etag string }
	cache := map[string]entry{}
	types := map[string]string{
		".html": "text/html; charset=utf-8", ".js": "application/javascript",
		".css": "text/css", ".jpg": "image/jpeg", ".woff": "font/woff", ".svg": "image/svg+xml",
	}
	files, err := assets.ReadDir("public")
	if err != nil {
		panic(err)
	}
	for _, f := range files {
		name := f.Name()
		mime := types[path.Ext(name)]
		if mime == "" || f.IsDir() {
			continue
		}
		route := "/" + name
		switch name {
		case "index.html":
			route = "/play"
		case "lobby.html":
			route = "/"
		}
		src, err := assets.Open("public/" + name)
		if err != nil {
			panic(err)
		}
		hash := sha256.New()
		_, err = io.Copy(hash, src)
		src.Close()
		if err != nil {
			panic(err)
		}
		cache[route] = entry{name, mime, fmt.Sprintf(`"%x"`, hash.Sum(nil))}
	}
	return func(w http.ResponseWriter, r *http.Request) {
		file, ok := cache[r.URL.Path]
		if !ok {
			http.NotFound(w, r)
			return
		}
		src, err := assets.Open("public/" + file.filename)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		defer src.Close()
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("Content-Type", file.mime)
		w.Header().Set("ETag", file.etag)
		// embed.FS regular files support seeking without copying the file body.
		http.ServeContent(w, r, file.filename, time.Time{}, src.(io.ReadSeeker))
	}
}

// Take the immutable map snapshot once before the first server tick. A
// menu preview cannot switch the active game or block a running simulation.
func mapEndpoints(mux *http.ServeMux) {
	original := mapName
	catalog := map[string]json.RawMessage{}
	for id := range maps {
		activate(id)
		data, err := json.Marshal(mapPayload())
		if err != nil {
			panic(err)
		}
		geometry.encoded = data
		catalog[id] = data
	}
	activate(original)
	full, err := json.Marshal(catalog)
	if err != nil {
		panic(err)
	}
	mux.HandleFunc("/api/maps", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write(full)
	})
	mux.HandleFunc("/map.js", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/javascript")
		w.Header().Set("Cache-Control", "no-store")
		g.mu.Lock()
		room := findRoom(r.URL.Query().Get("room"))
		if room == nil {
			g.mu.Unlock()
			http.NotFound(w, r)
			return
		}
		base := catalog[room.mapID]
		payload := M{"room": room.id, "mode": room.game.mode, "arcade": room.game.arcade, "rules": room.game.rules}
		g.mu.Unlock()
		b, err := json.Marshal(payload)
		if err != nil {
			http.Error(w, "Map unavailable", 500)
			return
		}
		// Both fragments are encoded JSON objects. Only room settings vary.
		w.Write([]byte("window.LOCKDOWN_MAP="))
		w.Write(b[:len(b)-1])
		w.Write([]byte(","))
		w.Write(base[1:])
		w.Write([]byte(";"))
	})
}

// Reuse the same map bytes for late joins and map votes. Each socket writer
// owns its final frame, including when a lobby switches maps mid-write.
func sendMap(p *Peer, kind, id string) {
	data := currentGrid().encoded
	if len(data) == 0 {
		// Servers without HTTP handlers (including simulation tests).
		var err error
		data, err = json.Marshal(mapPayload())
		if err != nil {
			return
		}
	}
	header, err := json.Marshal(struct {
		Type string `json:"type"`
		ID   string `json:"id,omitempty"`
	}{kind, id})
	if err != nil {
		return
	}
	msg := make([]byte, 0, len(header)+len(data)+8)
	msg = append(msg, header[:len(header)-1]...)
	msg = append(msg, `,"map":`...)
	msg = append(msg, data...)
	msg = append(msg, '}')
	queue(p, p.packSnapshot(msg))
}
