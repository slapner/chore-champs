package com.chorechamps.tv.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.chorechamps.tv.BuildConfig
import com.chorechamps.tv.ui.components.FocusCard
import com.chorechamps.tv.ui.components.SafePadding
import com.chorechamps.tv.ui.components.Txt
import com.chorechamps.tv.ui.components.Wordmark
import com.chorechamps.tv.ui.theme.CC
import com.chorechamps.tv.ui.theme.body
import com.chorechamps.tv.ui.theme.display

/** Hidden grown-up screen: point the TV at the family's Worker URL. */
@Composable
fun SettingsScreen(currentUrl: String, overridden: Boolean, onSave: (String?) -> Unit, onCancel: () -> Unit) {
    var text by remember { mutableStateOf(currentUrl) }
    var fieldFocused by remember { mutableStateOf(false) }
    val fieldFocus = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { fieldFocus.requestFocus() } }
    // HTTPS only: Android blocks cleartext http:// traffic for apps targeting API 28+.
    val valid = text.trim().let { it.startsWith("https://") && it.length > "https://".length + 3 }

    Column(Modifier.fillMaxSize().padding(SafePadding), verticalArrangement = Arrangement.spacedBy(40.dp)) {
        Wordmark(56)
        Column(Modifier.width(1400.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) {
            Txt("TV setup", display(80))
            Txt("Server address (your Chore Champs Worker URL)", body(34, CC.Muted))
            BasicTextField(
                value = text,
                onValueChange = { text = it.replace("\n", "") },
                singleLine = true,
                textStyle = body(40, CC.Dark, FontWeight.Bold),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Done, autoCorrectEnabled = false),
                keyboardActions = KeyboardActions(onDone = { if (valid) onSave(text.trim()) }),
                modifier = Modifier.fillMaxWidth().focusRequester(fieldFocus).onFocusChanged { fieldFocused = it.isFocused },
                decorationBox = { inner ->
                    Box(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(28.dp)).background(Color.White)
                            .border(6.dp, if (fieldFocused) CC.Sunflower else Color.White, RoundedCornerShape(28.dp))
                            .padding(horizontal = 32.dp, vertical = 22.dp),
                    ) { inner() }
                },
            )
            if (!valid) Txt("Use an https:// address (plain http isn\u2019t allowed)", body(30, CC.Coral))
            Txt(
                "Built-in default: ${BuildConfig.API_BASE_URL}" + if (overridden) "  \u00b7  currently overridden" else "",
                body(28, CC.Muted, FontWeight.SemiBold),
            )
            Row(horizontalArrangement = Arrangement.spacedBy(28.dp), modifier = Modifier.padding(top = 16.dp)) {
                Button("Save", CC.Sunflower, CC.Dark) { if (valid) onSave(text.trim()) }
                Button("Use default", CC.Raised, CC.Ink) { onSave(null) }
                Button("Cancel", CC.Raised, CC.Ink, onCancel)
            }
            Txt("Chore Champs TV ${BuildConfig.VERSION_NAME}", body(26, CC.Muted.copy(alpha = .6f), FontWeight.SemiBold))
        }
    }
}

@Composable
private fun Button(label: String, bg: Color, fg: Color, onClick: () -> Unit) {
    FocusCard(onClick = onClick, radius = 999.dp, color = bg, focusedScale = 1.06f, shadowOffset = 8.dp) {
        Txt(label, body(36, fg, FontWeight.ExtraBold), Modifier.padding(horizontal = 44.dp, vertical = 16.dp))
    }
}
