package com.chorechamps.tv.ui.sound

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.util.Log
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.tanh

/**
 * Cartoony celebration sound effects, synthesized in code (no audio assets).
 *
 * play() never blocks the caller and never throws: rendering + playback happen on a single
 * background thread, a newer sound stops whatever is playing, and every AudioTrack is released.
 */
object SoundFx {
    private const val TAG = "SoundFx"
    private const val MAX_CACHE = 6

    private val executor: ScheduledExecutorService by lazy {
        Executors.newSingleThreadScheduledExecutor { r ->
            Thread(r, "ChoreChamps-SoundFx").apply { isDaemon = true }
        }
    }

    private val lock = Any()
    @Volatile private var current: AudioTrack? = null
    @Volatile private var generation = 0

    private val cache = object : LinkedHashMap<String, ShortArray>(8, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, ShortArray>?): Boolean =
            size > MAX_CACHE
    }

    @Suppress("UNUSED_PARAMETER")
    fun play(context: Context, kind: String, delta: Int, kidCount: Int, reached: Boolean) {
        try {
            val gen = synchronized(lock) {
                generation += 1
                stopCurrentLocked()
                generation
            }
            executor.execute {
                try {
                    playNow(kind, delta, max(1, kidCount), reached, gen)
                } catch (t: Throwable) {
                    Log.w(TAG, "sound failed", t)
                }
            }
        } catch (t: Throwable) {
            Log.w(TAG, "sound failed", t)
        }
    }

    private fun cacheKey(kind: String, delta: Int, kids: Int, reached: Boolean): String = when (kind) {
        "deduct" -> "deduct:${kids > 1}"
        "redeem" -> "redeem:${kids > 1}"
        "goal" -> "goal:${min(kids, 4)}:$reached"
        else -> "earn:${Synth.coinsFor(abs(delta))}:${min(kids, 4)}"
    }

    private fun playNow(kind: String, delta: Int, kids: Int, reached: Boolean, gen: Int) {
        if (gen != generation) return
        val key = cacheKey(kind, delta, kids, reached)
        val pcm = synchronized(cache) { cache[key] }
            ?: Synth.render(kind, delta, kids, reached).also { synchronized(cache) { cache[key] = it } }
        if (pcm.isEmpty() || gen != generation) return

        val track = AudioTrack.Builder()
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_GAME)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            )
            .setAudioFormat(
                AudioFormat.Builder()
                    .setSampleRate(Synth.SR)
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .build()
            )
            .setTransferMode(AudioTrack.MODE_STATIC)
            .setBufferSizeInBytes(pcm.size * 2)
            .build()
        try {
            // MODE_STATIC tracks stay in STATE_NO_STATIC_DATA until the first write().
            val written = track.write(pcm, 0, pcm.size)
            if (written <= 0 || track.state != AudioTrack.STATE_INITIALIZED) {
                Log.w(TAG, "AudioTrack not ready (written=$written, state=${track.state})")
                track.release()
                return
            }
            synchronized(lock) {
                if (gen != generation) {
                    track.release()
                    return
                }
                stopCurrentLocked()
                current = track
                track.play()
            }
        } catch (t: Throwable) {
            runCatching { track.release() }
            throw t
        }
        val ms = pcm.size * 1000L / Synth.SR + 250L
        executor.schedule(Runnable {
            try {
                synchronized(lock) { if (current === track) stopCurrentLocked() }
            } catch (t: Throwable) {
                Log.w(TAG, "release failed", t)
            }
        }, ms, TimeUnit.MILLISECONDS)
    }

    private fun stopCurrentLocked() {
        val t = current ?: return
        current = null
        runCatching { t.stop() }
        runCatching { t.release() }
    }
}

/**
 * Pure synthesis (no Android imports). Mirrored 1:1 by the scratch Python generator used to
 * render preview WAVs, so keep the two in sync when tuning.
 */
