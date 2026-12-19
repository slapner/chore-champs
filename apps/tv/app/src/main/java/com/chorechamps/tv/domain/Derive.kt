package com.chorechamps.tv.domain

import com.chorechamps.tv.data.AppState
import com.chorechamps.tv.data.Kid
import com.chorechamps.tv.data.LedgerEntry
import com.chorechamps.tv.data.Reward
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

fun orderedKids(state: AppState): List<Kid> = state.kids.sortedBy { it.sortOrder }

/** Competition ranking by balance (ties share a rank: 1, 1, 3). */
fun ranks(kids: List<Kid>): Map<String, Int> {
    val sorted = kids.sortedByDescending { it.balance }
    val out = HashMap<String, Int>()
    sorted.forEachIndexed { i, k ->
        out[k.id] = if (i > 0 && sorted[i - 1].balance == k.balance) out.getValue(sorted[i - 1].id) else i + 1
    }
    return out
}

/** The crown goes to a single clear leader with points, only when there is someone to beat. */
fun leaderId(kids: List<Kid>): String? {
    if (kids.size < 2) return null
    val sorted = kids.sortedByDescending { it.balance }
    val top = sorted[0]
    return if (top.balance > 0 && top.balance > sorted[1].balance) top.id else null
}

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
