#include <iostream>
#include <string>
#include <vector>
#include <algorithm>

namespace inventory {

struct Item {
    int id;
    std::string title;
};

class Store {
public:
    void add(const Item& item) { items_.push_back(item); }

    const Item* find(int id) const {
        auto it = std::find_if(items_.begin(), items_.end(),
                               [id](const Item& item) { return item.id == id; });
        return it == items_.end() ? nullptr : &*it;
    }

private:
    std::vector<Item> items_;
};

}  // namespace inventory

int main() {
    inventory::Store store;
    store.add({1, "first"});
    if (const auto* item = store.find(1)) {
        std::cout << item->title << std::endl;
    }
    return 0;
}
