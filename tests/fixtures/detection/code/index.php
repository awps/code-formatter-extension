<?php

declare(strict_types=1);

namespace App;

use App\Models\Item;

function render_items(array $items): string
{
    $html = '<ul>';
    foreach ($items as $item) {
        $html .= '<li>' . htmlspecialchars($item->title) . '</li>';
    }
    return $html . '</ul>';
}

$items = Item::all();
echo render_items($items);
