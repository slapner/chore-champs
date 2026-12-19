package com.chorechamps.tv.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.runtime.withFrameMillis
import androidx.tv.material3.Border
import androidx.tv.material3.ClickableSurfaceDefaults
import androidx.tv.material3.Surface
import com.chorechamps.tv.ui.avatars.STAR_200
import com.chorechamps.tv.ui.theme.CC
import com.chorechamps.tv.ui.theme.body
import com.chorechamps.tv.ui.theme.display
import kotlin.math.PI
import kotlin.math.sin

/**
 * Lays the UI out on a fixed 1920×1080 "design pixel" canvas: inside, 1.dp == 1 mockup px
 * and 1.sp == 1 mockup px, whatever the panel's real resolution/density. Letterboxes non-16:9.
 */
@Composable
fun DesignCanvas(background: Color = CC.Ground, content: @Composable BoxScope.() -> Unit) {
    BoxWithConstraints(Modifier.fillMaxSize().background(background)) {
        val scale = minOf(constraints.maxWidth / 1920f, constraints.maxHeight / 1080f)
        CompositionLocalProvider(LocalDensity provides Density(scale, 1f)) {
            Box(Modifier.align(Alignment.Center).size(1920.dp, 1080.dp), content = content)
        }
    }
}

/**
 * Shrinks [content] uniformly (by lowering the local density) when the space it gets is shorter
 * than [naturalHeight], so tight layouts (offline banner, 4–6 kids) keep every element visible.
 */
@Composable
fun ScaleToFit(naturalHeight: Dp, modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    BoxWithConstraints(modifier) {
        val s = (maxHeight / naturalHeight).coerceIn(0.4f, 1f)
        val d = LocalDensity.current
        CompositionLocalProvider(LocalDensity provides Density(d.density * s, d.fontScale)) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center, content = content)
        }
    }
}

/** Overscan-safe padding from the brief: 96 sides, 54 top/bottom. */
val SafePadding = PaddingValues(horizontal = 96.dp, vertical = 54.dp)

@Composable
fun Txt(
    text: String,
    style: TextStyle,
    modifier: Modifier = Modifier,
    maxLines: Int = 1,
    align: TextAlign? = null,
    minSize: Int? = null,
) {
    val s = if (align != null) style.copy(textAlign = align) else style
    if (minSize != null && s.fontSize.value > minSize) {
        BasicText(
            text = text,
            modifier = modifier,
            style = s,
            maxLines = maxLines,
            softWrap = maxLines > 1,
            overflow = TextOverflow.Ellipsis,
            autoSize = TextAutoSize.StepBased(minFontSize = minSize.sp, maxFontSize = s.fontSize, stepSize = 2.sp),
        )
    } else {
        BasicText(text = text, modifier = modifier, style = s, maxLines = maxLines, softWrap = maxLines > 1, overflow = TextOverflow.Ellipsis)
    }
}

/** The "sticker" drop shadow: a solid offset copy of the shape (0 10px 0 rgba(0,0,0,.25)). */
fun Modifier.sticker(radius: Dp, offset: Dp = 10.dp, color: Color = CC.Shadow): Modifier = drawBehind {
    val r = radius.toPx()
    drawRoundRect(color, topLeft = Offset(0f, offset.toPx()), size = size, cornerRadius = CornerRadius(r, r))
}

@Composable
fun Pill(
    text: String,
    background: Color,
    style: TextStyle,
    modifier: Modifier = Modifier,
    padding: PaddingValues = PaddingValues(horizontal = 22.dp, vertical = 4.dp),
) {
    Box(modifier.clip(CircleShape).background(background).padding(padding), contentAlignment = Alignment.Center) {
        Txt(text, style)
    }
}

/** Outline pill, e.g. the family-name tag in the header. */
@Composable
fun OutlinePill(text: String, modifier: Modifier = Modifier) {
    Box(
        modifier
            .border(BorderStroke(3.dp, CC.Muted.copy(alpha = .45f)), CircleShape)
            .padding(horizontal = 20.dp, vertical = 4.dp),
    ) { Txt(text, body(28, CC.Muted)) }
}

/**
 * Focusable D-pad card: 6px white focus ring + slight scale (tv-material Surface).
 */
