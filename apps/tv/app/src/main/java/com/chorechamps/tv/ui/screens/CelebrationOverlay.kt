package com.chorechamps.tv.ui.screens

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.chorechamps.tv.data.AppState
import com.chorechamps.tv.data.CelebrateEvent
import com.chorechamps.tv.data.CelebrateKid
import com.chorechamps.tv.data.Kid
import com.chorechamps.tv.domain.formatDelta
import com.chorechamps.tv.domain.formatPoints
import com.chorechamps.tv.domain.goalPointsEach
import com.chorechamps.tv.domain.goalPointsTotal
import com.chorechamps.tv.domain.goalPrevSaved
import com.chorechamps.tv.domain.goalText
import com.chorechamps.tv.domain.groupReasons
import com.chorechamps.tv.domain.joinNames
import com.chorechamps.tv.domain.nextGoal
import com.chorechamps.tv.domain.teamGoalFraction
import com.chorechamps.tv.ui.avatars.Avatar
import com.chorechamps.tv.ui.components.Icon
import com.chorechamps.tv.ui.components.ProgressBar
import com.chorechamps.tv.ui.components.SMALL_STAR
import com.chorechamps.tv.ui.components.Svg
import com.chorechamps.tv.ui.components.Txt
import com.chorechamps.tv.ui.components.iconForReason
import com.chorechamps.tv.ui.components.rememberFrameMillis
import com.chorechamps.tv.ui.components.sine
import com.chorechamps.tv.ui.components.sticker
import com.chorechamps.tv.ui.components.svg
import com.chorechamps.tv.ui.components.wave
import com.chorechamps.tv.ui.sound.SoundFx
import com.chorechamps.tv.ui.theme.CC
import com.chorechamps.tv.ui.theme.body
import com.chorechamps.tv.ui.theme.display
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.roundToInt
import kotlin.random.Random

private const val RAYS =
    "M560 540 L2060 540 L2031 833 Z M560 540 L1946 1114 L1807 1373 Z M560 540 L1621 1601 L1393 1787 Z M560 540 L1134 1926 L853 2011 Z M560 540 L560 2040 L267 2011 Z M560 540 L-14 1926 L-273 1787 Z M560 540 L-501 1601 L-687 1373 Z M560 540 L-826 1114 L-911 833 Z M560 540 L-940 540 L-911 247 Z M560 540 L-826 -34 L-687 -293 Z M560 540 L-501 -521 L-273 -707 Z M560 540 L-14 -846 L267 -931 Z M560 540 L560 -960 L853 -931 Z M560 540 L1134 -846 L1393 -707 Z M560 540 L1621 -521 L1807 -293 Z M560 540 L1946 -34 L2031 247 Z"
private const val BURST =
    "M180 8 L216 47 L266 31 L278 82 L329 94 L313 144 L352 180 L313 216 L329 266 L278 278 L266 329 L216 313 L180 352 L144 313 L94 329 L82 278 L31 266 L47 216 L8 180 L47 144 L31 94 L82 82 L94 31 L144 47 Z"

const val CELEBRATION_MS = 6_000L
const val GOAL_REACHED_MS = 8_000L

private data class Confetto(val x: Float, val y0: Float, val speed: Float, val spin: Float, val color: Color, val star: Boolean, val w: Float, val h: Float, val sway: Float)

@Composable
fun CelebrationOverlay(event: CelebrateEvent, app: AppState?, onDone: () -> Unit) {
    val context = LocalContext.current
    val crew = event.crew
    LaunchedEffect(event) {
        if (app?.family?.soundsOn == true) {
            runCatching { SoundFx.play(context, event.kind, event.delta, crew.size, event.goal?.reached == true) }
        }
    }
    when {
        event.kind == "goal" -> GoalCelebration(event, app, onDone)
        crew.size > 1 -> GroupCelebration(event, app, onDone)
        else -> SingleCelebration(event, app, onDone)
    }
}

/**
 * Shared backdrop for every celebration: solid color, spinning sun rays, falling confetti,
 * OK/Enter to dismiss, auto-dismiss after [durationMs].
 */
