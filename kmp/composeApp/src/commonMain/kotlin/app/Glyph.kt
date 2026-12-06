package app

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.path
import androidx.compose.ui.unit.dp

// Text glyphs (▾ ☰ →) are missing from the web canvas fonts, so draw them as vectors.
object Glyph {
    private fun icon(name: String, size: Float, build: androidx.compose.ui.graphics.vector.PathBuilder.() -> Unit) =
        ImageVector.Builder(name, size.dp, size.dp, size, size).path(
            stroke = SolidColor(Color.Black), strokeLineWidth = size / 10, strokeLineCap = StrokeCap.Round, pathBuilder = build,
        ).build()

    val Chevron = icon("chevron", 10f) { moveTo(1f, 3f); lineTo(5f, 7f); lineTo(9f, 3f) }
    val Arrow = icon("arrow", 14f) { moveTo(1f, 7f); lineTo(13f, 7f); moveTo(9f, 3f); lineTo(13f, 7f); lineTo(9f, 11f) }
    val Menu = icon("menu", 20f) { moveTo(2f, 5f); lineTo(18f, 5f); moveTo(2f, 10f); lineTo(18f, 10f); moveTo(2f, 15f); lineTo(10f, 15f) }
}
