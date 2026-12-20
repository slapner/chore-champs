package com.chorechamps.tv.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.chorechamps.tv.data.AppState
import com.chorechamps.tv.data.LedgerEntry
import com.chorechamps.tv.domain.isEmojiIcon

/*
 * Stroke icons in a 24-unit box. Chore/reward paths come from Phone-Chores / Phone-Rewards
 * mockups; the rest are drawn in the same style. Keys match ICONS in contract.ts.
 */
object IconPaths {
    val map: Map<String, String> = mapOf(
        "bed" to "M3 7v11M3 14h18M21 18v-5a3 3 0 0 0-3-3h-8v4M5.5 10.5h2.5a1 1 0 0 1 1 1v2.5",
        "dog" to "M6.5 9.5a1.5 2 0 1 1 3 0a1.5 2 0 1 1-3 0M14.5 9.5a1.5 2 0 1 1 3 0a1.5 2 0 1 1-3 0M3.5 13a1.5 1.5 0 1 1 3 0a1.5 1.5 0 1 1-3 0M17.5 13a1.5 1.5 0 1 1 3 0a1.5 1.5 0 1 1-3 0M12 13c-3 0-5 3-5 5a2 2 0 0 0 2 2c1 0 2-.6 3-.6s2 .6 3 .6a2 2 0 0 0 2-2c0-2-2-5-5-5z",
        "dishes" to "M5 3h14v18H5zM5 8h14M8 5.5h.01M11 5.5h.01M12 11a4 4 0 1 0 0 8a4 4 0 1 0 0-8",
        "broom" to "M15 3l-4 8M7 11h8l2 10H5zM9 15v6M13 15v6",
        "book" to "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21a2 2 0 0 1 2-2h13v2M8 7h7",
        "trash" to "M4 7h16M10 3h4M6 7l1 13h10l1-13M10 11v6M14 11v6",
        "pot" to "M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM2 10h2M20 10h2M9 6c0-1 1-1 1-2M14 6c0-1 1-1 1-2",
        "heart" to "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
        "star" to "M12 3l2.6 5.6 6.1.7-4.5 4.1 1.2 6L12 16.4l-5.4 3 1.2-6-4.5-4.1 6.1-.7z",
        "sparkle" to "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z",
        "plant" to "M12 21v-8M12 13c0-4 3-6 7-6c0 4-3 6-7 6zM12 15c0-3-2-5-6-5c0 3 2 5 6 5zM7 21h10",
        "laundry" to "M5 3h14v18H5zM5 7h14M8 5h.01M12 10a4 4 0 1 0 0 8a4 4 0 1 0 0-8M9.5 14q1.25-1 2.5 0t2.5 0",
        "car" to "M3 16v-3l2-5h14l2 5v3zM3 16v2h3v-2M18 16v2h3v-2M7.5 13h.01M16.5 13h.01",
        "alert" to "M12 3l10 18H2zM12 10v5M12 18h.01",
        "clock" to "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7v5l3 2",
        "film" to "M4 5h16v14H4zM8 5v14M16 5v14M4 9.5h4M4 14.5h4M16 9.5h4M16 14.5h4",
        "screen" to "M3 5h18v11H3zM8 20h8M12 16v4M12 8v3l2 1.5",
        "icecream" to "M7.5 10a4.5 4.5 0 0 1 9 0zM7.5 10l4.5 11 4.5-11",
        "moon" to "M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z",
        "lego" to "M3 10h18v9H3zM6 10V7h4v3M14 10V7h4v3",
        "gift" to "M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0",
        "pizza" to "M12 21L3 6q9-5 18 0zM4.5 8.5q7.5-4 15 0M10 10.5h.01M14 13h.01M11.5 15.5h.01",
        "game" to "M6 8h12a4 4 0 0 1 4 4v1a4 4 0 0 1-7 2.6H9A4 4 0 0 1 2 13v-1a4 4 0 0 1 4-4zM7 10v4M5 12h4M16 11h.01M18 13h.01",
        // UI glyphs
        "back" to "M14.5 6L8.5 12l6 6",
        "next" to "M9.5 6l6 6-6 6",
        "check" to "M6 12.5l4 4 8-8.5",
        "flag" to "M6 21V3M6 4h11l-2.5 3.5L17 11H6",
        "wifiOff" to "M3 9a14 14 0 0 1 18 0M6 12.5a9.5 9.5 0 0 1 12 0M9 16a5 5 0 0 1 6 0M4 4l16 16M12 19.5h.01",
        "phone" to "M7 2.5h10v19H7zM11 18.5h2",
        "gear" to "M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8",
        "tv" to "M3 5h18v12H3zM8 21h8",
        "target" to "M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8",
    )

    fun of(key: String?): String = map[key] ?: map.getValue("star")
}

/**
 * A chore/reward/goal icon. [key] is a drawn-icon key (stroked in [color]) or, per contract.ts,
 * an emoji such as "🦷" — that renders as color emoji text (system emoji font) filling the same box.
 */
@Composable
fun Icon(key: String?, color: Color, modifier: Modifier = Modifier, strokeWidth: Float = 2.2f) {
    if (key != null && key !in IconPaths.map && isEmojiIcon(key)) {
        EmojiIcon(key, modifier)
        return
    }
    val d = IconPaths.of(key)
    Canvas(modifier) { svg(24f) { path(d, stroke = color, strokeWidth = strokeWidth) } }
}

/** Emoji text centered in, and sized to, the box a drawn icon would take. */
@Composable
fun EmojiIcon(emoji: String, modifier: Modifier = Modifier) {
    BoxWithConstraints(modifier, contentAlignment = Alignment.Center) {
        val fit = if (maxHeight < maxWidth) maxHeight else maxWidth
        val box = if (fit == Dp.Infinity) 24.dp else fit
        // Emoji glyphs are drawn a bit larger than their font size; 0.8 keeps them inside the box.
        val fontSize = with(LocalDensity.current) { (box * 0.8f).toSp() }
        BasicText(
            text = emoji,
            style = TextStyle(fontSize = fontSize, lineHeight = fontSize, textAlign = TextAlign.Center, color = Color.Black),
            maxLines = 1,
            softWrap = false,
        )
    }
}

/** Best icon for a ledger line: the chore's or reward's own icon, else by kind. */
fun iconFor(entry: LedgerEntry, state: AppState?): String {
    entry.choreId?.let { id -> state?.chores?.firstOrNull { it.id == id }?.let { return it.icon } }
    entry.rewardId?.let { id -> state?.rewards?.firstOrNull { it.id == id }?.let { return it.icon } }
    return when (entry.kind) {
        "redeem" -> "gift"
        "goal" -> "target"
        "deduct" -> "alert"
        else -> if (entry.delta < 0) "alert" else "star"
    }
}

/** Icon for a celebration reason chip: match chore/reward titles, else by kind. */
fun iconForReason(reason: String, kind: String, state: AppState?): String {
    state?.chores?.firstOrNull { it.title.equals(reason, ignoreCase = true) }?.let { return it.icon }
    state?.rewards?.firstOrNull { reason.contains(it.title, ignoreCase = true) }?.let { return it.icon }
    return when (kind) {
        "redeem" -> "gift"
        "goal" -> "target"
        "deduct" -> "alert"
        else -> "star"
    }
}
