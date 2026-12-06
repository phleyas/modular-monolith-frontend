import androidx.compose.runtime.*
import app.AirQualityState
import org.jetbrains.compose.web.dom.Main
import org.jetbrains.compose.web.renderComposable
import web.*

private const val API = "https://api.ignaciokoestner.de"

fun main() {
    renderComposable(rootElementId = "root") {
        val scope = rememberCoroutineScope()
        val state = remember { AirQualityState(API, scope) }
        var sidebarOpen by remember { mutableStateOf(false) }
        var started by remember { mutableStateOf(false) }

        LaunchedEffect(Router.isAirQuality) {
            if (Router.isAirQuality && !started) { started = true; state.reload() }
        }

        NavBar { sidebarOpen = !sidebarOpen }
        Sidebar(sidebarOpen)
        Main({ classes("p-4", "mt-14"); if (Router.isAirQuality) classes("sm:ml-64") }) {
            when (Router.path) {
                "/home" -> HomePage()
                "/trending-repositories" -> RepositoriesPage()
                "/air-quality/sensors" -> SensorsPage(state)
                "/air-quality/locations" -> LocationsPage(state)
                else -> DashboardPage(state)
            }
        }
    }
}
