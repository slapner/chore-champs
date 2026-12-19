package com.chorechamps.tv.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.chorechamps.tv.domain.splitCode
import com.chorechamps.tv.ui.PairingUi
import com.chorechamps.tv.ui.avatars.MascotStar
import com.chorechamps.tv.ui.components.FloatingDecor
import com.chorechamps.tv.ui.components.FocusCard
import com.chorechamps.tv.ui.components.HoppingDots
import com.chorechamps.tv.ui.components.Icon
import com.chorechamps.tv.ui.components.PairingDecor
import com.chorechamps.tv.ui.components.SafePadding
import com.chorechamps.tv.ui.components.Txt
import com.chorechamps.tv.ui.components.Wordmark
import com.chorechamps.tv.ui.components.graphicsLayerTranslateY
import com.chorechamps.tv.ui.components.rememberFrameMillis
import com.chorechamps.tv.ui.components.sine
import com.chorechamps.tv.ui.components.sticker
import com.chorechamps.tv.ui.theme.CC
import com.chorechamps.tv.ui.theme.body
import com.chorechamps.tv.ui.theme.display
import kotlinx.coroutines.delay

@Composable
fun PairingScreen(pairing: PairingUi, apiBaseUrl: String, onOpenSettings: () -> Unit) {
    var hint by remember { mutableStateOf(false) }
    Box(Modifier.fillMaxSize()) {
        FloatingDecor(PairingDecor)
        Column(Modifier.fillMaxSize().padding(SafePadding)) {
            Row(Modifier.fillMaxWidth().height(100.dp), verticalAlignment = Alignment.CenterVertically) {
                Wordmark(64)
                Spacer(Modifier.weight(1f))
                // Hidden settings: long-press OK here (or press Menu anywhere on this screen).
                FocusCard(
                    onClick = { hint = !hint },
                    onLongClick = onOpenSettings,
                    radius = 999.dp,
                    color = Color.Transparent,
                    focusedColor = CC.Raised,
                    shadow = false,
                ) {
                    Txt(
                        if (hint) "Hold OK for settings" else "TV setup",
                        body(30, CC.Muted),
                        Modifier.padding(horizontal = 20.dp, vertical = 6.dp),
                    )
                }
            }
            Row(Modifier.fillMaxWidth().weight(1f), verticalAlignment = Alignment.CenterVertically) {
                Mascot(Modifier.width(440.dp))
                Spacer(Modifier.width(70.dp))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(40.dp)) {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Txt("Let\u2019s pair this TV!", display(80))
                        Txt("Grab a grown-up\u2019s phone and enter this code.", body(36, CC.Muted))
                    }
                    if (pairing.error != null) {
                        ErrorPanel(pairing.error, apiBaseUrl)
                    } else {
                        CodeTiles(pairing.code)
                        Steps()
                        Waiting(pairing)
                    }
                }
            }
        }
    }
}

@Composable
private fun Mascot(modifier: Modifier) {
    val time = rememberFrameMillis()
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        Box(contentAlignment = Alignment.BottomCenter) {
            Box(
                Modifier.sticker(40.dp).clip(RoundedCornerShape(40.dp)).background(Color.White)
                    .padding(horizontal = 40.dp, vertical = 14.dp),
            ) { Txt("Hi there!", display(56, CC.Dark)) }
        }
        Canvas(Modifier.size(40.dp, 24.dp).offset(y = (-2).dp)) {
            val p = androidx.compose.ui.graphics.Path().apply { moveTo(0f, 0f); lineTo(size.width, 0f); lineTo(size.width / 2, size.height); close() }
            drawPath(p, Color.White)
        }
        Spacer(Modifier.height(10.dp))
        MascotStar(
            Modifier.size(400.dp).graphicsLayerTranslateY { -7f - 7f * sine(time.value, 3000) },
        )
    }
}

@Composable
private fun CodeTiles(code: String?) {
    val (a, b) = if (code != null) splitCode(code) else "\u2022\u2022\u2022" to "\u2022\u2022\u2022"
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(20.dp)) {
        a.forEach { Tile(it) }
        Box(Modifier.padding(horizontal = 8.dp).size(48.dp, 18.dp).clip(RoundedCornerShape(9.dp)).background(CC.Sunflower))
        b.forEach { Tile(it) }
    }
}

@Composable
private fun Tile(c: Char) {
    Box(
        Modifier.size(150.dp, 190.dp).sticker(36.dp).clip(RoundedCornerShape(36.dp)).background(Color.White),
        contentAlignment = Alignment.Center,
    ) { Txt(c.toString(), display(150, CC.Dark, lineHeight = androidx.compose.ui.unit.TextUnit.Unspecified)) }
}

@Composable
private fun Steps() {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        Step(Modifier.weight(1f), 1, CC.Coral, "phone", "Open Chore Champs\non your phone")
        Icon("next", CC.Sunflower, Modifier.size(40.dp), 3f)
        Step(Modifier.weight(1f), 2, CC.Sunflower, "gear", "Go to Settings")
        Icon("next", CC.Sunflower, Modifier.size(40.dp), 3f)
        Step(Modifier.weight(1f), 3, CC.Sky, "tv", "Tap Pair a TV and\ntype the code")
    }
}

@Composable
private fun Step(modifier: Modifier, n: Int, color: Color, icon: String, text: String) {
    Column(
        modifier.height(204.dp).sticker(44.dp).clip(RoundedCornerShape(44.dp)).background(CC.Raised)
            .padding(horizontal = 24.dp, vertical = 18.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(56.dp).clip(CircleShape).background(color), contentAlignment = Alignment.Center) {
                Txt(n.toString(), display(36, CC.Dark))
            }
            Spacer(Modifier.weight(1f))
            Icon(icon, CC.Muted, Modifier.size(48.dp), 1.8f)
        }
        // Two lines at 38sp line height = 76dp, inside the 102dp left in the 204dp card.
        Txt(text, body(32, weight = FontWeight.ExtraBold).copy(lineHeight = 38.sp), maxLines = 2, minSize = 26)
    }
}

@Composable
private fun Waiting(pairing: PairingUi) {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) { while (true) { now = System.currentTimeMillis(); delay(500) } }
    val left = ((pairing.expiresAtLocal - now) / 1000).coerceAtLeast(0)
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(24.dp)) {
        HoppingDots(dot = 24.dp, gap = 8.dp)
        Txt(if (pairing.code == null) "Getting a code\u2026" else "Waiting for your phone\u2026", body(36, weight = FontWeight.ExtraBold))
        if (pairing.code != null) {
            Txt("New code in %d:%02d".format(left / 60, left % 60), body(30, CC.Muted))
        }
    }
}

@Composable
private fun ErrorPanel(message: String, apiBaseUrl: String) {
    Column(
        Modifier.fillMaxWidth().sticker(44.dp).clip(RoundedCornerShape(44.dp)).background(CC.Raised).padding(48.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(20.dp)) {
            Icon("wifiOff", CC.Sunflower, Modifier.size(64.dp), 2f)
            Txt("Hmm, we can\u2019t reach the scoreboard", display(56))
        }
        Txt(message, body(32, CC.Muted), maxLines = 2)
        Txt(
            "Trying again in a moment. To change the server, press Menu or hold OK on \u201cTV setup\u201d.",
            body(30, CC.Muted, FontWeight.SemiBold), maxLines = 2, align = TextAlign.Start,
        )
        Txt(apiBaseUrl, body(28, CC.Muted.copy(alpha = .7f), FontWeight.SemiBold))
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            HoppingDots(dot = 20.dp, gap = 8.dp)
        }
    }
}
