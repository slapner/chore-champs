package com.chorechamps.tv.domain

import com.chorechamps.tv.data.AppState
import com.chorechamps.tv.data.CelebrateEvent
import com.chorechamps.tv.data.Kid
import com.chorechamps.tv.data.LedgerEntry
import com.chorechamps.tv.data.Reward
import com.chorechamps.tv.data.TeamGoal
import java.text.NumberFormat
import java.time.DayOfWeek
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

/* Pure display logic shared by the screens (and unit-tested on the JVM). */

private val pointsFormat: NumberFormat = NumberFormat.getIntegerInstance(Locale.US)

fun formatPoints(n: Int): String = synchronized(pointsFormat) { pointsFormat.format(n) }

/** "+20" / "−10" (true minus sign) / "0". */
fun formatDelta(n: Int): String = when {
    n > 0 -> "+" + formatPoints(n)
    n < 0 -> "\u2212" + formatPoints(-n)
    else -> "0"
}

/** Kids in the family's chosen order (never by points: the TV shows no leaderboard). */
fun orderedKids(state: AppState): List<Kid> = state.kids.sortedBy { it.sortOrder }

/**
 * An icon value is a drawn-icon key (all ASCII, see ICONS in contract.ts) or an emoji.
 * Anything with a non-ASCII character is treated as emoji text; unknown ASCII keys fall back to a drawn icon.
 */
fun isEmojiIcon(value: String?): Boolean = !value.isNullOrBlank() && value.any { it.code > 0x7F }

fun activeRewards(state: AppState): List<Reward> =
    state.rewards.filter { it.active && it.cost > 0 }.sortedWith(compareBy({ it.cost }, { it.sortOrder }))

data class Goal(val reward: Reward, val remaining: Int, val fraction: Float, val unlockedAll: Boolean)

/** Next active reward the kid can't afford yet; if they can afford them all, the priciest one (100%). */
fun nextGoal(balance: Int, rewards: List<Reward>): Goal? {
    val sorted = rewards.filter { it.active && it.cost > 0 }.sortedBy { it.cost }
    if (sorted.isEmpty()) return null
    val next = sorted.firstOrNull { it.cost > balance }
    return if (next != null) {
        Goal(next, next.cost - balance, (balance.coerceAtLeast(0).toFloat() / next.cost).coerceIn(0f, 1f), false)
    } else {
        Goal(sorted.last(), 0, 1f, true)
    }
}

fun goalText(goal: Goal): String =
    if (goal.unlockedAll) "Ready for ${goal.reward.title}!" else "${formatPoints(goal.remaining)} to ${goal.reward.title}"

/** Ticker / history entries: newest first, undone ones dropped. */
fun visibleRecent(recent: List<LedgerEntry>, kidId: String? = null, limit: Int = 12): List<LedgerEntry> =
    recent.asSequence()
        .filter { !it.undone }
        .filter { kidId == null || it.kidId == kidId }
        .sortedByDescending { it.createdAt }
        .take(limit)
        .toList()

fun zoneOf(id: String?): ZoneId = runCatching { ZoneId.of(id) }.getOrDefault(ZoneId.systemDefault())

private val timeFmt = DateTimeFormatter.ofPattern("h:mm a", Locale.US)
private val dayFmt = DateTimeFormatter.ofPattern("EEEE", Locale.US)
private val shortDayFmt = DateTimeFormatter.ofPattern("EEE", Locale.US)

fun clockTime(now: Long, zone: ZoneId): String = timeFmt.format(Instant.ofEpochMilli(now).atZone(zone))
fun clockDay(now: Long, zone: ZoneId): String = dayFmt.format(Instant.ofEpochMilli(now).atZone(zone))

/** "4:12 PM" today, "Yesterday", weekday name within a week, else "Mar 3". */
fun relativeDay(at: Long, now: Long, zone: ZoneId): String {
    val d = Instant.ofEpochMilli(at).atZone(zone).toLocalDate()
    val today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
    val days = ChronoUnit.DAYS.between(d, today)
    return when {
        days <= 0L -> "Today"
        days == 1L -> "Yesterday"
        days < 7L -> shortDayFmt.format(d)
        else -> DateTimeFormatter.ofPattern("MMM d", Locale.US).format(d)
    }
}

fun tickerTime(at: Long, now: Long, zone: ZoneId): String {
    val rel = relativeDay(at, now, zone)
    return if (rel == "Today") clockTime(at, zone) else rel
}

/** 0 = Sunday … 6 = Saturday, matching Kid.weekByDay. */
fun weekdayIndex(now: Long, zone: ZoneId): Int {
    val dow = Instant.ofEpochMilli(now).atZone(zone).dayOfWeek
    return if (dow == DayOfWeek.SUNDAY) 0 else dow.value
}

/** Ticker line text, e.g. "June · Empty dishwasher". */
fun tickerText(entry: LedgerEntry, kidName: String): String =
    if (kidName.isBlank()) entry.reason else "$kidName \u00b7 ${entry.reason}"

/** Pairing code "K7Q2MX" → "K7Q", "2MX". */
fun splitCode(code: String): Pair<String, String> {
    val c = code.replace("-", "").uppercase(Locale.US)
    val half = (c.length + 1) / 2
    return c.take(half) to c.drop(half)
}

/** Collapses repeated reasons for display: ["Feed the dog","Feed the dog","Make bed"] → ["Feed the dog ×2","Make bed"]. */
fun groupReasons(reasons: List<String>): List<String> =
    reasons.groupingBy { it }.eachCount().map { (r, n) -> if (n > 1) "$r \u00d7$n" else r }

/** Reconnect backoff: 1s, 2s, 4s … capped at 30s. */
fun backoffMillis(attempt: Int): Long = (1000L shl attempt.coerceIn(0, 5)).coerceAtMost(30_000L)

/* ---- Team goal ---- */

fun teamGoalReached(goal: TeamGoal): Boolean = goal.target > 0 && goal.saved >= goal.target

fun teamGoalFraction(saved: Int, target: Int): Float =
    if (target <= 0) 1f else (saved.coerceAtLeast(0).toFloat() / target).coerceIn(0f, 1f)

/** "350 to go!" / "Goal reached!". */
fun teamGoalText(goal: TeamGoal): String =
    if (teamGoalReached(goal)) "Goal reached!" else "${formatPoints((goal.target - goal.saved).coerceAtLeast(0))} to go!"

/** Points each kid put in for a "goal" celebration (delta is negative there). */
fun goalPointsEach(event: CelebrateEvent): Int = kotlin.math.abs(event.delta)

/** Total points the whole celebration added to the goal. */
fun goalPointsTotal(event: CelebrateEvent): Int = goalPointsEach(event) * event.crew.size

/** Goal's saved total before this contribution. */
fun goalPrevSaved(event: CelebrateEvent): Int =
    ((event.goal?.saved ?: 0) - goalPointsTotal(event)).coerceAtLeast(0)

/** "Milo", "Milo & June", "Milo, June & Theo". */
fun joinNames(names: List<String>): String = when (names.size) {
    0 -> ""
    1 -> names[0]
    else -> names.dropLast(1).joinToString(", ") + " & " + names.last()
}
