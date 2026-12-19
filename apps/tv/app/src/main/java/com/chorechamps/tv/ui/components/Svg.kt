package com.chorechamps.tv.ui.components

import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser

/*
 * Tiny SVG-ish helpers so the mockups' path data can be used verbatim.
 * Coordinates are in the mockup's viewBox; [svg] scales them into the DrawScope.
 */

private val pathCache = HashMap<String, Path>()

fun svgPath(d: String): Path = synchronized(pathCache) {
    pathCache.getOrPut(d) { PathParser().parsePathString(d).toPath() }
}

class Svg(val scope: DrawScope) {
    fun path(
        d: String,
        fill: Color? = null,
        stroke: Color? = null,
        strokeWidth: Float = 0f,
        alpha: Float = 1f,
        cap: StrokeCap = StrokeCap.Round,
        join: StrokeJoin = StrokeJoin.Round,
    ) {
        val p = svgPath(d)
        if (fill != null) scope.drawPath(p, fill, alpha = alpha, style = Fill)
        if (stroke != null && strokeWidth > 0f) {
            scope.drawPath(p, stroke, alpha = alpha, style = Stroke(width = strokeWidth, cap = cap, join = join))
        }
    }

    /** Fill and stroke in the same color, the mockups' "chunky rounded" trick. */
    fun blob(d: String, color: Color, strokeWidth: Float, alpha: Float = 1f) =
        path(d, fill = color, stroke = color, strokeWidth = strokeWidth, alpha = alpha)

    fun circle(cx: Float, cy: Float, r: Float, fill: Color, alpha: Float = 1f) =
        scope.drawCircle(fill, radius = r, center = Offset(cx, cy), alpha = alpha)

    fun ring(cx: Float, cy: Float, r: Float, stroke: Color, width: Float, alpha: Float = 1f) =
        scope.drawCircle(stroke, radius = r, center = Offset(cx, cy), alpha = alpha, style = Stroke(width))

    fun ellipse(cx: Float, cy: Float, rx: Float, ry: Float, fill: Color, alpha: Float = 1f) =
        scope.drawOval(fill, topLeft = Offset(cx - rx, cy - ry), size = Size(rx * 2, ry * 2), alpha = alpha)

    fun rect(x: Float, y: Float, w: Float, h: Float, rx: Float, fill: Color, alpha: Float = 1f) =
        scope.drawRoundRect(fill, topLeft = Offset(x, y), size = Size(w, h), cornerRadius = CornerRadius(rx, rx), alpha = alpha)

    fun rectStroke(x: Float, y: Float, w: Float, h: Float, rx: Float, stroke: Color, width: Float) =
        scope.drawRoundRect(
            stroke, topLeft = Offset(x, y), size = Size(w, h), cornerRadius = CornerRadius(rx, rx),
            style = Stroke(width, cap = StrokeCap.Round, join = StrokeJoin.Round),
        )
}

/** Draws with a [viewBox]-sized coordinate system fitted (uniformly, centered) into this scope. */
inline fun DrawScope.svg(viewBox: Float, block: Svg.() -> Unit) = svg(viewBox, viewBox, block)

inline fun DrawScope.svg(viewW: Float, viewH: Float, block: Svg.() -> Unit) {
    val s = minOf(size.width / viewW, size.height / viewH)
    val dx = (size.width - viewW * s) / 2f
    val dy = (size.height - viewH * s) / 2f
    withTransform({
        translate(dx, dy)
        scale(s, s, pivot = Offset.Zero)
    }) {
        Svg(this).block()
    }
}
