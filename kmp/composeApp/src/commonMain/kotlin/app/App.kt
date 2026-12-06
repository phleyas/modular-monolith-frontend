package app

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch

enum class Route(val label: String) {
    Home("Home"), Repos("Trending repositories"), Dashboard("Dashboard"), Sensors("Sensors"), Locations("Locations")
}

private val HEALTHY = mapOf(
    "no2" to "0-40 µg/m³", "pm10" to "0-35 µg/m³", "pm25" to "0-20 µg/m³", "o3" to "0-120 µg/m³", "relativehumidity" to "40-60 %",
)
private val LETTERS = Regex("^[A-Za-zÄÖÜäöüß ]*$")

@Composable
private fun Theme(content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    val scheme = if (dark) darkColorScheme(
        background = Color(0xFF111827), surface = Color(0xFF1F2937), primary = Color(0xFF3B82F6), onSurfaceVariant = Color(0xFF9CA3AF),
        outlineVariant = Color(0xFF374151), surfaceVariant = Color(0xFF374151), outline = Color(0xFF4B5563),
    ) else lightColorScheme(
        background = Color(0xFFF4F2EE), surface = Color.White, primary = Color(0xFF1D4ED8), onBackground = Color(0xFF111827),
        onSurface = Color(0xFF111827), onSurfaceVariant = Color(0xFF6B7280), outlineVariant = Color(0xFFE5E7EB), surfaceVariant = Color(0xFFF3F4F6), outline = Color(0xFFD1D5DB),
    )
    MaterialTheme(colorScheme = scheme) { Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background, content = content) }
}

private val TOP = listOf(Route.Home, Route.Repos, Route.Dashboard)
private val SIDE = listOf(Route.Dashboard, Route.Sensors, Route.Locations)
private fun Route.isAir() = this == Route.Dashboard || this == Route.Sensors || this == Route.Locations

