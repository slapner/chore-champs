package com.chorechamps.tv.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.withTransform
import com.chorechamps.tv.ui.theme.CC

/** Small 5-point star centered on 0,0 (mockup confetti star). */
const val SMALL_STAR = "M0 -24 L7 -8 L24 -7 L11 4 L15 22 L0 12 L-15 22 L-11 4 L-24 -7 L-7 -8 Z"
const val SQUIGGLE = "M0 0 q15 -16 30 0 t30 0 t30 0"

sealed interface Deco {
    data class Star(val x: Float, val y: Float, val scale: Float, val color: Color, val alpha: Float, val periodMs: Int, val delayMs: Int) : Deco
    data class Dot(val x: Float, val y: Float, val r: Float, val color: Color, val alpha: Float) : Deco
    data class Squiggle(val x: Float, val y: Float, val color: Color, val alpha: Float) : Deco
}

/** Background stars/dots/squiggles in 1920×1080 design space, gently floating (from TV-Scoreboard). */
val ScoreboardDecor: List<Deco> = listOf(
    Deco.Star(150f, 190f, 1.3f, CC.Coral, .55f, 7000, 0),
    Deco.Star(1790f, 170f, 1.1f, CC.Sky, .55f, 8000, 1200),
    Deco.Star(56f, 600f, .9f, CC.Sunflower, .55f, 6000, 600),
    Deco.Star(1866f, 640f, 1.2f, CC.Coral, .55f, 9000, 2000),
    Deco.Star(720f, 1052f, .8f, CC.Sky, .55f, 7000, 300),
    Deco.Star(1250f, 30f, .8f, CC.Sunflower, .55f, 8000, 1600),
    Deco.Star(620f, 34f, .7f, Color.White, .35f, 6000, 900),
    Deco.Dot(880f, 70f, 10f, CC.Sky, .5f),
    Deco.Dot(1520f, 96f, 12f, CC.Coral, .5f),
    Deco.Dot(40f, 920f, 14f, CC.Sunflower, .5f),
    Deco.Dot(1880f, 950f, 10f, CC.Sky, .5f),
    Deco.Dot(980f, 160f, 8f, Color.White, .3f),
    Deco.Squiggle(1540f, 1050f, CC.Sunflower, .5f),
    Deco.Squiggle(240f, 1052f, CC.Coral, .5f),
)

val PairingDecor: List<Deco> = listOf(
    Deco.Star(1790f, 150f, 1.1f, CC.Sky, .55f, 8000, 1200),
    Deco.Star(56f, 640f, .9f, CC.Sunflower, .55f, 6000, 600),
    Deco.Star(1866f, 700f, 1.1f, CC.Coral, .55f, 9000, 2000),
    Deco.Star(760f, 1050f, .8f, CC.Sky, .55f, 7000, 300),
    Deco.Star(1180f, 1040f, .9f, CC.Coral, .55f, 7000, 400),
    Deco.Star(150f, 200f, 1.2f, CC.Coral, .55f, 7000, 0),
    Deco.Dot(1520f, 90f, 12f, CC.Coral, .5f),
    Deco.Dot(40f, 960f, 14f, CC.Sunflower, .5f),
    Deco.Dot(1880f, 980f, 10f, CC.Sky, .5f),
    Deco.Squiggle(1500f, 1050f, CC.Sunflower, .5f),
)

val RewardsDecor: List<Deco> = listOf(
    Deco.Star(1790f, 150f, 1.1f, CC.Sky, .55f, 8000, 1200),
    Deco.Star(56f, 640f, .9f, CC.Sunflower, .55f, 6000, 600),
    Deco.Star(1866f, 700f, 1.1f, CC.Coral, .55f, 9000, 2000),
    Deco.Star(760f, 1050f, .8f, CC.Sky, .55f, 7000, 300),
    Deco.Dot(1520f, 90f, 12f, CC.Coral, .5f),
    Deco.Dot(40f, 960f, 14f, CC.Sunflower, .5f),
    Deco.Dot(1880f, 980f, 10f, CC.Sky, .5f),
    Deco.Squiggle(1500f, 1050f, CC.Sunflower, .5f),
)

@Composable
fun FloatingDecor(items: List<Deco>, modifier: Modifier = Modifier, animate: Boolean = true) {
    val time = rememberFrameMillis()
    Canvas(modifier.fillMaxSize()) {
        val t = if (animate) time.value else 0L
        svg(1920f, 1080f) { items.forEach { scope.drawDeco(it, t) } }
    }
}

fun DrawScope.drawDeco(d: Deco, t: Long) {
    when (d) {
        is Deco.Star -> {
            val w = wave(t, d.periodMs, d.delayMs)
            withTransform({
                translate(d.x, d.y - 14f * w)
                rotate(10f * w, pivot = Offset.Zero)
                scale(d.scale, d.scale, pivot = Offset.Zero)
            }) { Svg(this).blob(SMALL_STAR, d.color, 6f, d.alpha) }
        }
        is Deco.Dot -> drawCircle(d.color, d.r, Offset(d.x, d.y), alpha = d.alpha)
        is Deco.Squiggle -> withTransform({ translate(d.x, d.y) }) {
            Svg(this).path(SQUIGGLE, stroke = d.color, strokeWidth = 8f, alpha = d.alpha)
        }
    }
}
