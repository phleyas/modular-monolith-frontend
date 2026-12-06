package web

import androidx.compose.runtime.*
import app.AirQualityState
import app.Location
import app.Sensor
import org.jetbrains.compose.web.dom.*

private const val CARD = "w-full h-full p-2 bg-white border border-gray-200 rounded-lg shadow-sm dark:bg-gray-800 dark:border-gray-700"
private const val ARROW = """<svg class="w-3.5 h-3.5 ms-2 rtl:rotate-180" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 14 10"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M1 5h12m0 0L9 1m4 4L9 9"/></svg>"""

private val HEALTHY = mapOf(
    "no2" to "0-40 µg/m³", "pm10" to "0-35 µg/m³", "pm25" to "0-20 µg/m³", "o3" to "0-120 µg/m³", "relativehumidity" to "40-60 %",
)

@Composable
fun HomePage() {
    Section({ classes("bg-transparent") }) {
        Div({ classes(*cls("py-8 px-4 mx-auto max-w-screen-xl text-center lg:py-16")) }) {
            H1({ classes(*cls("mb-4 text-4xl font-extrabold tracking-tight leading-none text-gray-900 md:text-5xl lg:text-6xl dark:text-white")) }) { Text("Visualize Real-Time Air Quality") }
            P({ classes(*cls("mb-8 text-lg font-normal text-gray-500 lg:text-xl sm:px-16 lg:px-48 dark:text-gray-400")) }) {
                Text("Explore air quality data in your area with just a few clicks. Select a location to view live measurements for pollutants like O₃, PM10, PM2.5, and NO₂. Stay informed with our easy-to-understand visualizations and explore data from sensors around the world.")
            }
            Div({ classes(*cls("flex flex-col space-y-4 sm:flex-row sm:justify-center sm:space-y-0")) }) {
                Link("/air-quality", "inline-flex justify-center items-center py-3 px-5 text-base font-medium text-center text-white rounded-lg bg-blue-700 hover:bg-blue-800 focus:ring-4 focus:ring-blue-300 dark:focus:ring-blue-900") {
                    Text("Get started"); RawHtml(ARROW)
                }
            }
        }
    }
}

@Composable
private fun LocationsDropdown(s: AirQualityState) {
    val disabled = s.loading || s.city.isBlank() || s.country.isBlank() || s.locations.isEmpty()
    val items = s.locations.filter { it.id != 0 }.map { l ->
        val parts = listOfNotNull(l.name, l.locality, l.country?.name).filter { it.isNotEmpty() }
        l.id to "${parts.joinToString(", ")} [${l.sensors?.size ?: 0}]"
    }
    val label = items.firstOrNull { it.first == s.selected?.id }?.second ?: "Select location"
    Div({ classes(*cls("grid grid-cols-1 md:grid-cols-2 gap-4 pb-4")) }) {
        Div({ classes(*cls("grid grid-cols-1 md:grid-cols-2 gap-4")) }) {
            SharedInput("country", s.country, "Country", LETTERS, onValue = s::updateCountry)
            SharedInput("city", s.city, "City", LETTERS, onValue = s::updateCity, onEnter = s::reload, onFocusOut = s::reload)
        }
        Div { SharedDropdown(label, disabled, items) { id -> s.locations.firstOrNull { it.id == id }?.let(s::select) } }
    }
}

@Composable
private fun SensorsCard(sensors: List<Sensor>) {
    Div({ classes(*cls(CARD)) }) {
        Dl({ classes(*cls("max-w-md mx-auto text-gray-900 dark:text-white")) }) {
            sensors.forEach { sensor ->
                Div({ classes(*cls("grid grid-cols-3 gap-y-2 md:gap-x-8 py-3 border-b border-gray-200 dark:border-gray-700 last:border-b-0")) }) {
                    Field("Name", sensor.parameter?.displayName ?: "", "whitespace-nowrap")
                    Field("Latest", fmtNumber(sensor.latest?.value, 2), "")
                    Field("Healthy range", HEALTHY[sensor.parameter?.name?.lowercase()] ?: "n/a", "", true)
                }
            }
        }
    }
}

@Composable
private fun Field(label: String, value: String, extra: String, nowrapLabel: Boolean = false) {
    Div({ classes(*cls("flex flex-col")) }) {
        Dt({ classes(*cls("mb-1 text-gray-500 dark:text-gray-400" + if (nowrapLabel) " whitespace-nowrap" else "")) }) { Text(label) }
        Dd({ classes(*cls("text-md font-semibold $extra")) }) { Text(value) }
    }
}

@Composable
fun DashboardPage(s: AirQualityState) {
    LocationsDropdown(s)
    Div({ classes(*cls("grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch")) }) {
        if (s.sensors.isNotEmpty()) {
            Div({ classes(*cls(CARD)) }) { RadialChart(s.sensors) }
            SensorsCard(s.sensors)
            HistoricalCard(s)
        }
    }
    if (s.loading) LoadingSpinner()
}

