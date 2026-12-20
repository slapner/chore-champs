package com.chorechamps.tv.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.basicMarquee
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.chorechamps.tv.data.AppState
import com.chorechamps.tv.data.Kid
import com.chorechamps.tv.data.TeamGoal
import com.chorechamps.tv.domain.clockDay
import com.chorechamps.tv.domain.clockTime
import com.chorechamps.tv.domain.formatDelta
import com.chorechamps.tv.domain.formatPoints
import com.chorechamps.tv.domain.goalText
import com.chorechamps.tv.domain.nextGoal
import com.chorechamps.tv.domain.orderedKids
import com.chorechamps.tv.domain.teamGoalReached
import com.chorechamps.tv.domain.teamGoalText
import com.chorechamps.tv.domain.tickerText
import com.chorechamps.tv.domain.tickerTime
import com.chorechamps.tv.domain.visibleRecent
import com.chorechamps.tv.domain.zoneOf
import com.chorechamps.tv.ui.Connection
import com.chorechamps.tv.ui.avatars.Avatar
import com.chorechamps.tv.ui.avatars.MascotStar
import com.chorechamps.tv.ui.components.FloatingDecor
import com.chorechamps.tv.ui.components.FocusCard
import com.chorechamps.tv.ui.components.HeaderRow
import com.chorechamps.tv.ui.components.HoppingDots
import com.chorechamps.tv.ui.components.Icon
import com.chorechamps.tv.ui.components.OutlinePill
import com.chorechamps.tv.ui.components.Pill
import com.chorechamps.tv.ui.components.ProgressBar
import com.chorechamps.tv.ui.components.SafePadding
import com.chorechamps.tv.ui.components.ScaleToFit
import com.chorechamps.tv.ui.components.ScoreboardDecor
import com.chorechamps.tv.ui.components.Txt
import com.chorechamps.tv.ui.components.Wordmark
import com.chorechamps.tv.ui.components.graphicsLayerTranslateY
import com.chorechamps.tv.ui.components.rememberFrameMillis
import com.chorechamps.tv.ui.components.sine
import com.chorechamps.tv.ui.components.sticker
import com.chorechamps.tv.ui.components.svg
import com.chorechamps.tv.ui.components.wave
import com.chorechamps.tv.ui.theme.CC
import com.chorechamps.tv.ui.theme.body
import com.chorechamps.tv.ui.theme.display
import com.chorechamps.tv.ui.theme.parseHexColor
import kotlinx.coroutines.delay

val Kid.colorValue: Color get() = parseHexColor(color)

@Composable
fun rememberNow(periodMs: Long = 10_000): Long {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(periodMs) { while (true) { now = System.currentTimeMillis(); delay(periodMs) } }
    return now
}

@Composable
fun ScoreboardScreen(
    app: AppState?,
    connection: Connection,
    lastUpdated: Long?,
    onKid: (String) -> Unit,
    onRewards: () -> Unit,
) {
    val offline = connection == Connection.Reconnecting && app != null
    Box(Modifier.fillMaxSize()) {
        FloatingDecor(ScoreboardDecor, animate = !offline)
        // The team-goal band costs ~100dp of height; the kid cards give it up (their ScaleToFit
        // shrinks the content uniformly) and the gaps tighten so nothing clips at 1080p.
        val teamGoal = app?.takeIf { !offline && it.kids.isNotEmpty() }?.teamGoal
        val gap = if (teamGoal != null) 24.dp else 36.dp
        Column(Modifier.fillMaxSize().padding(SafePadding), verticalArrangement = Arrangement.spacedBy(gap)) {
            ScoreHeader(app, offline, lastUpdated, onRewards)
            when {
                app == null -> Connecting(Modifier.weight(1f))
                app.kids.isEmpty() -> EmptyKids(Modifier.weight(1f))
                else -> {
                    KidGrid(app, Modifier.weight(1f).alpha(if (offline) .62f else 1f), animate = !offline, onKid = onKid)
                    if (teamGoal != null) TeamGoalBand(teamGoal, app)
                    if (offline) ReconnectingBanner() else Ticker(app)
                }
            }
        }
    }
}

