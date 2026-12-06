package web

import androidx.compose.runtime.*
import app.Sensor
import kotlinx.browser.window
import org.jetbrains.compose.web.dom.Div
import org.jetbrains.compose.web.dom.TagElement

private fun barLabel(units: Array<String>): dynamic =
    js("(function(name,opts){return name + ':  ' + opts.w.globals.series[opts.seriesIndex] + ' ' + (units[opts.seriesIndex] || '');})")

private fun isDark(): Boolean {
    val saved = window.localStorage.getItem("color-theme")
    return saved == "dark" || (saved == null && window.matchMedia("(prefers-color-scheme: dark)").matches)
}

private fun options(sensors: List<Sensor>): dynamic {
    val series = sensors.mapNotNull { it.latest?.value }.filter { it.isFinite() }.toTypedArray()
    val labels = sensors.map { it.parameter?.name ?: "n/a" }.toTypedArray()
    val units = sensors.map { it.parameter?.units ?: "" }.toTypedArray()
    val dark = isDark()
    val formatter = barLabel(units)
    return js(
        """({
          series: series, labels: labels,
          chart: { background: 'transparent', height: 320, type: 'radialBar' },
          theme: { mode: dark ? 'dark' : 'light' },
          responsive: [{ breakpoint: 480, options: { legend: { show: false } } }],
          plotOptions: { radialBar: {
            offsetY: 0, startAngle: 0, endAngle: 270,
            hollow: { margin: 5, size: '30%', background: 'transparent' },
            dataLabels: { name: { show: false }, value: { show: false } },
            barLabels: { enabled: true, useSeriesColors: true, offsetX: -8, fontSize: '16px', formatter: formatter }
          } }
        })"""
    )
}

@Composable
fun RadialChart(sensors: List<Sensor>) {
    key(sensors) {
        // custom-element wrapper (inline, like Angular's <shared-chart>) so Apex measures the same width
        TagElement<org.w3c.dom.HTMLElement>("shared-chart", {}) {
        Div({
            ref { el ->
                val opts = options(sensors)
                val chart = js("new window.ApexCharts(el, opts)")
                chart.render()
                onDispose { chart.destroy() }
            }
        })
        }
    }
}

@Composable
fun AreaChart(name: String, units: String, points: List<Pair<Double, Double>>) {
    key(name, units, points) {
        Div({
            ref { el ->
                val dark = isDark()
                val data = points.map { (px, py) -> js("({x: px, y: py})") }.toTypedArray()
                val opts = js(
                    """({
                      series: [{ name: name, data: data }],
                      chart: { background: 'transparent', height: 320, type: 'area', toolbar: { show: false }, zoom: { enabled: false } },
                      theme: { mode: dark ? 'dark' : 'light' },
                      stroke: { curve: 'smooth', width: 2 },
                      dataLabels: { enabled: false },
                      xaxis: { type: 'datetime', labels: { datetimeUTC: false } },
                      yaxis: { labels: { formatter: function(v) { return v.toFixed(1); } }, title: { text: units } },
                      tooltip: { x: { format: 'HH:mm' } }
                    })"""
                )
                val chart = js("new window.ApexCharts(el, opts)")
                chart.render()
                onDispose { chart.destroy() }
            }
        })
    }
}
