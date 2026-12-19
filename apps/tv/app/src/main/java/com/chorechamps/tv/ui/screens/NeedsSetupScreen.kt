package com.chorechamps.tv.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.chorechamps.tv.ui.avatars.MascotStar
import com.chorechamps.tv.ui.components.FloatingDecor
import com.chorechamps.tv.ui.components.HoppingDots
import com.chorechamps.tv.ui.components.PairingDecor
import com.chorechamps.tv.ui.components.SafePadding
import com.chorechamps.tv.ui.components.Txt
import com.chorechamps.tv.ui.components.Wordmark
import com.chorechamps.tv.ui.components.graphicsLayerTranslateY
import com.chorechamps.tv.ui.components.rememberFrameMillis
import com.chorechamps.tv.ui.components.wave
import com.chorechamps.tv.ui.theme.CC
import com.chorechamps.tv.ui.theme.body
import com.chorechamps.tv.ui.theme.display

/** Server said 409 needs_setup: nudge the grown-up to finish setup on the phone (retries every 30s). */
@Composable
fun NeedsSetupScreen() {
    val time = rememberFrameMillis()
    Box(Modifier.fillMaxSize()) {
        FloatingDecor(PairingDecor)
        Box(Modifier.fillMaxSize().padding(SafePadding)) { Wordmark(64) }
        Column(
            Modifier.fillMaxSize(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            MascotStar(Modifier.size(300.dp).graphicsLayerTranslateY { -14f * wave(time.value, 3000) })
            Spacer(Modifier.height(24.dp))
            Txt("Almost there!", display(88))
            Spacer(Modifier.height(12.dp))
            Txt("Set up Chore Champs on your phone first \u2014 the scoreboard will appear here.", body(36, CC.Muted))
            Spacer(Modifier.height(28.dp))
            HoppingDots()
        }
    }
}