@Composable
private fun ScoreHeader(app: AppState?, offline: Boolean, lastUpdated: Long?, onRewards: () -> Unit) {
    val zone = zoneOf(app?.family?.timeZone)
    val now = rememberNow()
    HeaderRow(start = { Wordmark(64) }, end = {
        val name = app?.family?.name.orEmpty()
        if (name.isNotBlank()) OutlinePill(name)
        if (app != null && app.rewards.any { it.active }) {
            FocusCard(onClick = onRewards, radius = 999.dp, focusedScale = 1.06f, shadowOffset = 8.dp) {
                Row(
                    Modifier.padding(start = 22.dp, end = 30.dp, top = 14.dp, bottom = 14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Icon("gift", CC.Sunflower, Modifier.size(38.dp), 2.2f)
                    Txt("Rewards", body(32, weight = FontWeight.ExtraBold))
                }
            }
        }
        Row(
            Modifier.sticker(999.dp, 8.dp).clip(CircleShape).background(CC.Raised).padding(horizontal = 34.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            if (offline) {
                Icon("wifiOff", CC.Sunflower, Modifier.size(40.dp), 2f)
                Txt("Last updated", body(32, CC.Muted))
                Txt(lastUpdated?.let { clockTime(it, zone) } ?: "\u2014", display(40, lineHeight = 44.sp))
            } else {
                Txt(clockDay(now, zone), body(32, CC.Muted))
                Txt(clockTime(now, zone), display(44, lineHeight = 44.sp))
            }
        }
    })
}

@Composable
private fun KidGrid(app: AppState, modifier: Modifier, animate: Boolean, onKid: (String) -> Unit) {
    // Family order (sortOrder), never by points: no ranks, crowns or leaders on the TV.
    val kids = orderedKids(app)
    val time = rememberFrameMillis()
    val rows: List<List<Kid>> = when (kids.size) {
        in 1..3 -> listOf(kids)
        4 -> kids.chunked(2)
        else -> kids.take(6).chunked(3)
    }
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(36.dp)) {
        rows.forEachIndexed { r, row ->
            Row(Modifier.fillMaxWidth().weight(1f), horizontalArrangement = Arrangement.spacedBy(48.dp, Alignment.CenterHorizontally)) {
                row.forEachIndexed { c, kid ->
                    val idx = r * 3 + c
                    val bob = { if (animate) -8f * wave(time.value, 3200, idx * 450) else 0f }
                    val cardMod = if (kids.size == 1) Modifier.width(760.dp) else Modifier.weight(1f)
                    if (kids.size <= 3) {
                        TallKidCard(kid, app, cardMod, bob) { onKid(kid.id) }
                    } else {
                        CompactKidCard(kid, app, cardMod, big = kids.size == 4, bob = bob) { onKid(kid.id) }
                    }
                }
            }
        }
    }
}

@Composable
private fun TallKidCard(
    kid: Kid,
    app: AppState,
    modifier: Modifier,
    bob: () -> Float,
    onClick: () -> Unit,
) {
    val color = kid.colorValue
    val goal = nextGoal(kid.balance, app.rewards)
    FocusCard(onClick = onClick, modifier = modifier.fillMaxSize()) {
        ScaleToFit(716.dp) {
        Column(
            Modifier.fillMaxSize().padding(horizontal = 40.dp, vertical = 28.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            // Sized so avatar + name + total + pill + reward goal all fit the 716dp card
            // (Baloo 2's tall ascent makes big numerals take more height than their font size).
            Box(Modifier.size(184.dp).clip(CircleShape).background(CC.Ground), contentAlignment = Alignment.Center) {
                Avatar(kid.avatar, color, Modifier.size(164.dp).graphicsLayerTranslateY(bob))
            }
            Txt(kid.name, display(68, lineHeight = 72.sp), minSize = 44)
            Txt(formatPoints(kid.balance), display(132, lineHeight = 132.sp, letterSpacing = (-2).sp), minSize = 80)
            Pill("+${formatPoints(kid.weekEarned)} this week", color, body(30, CC.Dark, FontWeight.ExtraBold))
            Spacer(Modifier.weight(1f))
            if (goal != null) {
                Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                        Icon("gift", CC.Muted, Modifier.size(32.dp), 2f)
                        Spacer(Modifier.width(10.dp))
                        Txt(goalText(goal), body(30, CC.Muted), minSize = 22)
                    }
                    ProgressBar(goal.fraction, color)
                }
            }
        }
        }
    }
}

