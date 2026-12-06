package app

import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.request.get
import io.ktor.client.request.parameter
import io.ktor.serialization.kotlinx.json.json
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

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

suspend fun trendingRepos(page: Int): List<Repo> =
    http.get("https://api.github.com/search/repositories") {
        parameter("q", "created:>${lastYear()}"); parameter("sort", "stars"); parameter("order", "desc")
        parameter("per_page", "50"); parameter("page", page)
    }.body<RepoResponse>().items
