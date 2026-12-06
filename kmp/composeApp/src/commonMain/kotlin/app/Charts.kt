package app

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val PALETTE = listOf(
    Color(0xFF008FFB), Color(0xFF00E396), Color(0xFFFEB019), Color(0xFFFF4560), Color(0xFF775DD0), Color(0xFF3F51B5),
)

// Mirrors the Apex radialBar: rings start at 12 o'clock, 270° max, labels sit in the empty top-left quadrant.
@Composable
fun RadialChart(sensors: List<Sensor>) {
    val items = sensors.filter { it.latest?.value?.isFinite() == true }
    val track = MaterialTheme.colorScheme.outlineVariant
    val tm = rememberTextMeasurer()
    Canvas(Modifier.fillMaxWidth().height(320.dp)) {
        if (items.isEmpty()) return@Canvas
        val cx = size.width / 2
        val cy = size.height / 2
        val r = minOf(size.width, size.height) / 2 - 8.dp.toPx()
        val gap = 6.dp.toPx()
        val stroke = ((r * 0.7f - gap * (items.size - 1)) / items.size).coerceAtMost(22.dp.toPx())
        items.forEachIndexed { i, s ->
            val rad = r - stroke / 2 - i * (stroke + gap)
            val tl = Offset(cx - rad, cy - rad)
            val sz = Size(rad * 2, rad * 2)
            val color = PALETTE[i % PALETTE.size]
            drawArc(track.copy(alpha = 0.4f), -90f, 270f, false, tl, sz, style = Stroke(stroke))
            val sweep = (s.latest!!.value!!.coerceIn(0.0, 100.0) / 100 * 270).toFloat()
            drawArc(color, -90f, sweep, false, tl, sz, style = Stroke(stroke, cap = StrokeCap.Round))
            val label = tm.measure("${s.parameter?.name ?: "n/a"}:  ${s.latest.value} ${s.parameter?.units.orEmpty()}", TextStyle(color = color, fontSize = 14.sp))
            drawText(label, topLeft = Offset(cx - 8.dp.toPx() - label.size.width, cy - rad - label.size.height / 2))
        }
    }
}

@Composable
fun AreaChart(points: List<Pair<Long, Double>>) {
    val color = PALETTE[0]
    val grid = MaterialTheme.colorScheme.outlineVariant
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val tm = rememberTextMeasurer()
    val lo = points.minOf { it.second }
    val hi = points.maxOf { it.second }
    val t0 = points.first().first
    val span = (points.last().first - t0).coerceAtLeast(1)
    val range = (hi - lo).takeIf { it > 0 } ?: 1.0
    Canvas(Modifier.fillMaxWidth().height(300.dp).padding(top = 8.dp)) {
        val left = 44.dp.toPx()
        val bottom = 24.dp.toPx()
        val w = size.width - left
        val h = size.height - bottom
        val label = TextStyle(color = muted, fontSize = 11.sp)
        for (i in 0..4) {
            val y = h * i / 4
            drawLine(grid, Offset(left, y), Offset(size.width, y), 1.dp.toPx())
            val t = tm.measure(fmtNumber(hi - range * i / 4, 1), label)
            drawText(t, topLeft = Offset(left - 6.dp.toPx() - t.size.width, y - t.size.height / 2))
        }
        fun pt(p: Pair<Long, Double>) = Offset(left + (p.first - t0).toFloat() / span * w, h - ((p.second - lo) / range).toFloat() * h)
        val line = Path().apply { points.forEachIndexed { i, p -> pt(p).let { if (i == 0) moveTo(it.x, it.y) else lineTo(it.x, it.y) } } }
        val fill = Path().apply { addPath(line); lineTo(left + w, h); lineTo(left, h); close() }
        drawPath(fill, color.copy(alpha = 0.25f))
        drawPath(line, color, style = Stroke(2.dp.toPx()))
        for (i in 0..4) {
            val ms = t0 + span * i / 4
            val t = tm.measure(fmtHour(ms), label)
            drawText(t, topLeft = Offset(left + w * i / 4 - t.size.width / 2, h + 4.dp.toPx()))
        }
    }
}