internal object Synth {
    const val SR = 44100
    const val SINE = 0
    const val SQUARE = 1
    const val SAW = 2
    const val TRI = 3
    const val LP = 0
    const val BP = 1
    const val HP = 2
    private const val CTRL = 16
    private const val TWO_PI = 2.0 * PI

    fun midi(m: Double): Double = 440.0 * 2.0.pow((m - 69.0) / 12.0)

    /** xorshift32 so noise/sparkles are deterministic and identical to the preview generator. */
    class Rng(seed: Int) {
        private var x: Int = if (seed == 0) 0x9E3779B9.toInt() else seed
        fun next(): Double {
            x = x xor (x shl 13)
            x = x xor (x ushr 17)
            x = x xor (x shl 5)
            return (x ushr 8).toDouble() / 16777216.0
        }
    }

    private fun held(t: Double, a: Double, d: Double, s: Double): Double =
        if (t < a) t / max(a, 1e-4) else s + (1.0 - s) * exp(-5.0 * (t - a) / max(d, 1e-4))

    private fun envAt(t: Double, a: Double, d: Double, s: Double, dur: Double, r: Double, ld: Double): Double {
        if (t <= dur) return held(t, a, d, s)
        val x = 1.0 - (t - dur) / max(r, 1e-4)
        return if (x <= 0.0) 0.0 else ld * x * x
    }

    private fun blep(t: Double, dt: Double): Double = when {
        t < dt -> { val x = t / dt; x + x - x * x - 1.0 }
        t > 1.0 - dt -> { val x = (t - 1.0) / dt; x * x + x + x + 1.0 }
        else -> 0.0
    }

    private fun osc(wave: Int, p: Double, inc: Double, pw: Double): Double = when (wave) {
        SINE -> sin(TWO_PI * p)
        SAW -> 2.0 * p - 1.0 - blep(p, inc)
        SQUARE -> {
            val v = if (p < pw) 1.0 else -1.0
            var q = p + 1.0 - pw
            if (q >= 1.0) q -= 1.0
            v + blep(p, inc) - blep(q, inc) - (2.0 * pw - 1.0)
        }
        else -> 4.0 * abs(p - 0.5) - 1.0
    }

    /** One synth voice: osc (optionally detuned pair) -> optional SVF (cutoff follows env) -> ADSR. */
    fun tone(
        out: DoubleArray, t0: Double, dur: Double, f0: Double, f1: Double = f0, wave: Int = SINE,
        amp: Double = 0.3, a: Double = 0.005, d: Double = 0.1, s: Double = 0.7, r: Double = 0.08,
        vibRate: Double = 0.0, vibDepth: Double = 0.0, vibDelay: Double = 0.0, detune: Double = 0.0,
        pw: Double = 0.5, cut0: Double = 0.0, cut1: Double = cut0, q: Double = 0.8, mode: Int = LP,
        filtLfo: Double = 0.0, glideTime: Double = dur,
    ) {
        val start = (t0 * SR).toInt()
        val n = ((dur + r) * SR).toInt()
        val ld = held(dur, a, d, s)
        val det = 2.0.pow(detune / 1200.0)
        var p1 = 0.0
        var p2 = 0.37
        var low = 0.0
        var band = 0.0
        val damp = 1.0 / q
        var inc1 = 0.0
        var inc2 = 0.0
        var fc = 0.0
        val size = out.size
        for (i in 0 until n) {
            val idx = start + i
            if (idx >= size) break
            if (idx < 0) continue
            val t = i.toDouble() / SR
            val e = envAt(t, a, d, s, dur, r, ld)
            if (i % CTRL == 0) {
                val g = if (glideTime > 0.0) min(t / glideTime, 1.0) else 1.0
                var f = f0 * (f1 / f0).pow(g)
                var lfo = 0.0
                if (vibRate > 0.0) {
                    val ramp = ((t - vibDelay) / 0.15).coerceIn(0.0, 1.0)
                    lfo = ramp * sin(TWO_PI * vibRate * t)
                    f *= 2.0.pow(vibDepth * lfo / 12.0)
                }
                inc1 = f * det / SR
                inc2 = f / det / SR
                if (cut0 > 0.0) {
                    val c = ((cut0 + (cut1 - cut0) * e) * (1.0 + filtLfo * lfo)).coerceIn(30.0, 6000.0)
                    fc = 2.0 * sin(PI * c / SR)
                }
            }
            var x = osc(wave, p1, inc1, pw)
            p1 += inc1
            if (p1 >= 1.0) p1 -= 1.0
            if (detune != 0.0) {
                x = 0.5 * (x + osc(wave, p2, inc2, pw))
                p2 += inc2
                if (p2 >= 1.0) p2 -= 1.0
            }
            if (cut0 > 0.0) {
                low += fc * band
                val high = x - low - damp * band
                band += fc * high
                x = when (mode) { LP -> low; BP -> band; else -> high }
            }
            out[idx] += x * amp * e
        }
    }