@Composable
private fun CompactKidCard(
    kid: Kid,
    app: AppState,
    modifier: Modifier,
    big: Boolean,
    bob: () -> Float,
    onClick: () -> Unit,
) {
    val color = kid.colorValue
    val goal = nextGoal(kid.balance, app.rewards)
    val circle = if (big) 210 else 150
    FocusCard(onClick = onClick, modifier = modifier.fillMaxSize()) {
        ScaleToFit(if (big) 384.dp else 364.dp) {
        Row(
            Modifier.fillMaxSize().padding(start = 32.dp, end = 32.dp, top = 28.dp, bottom = 24.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(28.dp),
        ) {
            Box(contentAlignment = Alignment.Center) {
                Box(Modifier.size(circle.dp).clip(CircleShape).background(CC.Ground), contentAlignment = Alignment.Center) {
                    Avatar(kid.avatar, color, Modifier.size((circle * 0.9f).dp).graphicsLayerTranslateY(bob))
                }
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Txt(kid.name, display(if (big) 64 else 56, lineHeight = 64.sp), minSize = 36)
                Txt(formatPoints(kid.balance), display(if (big) 128 else 110, lineHeight = (if (big) 128 else 110).sp, letterSpacing = (-2).sp), minSize = 64)
                Pill("+${formatPoints(kid.weekEarned)} this week", color, body(28, CC.Dark, FontWeight.ExtraBold))
                if (goal != null) {
                    Spacer(Modifier.height(4.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon("gift", CC.Muted, Modifier.size(28.dp), 2f)
                        Spacer(Modifier.width(8.dp))
                        Txt(goalText(goal), body(28, CC.Muted), minSize = 20)
                    }
                    ProgressBar(goal.fraction, color, height = 22.dp)
                }
            }
        }
        }
    }
}

/** Compact scoreboard band for the shared team goal: icon, title, kid-colored progress, "N to go!". */
@Composable
fun TeamGoalBand(goal: TeamGoal, app: AppState, modifier: Modifier = Modifier, height: Dp = 92.dp) {
    val reached = teamGoalReached(goal)
    val time = rememberFrameMillis()
    Row(
        modifier.fillMaxWidth().height(height).sticker(height / 2, 8.dp).clip(RoundedCornerShape(height / 2)).background(CC.Raised)
            .padding(start = 12.dp, end = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(22.dp),
    ) {
        Box(
            Modifier.size(height - 20.dp)
                .graphicsLayer {
                    val t = time.value
                    rotationZ = if (reached) 10f * sine(t, 900) else 6f * sine(t, 3000)
                    val s = if (reached) 1f + 0.08f * wave(t, 900) else 1f
                    scaleX = s; scaleY = s
                }
                .clip(CircleShape).background(CC.Sunflower),
            contentAlignment = Alignment.Center,
        ) { Icon(goal.icon, CC.Dark, Modifier.size((height - 20.dp) * 0.6f), 2.4f) }
        Column(Modifier.width(400.dp)) {
            Txt("TEAM GOAL", body(22, CC.Muted, FontWeight.ExtraBold).copy(letterSpacing = 2.sp))
            Txt(goal.title, display(40, lineHeight = 44.sp), minSize = 26)
        }
        TeamGoalBar(goal, app, Modifier.weight(1f), barHeight = 36.dp)
        Txt(
            "${formatPoints(goal.saved)} / ${formatPoints(goal.target)}",
            display(36, lineHeight = 40.sp),
        )
        Pill(
            teamGoalText(goal),
            if (reached) CC.Mint else CC.Sunflower,
            display(34, CC.Dark, lineHeight = 40.sp),
            modifier = Modifier.graphicsLayer {
                if (reached) {
                    val s = 1f + 0.06f * wave(time.value, 900)
                    scaleX = s; scaleY = s
                }
            },
            padding = androidx.compose.foundation.layout.PaddingValues(horizontal = 24.dp, vertical = 6.dp),
        )
    }
}

/** Progress track filled with one segment per contributing kid (in their color), sized by points. */
@Composable
fun TeamGoalBar(goal: TeamGoal, app: AppState, modifier: Modifier = Modifier, barHeight: Dp = 36.dp) {
    val kids = app.kids.associateBy { it.id }
    // Segments in family order (not biggest-first): no leaderboard feel.
    val order = app.kids.withIndex().associate { (i, k) -> k.id to (k.sortOrder to i) }
    val shares = goal.byKid.filter { it.points > 0 }
        .sortedWith(compareBy({ order[it.kidId]?.first ?: Int.MAX_VALUE }, { order[it.kidId]?.second ?: Int.MAX_VALUE }))
    val sharesTotal = shares.sumOf { it.points }
    // Scale against the target, or against what was saved once the goal is passed.
    val denom = maxOf(goal.target, goal.saved, sharesTotal, 1).toFloat()
    Row(modifier.fillMaxWidth().height(barHeight).clip(CircleShape).background(CC.Ground)) {
        if (shares.isNotEmpty()) {
            shares.forEach { sh ->
                Box(
                    Modifier.fillMaxHeight().weight(sh.points / denom)
                        .background(kids[sh.kidId]?.colorValue ?: CC.Muted),
                )
            }
        } else if (goal.saved > 0) {
            Box(Modifier.fillMaxHeight().weight(goal.saved / denom).background(CC.Sunflower))
        }
        val used = if (shares.isNotEmpty()) sharesTotal else goal.saved.coerceAtLeast(0)
        val rest = (denom - used) / denom
        if (rest > 0.0001f) Spacer(Modifier.fillMaxHeight().weight(rest))
    }
}

@Composable
private fun Ticker(app: AppState) {
    val zone = zoneOf(app.family.timeZone)
    val now = rememberNow(30_000)
    val entries = visibleRecent(app.recent)
    val kids = app.kids.associateBy { it.id }
    Row(
        Modifier.fillMaxWidth().height(84.dp).sticker(42.dp, 8.dp).clip(RoundedCornerShape(42.dp)).background(CC.Raised)
            .padding(horizontal = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(20.dp),
    ) {
        Row(
            Modifier.clip(CircleShape).background(CC.Sunflower).padding(start = 18.dp, end = 26.dp, top = 10.dp, bottom = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Canvas(Modifier.size(30.dp)) { svg(200f) { blob(com.chorechamps.tv.ui.avatars.STAR_200, CC.Dark, 16f) } }
            Txt("Latest", body(30, CC.Dark, FontWeight.ExtraBold))
        }
        Box(Modifier.weight(1f)) {
            if (entries.isEmpty()) {
                Txt("No points yet \u2014 the first chore of the day wins a cheer!", body(32, CC.Muted))
            } else {
                Row(
                    Modifier.basicMarquee(iterations = Int.MAX_VALUE, repeatDelayMillis = 0, initialDelayMillis = 1500, velocity = 70.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(56.dp),
                ) {
                    entries.forEach { e ->
                        val kid = kids[e.kidId]
                        val color = kid?.colorValue ?: CC.Muted
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                            Box(Modifier.size(18.dp).clip(CircleShape).background(color))
                            Txt(tickerText(e, kid?.name.orEmpty()), body(32))
                            Pill(
                                formatDelta(e.delta),
                                if (e.delta >= 0) color else CC.Ground,
                                display(30, if (e.delta >= 0) CC.Dark else CC.Muted, lineHeight = 36.sp),
                                padding = androidx.compose.foundation.layout.PaddingValues(horizontal = 16.dp, vertical = 2.dp),
                            )
                            Txt(tickerTime(e.createdAt, now, zone), body(28, CC.Muted, FontWeight.SemiBold))
                        }
                    }
                    Spacer(Modifier.width(1.dp))
                }
            }
        }
    }
}

@Composable
private fun ReconnectingBanner() {
    Row(
        Modifier.fillMaxWidth().height(190.dp).sticker(48.dp).clip(RoundedCornerShape(48.dp)).background(Color.White)
            .padding(horizontal = 24.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(36.dp),
    ) {
        Box(Modifier.size(150.dp).clip(CircleShape).background(CC.Ground), contentAlignment = Alignment.Center) {
            MascotStar(Modifier.size(110.dp))
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Txt("Reconnecting\u2026", display(64, CC.Dark))
            Txt("Your points are safe. We\u2019ll catch up the moment the Wi\u2011Fi is back.", body(34, Color(0xFF5A6B78), FontWeight.SemiBold))
        }
        HoppingDots(Modifier.padding(end = 40.dp), dot = 30.dp, gap = 18.dp)
    }
}

@Composable
private fun Connecting(modifier: Modifier) {
    Column(modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        val time = rememberFrameMillis()
        MascotStar(Modifier.size(300.dp).graphicsLayerTranslateY { -14f * wave(time.value, 3000) })
        Spacer(Modifier.height(24.dp))
        Txt("Loading the scoreboard\u2026", display(64))
        Spacer(Modifier.height(20.dp))
        HoppingDots()
    }
}

@Composable
private fun EmptyKids(modifier: Modifier) {
    Column(modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        val time = rememberFrameMillis()
        MascotStar(Modifier.size(320.dp).graphicsLayerTranslateY { -14f * wave(time.value, 3000) })
        Spacer(Modifier.height(24.dp))
        Txt("No champs yet!", display(80))
        Spacer(Modifier.height(12.dp))
        Txt("Add your kids in the Chore Champs app on your phone \u2014 they\u2019ll pop up here.", body(36, CC.Muted))
    }
}
