package com.example.inventory;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

public class Main {
    private final List<Item> items = new ArrayList<>();

    public static void main(String[] args) {
        Main app = new Main();
        app.addItem(new Item(1, "first"));
        app.findItem(1).ifPresent(item -> System.out.println(item.getTitle()));
    }

    public void addItem(Item item) {
        items.add(item);
    }

    public Optional<Item> findItem(int id) {
        return items.stream()
            .filter(item -> item.getId() == id)
            .findFirst();
    }

    @Override
    public String toString() {
        return "Main{items=" + items + "}";
    }
}

class Item {
    private final int id;
    private final String title;

    Item(int id, String title) {
        this.id = id;
        this.title = title;
    }

    public int getId() { return id; }
    public String getTitle() { return title; }
}
