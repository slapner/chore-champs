package com.chorechamps.tv.ui.screens

import android.media.AudioManager
import android.media.ToneGenerator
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
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.chorechamps.tv.data.AppState
import com.chorechamps.tv.data.CelebrateEvent
import com.chorechamps.tv.domain.formatDelta
import com.chorechamps.tv.domain.formatPoints
import com.chorechamps.tv.domain.goalText
import com.chorechamps.tv.domain.groupReasons
import com.chorechamps.tv.domain.nextGoal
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
import com.chorechamps.tv.ui.theme.CC
import com.chorechamps.tv.ui.theme.body
import com.chorechamps.tv.ui.theme.display
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.random.Random

private const val RAYS =
    "M560 540 L2060 540 L2031 833 Z M560 540 L1946 1114 L1807 1373 Z M560 540 L1621 1601 L1393 1787 Z M560 540 L1134 1926 L853 2011 Z M560 540 L560 2040 L267 2011 Z M560 540 L-14 1926 L-273 1787 Z M560 540 L-501 1601 L-687 1373 Z M560 540 L-826 1114 L-911 833 Z M560 540 L-940 540 L-911 247 Z M560 540 L-826 -34 L-687 -293 Z M560 540 L-501 -521 L-273 -707 Z M560 540 L-14 -846 L267 -931 Z M560 540 L560 -960 L853 -931 Z M560 540 L1134 -846 L1393 -707 Z M560 540 L1621 -521 L1807 -293 Z M560 540 L1946 -34 L2031 247 Z"
private const val BURST =
    "M180 8 L216 47 L266 31 L278 82 L329 94 L313 144 L352 180 L313 216 L329 266 L278 278 L266 329 L216 313 L180 352 L144 313 L94 329 L82 278 L31 266 L47 216 L8 180 L47 144 L31 94 L82 82 L94 31 L144 47 Z"

const val CELEBRATION_MS = 6_000L

private data class Confetto(val x: Float, val y0: Float, val speed: Float, val spin: Float, val color: Color, val star: Boolean, val w: Float, val h: Float, val sway: Float)

@Composable
fun CelebrationOverlay(event: CelebrateEvent, app: AppState?, onDone: () -> Unit) {
    val kid = app?.kids?.firstOrNull { it.id == event.kidId }
    val color = kid?.colorValue ?: CC.Sunflower
    val name = kid?.name ?: "Champ"
    val kind = event.kind
    val party = kind != "deduct"
    val time = rememberFrameMillis()
    val focus = remember(event) { FocusRequester() }

    val start = event.newBalance - event.delta
    val count = remember(event) { Animatable(start.toFloat()) }
    val pop = remember(event) { Animatable(0.3f) }

    LaunchedEffect(event) {
        runCatching { focus.requestFocus() }
        if (app?.family?.soundsOn == true) playTone(kind)
        launch { pop.animateTo(1f, spring(dampingRatio = 0.45f, stiffness = Spring.StiffnessLow)) }
        launch {
            delay(700)
            count.animateTo(event.newBalance.toFloat(), tween(1600, easing = FastOutSlowInEasing))
        }
        delay(CELEBRATION_MS)
        onDone()
    }

    val confetti = remember(event) {
        val r = Random(event.at xor event.kidId.hashCode().toLong())
        val palette = listOf(CC.Coral, CC.Sky, CC.Ground, Color.White, CC.Mint, CC.Grape, CC.Bubblegum, CC.Sunflower).filter { it != color }
        List(46) {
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
                val deg = if (party) (t % 60_000L) / 60_000f * 360f else 0f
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
                Box(
                    Modifier.size(360.dp).graphicsLayer {
                        scaleX = pop.value; scaleY = pop.value
                        rotationZ = (1f - pop.value) * -28f
                    },
                    contentAlignment = Alignment.Center,
                ) {
                    Canvas(Modifier.fillMaxSize()) { svg(360f) { blob(BURST, if (party) CC.Ground else CC.Dark, 14f) } }
                    if (kind == "redeem") {
                        Icon("gift", Color.White, Modifier.size(180.dp), 2.4f)
                    } else {
                        Txt(formatDelta(event.delta), display(if (kotlin.math.abs(event.delta) >= 1000) 110 else 170, Color.White, lineHeight = 170.sp, letterSpacing = (-4).sp), minSize = 80)
                    }
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    val label = when (kind) {
                        "redeem" -> "$name redeemed"
                        "deduct" -> "Points taken away"
                        else -> if (groupReasons(event.reasons).size > 1) "Chores done!" else "Chore done!"
                    }
                    Txt(label, body(36, CC.Dark, FontWeight.ExtraBold))
                    val reasons = groupReasons(event.reasons).ifEmpty { listOf(if (kind == "deduct") "Adjustment" else "Bonus") }
                    val shown = reasons.take(3)
                    val big = shown.size == 1
                    shown.forEach { r ->
                        ReasonChip(r, iconForReason(r.substringBefore(" \u00d7"), kind, app), color, big)
                    }
                    if (reasons.size > shown.size) Txt("+${reasons.size - shown.size} more", body(32, CC.Dark, FontWeight.ExtraBold))
                }
            }
            TotalPanel(count.value.toInt(), event, app, color, kind)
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

private fun playTone(kind: String) {
    runCatching {
        val tg = ToneGenerator(AudioManager.STREAM_MUSIC, 70)
        val tone = when (kind) {
            "deduct" -> ToneGenerator.TONE_PROP_NACK
            "redeem" -> ToneGenerator.TONE_PROP_PROMPT
            else -> ToneGenerator.TONE_PROP_ACK
        }
        tg.startTone(tone, 400)
        android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ runCatching { tg.release() } }, 900)
    }
}
