package app

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp

private val PALETTE = listOf(
    Color(0xFF008FFB), Color(0xFF00E396), Color(0xFFFEB019), Color(0xFFFF4560), Color(0xFF775DD0), Color(0xFF3F51B5),
)

@Composable
fun RadialChart(sensors: List<Sensor>) {
    val items = sensors.filter { it.latest?.value?.isFinite() == true }
    val track = MaterialTheme.colorScheme.outlineVariant
    Column(Modifier.fillMaxWidth().padding(8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Canvas(Modifier.size(240.dp)) {
            val stroke = 12.dp.toPx()
            items.forEachIndexed { i, s ->
                val inset = stroke / 2 + i * (stroke + 4.dp.toPx())
                val tl = Offset(inset, inset)
                val sz = Size(size.width - 2 * inset, size.height - 2 * inset)
                if (sz.width <= 0) return@forEachIndexed
                drawArc(track, 135f, 270f, false, tl, sz, style = Stroke(stroke, cap = StrokeCap.Round))
                val sweep = (s.latest!!.value!!.coerceIn(0.0, 100.0) / 100 * 270).toFloat()
                drawArc(PALETTE[i % PALETTE.size], 135f, sweep, false, tl, sz, style = Stroke(stroke, cap = StrokeCap.Round))
            }
        }
        items.forEachIndexed { i, s ->
            Text(
                "${s.parameter?.name ?: "n/a"}:  ${s.latest!!.value} ${s.parameter?.units.orEmpty()}",
                color = PALETTE[i % PALETTE.size],
                style = MaterialTheme.typography.bodyLarge,
            )
        }
    }
}

@Composable
fun AreaChart(units: String, points: List<Pair<Long, Double>>) {
    val color = PALETTE[0]
    val lo = points.minOf { it.second }
    val hi = points.maxOf { it.second }
    val t0 = points.first().first
    val span = (points.last().first - t0).coerceAtLeast(1)
    val range = (hi - lo).takeIf { it > 0 } ?: 1.0
    Column(Modifier.fillMaxWidth().padding(8.dp)) {
        Text("$units  max ${fmtNumber(hi, 1)} / min ${fmtNumber(lo, 1)}", style = MaterialTheme.typography.bodySmall)
        Canvas(Modifier.fillMaxWidth().height(220.dp).padding(vertical = 8.dp)) {
            fun pt(p: Pair<Long, Double>) = Offset(
                (p.first - t0).toFloat() / span * size.width,
                size.height - ((p.second - lo) / range).toFloat() * size.height,
            )
            val line = Path().apply { points.forEachIndexed { i, p -> pt(p).let { if (i == 0) moveTo(it.x, it.y) else lineTo(it.x, it.y) } } }
            val fill = Path().apply {
                addPath(line); lineTo(size.width, size.height); lineTo(0f, size.height); close()
            }
            drawPath(fill, color.copy(alpha = 0.25f))
            drawPath(line, color, style = Stroke(2.dp.toPx()))
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(fmtHour(t0), style = MaterialTheme.typography.bodySmall)
            Text(fmtHour(points.last().first), style = MaterialTheme.typography.bodySmall)
        }
    }
}
