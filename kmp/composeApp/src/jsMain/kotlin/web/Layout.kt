package web

import androidx.compose.runtime.*
import org.jetbrains.compose.web.dom.*

private const val NAV_LINK = "block py-2 px-3 text-gray-900 rounded-sm hover:bg-gray-100 md:hover:bg-transparent md:border-0 md:hover:text-blue-700 md:p-0 dark:text-white md:dark:hover:text-blue-500 dark:hover:bg-gray-700 dark:hover:text-white md:dark:hover:bg-transparent"
private const val NAV_ACTIVE = "font-bold underline decoration-1 underline-offset-8"
private const val SIDE_LINK = "flex items-center p-2 text-gray-900 rounded-lg dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 group cursor-pointer"
private const val SIDE_ACTIVE = "bg-gray-100 dark:bg-gray-700"

private const val BURGER = """<span class="sr-only">Open sidebar</span><svg class="w-6 h-6" aria-hidden="true" fill="currentColor" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path clip-rule="evenodd" fill-rule="evenodd" d="M2 4.75A.75.75 0 012.75 4h14.5a.75.75 0 010 1.5H2.75A.75.75 0 012 4.75zm0 10.5a.75.75 0 01.75-.75h7.5a.75.75 0 010 1.5h-7.5a.75.75 0 01-.75-.75zM2 10a.75.75 0 01.75-.75h14.5a.75.75 0 010 1.5H2.75A.75.75 0 012 10z"></path></svg>"""

@Composable
fun NavBar(onToggleSidebar: () -> Unit) {
    Nav({ classes(*cls("fixed top-0 z-50 h-12 w-full bg-white border-b border-gray-200 dark:bg-gray-800 dark:border-gray-700")) }) {
        Div({ classes(*cls("max-w-screen-xl flex flex-wrap items-center justify-between mx-auto px-4 h-full")) }) {
            Button({
                attr("type", "button")
                classes(*cls("inline-flex items-center p-2 text-sm text-gray-500 rounded-lg sm:hidden hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-gray-200 dark:text-gray-400 dark:hover:bg-gray-700 dark:focus:ring-gray-600"))
                onClick { onToggleSidebar() }
            }) { RawHtml(BURGER) }
            Div({ classes(*cls("hidden w-full md:block md:w-auto")) }) {
                Ul({ classes(*cls("font-medium flex flex-col p-4 md:p-0 mt-4 border border-gray-100 rounded-lg bg-white md:flex-row md:space-x-8 rtl:space-x-reverse md:mt-0 md:border-0 md:bg-transparent md:rounded-none dark:bg-gray-800 md:dark:bg-transparent")) }) {
                    Li { Link("/home", NAV_LINK, NAV_ACTIVE) { Text("Home") } }
                    Li { Link("/trending-repositories", NAV_LINK, NAV_ACTIVE) { Text("Trending repositories") } }
                    Li { Link("/air-quality", NAV_LINK, NAV_ACTIVE) { Text("Air quality") } }
                }
            }
        }
    }
}

@Composable
fun Sidebar(open: Boolean) {
    Aside({
        attr("aria-label", "Sidebar")
        id("logo-sidebar")
        classes(*cls("fixed top-0 left-0 z-40 w-64 h-screen pt-20 transition-transform bg-white border-r border-gray-200 sm:translate-x-0 dark:bg-gray-800 dark:border-gray-700"))
        classes(*cls(if (open) "transform-none" else "-translate-x-full"))
        if (!Router.isAirQuality) classes("block", "sm:hidden")
    }) {
        Div({ classes(*cls("h-full px-3 pb-4 overflow-y-auto bg-white dark:bg-gray-800")) }) {
            Ul({ classes(*cls("space-y-2 font-medium")) }) {
                Li({ classes("block", "sm:hidden") }) { Link("/home", SIDE_LINK, SIDE_ACTIVE) { Span({ classes("ms-3") }) { Text("Home") } } }
                Li({ classes("block", "sm:hidden") }) { Link("/trending-repositories", SIDE_LINK, SIDE_ACTIVE) { Span({ classes("ms-3") }) { Text("Trending repositories") } } }
                Li { Link("/air-quality/dashboard", SIDE_LINK, SIDE_ACTIVE) { Span({ classes("ms-3") }) { Text("Dashboard") } } }
                Li { Link("/air-quality/sensors", SIDE_LINK, SIDE_ACTIVE) { Span({ classes("ms-3") }) { Text("Sensors") } } }
                Li { Link("/air-quality/locations", SIDE_LINK, SIDE_ACTIVE) { Span({ classes("ms-3") }) { Text("Locations") } } }
            }
        }
    }
}