@Composable
private fun NavLink(label: String, active: Boolean, onClick: () -> Unit) = Text(
    label, Modifier.clickable(onClick = onClick).padding(horizontal = 12.dp, vertical = 8.dp),
    fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
    textDecoration = if (active) TextDecoration.Underline else null,
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun App(baseUrl: String) {
    val scope = rememberCoroutineScope()
    val state = remember { AirQualityState(baseUrl, scope) }
    var route by remember { mutableStateOf(Route.Dashboard) }
    val drawer = rememberDrawerState(DrawerValue.Closed)
    LaunchedEffect(Unit) { state.reload() }

    Theme {
        BoxWithConstraints(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing)) {
            val wide = maxWidth >= 640.dp
            val twoCol = maxWidth >= 768.dp
            val content: @Composable (PaddingValues) -> Unit = { pad ->
                Row(Modifier.padding(pad).fillMaxSize()) {
                    if (wide && route.isAir()) {
                        Column(
                            Modifier.width(256.dp).fillMaxHeight().background(MaterialTheme.colorScheme.surface).padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            SIDE.forEach { r ->
                                NavigationDrawerItem({ Text(r.label) }, r == route, { route = r }, shape = RoundedCornerShape(8.dp))
                            }
                        }
                        VerticalDivider()
                    }
                    Box(Modifier.weight(1f).fillMaxHeight()) {
                        when (route) {
                            Route.Home -> HomePage { route = Route.Dashboard }
                            Route.Repos -> RepositoriesPage()
                            Route.Dashboard -> DashboardPage(state, twoCol)
                            Route.Sensors -> SensorsPage(state)
                            Route.Locations -> LocationsPage(state)
                        }
                    }
                }
            }
            val bar: @Composable () -> Unit = {
                Row(
                    Modifier.fillMaxWidth().height(56.dp).background(MaterialTheme.colorScheme.surface)
                        .drawBehind { drawLine(Color(0x1A000000), Offset(0f, size.height), Offset(size.width, size.height), 1.dp.toPx()) }
                        .padding(horizontal = 16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (wide) TOP.forEach { r -> NavLink(if (r == Route.Dashboard) "Air quality" else r.label, r == route || (r == Route.Dashboard && route.isAir())) { route = r } }
                    else {
                        Icon(Glyph.Menu, null, Modifier.clickable { scope.launch { drawer.open() } }.padding(8.dp).size(40.dp))
                        Text(route.label, Modifier.padding(start = 8.dp), fontWeight = FontWeight.Medium)
                    }
                }
            }
            if (wide) Scaffold(containerColor = Color.Transparent, topBar = bar, content = content)
            else ModalNavigationDrawer(
                drawerState = drawer,
                drawerContent = {
                    ModalDrawerSheet {
                        Spacer(Modifier.height(48.dp))
                        Route.entries.forEach { r ->
                            NavigationDrawerItem(
                                { Text(r.label) }, r == route, { route = r; scope.launch { drawer.close() } },
                                Modifier.padding(horizontal = 12.dp),
                            )
                        }
                    }
                },
            ) { Scaffold(containerColor = Color.Transparent, topBar = bar, content = content) }
        }
    }
}

@Composable
private fun Card(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) = OutlinedCard(
    modifier.fillMaxWidth(),
    colors = CardDefaults.outlinedCardColors(containerColor = MaterialTheme.colorScheme.surface),
    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    shape = RoundedCornerShape(8.dp),
) { Column(Modifier.padding(12.dp), content = content) }

@Composable
private fun Field(label: String, value: String, modifier: Modifier = Modifier) = Column(modifier) {
    Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    Text(value, fontWeight = FontWeight.SemiBold)
}

@Composable
private fun Loading() = Box(Modifier.fillMaxWidth().padding(20.dp), Alignment.Center) { CircularProgressIndicator() }

@Composable
private fun HomePage(onStart: () -> Unit) = Column(
    Modifier.fillMaxSize().padding(24.dp), Arrangement.Center, Alignment.CenterHorizontally,
) {
    Text("Visualize Real-Time Air Quality", style = MaterialTheme.typography.headlineLarge, fontWeight = FontWeight.ExtraBold, textAlign = TextAlign.Center)
    Spacer(Modifier.height(16.dp))
    Text(
        "Explore air quality data in your area with just a few clicks. Select a location to view live measurements for pollutants like O₃, PM10, PM2.5, and NO₂. Stay informed with our easy-to-understand visualizations and explore data from sensors around the world.",
        textAlign = TextAlign.Center, color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    Spacer(Modifier.height(24.dp))
    Button(onStart, shape = RoundedCornerShape(8.dp)) { Text("Get started"); Spacer(Modifier.width(8.dp)); Icon(Glyph.Arrow, null, Modifier.size(16.dp)) }
}

@Composable
private fun SharedInput(label: String, value: String, onValue: (String) -> Unit, onDone: () -> Unit = {}, modifier: Modifier = Modifier) {
    val focus = remember { MutableInteractionSource() }
    val focused by focus.collectIsFocusedAsState()
    val up = focused || value.isNotEmpty()
    val c = MaterialTheme.colorScheme
    Box(modifier.height(40.dp).background(c.surface, RoundedCornerShape(8.dp))
        .border(1.dp, if (focused) c.primary else c.outline, RoundedCornerShape(8.dp)).padding(horizontal = 10.dp), Alignment.CenterStart) {
        BasicTextField(
            value, { if (LETTERS.matches(it)) onValue(it) }, Modifier.fillMaxWidth().padding(top = 4.dp), singleLine = true,
            textStyle = TextStyle(color = c.onSurface, fontSize = 14.sp), cursorBrush = SolidColor(c.primary), interactionSource = focus,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), keyboardActions = KeyboardActions(onSearch = { onDone() }),
        )
        Text(
            label, Modifier.offset(y = if (up) (-20).dp else 0.dp).background(if (up) c.surface else Color.Transparent).padding(horizontal = if (up) 4.dp else 0.dp),
            color = if (focused) c.primary else c.onSurfaceVariant, fontSize = if (up) 12.sp else 14.sp,
        )
    }
}

@Composable
private fun SharedButton(text: String, enabled: Boolean = true, modifier: Modifier = Modifier, onClick: () -> Unit, chevron: Boolean = false) = OutlinedButton(
    onClick, modifier, enabled = enabled, shape = RoundedCornerShape(8.dp),
    colors = ButtonDefaults.outlinedButtonColors(containerColor = MaterialTheme.colorScheme.surface, contentColor = MaterialTheme.colorScheme.onSurface),
    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
    contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
) {
    Text(text, Modifier.weight(1f, fill = chevron), fontSize = 14.sp, fontWeight = FontWeight.Medium, maxLines = 1)
    if (chevron) Icon(Glyph.Chevron, null, Modifier.size(12.dp))
}

@Composable
private fun LocationPicker(s: AirQualityState, twoCol: Boolean = false) {
    var open by remember { mutableStateOf(false) }
    val items = s.locations.filter { it.id != 0 }.map { l ->
        val parts = listOfNotNull(l.name, l.locality, l.country?.name).filter { it.isNotEmpty() }
        l to "${parts.joinToString(", ")} [${l.sensors?.size ?: 0}]"
    }
    val disabled = s.loading || s.city.isBlank() || s.country.isBlank() || items.isEmpty()
    val inputs: @Composable (Modifier) -> Unit = { m ->
        SharedInput("Country", s.country, s::updateCountry, modifier = m)
        SharedInput("City", s.city, s::updateCity, s::reload, m)
    }
    val picker: @Composable (Modifier) -> Unit = { m ->
        Box(m) {
            SharedButton(items.firstOrNull { it.first.id == s.selected?.id }?.second ?: "Select location", !disabled, Modifier.fillMaxWidth(), { open = true }, true)
            DropdownMenu(open, { open = false }) {
                items.forEach { (l, text) -> DropdownMenuItem({ Text(text) }, { open = false; s.select(l) }) }
            }
        }
    }
    if (twoCol) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(16.dp)) { inputs(Modifier.weight(1f)) }
        picker(Modifier.weight(1f).align(Alignment.CenterVertically))
    } else Column(verticalArrangement = Arrangement.spacedBy(16.dp)) { inputs(Modifier.fillMaxWidth()); picker(Modifier.fillMaxWidth()) }
}

