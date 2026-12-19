package com.chorechamps.tv.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.chorechamps.tv.data.AppState
import com.chorechamps.tv.data.Kid
import com.chorechamps.tv.data.Reward
import com.chorechamps.tv.domain.activeRewards
import com.chorechamps.tv.domain.clockTime
import com.chorechamps.tv.domain.formatDelta
import com.chorechamps.tv.domain.formatPoints
import com.chorechamps.tv.domain.orderedKids
import com.chorechamps.tv.domain.ranks
import com.chorechamps.tv.domain.relativeDay
import com.chorechamps.tv.domain.visibleRecent
import com.chorechamps.tv.domain.weekdayIndex
import com.chorechamps.tv.domain.zoneOf
import com.chorechamps.tv.ui.avatars.Avatar
import com.chorechamps.tv.ui.components.BackPill
import com.chorechamps.tv.ui.components.HeaderRow
import com.chorechamps.tv.ui.components.Icon
import com.chorechamps.tv.ui.components.OutlinePill
import com.chorechamps.tv.ui.components.Pill
import com.chorechamps.tv.ui.components.ProgressBar
import com.chorechamps.tv.ui.components.SafePadding
import com.chorechamps.tv.ui.components.Txt
import com.chorechamps.tv.ui.components.Wordmark
import com.chorechamps.tv.ui.components.graphicsLayerTranslateY
import com.chorechamps.tv.ui.components.iconFor
import com.chorechamps.tv.ui.components.rememberFrameMillis
import com.chorechamps.tv.ui.components.sticker
import com.chorechamps.tv.ui.components.wave
import com.chorechamps.tv.ui.theme.CC
import com.chorechamps.tv.ui.theme.body
import com.chorechamps.tv.ui.theme.display

private val DAYS = listOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")

@Composable
fun KidDetailScreen(app: AppState, kidId: String, onBack: () -> Unit, onKid: (String) -> Unit) {
    val kids = orderedKids(app)
    val kid = kids.firstOrNull { it.id == kidId } ?: return
    val color = kid.colorValue
    val zone = zoneOf(app.family.timeZone)
    val now = rememberNow(60_000)
    val backFocus = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { backFocus.requestFocus() } }

    Column(
        Modifier.fillMaxSize().padding(SafePadding).onPreviewKeyEvent { e ->
            if (e.type != KeyEventType.KeyDown || kids.size < 2) return@onPreviewKeyEvent false
            val i = kids.indexOf(kid)
            when (e.key) {
                Key.DirectionRight -> { onKid(kids[(i + 1) % kids.size].id); true }
                Key.DirectionLeft -> { onKid(kids[(i - 1 + kids.size) % kids.size].id); true }
                else -> false
            }
        },
        verticalArrangement = Arrangement.spacedBy(32.dp),
    ) {
        HeaderRow(start = {
            BackPill("Scoreboard", onBack, Modifier.focusRequester(backFocus))
            Wordmark(56)
        }, end = {
            if (kids.size > 1) Txt("\u25C2 \u25B8 more champs", body(28, CC.Muted, FontWeight.SemiBold))
            if (app.family.name.isNotBlank()) OutlinePill(app.family.name)
        })
        Row(Modifier.fillMaxWidth().weight(1f), horizontalArrangement = Arrangement.spacedBy(32.dp)) {
            ProfilePanel(kid, color, ranks(kids)[kid.id] ?: 1, kids.size)
            Column(Modifier.weight(1f).fillMaxHeight(), verticalArrangement = Arrangement.spacedBy(32.dp)) {
                WeekCard(kid, color, weekdayIndex(now, zone), Modifier.fillMaxWidth().height(400.dp))
                Row(Modifier.fillMaxWidth().weight(1f), horizontalArrangement = Arrangement.spacedBy(32.dp)) {
                    RecentCard(app, kid, color, now, Modifier.weight(1f).fillMaxHeight(), zone)
                    RewardsCard(kid, activeRewards(app), color, Modifier.weight(1f).fillMaxHeight())
                }
            }
        }
    }
}

