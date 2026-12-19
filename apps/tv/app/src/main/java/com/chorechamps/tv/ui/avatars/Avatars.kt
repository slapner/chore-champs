package com.chorechamps.tv.ui.avatars

import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.geometry.Offset
import com.chorechamps.tv.ui.components.Svg
import com.chorechamps.tv.ui.components.svg
import com.chorechamps.tv.ui.theme.CC

/*
 * Kid avatars, drawn from the approved TV mockups (viewBox 0 0 200 200).
 * fox / owl / whale: path data copied from TV-Scoreboard.dc.html, with the kid color swapped in.
 * bear / cat / bunny: Phone-Kid.dc.html shapes (64 box) restyled to the TV look (no outline,
 * white muzzle, highlight eyes, cheeks). Anything else: the star mascot.
 */

private val Ink = CC.Dark
private val White = Color.White

/**
 * @param cheering raise little arms/wings (celebration takeover).
 */
@Composable
fun Avatar(avatar: String, color: Color, modifier: Modifier = Modifier, cheering: Boolean = false) {
    Canvas(modifier) { drawAvatar(avatar, color, cheering) }
}

fun DrawScope.drawAvatar(avatar: String, color: Color, cheering: Boolean = false) = svg(200f) {
    if (cheering && avatar in setOf("fox", "owl", "whale", "bear", "cat", "bunny")) arms(color)
    when (avatar) {
        "fox" -> fox(color)
        "owl" -> owl(color)
        "whale" -> whale(color)
        "bear" -> in64 { bear(color) }
        "cat" -> in64 { cat(color) }
        "bunny" -> in64 { bunny(color) }
        else -> mascotStar(White, cheeks = color)
    }
}

/** Raised wings/arms, from the cheering owl in TV-Celebration.dc.html. */
private fun Svg.arms(c: Color) {
    path("M44 150 Q4 128 12 76 Q34 108 58 124 Z", fill = c, stroke = Ink, strokeWidth = 5f)
    path("M156 150 Q196 128 188 76 Q166 108 142 124 Z", fill = c, stroke = Ink, strokeWidth = 5f)
}

private fun Svg.fox(c: Color) {
    blob("M30 80 L46 10 L92 46 Z", c, 10f)
    blob("M170 80 L154 10 L108 46 Z", c, 10f)
    blob("M48 60 L52 30 L76 48 Z", Ink, 6f)
    blob("M152 60 L148 30 L124 48 Z", Ink, 6f)
    circle(100f, 112f, 70f, c)
    path("M38 120 Q70 118 100 140 Q130 118 162 120 Q156 178 100 182 Q44 178 38 120 Z", fill = White)
    circle(62f, 152f, 9f, c, alpha = .45f)
    circle(138f, 152f, 9f, c, alpha = .45f)
    circle(74f, 104f, 11f, Ink)
    circle(126f, 104f, 11f, Ink)
    circle(78f, 100f, 4f, White)
    circle(130f, 100f, 4f, White)
    ellipse(100f, 139f, 10f, 7f, Ink)
    path("M90 153 Q100 162 110 153", stroke = Ink, strokeWidth = 5f)
}

private fun Svg.owl(c: Color) {
    blob("M50 78 L32 26 L60 46 L70 22 L90 54 Z", c, 8f)
    blob("M150 78 L168 26 L140 46 L130 22 L110 54 Z", c, 8f)
    circle(100f, 114f, 70f, c)
    ellipse(100f, 160f, 38f, 20f, White)
    path("M82 158 q6 6 12 0 M106 158 q6 6 12 0 M94 168 q6 6 12 0", stroke = c, strokeWidth = 4f)
    circle(70f, 104f, 28f, White)
    circle(130f, 104f, 28f, White)
    circle(73f, 107f, 14f, Ink)
    circle(127f, 107f, 14f, Ink)
    circle(78f, 101f, 5f, White)
    circle(132f, 101f, 5f, White)
    blob("M90 130 L110 130 L100 146 Z", Ink, 4f)
    path("M38 126 Q42 152 62 168 M162 126 Q158 152 138 168", stroke = White, strokeWidth = 5f, alpha = .7f)
    circle(44f, 106f, 7f, White, alpha = .45f)
    circle(156f, 106f, 7f, White, alpha = .45f)
}

private fun Svg.whale(c: Color) {
    path("M100 46 C100 32 92 24 80 22 M100 46 C100 32 108 24 120 22 M100 46 L100 14", stroke = c, strokeWidth = 8f)
    blob("M38 126 Q10 120 12 96 Q30 108 46 112 Z", c, 6f)
    blob("M162 126 Q190 120 188 96 Q170 108 154 112 Z", c, 6f)
    circle(100f, 118f, 68f, c)
    path("M40 146 Q100 132 160 146 Q148 184 100 186 Q52 184 40 146 Z", fill = White)
    path("M78 162 L122 162 M84 174 L116 174", stroke = c, strokeWidth = 4f, alpha = .55f)
    circle(74f, 108f, 11f, Ink)
    circle(126f, 108f, 11f, Ink)
    circle(78f, 104f, 4f, White)
    circle(130f, 104f, 4f, White)
    path("M86 126 Q100 138 114 126", stroke = Ink, strokeWidth = 5f)
    circle(56f, 128f, 9f, White, alpha = .45f)
    circle(144f, 128f, 9f, White, alpha = .45f)
}