@Composable
fun SensorsPage(s: AirQualityState) {
    LocationsDropdown(s)
    SharedTable(s.sensors.isNotEmpty(), header = {
        listOf("Name", "First Datetime", "Last Datetime", "Latest", "Description", "Parameter").forEach { HCell(it) }
    }, body = {
        s.sensors.forEach { r ->
            TableRow {
                Td({ classes("px-6", "py-4") }) { Button({ classes("w-full", "text-left"); onClick { console.log("Sensor clicked:", r.name) } }) { Text(r.name ?: "") } }
                Cell(fmtShortDate(r.datetimeFirst?.local))
                Cell(fmtShortDate(r.datetimeLast?.local))
                Cell(fmtNumber(r.latest?.value, 3))
                Cell(r.parameter?.description ?: "")
                Cell(r.parameter?.displayName)
            }
        }
    })
    if (s.loading) LoadingSpinner()
}

@Composable
fun LocationsPage(s: AirQualityState) {
    val disabled = s.loading || s.city.isBlank() || s.country.isBlank()
    Div({ classes(*cls("flex flex-col md:flex-row gap-4 pb-2")) }) {
        SharedInput("country", s.country, "Country", LETTERS, onValue = s::updateCountry)
        SharedInput("city", s.city, "City", LETTERS, onValue = s::updateCity, onEnter = s::reload)
        SharedButton("Search", disabled, s::reload)
    }
    SharedTable(s.locations.isNotEmpty(), header = {
        listOf("Name", "Locality", "Country", "Latitude", "Longitude", "Last measurement", "Sensors").forEach { HCell(it) }
    }, body = {
        s.locations.forEach { r: Location ->
            TableRow {
                Cell(r.name); Cell(r.locality); Cell(r.country?.name)
                Cell(r.coordinates?.latitude?.toString()); Cell(r.coordinates?.longitude?.toString())
                Cell(r.datetimeLast?.local); Cell(r.sensors?.size?.toString())
            }
        }
    })
    if (s.loading) LoadingSpinner()
}

private const val HOURS = 8
private const val STALE_AFTER_MS = 2 * 60 * 60 * 1000

private sealed interface History {
    data object Loading : History
    data object Failed : History
    data class Loaded(val points: List<Pair<Double, Double>>) : History
}

@Composable
private fun HistoricalCard(s: AirQualityState) {
    val sensors = s.sensors
    var picked by remember { mutableStateOf<Int?>(null) }
    val selected = sensors.firstOrNull { it.id == picked } ?: sensors.firstOrNull()
    val last = selected?.datetimeLast?.utc
    val stale = last != null && (js("Date.now()") as Double) - (js("new Date(last).getTime()") as Double) > STALE_AFTER_MS
    var history by remember { mutableStateOf<History>(History.Loading) }

    LaunchedEffect(selected?.id, last) {
        val id = selected?.id ?: run { history = History.Loaded(emptyList()); return@LaunchedEffect }
        history = History.Loading
        history = try {
            History.Loaded(s.measurements(id, HOURS, last).mapNotNull { m ->
                val v = m.value
                val t = m.period?.datetimeTo?.utc
                if (v == null || t == null) null else (js("new Date(t).getTime()") as Double) to v
            })
        } catch (e: Exception) { History.Failed }
    }

    Div({ classes(*cls("$CARD md:col-span-2")) }) {
        Div({ classes(*cls("flex items-center justify-between gap-2 px-2 pt-1")) }) {
            Div {
                H3({ classes(*cls("text-md font-semibold text-gray-900 dark:text-white")) }) { Text("Last $HOURS hours") }
                if (stale) P({ classes(*cls("text-xs text-amber-600 dark:text-amber-400")) }) { Text("Last reading ${fmtMedium(last)}") }
            }
            Label(forId = "historical-card-sensor", attrs = { classes("sr-only") }) { Text("Sensor") }
            Select({
                id("historical-card-sensor")
                classes(*cls("bg-gray-50 border border-gray-300 text-gray-900 text-sm rounded-lg p-1.5 dark:bg-gray-700 dark:border-gray-600 dark:text-white"))
                onChange { picked = it.value?.toIntOrNull() }
            }) {
                sensors.forEach { sensor ->
                    Option(sensor.id.toString(), { if (sensor.id == selected?.id) attr("selected", "") }) {
                        Text(sensor.parameter?.displayName ?: sensor.parameter?.name ?: "")
                    }
                }
            }
        }
        when (val h = history) {
            History.Loading -> P({ classes(*cls("p-6 text-center text-gray-500 dark:text-gray-400")) }) { Text("Loading…") }
            History.Failed -> P({ classes(*cls("p-6 text-center text-red-600")) }) { Text("Could not load historical data.") }
            is History.Loaded ->
                if (h.points.isEmpty()) P({ classes(*cls("p-6 text-center text-gray-500 dark:text-gray-400")) }) { Text("No readings in this $HOURS hour window.") }
                else AreaChart(selected?.parameter?.displayName ?: selected?.parameter?.name ?: "", selected?.parameter?.units ?: "", h.points)
        }
    }
}