    /** Filtered white noise; cutoff glides exponentially over the event. */
    fun noise(
        out: DoubleArray, t0: Double, dur: Double, amp: Double, a: Double = 0.002, d: Double = dur,
        s: Double = 0.0, r: Double = 0.02, cut0: Double = 2000.0, cut1: Double = cut0, q: Double = 0.7,
        mode: Int = BP, seed: Int = 1,
    ) {
        val rng = Rng(seed)
        val start = (t0 * SR).toInt()
        val total = dur + r
        val n = (total * SR).toInt()
        val ld = held(dur, a, d, s)
        var low = 0.0
        var band = 0.0
        val damp = 1.0 / q
        var fc = 0.0
        val size = out.size
        for (i in 0 until n) {
            val idx = start + i
            if (idx >= size) break
            val t = i.toDouble() / SR
            if (i % CTRL == 0) {
                val c = (cut0 * (cut1 / cut0).pow(t / total)).coerceIn(30.0, 6000.0)
                fc = 2.0 * sin(PI * c / SR)
            }
            val x = rng.next() * 2.0 - 1.0
            low += fc * band
            val high = x - low - damp * band
            band += fc * high
            val y = when (mode) { LP -> low; BP -> band; else -> high }
            if (idx >= 0) out[idx] += y * amp * envAt(t, a, d, s, dur, r, ld)
        }
    }

    /** 2-operator FM bell / coin / glass ping. */
    fun bell(out: DoubleArray, t0: Double, f: Double, amp: Double, decay: Double, ratio: Double = 3.5, index: Double = 2.0) {
        val start = (t0 * SR).toInt()
        val n = (decay * SR).toInt()
        val size = out.size
        val fm = f * ratio
        for (i in 0 until n) {
            val idx = start + i
            if (idx >= size) break
            if (idx < 0) continue
            val t = i.toDouble() / SR
            val e = min(t / 0.002, 1.0) * exp(-5.0 * t / decay) * (1.0 - t / decay)
            val ix = index * exp(-8.0 * t / decay)
            out[idx] += amp * e * sin(TWO_PI * f * t + ix * sin(TWO_PI * fm * t))
        }
    }

    private val SPARKLE_NOTES = doubleArrayOf(91.0, 93.0, 96.0, 98.0, 100.0, 103.0, 105.0, 108.0)

    fun sparkles(out: DoubleArray, t0: Double, span: Double, count: Int, amp: Double, seed: Int) {
        val rng = Rng(seed)
        for (k in 0 until count) {
            val jit = rng.next()
            val pick = rng.next()
            val vari = rng.next()
            val dec = rng.next()
            val t = t0 + span * k / count + jit * 0.03
            val m = SPARKLE_NOTES[min((pick * SPARKLE_NOTES.size).toInt(), SPARKLE_NOTES.size - 1)]
            val a = amp * (1.0 - 0.6 * k / count) * (0.7 + 0.3 * vari)
            bell(out, t, midi(m), a, 0.22 + 0.12 * dec, ratio = 2.0, index = 0.8)
        }
    }