/** Draws a 64-unit Phone-Kid shape scaled up to fill the 200 box like the TV characters. */
private inline fun Svg.in64(block: Svg.() -> Unit) {
    scope.withTransform({
        translate(-4f, -4f)
        scale(3.25f, 3.25f, pivot = Offset.Zero)
    }) { Svg(this).block() }
}

private fun Svg.bear(c: Color) {
    circle(15f, 18f, 8.5f, c)
    circle(49f, 18f, 8.5f, c)
    circle(15f, 18f, 4f, White, alpha = .5f)
    circle(49f, 18f, 4f, White, alpha = .5f)
    circle(32f, 37f, 22f, c)
    ellipse(32f, 45f, 11f, 8.5f, White)
    circle(24f, 33f, 3.4f, Ink)
    circle(40f, 33f, 3.4f, Ink)
    circle(25.2f, 31.8f, 1.2f, White)
    circle(41.2f, 31.8f, 1.2f, White)
    ellipse(32f, 42f, 4f, 3f, Ink)
    path("M29 48Q32 50.5 35 48", stroke = Ink, strokeWidth = 1.8f)
    circle(17f, 42f, 2.8f, White, alpha = .45f)
    circle(47f, 42f, 2.8f, White, alpha = .45f)
}

private fun Svg.cat(c: Color) {
    blob("M13 26L15 6L29 17Z", c, 3f)
    blob("M51 26L49 6L35 17Z", c, 3f)
    blob("M16 20L17 11L24 16Z", Ink, 1.5f)
    blob("M48 20L47 11L40 16Z", Ink, 1.5f)
    circle(32f, 37f, 22f, c)
    path("M14 42 Q32 34 50 42 Q46 57 32 58 Q18 57 14 42 Z", fill = White)
    circle(24f, 33f, 3.4f, Ink)
    circle(40f, 33f, 3.4f, Ink)
    circle(25.2f, 31.8f, 1.2f, White)
    circle(41.2f, 31.8f, 1.2f, White)
    blob("M29 40H35L32 43Z", Ink, 1.5f)
    path("M29.5 46 Q32 48 34.5 46", stroke = Ink, strokeWidth = 1.6f)
    path("M5 38H17M6 44L17 41.5M59 38H47M58 44L47 41.5", stroke = White, strokeWidth = 1.8f, alpha = .8f)
    circle(18f, 46f, 2.6f, c, alpha = .45f)
    circle(46f, 46f, 2.6f, c, alpha = .45f)
}

private fun Svg.bunny(c: Color) {
    ellipse(23f, 16f, 7f, 14.5f, c)
    ellipse(41f, 16f, 7f, 14.5f, c)
    ellipse(23f, 16f, 3f, 9f, White, alpha = .75f)
    ellipse(41f, 16f, 3f, 9f, White, alpha = .75f)
    circle(32f, 40f, 20.5f, c)
    ellipse(32f, 48f, 11f, 8f, White)
    circle(25f, 37f, 3.4f, Ink)
    circle(39f, 37f, 3.4f, Ink)
    circle(26.2f, 35.8f, 1.2f, White)
    circle(40.2f, 35.8f, 1.2f, White)
    ellipse(32f, 44f, 3.5f, 2.6f, Ink)
    path("M29.5 47H34.5V51.5H29.5Z", fill = White, stroke = Ink, strokeWidth = 1.4f)
    circle(18.5f, 44f, 2.6f, White, alpha = .45f)
    circle(45.5f, 44f, 2.6f, White, alpha = .45f)
}

const val STAR_200 = "M100 20 L127 72.8 L185.6 82.2 L143.7 124.2 L152.9 182.8 L100 156 L47.1 182.8 L56.3 124.2 L14.4 82.2 L73 72.8 Z"

/** The pairing-screen mascot (TV-Pairing.dc.html). */
fun Svg.mascotStar(body: Color = White, cheeks: Color = CC.Coral) {
    blob(STAR_200, body, 16f)
    circle(76f, 124f, 7f, cheeks, alpha = .5f)
    circle(124f, 124f, 7f, cheeks, alpha = .5f)
    circle(84f, 108f, 9f, Ink)
    circle(116f, 108f, 9f, Ink)
    circle(87f, 105f, 3f, White)
    circle(119f, 105f, 3f, White)
    path("M88 126 Q100 137 112 126", stroke = Ink, strokeWidth = 5f)
}

@Composable
fun MascotStar(modifier: Modifier = Modifier, body: Color = White) {
    Canvas(modifier) { svg(200f) { mascotStar(body) } }
}
