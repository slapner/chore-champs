package com.chorechamps.tv.ui.theme

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.googlefonts.Font
import androidx.compose.ui.text.googlefonts.GoogleFont
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.sp
import com.chorechamps.tv.R

/** TV palette from docs/design-brief.md. */
object CC {
    val Ground = Color(0xFF0F3B47)
    val Raised = Color(0xFF164C5B)
    val Ink = Color(0xFFFFFFFF)
    val Muted = Color(0xFFBFE3EA)
    val Dark = Color(0xFF14212B)
    val Shadow = Color(0x40000000) // rgba(0,0,0,.25)

    val Coral = Color(0xFFFF6B5B)
    val Sunflower = Color(0xFFFFC23C)
    val Sky = Color(0xFF3BB4EE)
    val Mint = Color(0xFF3DCB8C)
    val Grape = Color(0xFF9B7BFF)
    val Bubblegum = Color(0xFFFF7EB6)
    val KidColors = listOf(Coral, Sunflower, Sky, Mint, Grape, Bubblegum)
}

fun parseHexColor(hex: String?, fallback: Color = CC.Sky): Color {
    val h = hex?.trim()?.removePrefix("#") ?: return fallback
    return runCatching {
        when (h.length) {
            6 -> Color(0xFF000000 or h.toLong(16))
            8 -> Color(h.toLong(16))
            3 -> Color(0xFF000000 or h.map { "$it$it" }.joinToString("").toLong(16))
            else -> fallback
        }
    }.getOrDefault(fallback)
}

private val fontProvider = GoogleFont.Provider(
    providerAuthority = "com.google.android.gms.fonts",
    providerPackage = "com.google.android.gms",
    certificates = R.array.com_google_android_gms_fonts_certs,
)

private val baloo = GoogleFont("Baloo 2")
private val nunito = GoogleFont("Nunito")

/** Display face. Falls back to the system sans-serif if Play Services fonts are unavailable. */
val Baloo = FontFamily(
    Font(baloo, fontProvider, FontWeight.SemiBold),
    Font(baloo, fontProvider, FontWeight.Bold),
    Font(baloo, fontProvider, FontWeight.ExtraBold),
)

/** Body face. */
val Nunito = FontFamily(
    Font(nunito, fontProvider, FontWeight.Normal),
    Font(nunito, fontProvider, FontWeight.SemiBold),
    Font(nunito, fontProvider, FontWeight.Bold),
    Font(nunito, fontProvider, FontWeight.ExtraBold),
)

private val tight = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None)

/** Baloo 2 ExtraBold at a design-pixel size (the whole UI is laid out on a 1920×1080 dp canvas). */
fun display(size: Int, color: Color = CC.Ink, lineHeight: TextUnit = (size * 1.1f).sp, letterSpacing: TextUnit = 0.sp) = TextStyle(
    fontFamily = Baloo,
    fontWeight = FontWeight.ExtraBold,
    fontSize = size.sp,
    lineHeight = lineHeight,
    letterSpacing = letterSpacing,
    color = color,
    lineHeightStyle = tight,
)

fun body(size: Int, color: Color = CC.Ink, weight: FontWeight = FontWeight.Bold) = TextStyle(
    fontFamily = Nunito,
    fontWeight = weight,
    fontSize = size.sp,
    lineHeight = (size * 1.25f).sp,
    color = color,
    lineHeightStyle = tight,
)