    /** Classic two-note "ka-ching" coin plus a metallic FM shimmer. */
    private fun coin(out: DoubleArray, t: Double, tr: Double, amp: Double) {
        tone(out, t, 0.06, midi(83.0 + tr), wave = SQUARE, amp = amp, a = 0.001, d = 0.06, s = 0.9, r = 0.005)
        tone(out, t + 0.06, 0.04, midi(88.0 + tr), wave = SQUARE, amp = amp, a = 0.001, d = 0.35, s = 0.0, r = 0.3)
        bell(out, t + 0.06, midi(100.0 + tr), amp * 0.5, 0.45, ratio = 3.5, index = 1.8)
    }

    private fun brass(out: DoubleArray, t: Double, m: Double, dur: Double, amp: Double, r: Double = 0.2, vib: Boolean = true) {
        tone(
            out, t, dur, midi(m), wave = SAW, amp = amp, a = 0.012, d = 0.15, s = 0.7, r = r, detune = 7.0,
            cut0 = 500.0, cut1 = 3800.0, q = 1.1,
            vibRate = if (vib) 5.5 else 0.0, vibDepth = if (vib) 0.12 else 0.0, vibDelay = 0.25,
        )
    }

    fun coinsFor(mag: Int): Int = when {
        mag <= 5 -> 1
        mag <= 10 -> 2
        mag <= 20 -> 3
        mag <= 50 -> 4
        else -> 5
    }

    private fun earn(delta: Int, kids: Int): DoubleArray {
        val out = DoubleArray((3.4 * SR).toInt())
        val coins = coinsFor(abs(delta))
        val group = kids > 1
        for (i in 0 until coins) coin(out, i * 0.08, i * 2.0, 0.22)
        val tA = (coins - 1) * 0.08 + 0.16
        val arp = if (coins >= 4) doubleArrayOf(72.0, 76.0, 79.0, 84.0, 88.0, 91.0) else doubleArrayOf(72.0, 76.0, 79.0, 84.0)
        val harm = doubleArrayOf(76.0, 79.0, 84.0, 88.0, 91.0, 96.0)
        val step = 0.065
        for (k in arp.indices) {
            val m = arp[k]
            val t = tA + k * step
            tone(out, t, 0.06, midi(m), wave = SQUARE, pw = 0.25, amp = 0.16, a = 0.002, d = 0.08, s = 0.6, r = 0.09)
            tone(out, t, 0.06, midi(m - 12.0), wave = TRI, amp = 0.14, a = 0.002, d = 0.08, s = 0.6, r = 0.09)
            if (group) {
                tone(out, t, 0.06, midi(harm[k]), wave = SQUARE, pw = 0.5, amp = 0.08, a = 0.002, d = 0.08, s = 0.6, r = 0.09)
            }
        }
        val tC = tA + arp.size * step
        val chordDur = 0.25 + 0.08 * coins
        val chord = if (group) doubleArrayOf(72.0, 76.0, 79.0, 84.0, 60.0, 88.0) else doubleArrayOf(72.0, 76.0, 79.0, 84.0)
        for (m in chord) {
            tone(
                out, tC, chordDur, midi(m), wave = SAW, amp = 0.07, a = 0.01, d = 0.25, s = 0.55, r = 0.45,
                detune = 9.0, cut0 = 900.0, cut1 = 4200.0, q = 1.0, vibRate = 5.5, vibDepth = 0.08, vibDelay = 0.15,
            )
        }
        sparkles(out, tC, 0.8 + 0.05 * coins, 8 + 3 * coins + (if (group) 8 else 0), 0.07, 7)
        if (group) {
            // party blowout horns
            val horns = min(kids, 3)
            for (h in 0 until horns) {
                tone(
                    out, tC - 0.05 + h * 0.06, 0.45, midi(62.0 + h * 5), midi(74.0 + h * 5), wave = SAW, amp = 0.09,
                    a = 0.01, d = 0.2, s = 0.8, r = 0.12, vibRate = 22.0, vibDepth = 0.5, vibDelay = 0.08,
                    cut0 = 1200.0, cut1 = 3000.0, q = 1.5, glideTime = 0.12,
                )
            }
            // little "yaaay" crowd: formant-filtered saws gliding up
            val rng = Rng(11)
            val voices = 3 + min(kids, 4) * 2
            repeat(voices) {
                val base = 260.0 + rng.next() * 220.0
                val st = tC + rng.next() * 0.08
                val dur = 0.55 + rng.next() * 0.2
                val vr = 5.0 + rng.next() * 2.0
                tone(
                    out, st, dur, base, base * 1.35, wave = SAW, amp = 0.05, a = 0.04, d = 0.3, s = 0.6, r = 0.2,
                    vibRate = vr, vibDepth = 0.3, cut0 = 850.0, cut1 = 850.0, q = 4.0, mode = BP, glideTime = 0.2,
                )
                tone(
                    out, st, dur, base, base * 1.35, wave = SAW, amp = 0.035, a = 0.04, d = 0.3, s = 0.6, r = 0.2,
                    vibRate = vr, vibDepth = 0.3, cut0 = 1250.0, cut1 = 1250.0, q = 5.0, mode = BP, glideTime = 0.2,
                )
            }
        }
        return out
    }

