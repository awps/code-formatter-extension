package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
)

type Item struct {
	ID    int    `json:"id"`
	Title string `json:"title"`
}

var items = []Item{{ID: 1, Title: "first"}}

func listItems(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if err := json.NewEncoder(w).Encode(items); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
	}
}

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/items", listItems)

	fmt.Printf("listening on :%s\n", port)
	log.Fatal(http.ListenAndServe(":"+port, mux))
}
