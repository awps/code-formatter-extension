#!/usr/bin/env python3
"""Count words in text files."""

import argparse
import sys
from collections import Counter
from pathlib import Path


class WordCounter:
    def __init__(self, min_length: int = 1):
        self.min_length = min_length
        self.counts = Counter()

    def add_text(self, text: str) -> None:
        for word in text.split():
            word = word.strip('.,;:!?').lower()
            if len(word) >= self.min_length:
                self.counts[word] += 1

    def top(self, n: int = 10):
        return self.counts.most_common(n)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('files', nargs='+', type=Path)
    parser.add_argument('--min-length', type=int, default=3)
    args = parser.parse_args(argv)

    counter = WordCounter(args.min_length)
    for path in args.files:
        try:
            counter.add_text(path.read_text())
        except OSError as error:
            print(f'skipping {path}: {error}', file=sys.stderr)

    for word, count in counter.top():
        print(f'{count:6d} {word}')


if __name__ == '__main__':
    main()