    private fun wah(out: DoubleArray, t: Double, m: Double, dur: Double, r: Double) {
        tone(
            out, t, dur, midi(m - 0.5), midi(m), wave = SAW, amp = 0.28, a = 0.07, d = 0.25, s = 0.75, r = r,
            detune = 6.0, cut0 = 300.0, cut1 = 1700.0, q = 2.2, glideTime = 0.06,
        )
        tone(out, t, dur, midi(m - 12.5), midi(m - 12.0), wave = TRI, amp = 0.12, a = 0.07, d = 0.25, s = 0.75, r = r, glideTime = 0.06)
    }

    private fun deduct(kids: Int): DoubleArray {
        val out = DoubleArray((3.0 * SR).toInt())
        val notes = doubleArrayOf(62.0, 61.0, 60.0)
        for (k in notes.indices) wah(out, k * 0.34, notes[k], 0.26, 0.08)
        val t = 1.02
        tone(
            out, t, 0.95, midi(58.5), midi(59.0), wave = SAW, amp = 0.28, a = 0.07, d = 0.3, s = 0.8, r = 0.25, detune = 6.0,
            cut0 = 300.0, cut1 = 1700.0, q = 2.2, vibRate = 5.0, vibDepth = 0.3, vibDelay = 0.2, filtLfo = 0.45, glideTime = 0.06,
        )
        tone(
            out, t, 0.95, midi(46.5), midi(47.0), wave = TRI, amp = 0.12, a = 0.07, d = 0.3, s = 0.8, r = 0.25,
            vibRate = 5.0, vibDepth = 0.3, vibDelay = 0.2, glideTime = 0.06,
        )
        if (kids > 1) {
            tone(
                out, t, 0.95, midi(46.5), midi(47.0), wave = SAW, amp = 0.12, a = 0.07, d = 0.3, s = 0.8, r = 0.25, detune = 8.0,
                cut0 = 250.0, cut1 = 1100.0, q = 1.5, vibRate = 5.0, vibDepth = 0.3, vibDelay = 0.2, glideTime = 0.06,
            )
        }
        return out
    }