@Composable
private fun DashboardPage(s: AirQualityState, twoCol: Boolean) = LazyColumn(
    Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp),
) {
    item { LocationPicker(s, twoCol) }
    s.error?.let { e -> item { Text(e, color = MaterialTheme.colorScheme.error) } }
    if (s.sensors.isNotEmpty()) {
        val chart: @Composable (Modifier) -> Unit = { m -> Card(m) { RadialChart(s.sensors) } }
        val table: @Composable (Modifier) -> Unit = { m ->
            Card(m) {
                s.sensors.forEachIndexed { i, sensor ->
                    if (i > 0) HorizontalDivider(Modifier.padding(vertical = 8.dp), color = MaterialTheme.colorScheme.outlineVariant)
                    Row(Modifier.fillMaxWidth()) {
                        Field("Name", sensor.parameter?.displayName ?: "", Modifier.weight(1f))
                        Field("Latest", fmtNumber(sensor.latest?.value, 2), Modifier.weight(1f))
                        Field("Healthy range", HEALTHY[sensor.parameter?.name?.lowercase()] ?: "n/a", Modifier.weight(1f))
                    }
                }
            }
        }
        if (twoCol) item {
            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                chart(Modifier.weight(1f).fillMaxHeight()); table(Modifier.weight(1f).fillMaxHeight())
            }
        } else { item { chart(Modifier) }; item { table(Modifier) } }
        item { HistoricalCard(s) }
    }
    if (s.loading) item { Loading() }
}