@Composable
fun FocusCard(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    radius: Dp = 44.dp,
    color: Color = CC.Raised,
    focusedColor: Color = color,
    focusedScale: Float = 1.03f,
    onLongClick: (() -> Unit)? = null,
    shadow: Boolean = true,
    shadowOffset: Dp = 10.dp,
    content: @Composable BoxScope.() -> Unit,
) {
    val shape: Shape = RoundedCornerShape(radius)
    Surface(
        onClick = onClick,
        onLongClick = onLongClick,
        modifier = if (shadow) modifier.sticker(radius, shadowOffset) else modifier,
        shape = ClickableSurfaceDefaults.shape(shape = shape),
        colors = ClickableSurfaceDefaults.colors(
            containerColor = color,
            contentColor = CC.Ink,
            focusedContainerColor = focusedColor,
            focusedContentColor = CC.Ink,
            pressedContainerColor = focusedColor,
            pressedContentColor = CC.Ink,
        ),
        scale = ClickableSurfaceDefaults.scale(focusedScale = focusedScale, pressedScale = 0.99f),
        border = ClickableSurfaceDefaults.border(
            focusedBorder = Border(border = BorderStroke(6.dp, Color.White), shape = shape),
            pressedBorder = Border(border = BorderStroke(6.dp, Color.White), shape = shape),
        ),
        content = content,
    )
}

/** Header back button "‹ Scoreboard". */
@Composable
fun BackPill(label: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    FocusCard(onClick = onClick, modifier = modifier, radius = 999.dp, focusedScale = 1.06f, shadowOffset = 8.dp) {
        Row(Modifier.padding(start = 18.dp, end = 30.dp, top = 12.dp, bottom = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon("back", CC.Ink, Modifier.size(36.dp), strokeWidth = 2.5f)
            Box(Modifier.size(10.dp))
            Txt(label, body(32, weight = FontWeight.ExtraBold))
        }
    }
}

@Composable
fun Wordmark(size: Int = 64, modifier: Modifier = Modifier) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        Canvas(Modifier.size(size.dp)) { svg(200f) { blob(STAR_200, CC.Sunflower, 16f) } }
        Box(Modifier.size(16.dp))
        Txt("Chore Champs", display(size, lineHeight = size.sp, letterSpacing = (-0.5).sp))
    }
}

@Composable
fun HeaderRow(modifier: Modifier = Modifier, start: @Composable RowScope.() -> Unit, end: @Composable RowScope.() -> Unit) {
    Row(
        modifier.fillMaxWidth().height(100.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(32.dp), content = start)
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(24.dp), content = end)
    }
}

@Composable
fun ProgressBar(fraction: Float, color: Color, modifier: Modifier = Modifier, track: Color = CC.Ground, height: Dp = 28.dp) {
    Box(modifier.fillMaxWidth().height(height).clip(CircleShape).background(track)) {
        val f = fraction.coerceIn(0f, 1f)
        if (f > 0f) {
            Box(Modifier.fillMaxHeight().fillMaxWidth(f.coerceAtLeast(0.04f)).clip(CircleShape).background(color))
        }
    }
}

/** Frame clock for ambient animations; read it only inside draw/graphicsLayer lambdas. */
@Composable
fun rememberFrameMillis(): State<Long> {
    val t = remember { mutableLongStateOf(0L) }
    LaunchedEffect(Unit) {
        val start = withFrameMillis { it }
        while (true) withFrameMillis { t.longValue = it - start }
    }
    return t
}

/** Smooth 0..1..0 wave: (1 - cos) / 2 with period [periodMs] and phase [delayMs]. */
fun wave(timeMs: Long, periodMs: Int, delayMs: Int = 0): Float {
    val p = ((timeMs + delayMs) % periodMs).toFloat() / periodMs
    return ((1 - kotlin.math.cos(2 * PI * p)) / 2).toFloat()
}

fun sine(timeMs: Long, periodMs: Int, delayMs: Int = 0): Float {
    val p = ((timeMs + delayMs) % periodMs).toFloat() / periodMs
    return sin(2 * PI * p).toFloat()
}

/** Keeps the panel awake while composed. */
@Composable
fun KeepScreenOn() {
    val view = LocalView.current
    DisposableEffect(view) {
        view.keepScreenOn = true
        onDispose { view.keepScreenOn = false }
    }
}

/** Three colored dots hopping in turn ("Waiting…", "Reconnecting…"). */
@Composable
fun HoppingDots(modifier: Modifier = Modifier, dot: Dp = 26.dp, gap: Dp = 14.dp) {
    val time = rememberFrameMillis()
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(gap), verticalAlignment = Alignment.CenterVertically) {
        listOf(CC.Coral, CC.Sunflower, CC.Sky).forEachIndexed { i, c ->
            Box(
                Modifier
                    .size(dot)
                    .graphicsLayerTranslateY { -14f * wave(time.value, 1200, 1200 - i * 180) }
                    .clip(CircleShape)
                    .background(c),
            )
        }
    }
}

fun Modifier.graphicsLayerTranslateY(dy: () -> Float): Modifier =
    this.graphicsLayer { translationY = dy() * density }