    private fun redeem(kids: Int): DoubleArray {
        val out = DoubleArray((2.6 * SR).toInt())
        for (k in 0 until 3) {
            val t = k * 0.12
            brass(out, t, 67.0, 0.085, 0.2, r = 0.05, vib = false)
            noise(out, t, 0.07, 0.07, cut0 = 3000.0, q = 0.6, mode = BP, seed = 31 + k)
        }
        val t = 0.38
        brass(out, t, 72.0, 0.75, 0.2, r = 0.35)
        brass(out, t, 76.0, 0.75, 0.12, r = 0.35)
        brass(out, t, 79.0, 0.75, 0.12, r = 0.35)
        brass(out, t, 60.0, 0.75, 0.12, r = 0.35)
        if (kids > 1) brass(out, t, 84.0, 0.75, 0.09, r = 0.35)
        tone(out, t, 0.35, 140.0, 60.0, wave = SINE, amp = 0.35, a = 0.002, d = 0.3, s = 0.0, r = 0.05, glideTime = 0.12)
        noise(out, t, 0.9, 0.15, d = 0.9, r = 0.1, cut0 = 7000.0, cut1 = 5000.0, q = 0.7, mode = HP, seed = 3)
        sparkles(out, 0.45, 0.9, 14, 0.06, 5)
        return out
    }

    private fun clink(out: DoubleArray, t: Double, f: Double, amp: Double, seed: Int) {
        bell(out, t, f, amp, 0.4, ratio = 1.41, index = 1.6)
        bell(out, t, f * 2.76, amp * 0.35, 0.18, ratio = 1.0, index = 0.3)
        noise(out, t, 0.015, amp * 0.5, d = 0.015, cut0 = 6000.0, q = 0.7, mode = HP, seed = seed)
    }

    private val CLINK_NOTES = doubleArrayOf(100.0, 103.0, 98.0, 105.0)

    private fun snare(out: DoubleArray, t: Double, a: Double, seed: Int) {
        noise(out, t, 0.07, a, a = 0.001, d = 0.07, r = 0.02, cut0 = 2500.0, cut1 = 1800.0, q = 0.6, mode = BP, seed = seed)
        tone(out, t, 0.04, 200.0, 160.0, wave = SINE, amp = a * 0.6, a = 0.001, d = 0.04, s = 0.0, r = 0.02)
    }

    private fun goal(kids: Int, reached: Boolean): DoubleArray {
        val out = DoubleArray((3.6 * SR).toInt())
        val n = min(max(kids, 1), 4)
        // one coin clinking into the jar per contributing kid (+ a little bounce)
        for (i in 0 until n) {
            val t = i * 0.09
            val f = midi(CLINK_NOTES[i])
            clink(out, t, f, 0.2, 41 + i)
            clink(out, t + 0.06, f * 1.02, 0.08, 51 + i)
            tone(out, t, 0.05, 520.0, 470.0, wave = SINE, amp = 0.15, a = 0.001, d = 0.08, s = 0.0, r = 0.06)
        }
        val tW = (n - 1) * 0.09 + 0.1
        if (!reached) {
            noise(out, tW, 0.7, 0.6, a = 0.45, d = 0.3, r = 0.1, cut0 = 400.0, cut1 = 6000.0, q = 1.6, mode = BP, seed = 9)
            tone(out, tW, 0.6, midi(60.0), midi(84.0), wave = TRI, amp = 0.1, a = 0.3, d = 0.3, s = 0.2, r = 0.1)
            val td = tW + 0.62
            bell(out, td, midi(96.0), 0.2, 0.8, ratio = 2.0, index = 1.0)
            bell(out, td, midi(100.0), 0.12, 0.7, ratio = 2.0, index = 1.0)
            sparkles(out, td, 0.5, 8, 0.05, 13)
        } else {
            noise(out, tW, 0.45, 0.45, a = 0.3, d = 0.2, r = 0.08, cut0 = 400.0, cut1 = 6000.0, q = 1.6, mode = BP, seed = 9)
            val tR = tW + 0.4
            val rng = Rng(77)
            val hits = 18
            for (h in 0 until hits) {
                val frac = h.toDouble() / (hits - 1)
                val jit = 0.9 + 0.2 * rng.next()
                snare(out, tR + h * 0.042, (0.06 + 0.22 * frac.pow(1.5)) * jit, 100 + h)
            }
            val tB = tR + hits * 0.042 + 0.02
            tone(out, tB, 0.5, 150.0, 48.0, wave = SINE, amp = 0.45, a = 0.002, d = 0.45, s = 0.0, r = 0.05, glideTime = 0.15)
            noise(out, tB, 1.2, 0.25, d = 1.2, r = 0.2, cut0 = 8000.0, cut1 = 4500.0, q = 0.6, mode = HP, seed = 21)
            for (m in doubleArrayOf(60.0, 64.0, 67.0, 72.0, 76.0, 79.0)) brass(out, tB, m, 1.0, 0.09, r = 0.5)
            val run = doubleArrayOf(72.0, 76.0, 79.0, 84.0)
            for (k in run.indices) {
                tone(out, tB + k * 0.06, 0.05, midi(run[k]), wave = SQUARE, pw = 0.25, amp = 0.12, a = 0.002, d = 0.08, s = 0.6, r = 0.06)
            }
            tone(
                out, tB + 0.24, 0.6, midi(88.0), wave = SQUARE, pw = 0.25, amp = 0.12, a = 0.005, d = 0.3, s = 0.6, r = 0.3,
                vibRate = 6.0, vibDepth = 0.15, vibDelay = 0.15,
            )
            sparkles(out, tB + 0.05, 0.9, 24, 0.07, 17)
        }
        return out
    }

