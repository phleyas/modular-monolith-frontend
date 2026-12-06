package web

import androidx.compose.runtime.*
import kotlinx.browser.document
import kotlinx.browser.window
import org.jetbrains.compose.web.dom.A
import org.jetbrains.compose.web.dom.ContentBuilder
import org.w3c.dom.HTMLAnchorElement

object Router {
    private val routes = mapOf(
        "/home" to "Ignacio Köstner - Home",
        "/trending-repositories" to "Köstner - Trending GitHub Repositories",
        "/air-quality/dashboard" to "Köstner - Air quality - Dashboard",
        "/air-quality/sensors" to "Köstner - Air quality - Sensors",
        "/air-quality/locations" to "Köstner - Air quality - Locations",
    )

    var path by mutableStateOf(normalize(window.location.pathname))

    private fun normalize(p: String): String = when {
        p == "/" || p == "" -> "/air-quality/dashboard"
        p == "/air-quality" || p == "/air-quality/" -> "/air-quality/dashboard"
        p in routes -> p
        else -> "/home"
    }


    init {
        window.history.replaceState(null, "", path)
        document.title = routes[path] ?: "Ignacio Köstner"
        window.onpopstate = { path = normalize(window.location.pathname); document.title = routes[path] ?: document.title }
    }

    fun go(to: String) {
        path = normalize(to)
        window.history.pushState(null, "", path)
        document.title = routes[path] ?: document.title
    }

    val isAirQuality get() = path.startsWith("/air-quality")
    fun active(prefix: String) = path == prefix || path.startsWith("$prefix/")
}

@Composable
fun Link(to: String, classes: String, activeClasses: String = "", content: ContentBuilder<HTMLAnchorElement>) {
    A(href = to, attrs = {
        classes(*cls(classes))
        if (activeClasses.isNotEmpty() && Router.active(to)) classes(*cls(activeClasses))
        onClick { it.preventDefault(); Router.go(to) }
    }, content = content)
}