@Composable
private fun ProfilePanel(kid: Kid, color: Color, rank: Int, kidCount: Int) {
    val time = rememberFrameMillis()
    Column(
        Modifier.width(520.dp).fillMaxHeight().sticker(48.dp).clip(RoundedCornerShape(48.dp)).background(color).padding(40.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(18.dp),
    ) {
        Box(
            Modifier.size(280.dp).sticker(140.dp, 10.dp, Color(0x3314212B)).clip(CircleShape).background(Color.White),
            contentAlignment = Alignment.Center,
        ) {
            Avatar(kid.avatar, color, Modifier.size(240.dp).graphicsLayerTranslateY { -10f * wave(time.value, 3200) })
        }
        Txt(kid.name, display(80, CC.Dark, lineHeight = 88.sp), minSize = 48)
        Txt(formatPoints(kid.balance), display(150, CC.Dark, lineHeight = 150.sp, letterSpacing = (-2).sp), minSize = 80)
        Spacer(Modifier.weight(1f))
        Pill("+${formatPoints(kid.weekEarned)} this week", CC.Dark, body(34, CC.Ink, FontWeight.ExtraBold), padding = androidx.compose.foundation.layout.PaddingValues(horizontal = 26.dp, vertical = 8.dp))
        if (kidCount > 1) {
            Pill("#$rank in the family", Color.White, body(34, CC.Dark, FontWeight.ExtraBold), padding = androidx.compose.foundation.layout.PaddingValues(horizontal = 26.dp, vertical = 8.dp))
        }
    }
}

@Composable
private fun WeekCard(kid: Kid, color: Color, today: Int, modifier: Modifier) {
    val days = (0 until 7).map { kid.weekByDay.getOrElse(it) { 0 } }
    val max = days.maxOrNull()?.coerceAtLeast(1) ?: 1
    Column(
        modifier.sticker(48.dp).clip(RoundedCornerShape(48.dp)).background(CC.Raised).padding(horizontal = 40.dp, vertical = 28.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Txt("This week", display(48))
            Spacer(Modifier.weight(1f))
            Pill("+${formatPoints(kid.weekEarned)}", color, display(34, CC.Dark, lineHeight = 40.sp))
        }
        Row(Modifier.fillMaxWidth().weight(1f), horizontalArrangement = Arrangement.spacedBy(28.dp)) {
            days.forEachIndexed { i, v ->
                val isToday = i == today
                val future = i > today
                Column(Modifier.weight(1f).fillMaxHeight(), horizontalAlignment = Alignment.CenterHorizontally) {
                    Txt(if (future) "" else "+$v", display(30, if (v > 0) CC.Ink else CC.Muted, lineHeight = 36.sp))
                    Spacer(Modifier.height(10.dp))
                    Box(Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.BottomCenter) {
                        val f = if (v <= 0) 0.04f else (v.toFloat() / max).coerceIn(0.08f, 1f)
                        val shape = RoundedCornerShape(topStart = 20.dp, topEnd = 20.dp, bottomStart = 8.dp, bottomEnd = 8.dp)
                        Box(
                            Modifier.fillMaxWidth().fillMaxHeight(f).clip(shape)
                                .background(if (future || v <= 0) CC.Ground else color)
                                .then(if (isToday) Modifier.border(5.dp, Color.White, shape) else Modifier),
                        )
                    }
                    Spacer(Modifier.height(12.dp))
                    if (isToday) {
                        Pill("Today", color, body(30, CC.Dark, FontWeight.ExtraBold), padding = androidx.compose.foundation.layout.PaddingValues(horizontal = 16.dp, vertical = 0.dp))
                    } else {
                        Txt(DAYS[i], body(30, CC.Muted, FontWeight.ExtraBold))
                    }
                }
            }
        }
    }
}

@Composable
private fun RecentCard(app: AppState, kid: Kid, color: Color, now: Long, modifier: Modifier, zone: java.time.ZoneId) {
    val entries = visibleRecent(app.recent, kidId = kid.id, limit = 3)
    Column(
        modifier.sticker(48.dp).clip(RoundedCornerShape(48.dp)).background(CC.Raised).padding(start = 28.dp, end = 28.dp, top = 24.dp, bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Txt("Recent chores", display(44))
        if (entries.isEmpty()) {
            Txt("Nothing yet \u2014 time to earn some stars!", body(30, CC.Muted), maxLines = 2)
        }
        entries.forEach { e ->
            val positive = e.delta >= 0
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(32.dp)).background(CC.Ground).padding(horizontal = 14.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(18.dp),
            ) {
                Box(Modifier.size(64.dp).clip(CircleShape).background(if (positive) color else CC.Raised), contentAlignment = Alignment.Center) {
                    Icon(iconFor(e, app), if (positive) CC.Dark else CC.Muted, Modifier.size(38.dp), 2.2f)
                }
                Column(Modifier.weight(1f)) {
                    val title = if (e.kind == "redeem") e.reason.removePrefix("Redeemed ").trim() else e.reason
                    Txt(title, body(32, weight = FontWeight.ExtraBold), minSize = 24)
                    val day = relativeDay(e.createdAt, now, zone)
                    val sub = if (e.kind == "redeem") "Redeemed \u00b7 $day" else "$day \u00b7 ${clockTime(e.createdAt, zone)}"
                    Txt(sub, body(28, CC.Muted, FontWeight.SemiBold))
                }
                Txt(formatDelta(e.delta), display(44, if (positive) CC.Ink else CC.Muted, lineHeight = 48.sp))
            }
        }
    }
}

/** Three rewards around the kid's next goal: two just below (likely "Ready!") and the next one up. */
private fun rewardWindow(balance: Int, rewards: List<Reward>): List<Reward> {
    if (rewards.size <= 3) return rewards
    val next = rewards.indexOfFirst { it.cost > balance }.let { if (it < 0) rewards.lastIndex else it }
    val from = (next - 2).coerceIn(0, rewards.size - 3)
    return rewards.subList(from, from + 3)
}

@Composable
private fun RewardsCard(kid: Kid, rewards: List<Reward>, color: Color, modifier: Modifier) {
    val shown = rewardWindow(kid.balance, rewards)
    Column(
        modifier.sticker(48.dp).clip(RoundedCornerShape(48.dp)).background(CC.Raised).padding(start = 28.dp, end = 28.dp, top = 24.dp, bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Txt("Rewards", display(44))
        if (shown.isEmpty()) Txt("No rewards set up yet.", body(30, CC.Muted))
        shown.forEach { r ->
            val ready = kid.balance >= r.cost
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(32.dp)).background(CC.Ground).padding(horizontal = 14.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(18.dp),
            ) {
                Box(Modifier.size(64.dp).clip(RoundedCornerShape(20.dp)).background(CC.Raised), contentAlignment = Alignment.Center) {
                    Icon(r.icon, CC.Ink, Modifier.size(38.dp), 2.2f)
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Txt(r.title, body(32, weight = FontWeight.ExtraBold), Modifier.weight(1f), minSize = 22)
                        Spacer(Modifier.width(10.dp))
                        if (ready) {
                            Pill("Ready!", Color.White, body(28, CC.Dark, FontWeight.ExtraBold), padding = androidx.compose.foundation.layout.PaddingValues(horizontal = 14.dp, vertical = 0.dp))
                        } else {
                            Pill("${formatPoints(r.cost - kid.balance)} to go", CC.Raised, body(28, CC.Muted, FontWeight.ExtraBold), padding = androidx.compose.foundation.layout.PaddingValues(horizontal = 14.dp, vertical = 0.dp))
                        }
                    }
                    ProgressBar(kid.balance.toFloat() / r.cost, color, track = CC.Raised, height = 18.dp)
                }
            }
        }
    }
}