@Composable
private fun CelebrationFrame(
    event: CelebrateEvent,
    color: Color,
    party: Boolean,
    onDone: () -> Unit,
    confettiCount: Int = 46,
    rayPeriodMs: Long = 60_000L,
    durationMs: Long = CELEBRATION_MS,
    content: @Composable BoxScope.(time: androidx.compose.runtime.State<Long>) -> Unit,
) {
    val time = rememberFrameMillis()
    val focus = remember(event) { FocusRequester() }
    LaunchedEffect(event) {
        runCatching { focus.requestFocus() }
        delay(durationMs)
        onDone()
    }
    val confetti = remember(event) {
        val r = Random(event.at xor event.kidId.hashCode().toLong())
        val palette = listOf(CC.Coral, CC.Sky, CC.Ground, Color.White, CC.Mint, CC.Grape, CC.Bubblegum, CC.Sunflower).filter { it != color }
        List(confettiCount) {
            Confetto(
                x = r.nextFloat() * 1920f, y0 = r.nextFloat() * 1200f, speed = 0.12f + r.nextFloat() * 0.22f,
                spin = (r.nextFloat() - .5f) * 0.4f, color = palette[r.nextInt(palette.size)], star = r.nextInt(4) == 0,
                w = 14f + r.nextFloat() * 8f, h = 34f + r.nextFloat() * 14f, sway = r.nextFloat() * 6.28f,
            )
        }
    }
    Box(
        Modifier.fillMaxSize().background(color)
            .focusRequester(focus)
            .onKeyEvent {
                if (it.type == KeyEventType.KeyUp && (it.key == Key.DirectionCenter || it.key == Key.Enter || it.key == Key.NumPadEnter)) {
                    onDone(); true
                } else false
            }
            .focusable(),
    ) {
        // Sun rays + confetti
        Canvas(Modifier.fillMaxSize()) {
            val t = time.value
            svg(1920f, 1080f) {
                val deg = if (party) (t % rayPeriodMs) / rayPeriodMs.toFloat() * 360f else 0f
                scope.rotate(deg, pivot = Offset(560f, 540f)) {
                    Svg(this).path(RAYS, fill = Color.White, alpha = if (party) .3f else .18f)
                }
                if (party) {
                    confetti.forEach { c ->
                        val y = ((c.y0 + t * c.speed) % 1240f) - 80f
                        val x = c.x + 18f * kotlin.math.sin(c.sway + t / 600f)
                        scope.withTransform({
                            translate(x, y)
                            rotate(t * c.spin, pivot = Offset.Zero)
                        }) {
                            val s = Svg(this)
                            if (c.star) s.blob(SMALL_STAR, c.color, 6f) else s.rect(-c.w / 2, -c.h / 2, c.w, c.h, 5f, c.color)
                        }
                    }
                }
            }
        }
        content(time)
    }
}

/* ---------------- One kid (the original look) ---------------- */