    private val COMB = intArrayOf(1116, 1188, 1277, 1356)

    /** Tiny Freeverb-style comb room so it sounds less "beepy" on a TV. */
    private fun reverb(x: DoubleArray, wet: Double) {
        val y = DoubleArray(x.size)
        for (dl in COMB) {
            val buf = DoubleArray(dl)
            var idx = 0
            var filt = 0.0
            for (i in x.indices) {
                val o = buf[idx]
                filt = o * 0.75 + filt * 0.25
                buf[idx] = x[i] + filt * 0.8
                idx += 1
                if (idx == dl) idx = 0
                y[i] += o
            }
        }
        for (i in x.indices) x[i] += wet * y[i] * 0.25
    }

    /** reverb -> trim silence -> fades -> peak-normalise -> tanh soft clip to a 0.9 peak -> 16-bit. */
    private fun master(x: DoubleArray, wet: Double): ShortArray {
        reverb(x, wet)
        var peak = 0.0
        for (v in x) if (abs(v) > peak) peak = abs(v)
        if (peak < 1e-9) return ShortArray(0)
        var last = x.size - 1
        val thr = peak * 0.003
        while (last > 0 && abs(x[last]) < thr) last--
        val n = min(x.size, last + (0.05 * SR).toInt())
        val fadeIn = (0.002 * SR).toInt()
        val fadeOut = (0.04 * SR).toInt()
        for (i in 0 until min(fadeIn, n)) x[i] *= i.toDouble() / fadeIn
        for (i in max(0, n - fadeOut) until n) x[i] *= (n - i).toDouble() / fadeOut
        peak = 0.0
        for (i in 0 until n) if (abs(x[i]) > peak) peak = abs(x[i])
        if (peak < 1e-9) return ShortArray(0)
        val k = 1.8
        val th = tanh(k)
        val res = ShortArray(n)
        for (i in 0 until n) {
            val v = (tanh(k * x[i] / peak) / th * 0.9).coerceIn(-1.0, 1.0)
            res[i] = (v * 32767.0).toInt().toShort()
        }
        return res
    }

    fun render(kind: String, delta: Int, kidCount: Int, reached: Boolean): ShortArray {
        val kids = max(kidCount, 1)
        return when (kind) {
            "deduct" -> master(deduct(kids), 0.12)
            "redeem" -> master(redeem(kids), 0.18)
            "goal" -> master(goal(kids, reached), 0.18)
            else -> master(earn(delta, kids), 0.15)
        }
    }
}