private const val HOURS = 8
private const val STALE_AFTER_MS = 2 * 60 * 60 * 1000

private sealed interface History {
    data object Loading : History
    data object Failed : History
    data class Loaded(val points: List<Pair<Long, Double>>) : History
}

@Composable
private fun HistoricalCard(s: AirQualityState) {
    var picked by remember { mutableStateOf<Int?>(null) }
    var menu by remember { mutableStateOf(false) }
    val selected = s.sensors.firstOrNull { it.id == picked } ?: s.sensors.firstOrNull()
    val last = selected?.datetimeLast?.utc
    val stale = parseMillis(last)?.let { nowMillis() - it > STALE_AFTER_MS } == true
    var history by remember { mutableStateOf<History>(History.Loading) }

    LaunchedEffect(selected?.id, last) {
        val id = selected?.id ?: run { history = History.Loaded(emptyList()); return@LaunchedEffect }
        history = History.Loading
        history = try {
            History.Loaded(s.measurements(id, HOURS, last).mapNotNull { m ->
                val v = m.value
                val t = parseMillis(m.period?.datetimeTo?.utc)
                if (v == null || t == null) null else t to v
            }.sortedBy { it.first })
        } catch (e: Exception) { History.Failed }
    }

    val name = selected?.parameter?.displayName ?: selected?.parameter?.name ?: ""
    Card {
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            Column {
                Text("Last $HOURS hours", fontWeight = FontWeight.SemiBold)
                if (stale) Text("Last reading ${fmtDate(last, true)}", style = MaterialTheme.typography.bodySmall, color = Color(0xFFD97706))
            }
            Box {
                SharedButton(name, onClick = { menu = true }, chevron = true)
                DropdownMenu(menu, { menu = false }) {
                    s.sensors.forEach { sn ->
                        DropdownMenuItem({ Text(sn.parameter?.displayName ?: sn.parameter?.name ?: "") }, { picked = sn.id; menu = false })
                    }
                }
            }
        }
        when (val h = history) {
            History.Loading -> Text("Loading…", Modifier.fillMaxWidth().padding(24.dp), textAlign = TextAlign.Center)
            History.Failed -> Text("Could not load historical data.", Modifier.fillMaxWidth().padding(24.dp), textAlign = TextAlign.Center, color = MaterialTheme.colorScheme.error)
            is History.Loaded ->
                if (h.points.isEmpty()) Text("No readings in this $HOURS hour window.", Modifier.fillMaxWidth().padding(24.dp), textAlign = TextAlign.Center)
                else {
                    Text(selected?.parameter?.units.orEmpty(), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    AreaChart(h.points)
                }
        }
    }
}

@Composable
private fun SensorsPage(s: AirQualityState) = LazyColumn(
    Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp),
) {
    item { LocationPicker(s) }
    items(s.sensors.size) { i ->
        val r = s.sensors[i]
        Card {
            Text(r.name ?: "", fontWeight = FontWeight.Bold)
            Text(r.parameter?.description ?: "", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(8.dp))
            Row(Modifier.fillMaxWidth()) {
                Field("Parameter", r.parameter?.displayName ?: "", Modifier.weight(1f))
                Field("Latest", fmtNumber(r.latest?.value, 3), Modifier.weight(1f))
            }
            Spacer(Modifier.height(8.dp))
            Row(Modifier.fillMaxWidth()) {
                Field("First", fmtDate(r.datetimeFirst?.local), Modifier.weight(1f))
                Field("Last", fmtDate(r.datetimeLast?.local), Modifier.weight(1f))
            }
        }
    }
    if (s.loading) item { Loading() }
}