@Composable
private fun SingleCelebration(event: CelebrateEvent, app: AppState?, onDone: () -> Unit) {
    val kid = app?.kids?.firstOrNull { it.id == event.kidId }
    val color = kid?.colorValue ?: CC.Sunflower
    val name = kid?.name ?: "Champ"
    val kind = event.kind
    val party = kind != "deduct"

    val start = event.newBalance - event.delta
    val count = remember(event) { Animatable(start.toFloat()) }
    val pop = remember(event) { Animatable(0.3f) }

    LaunchedEffect(event) {
        launch { pop.animateTo(1f, spring(dampingRatio = 0.45f, stiffness = Spring.StiffnessLow)) }
        launch {
            delay(700)
            count.animateTo(event.newBalance.toFloat(), tween(1600, easing = FastOutSlowInEasing))
        }
    }

    CelebrationFrame(event, color, party, onDone) { time ->
        // Avatar in a white disc, cheering
        Box(Modifier.offset(x = 155.dp, y = 290.dp).size(520.dp)) {
            Box(Modifier.fillMaxSize().sticker(260.dp, 12.dp, Color(0x33000000)).clip(CircleShape).background(Color.White))
            Avatar(
                kid?.avatar ?: "star", color,
                Modifier.align(Alignment.Center).size(440.dp).graphicsLayer {
                    val t = time.value
                    if (party) {
                        translationY = -26f * wave(t, 1100) * density
                        rotationZ = 3f * sine(t, 1100)
                    } else {
                        rotationZ = 4f * sine(t, 2400)
                    }
                },
                cheering = party,
            )
            Box(
                Modifier.align(Alignment.BottomCenter).offset(y = 70.dp)
                    .sticker(999.dp, 8.dp, Color(0x33000000)).clip(CircleShape).background(CC.Dark)
                    .padding(horizontal = 40.dp, vertical = 6.dp),
            ) { Txt(name, display(64, CC.Ink, lineHeight = 72.sp), minSize = 40) }
        }

        // Right column
        Column(
            Modifier.offset(x = 792.dp, y = 140.dp).width(1032.dp),
            verticalArrangement = Arrangement.spacedBy(32.dp),
        ) {
            val title = when (kind) {
                "redeem" -> "Reward unlocked!"
                "deduct" -> "Let\u2019s try again, $name"
                else -> "Way to go, $name!"
            }
            Txt(title, display(96, CC.Dark, lineHeight = 100.sp, letterSpacing = (-1).sp), minSize = 60)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(40.dp)) {
                DeltaBurst(event, pop.value, party, Modifier.size(360.dp))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    ReasonList(event, app, color, redeemLabel = "$name redeemed")
                }
            }
            TotalPanel(count.value.toInt(), event, app, color, kind)
        }
    }
}

/** The starburst with "+20" (or a gift for redeem). [each] adds a small "each" under the number. */
@Composable
private fun DeltaBurst(event: CelebrateEvent, pop: Float, party: Boolean, modifier: Modifier, each: Boolean = false) {
    Box(
        modifier.graphicsLayer {
            scaleX = pop; scaleY = pop
            rotationZ = (1f - pop) * -28f
        },
        contentAlignment = Alignment.Center,
    ) {
        Canvas(Modifier.fillMaxSize()) { svg(360f) { blob(BURST, if (party) CC.Ground else CC.Dark, 14f) } }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            if (event.kind == "redeem") {
                Icon("gift", Color.White, Modifier.size(if (each) 130.dp else 180.dp), 2.4f)
            } else {
                val big = kotlin.math.abs(event.delta) >= 1000
                val fs = when {
                    each && big -> 84
                    each -> 130
                    big -> 110
                    else -> 170
                }
                Txt(formatDelta(event.delta), display(fs, Color.White, lineHeight = fs.sp, letterSpacing = (-4).sp), minSize = if (each) 60 else 80)
            }
            if (each) Txt("each", display(44, Color.White, lineHeight = 44.sp))
        }
    }
}

/** "Chore done!" label + up to three reason chips. */
@Composable
private fun ReasonList(event: CelebrateEvent, app: AppState?, color: Color, redeemLabel: String, max: Int = 3) {
    val kind = event.kind
    val label = when (kind) {
        "redeem" -> redeemLabel
        "deduct" -> "Points taken away"
        else -> if (groupReasons(event.reasons).size > 1) "Chores done!" else "Chore done!"
    }
    Txt(label, body(36, CC.Dark, FontWeight.ExtraBold))
    val reasons = groupReasons(event.reasons).ifEmpty { listOf(if (kind == "deduct") "Adjustment" else "Bonus") }
    val shown = reasons.take(max)
    val big = shown.size == 1
    shown.forEach { r ->
        ReasonChip(r, iconForReason(r.substringBefore(" \u00d7"), kind, app), color, big)
    }
    if (reasons.size > shown.size) Txt("+${reasons.size - shown.size} more", body(32, CC.Dark, FontWeight.ExtraBold))
}

/* ---------------- Several kids at once ---------------- */

