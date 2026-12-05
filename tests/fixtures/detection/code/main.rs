use std::collections::HashMap;
use std::fs;
use std::io::{self, Read};

#[derive(Debug, Default)]
struct Stats {
    lines: usize,
    words: usize,
}

impl Stats {
    fn add(&mut self, text: &str) {
        self.lines += text.lines().count();
        self.words += text.split_whitespace().count();
    }
}

fn count_words(text: &str) -> HashMap<String, usize> {
    let mut counts = HashMap::new();
    for word in text.split_whitespace() {
        *counts.entry(word.to_lowercase()).or_insert(0) += 1;
    }
    counts
}

fn main() -> io::Result<()> {
    let mut input = String::new();
    io::stdin().read_to_string(&mut input)?;
    let mut stats = Stats::default();
    stats.add(&input);

    let counts = count_words(&input);
    let config = fs::read_to_string("config.txt").unwrap_or_default();
    println!("{:?} {} {}", stats, counts.len(), config.len());
    Ok(())
}