@Composable
private fun LocationsPage(s: AirQualityState) = LazyColumn(
    Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp),
) {
    item {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            SharedInput("Country", s.country, s::updateCountry, modifier = Modifier.fillMaxWidth())
            SharedInput("City", s.city, s::updateCity, s::reload, Modifier.fillMaxWidth())
            SharedButton("Search", !(s.loading || s.city.isBlank() || s.country.isBlank()), onClick = s::reload)
        }
    }
    s.error?.let { e -> item { Text(e, color = MaterialTheme.colorScheme.error) } }
    items(s.locations.size) { i ->
        val r = s.locations[i]
        Card {
            Text(r.name ?: "", fontWeight = FontWeight.Bold)
            Text(listOfNotNull(r.locality, r.country?.name).joinToString(", "), color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(8.dp))
            Row(Modifier.fillMaxWidth()) {
                Field("Latitude", r.coordinates?.latitude?.toString() ?: "", Modifier.weight(1f))
                Field("Longitude", r.coordinates?.longitude?.toString() ?: "", Modifier.weight(1f))
                Field("Sensors", r.sensors?.size?.toString() ?: "", Modifier.weight(1f))
            }
            Spacer(Modifier.height(8.dp))
            Field("Last measurement", r.datetimeLast?.local ?: "")
        }
    }
    if (s.loading) item { Loading() }
}

@Composable
private fun Avatar(login: String) = Box(
    Modifier.size(40.dp).background(MaterialTheme.colorScheme.surfaceVariant, CircleShape), Alignment.Center,
) { Text(login.take(1).uppercase(), fontWeight = FontWeight.Bold) }

@Composable
private fun RepositoriesPage() {
    val repos = remember { mutableStateListOf<Repo>() }
    var loading by remember { mutableStateOf(false) }
    var page by remember { mutableStateOf(1) }
    var details by remember { mutableStateOf<Repo?>(null) }
    val list = rememberLazyListState()
    val scope = rememberCoroutineScope()

    fun load() {
        if (loading) return
        scope.launch {
            loading = true
            try { repos += trendingRepos(page).map { it.copy(created_at = fmtDate(it.created_at), updated_at = fmtDate(it.updated_at)) }; page++ }
            catch (_: Exception) {} finally { loading = false }
        }
    }
    LaunchedEffect(Unit) { load() }
    val nearEnd by remember { derivedStateOf { list.layoutInfo.visibleItemsInfo.lastOrNull()?.index?.let { it >= repos.size - 5 } == true } }
    LaunchedEffect(nearEnd) { if (nearEnd && repos.isNotEmpty()) load() }

    LazyColumn(Modifier.fillMaxSize(), list, PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        itemsIndexed(repos, key = { _, r -> r.id }) { _, r ->
            Card(Modifier) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Avatar(r.owner.login)
                    Column(Modifier.padding(start = 12.dp)) {
                        TextButton({ details = r }, contentPadding = PaddingValues(0.dp)) { Text(r.name, fontWeight = FontWeight.SemiBold) }
                        Text(r.owner.login, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                Text(r.description ?: "", Modifier.padding(vertical = 8.dp), maxLines = 3)
                Row(Modifier.fillMaxWidth()) {
                    Field("Stars", r.stargazers_count.toString(), Modifier.weight(1f))
                    Field("Open issues", r.open_issues_count.toString(), Modifier.weight(1f))
                }
            }
        }
        if (loading) item { Loading() }
    }
    details?.let { d ->
        AlertDialog(
            onDismissRequest = { details = null },
            title = { Text("Repository Details") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Avatar(d.owner.login)
                    Field("Owner", d.owner.login); Field("Repository Name", d.name)
                    Field("Stargazers", d.stargazers_count.toString()); Field("Open issues", d.open_issues_count.toString())
                    Field("Updated at", d.updated_at); Field("Created at", d.created_at)
                    Field("Description", d.description ?: "")
                }
            },
            confirmButton = { TextButton({ details = null }) { Text("Close") } },
        )
    }
}
