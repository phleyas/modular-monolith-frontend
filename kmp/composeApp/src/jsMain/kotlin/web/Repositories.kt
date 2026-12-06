package web

import androidx.compose.runtime.*
import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.request.get
import io.ktor.client.request.parameter
import io.ktor.serialization.kotlinx.json.json
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import org.jetbrains.compose.web.dom.*

@Serializable data class Owner(val login: String = "", val avatar_url: String = "")
@Serializable data class Repo(
    val id: Long = 0,
    val name: String = "",
    val description: String? = null,
    val stargazers_count: Int = 0,
    val open_issues_count: Int = 0,
    val created_at: String = "",
    val updated_at: String = "",
    val owner: Owner = Owner(),
)
@Serializable private data class RepoResponse(val items: List<Repo> = emptyList())

private val http = HttpClient { install(ContentNegotiation) { json(Json { ignoreUnknownKeys = true }) } }

private fun lastYear(): String = js("new Date(Date.now() - 365*24*3600*1000).toISOString().slice(0, 10)") as String
private fun localDate(iso: String): String = js("new Date(iso).toLocaleDateString()") as String

@Composable
fun RepositoriesPage() {
    val scope = rememberCoroutineScope()
    val repos = remember { mutableStateListOf<Repo>() }
    var loading by remember { mutableStateOf(false) }
    var page by remember { mutableStateOf(1) }
    var details by remember { mutableStateOf<Repo?>(null) }
    val since = remember { lastYear() }

    fun load() {
        if (loading) return
        scope.launch {
            loading = true
            try {
                val r = http.get("https://api.github.com/search/repositories") {
                    parameter("q", "created:>$since"); parameter("sort", "stars"); parameter("order", "desc")
                    parameter("per_page", "50"); parameter("page", page)
                }.body<RepoResponse>()
                repos += r.items.map { it.copy(created_at = localDate(it.created_at), updated_at = localDate(it.updated_at)) }
                page++
            } catch (e: Throwable) {
                console.error("Error fetching repositories:", e.message)
            } finally { loading = false }
        }
    }
    LaunchedEffect(Unit) { load() }

    SharedTable(repos.isNotEmpty(), onScroll = ::load, header = {
        listOf("Name", "Description", "Stars", "Open issues", "Created at", "Updated at").forEach { HCell(it) }
    }, body = {
        repos.forEach { r ->
            TableRow {
                Td({ classes(*cls("flex items-center px-6 py-4 text-gray-900 whitespace-nowrap dark:text-white")) }) {
                    Avatar(r.owner.avatar_url)
                    Div({ classes("ps-3") }) {
                        Button({ classes(*cls("text-base font-semibold")); onClick { details = r } }) { Text(r.name) }
                        Div({ classes(*cls("font-normal text-gray-500")) }) { Text(r.owner.login) }
                    }
                }
                Cell(r.description); Cell(r.stargazers_count.toString()); Cell(r.open_issues_count.toString())
                Cell(r.created_at); Cell(r.updated_at)
            }
        }
    })
    if (loading) LoadingSpinner()
    details?.let { DetailsDialog(it) { details = null } }
}

@Composable
private fun Avatar(url: String) {
    if (url.isNotEmpty()) Img(src = url, alt = "avatar", attrs = { classes(*cls("w-10 h-10 rounded-full")); attr("width", "10"); attr("height", "10") })
    else AvatarPlaceholder()
}

private const val CLOSE = """<svg class="w-3 h-3" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 14 14"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m1 1 6 6m0 0 6 6M7 7l6-6M7 7l-6 6"/></svg><span class="sr-only">Close modal</span>"""

@Composable
private fun DetailsDialog(d: Repo, onClose: () -> Unit) {
    Div({
        // mirrors Angular CDK: dark backdrop rgba(0,0,0,.32), centered pane sized to its content
        classes("fixed", "inset-0", "flex", "items-center", "justify-center")
        attr("style", "z-index:1000;background:rgba(0,0,0,0.32)")
        onClick { onClose() }
    }) {
        Div({ attr("style", "min-width:300px;max-width:80vw;max-height:80vh"); onClick { it.stopPropagation() } }) {
        Div({ classes(*cls("relative p-4 w-full max-w-2xl max-h-full")) }) {
            Div({ classes(*cls("relative bg-white rounded-lg shadow-sm dark:bg-gray-700")) }) {
                Div({ classes(*cls("flex items-center justify-between p-4 md:p-5 border-b rounded-t dark:border-gray-600 border-gray-200")) }) {
                    H3({ classes(*cls("text-xl font-semibold text-gray-900 dark:text-white")) }) { Text("Repository Details") }
                    Button({
                        attr("type", "button")
                        classes(*cls("text-gray-400 bg-transparent hover:bg-gray-200 hover:text-gray-900 rounded-lg text-sm w-8 h-8 ms-auto inline-flex justify-center items-center dark:hover:bg-gray-600 dark:hover:text-white"))
                        onClick { onClose() }
                    }) { RawHtml(CLOSE) }
                }
                Div({ classes(*cls("p-4 md:p-5 space-y-4")) }) {
                    Avatar(d.owner.avatar_url)
                    Dl({ classes(*cls("grid grid-cols-2 gap-x-8 max-w-md text-gray-900 divide-y divide-gray-200 dark:text-white dark:divide-gray-700")) }) {
                        listOf(
                            "Owner" to d.owner.login, "Repository Name" to d.name,
                            "Stargazers" to d.stargazers_count.toString(), "Open issues" to d.open_issues_count.toString(),
                            "Updated at" to d.updated_at, "Created at" to d.created_at,
                        ).forEach { (k, v) -> DetailField(k, v, "") }
                        DetailField("Description", d.description ?: "", "col-span-2")
                    }
                }
                Div({ classes(*cls("flex justify-center items-center p-4 md:p-5 border-t border-gray-200 rounded-b dark:border-gray-600")) }) {
                    Button({
                        attr("type", "button")
                        classes(*cls("py-2.5 px-5 text-sm font-medium text-gray-900 focus:outline-none bg-white rounded-lg border border-gray-200 hover:bg-gray-100 hover:text-blue-700 focus:z-10 focus:ring-4 focus:ring-gray-100 dark:focus:ring-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-600 dark:hover:text-white dark:hover:bg-gray-700"))
                        onClick { onClose() }
                    }) { Text("Close") }
                }
            }
        }
        }
    }
}

@Composable
private fun DetailField(label: String, value: String, extra: String) {
    Div({ classes(*cls("flex flex-col pt-3 $extra")) }) {
        Dt({ classes(*cls("mb-1 text-gray-500 dark:text-gray-400")) }) { Text(label) }
        Dd({ classes(*cls("text-md font-semibold")) }) { Text(value) }
    }
}