@Composable
private fun GroupCelebration(event: CelebrateEvent, app: AppState?, onDone: () -> Unit) {
    val kind = event.kind
    val party = kind != "deduct"
    val crew = event.crew
    val kidsById = app?.kids?.associateBy { it.id }.orEmpty()
    val bg = if (party) CC.Sunflower else CC.Sky
    val chipColor = kidsById[crew.first().kidId]?.colorValue ?: CC.Sky

    val pop = remember(event) { Animatable(0.3f) }
    val progress = remember(event) { Animatable(0f) }
    LaunchedEffect(event) {
        launch { pop.animateTo(1f, spring(dampingRatio = 0.45f, stiffness = Spring.StiffnessLow)) }
        launch {
            delay(700)
            progress.animateTo(1f, tween(1600, easing = FastOutSlowInEasing))
        }
    }

    CelebrationFrame(event, bg, party, onDone, confettiCount = 60) { time ->
        Column(
            Modifier.fillMaxSize().padding(start = 96.dp, end = 96.dp, top = 64.dp, bottom = 54.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(28.dp),
        ) {
            val title = when (kind) {
                "redeem" -> "Rewards unlocked!"
                "deduct" -> "Let\u2019s try again, team"
                else -> "Way to go, champs!"
            }
            Txt(title, display(100, CC.Dark, lineHeight = 106.sp, letterSpacing = (-1).sp), minSize = 60)
            Row(
                Modifier.height(310.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(48.dp),
            ) {
                DeltaBurst(event, pop.value, party, Modifier.size(310.dp), each = true)
                Column(Modifier.width(860.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    ReasonList(event, app, chipColor, redeemLabel = "Redeemed", max = 2)
                }
            }
            KidRow(crew, kidsById, time, party) { ck ->
                val start = ck.newBalance - event.delta
                val shown = start + ((ck.newBalance - start) * progress.value).roundToInt()
                Txt(formatPoints(shown), display(64, CC.Dark, lineHeight = 66.sp, letterSpacing = (-1).sp))
            }
        }
    }
}

/** Avatars side by side in white discs ringed with each kid's color, name pill underneath. */
@Composable
private fun KidRow(
    crew: List<CelebrateKid>,
    kidsById: Map<String, Kid>,
    time: androidx.compose.runtime.State<Long>,
    party: Boolean,
    small: Boolean = false,
    below: @Composable (CelebrateKid) -> Unit,
) {
    val shown = crew.take(6)
    val disc = when {
        shown.size <= 3 -> if (small) 180 else 230
        shown.size == 4 -> if (small) 160 else 200
        else -> if (small) 140 else 170
    }
    Row(horizontalArrangement = Arrangement.spacedBy(40.dp), verticalAlignment = Alignment.Top) {
        shown.forEachIndexed { i, ck ->
            val kid = kidsById[ck.kidId]
            val color = kid?.colorValue ?: CC.Muted
            Column(Modifier.width((disc + 50).dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Box(
                    Modifier.size(disc.dp).sticker((disc / 2).dp, 10.dp, Color(0x33000000)).clip(CircleShape).background(color)
                        .padding((disc / 22).dp).clip(CircleShape).background(Color.White),
                    contentAlignment = Alignment.Center,
                ) {
                    Avatar(
                        kid?.avatar ?: "star", color,
                        Modifier.size((disc * 0.8f).dp).graphicsLayer {
                            val t = time.value
                            if (party) {
                                translationY = -14f * wave(t, 1100, i * 180) * density
                                rotationZ = 3f * sine(t, 1100, i * 180)
                            } else {
                                rotationZ = 4f * sine(t, 2400, i * 300)
                            }
                        },
                        cheering = party,
                    )
                }
                Box(
                    Modifier.sticker(999.dp, 6.dp, Color(0x33000000)).clip(CircleShape).background(CC.Dark)
                        .padding(horizontal = 26.dp, vertical = 2.dp),
                ) { Txt(kid?.name ?: "Champ", display(if (small) 38 else 44, CC.Ink, lineHeight = 52.sp), minSize = 26) }
                below(ck)
            }
        }
        if (crew.size > shown.size) {
            Box(Modifier.height(disc.dp), contentAlignment = Alignment.Center) {
                Txt("+${crew.size - shown.size}", display(72, CC.Dark))
            }
        }
    }
}

/* ---------------- Points into the team goal ---------------- */

@Composable
private fun GoalCelebration(event: CelebrateEvent, app: AppState?, onDone: () -> Unit) {
    val goal = event.goal
    val reached = goal?.reached == true
    val crew = event.crew
    val kidsById = app?.kids?.associateBy { it.id }.orEmpty()
    val title = goal?.title?.takeIf { it.isNotBlank() } ?: app?.teamGoal?.title ?: "the team goal"
    val icon = goal?.icon ?: app?.teamGoal?.icon ?: "star"
    val target = goal?.target ?: app?.teamGoal?.target ?: 0
    val saved = goal?.saved ?: app?.teamGoal?.saved ?: 0
    val each = goalPointsEach(event)
    val total = goalPointsTotal(event)
    val prev = goalPrevSaved(event)
    val names = crew.map { kidsById[it.kidId]?.name ?: "Champ" }

    val pop = remember(event) { Animatable(0.3f) }
    val fill = remember(event) { Animatable(prev.toFloat()) }
    val bounce = remember(event) { Animatable(1f) }
    LaunchedEffect(event) {
        launch { pop.animateTo(1f, spring(dampingRatio = 0.4f, stiffness = Spring.StiffnessLow)) }
        delay(900)
        fill.animateTo(saved.toFloat(), tween(if (reached) 2400 else 1800, easing = FastOutSlowInEasing))
        if (reached) {
            bounce.snapTo(1.35f)
            bounce.animateTo(1f, spring(dampingRatio = 0.3f, stiffness = Spring.StiffnessLow))
        }
    }

    CelebrationFrame(
        event,
        if (reached) CC.Sunflower else CC.Sky,
        party = true,
        onDone = onDone,
        confettiCount = if (reached) 130 else 46,
        rayPeriodMs = if (reached) 14_000L else 60_000L,
        durationMs = if (reached) GOAL_REACHED_MS else CELEBRATION_MS,
    ) { time ->
        Column(
            Modifier.fillMaxSize().padding(start = 96.dp, end = 96.dp, top = 60.dp, bottom = 54.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(24.dp),
        ) {
            val headline = if (reached) "GOAL REACHED!" else "+${formatPoints(total)} to $title!"
            Box(
                Modifier.graphicsLayer {
                    val wob = if (reached) 0.04f * wave(time.value, 700) else 0f
                    scaleX = pop.value + wob; scaleY = pop.value + wob
                    rotationZ = (1f - pop.value) * -12f + (if (reached) 2f * sine(time.value, 1400) else 0f)
                },
            ) {
                Txt(
                    headline,
                    display(if (reached) 150 else 100, CC.Dark, lineHeight = (if (reached) 156 else 106).sp, letterSpacing = (-1).sp),
                    minSize = 60,
                )
            }
            val sub = when {
                reached && crew.size > 1 -> "${joinNames(names)} did it together: $title!"
                reached -> "${names.first()} filled it up: $title!"
                crew.size > 1 -> "${joinNames(names)} chipped in ${formatPoints(each)} each"
                else -> "${names.first()} chipped in ${formatPoints(each)} points"
            }
            Txt(sub, body(44, CC.Dark, FontWeight.ExtraBold), minSize = 28)
            KidRow(crew, kidsById, time, party = true, small = true) { ck ->
                Txt("${formatPoints(ck.newBalance)} left", body(30, CC.Dark, FontWeight.ExtraBold))
            }
            Spacer(Modifier.weight(1f))
            // The jar: a fat progress bar filling from what was saved before to what is saved now.
            Row(
                Modifier.fillMaxWidth().sticker(56.dp, 10.dp).clip(RoundedCornerShape(56.dp)).background(CC.Ground)
                    .padding(horizontal = 40.dp, vertical = 30.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(36.dp),
            ) {
                Box(
                    Modifier.size(150.dp).graphicsLayer {
                        scaleX = bounce.value; scaleY = bounce.value
                        rotationZ = if (reached) 8f * sine(time.value, 900) else 5f * sine(time.value, 2600)
                    }.clip(CircleShape).background(CC.Sunflower),
                    contentAlignment = Alignment.Center,
                ) { Icon(icon, CC.Dark, Modifier.size(92.dp), 2.4f) }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    val shownSaved = fill.value.roundToInt()
                    val done = target > 0 && shownSaved >= target
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Txt(
                            "${formatPoints(shownSaved)} / ${formatPoints(target)}",
                            display(72, lineHeight = 76.sp, letterSpacing = (-1).sp),
                        )
                        Spacer(Modifier.weight(1f))
                        Txt(
                            if (done) "Goal reached!" else "${formatPoints((target - shownSaved).coerceAtLeast(0))} to go!",
                            display(52, if (done) CC.Mint else CC.Sunflower, lineHeight = 56.sp),
                        )
                    }
                    val frac = teamGoalFraction(shownSaved, target)
                    val prevFrac = teamGoalFraction(prev, target)
                    Box(Modifier.fillMaxWidth().height(84.dp).clip(CircleShape).background(CC.Raised)) {
                        if (frac > 0f) {
                            Box(
                                Modifier.fillMaxHeight().fillMaxWidth(frac.coerceAtLeast(0.04f)).clip(CircleShape)
                                    .background(Brush.horizontalGradient(listOf(CC.Coral, CC.Sunflower, CC.Mint, CC.Sky, CC.Grape))),
                            )
                        }
                        // Faint marker for where the jar was before this contribution.
                        if (prevFrac > 0.02f && prevFrac < frac) {
                            Box(
                                Modifier.fillMaxHeight().fillMaxWidth(prevFrac).padding(vertical = 14.dp),
                                contentAlignment = Alignment.CenterEnd,
                            ) { Box(Modifier.fillMaxHeight().width(6.dp).clip(CircleShape).background(Color.White.copy(alpha = .7f))) }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ReasonChip(text: String, icon: String, color: Color, big: Boolean) {
    Row(
        Modifier.sticker(40.dp, 10.dp, Color(0x33000000)).clip(RoundedCornerShape(40.dp)).background(Color.White)
            .padding(start = 24.dp, end = 34.dp, top = if (big) 22.dp else 12.dp, bottom = if (big) 22.dp else 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(20.dp),
    ) {
        val d = if (big) 80 else 60
        Box(Modifier.size(d.dp).clip(CircleShape).background(color), contentAlignment = Alignment.Center) {
            Icon(icon, CC.Dark, Modifier.size((d * 0.62f).dp), 2.4f)
        }
        Txt(text, display(if (big) 56 else 42, CC.Dark, lineHeight = 60.sp), minSize = 30)
    }
}

@Composable
private fun TotalPanel(shownBalance: Int, event: CelebrateEvent, app: AppState?, color: Color, kind: String) {
    val goal = app?.let { nextGoal(event.newBalance, it.rewards) }
    Row(
        Modifier.fillMaxWidth().sticker(48.dp, 10.dp).clip(RoundedCornerShape(48.dp)).background(CC.Ground)
            .padding(horizontal = 48.dp, vertical = 28.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(48.dp),
    ) {
        Column {
            Txt(if (kind == "redeem") "Points left" else "New total", body(36, CC.Muted))
            Txt(formatPoints(shownBalance), display(180, lineHeight = 180.sp, letterSpacing = (-3).sp))
        }
        if (goal != null) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon("gift", CC.Muted, Modifier.size(36.dp), 2f)
                    Spacer(Modifier.width(10.dp))
                    Txt(goalText(goal), body(32, CC.Muted), minSize = 22)
                }
                val frac = (shownBalance.coerceAtLeast(0).toFloat() / goal.reward.cost).coerceIn(0f, 1f)
                ProgressBar(frac, color, track = CC.Raised, height = 32.dp)
            }
        } else {
            Spacer(Modifier.height(1.dp))
        }
    }
}
