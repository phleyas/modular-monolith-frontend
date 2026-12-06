package app

import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.BaselineShift
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.em
import kotlin.math.pow
import kotlin.math.round
import kotlin.time.Clock
import kotlin.time.ExperimentalTime
import kotlin.time.Instant
import kotlinx.datetime.TimeZone
import kotlinx.datetime.toLocalDateTime

fun fmtNumber(v: Double?, maxFraction: Int): String {
    if (v == null) return ""
    val f = 10.0.pow(maxFraction)
    return (round(v * f) / f).toString().removeSuffix(".0")
}

@OptIn(ExperimentalTime::class)
fun parseMillis(s: String?): Long? = s?.let { runCatching { Instant.parse(it).toEpochMilliseconds() }.getOrNull() }

@OptIn(ExperimentalTime::class)
fun nowMillis(): Long = Clock.System.now().toEpochMilliseconds()

@OptIn(ExperimentalTime::class)
fun fmtDate(s: String?, seconds: Boolean = false): String {
    val ms = parseMillis(s) ?: return ""
    val t = Instant.fromEpochMilliseconds(ms).toLocalDateTime(TimeZone.currentSystemDefault())
    fun p(n: Int) = n.toString().padStart(2, '0')
    val h = if (t.hour % 12 == 0) 12 else t.hour % 12
    return "${t.monthNumber}/${t.dayOfMonth}/${p(t.year % 100)}, $h:${p(t.minute)}${if (seconds) ":" + p(t.second) else ""} ${if (t.hour < 12) "AM" else "PM"}"
}

@OptIn(ExperimentalTime::class)
fun fmtHour(ms: Long): String {
    val t = Instant.fromEpochMilliseconds(ms).toLocalDateTime(TimeZone.currentSystemDefault())
    return "${t.hour.toString().padStart(2, '0')}:${t.minute.toString().padStart(2, '0')}"
}

@OptIn(ExperimentalTime::class)
fun lastYear(): String =
    Instant.fromEpochMilliseconds(nowMillis() - 365L * 24 * 3600 * 1000).toLocalDateTime(TimeZone.UTC).date.toString()

@OptIn(ExperimentalTime::class)
fun fmtDay(s: String?): String {
    val ms = parseMillis(s) ?: return ""
    val t = Instant.fromEpochMilliseconds(ms).toLocalDateTime(TimeZone.currentSystemDefault())
    fun p(n: Int) = n.toString().padStart(2, '0')
    return "${p(t.dayOfMonth)}/${p(t.monthNumber)}/${t.year}"
}

// The web canvas fonts lack U+2080..2089, so render them as a normal digit shifted to the subscript baseline.
fun String.subscripts(): AnnotatedString = buildAnnotatedString {
    for (ch in this@subscripts) {
        if (ch in '\u2080'..'\u2089') withStyle(SpanStyle(fontSize = 0.7.em, baselineShift = BaselineShift(-0.08f))) { append('0' + (ch - '\u2080')) }
        else append(ch)
    }
}
