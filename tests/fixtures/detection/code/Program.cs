using System;
using System.Collections.Generic;
using System.Linq;

namespace Inventory
{
    public class Item
    {
        public int Id { get; set; }
        public string Title { get; set; }
    }

    public static class Program
    {
        private static readonly List<Item> Items = new List<Item>();

        public static void Main(string[] args)
        {
            AddItem(new Item { Id = 1, Title = "first" });
            var item = FindItem(1);
            Console.WriteLine(item?.Title ?? "not found");
        }

        public static void AddItem(Item item)
        {
            Items.Add(item);
        }

        public static Item FindItem(int id)
        {
            return Items.FirstOrDefault(i => i.Id == id);
        }
    }
}
