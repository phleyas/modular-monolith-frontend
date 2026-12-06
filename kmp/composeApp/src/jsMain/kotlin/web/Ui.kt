package web

import androidx.compose.runtime.*
import org.jetbrains.compose.web.attributes.InputType
import org.jetbrains.compose.web.attributes.placeholder
import org.jetbrains.compose.web.dom.*
import org.jetbrains.compose.web.attributes.AttrsScope
import org.w3c.dom.HTMLElement
import org.w3c.dom.HTMLInputElement

fun cls(s: String) = s.split(" ").filter { it.isNotEmpty() }.toTypedArray()

@Composable
fun RawHtml(html: String) = Span({ ref { it.innerHTML = html; onDispose {} } })

val SPINNER = """<svg aria-hidden="true" class="inline w-8 h-8 text-gray-200 animate-spin dark:text-gray-600 fill-blue-600" viewBox="0 0 100 101" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M100 50.5908C100 78.2051 77.6142 100.591 50 100.591C22.3858 100.591 0 78.2051 0 50.5908C0 22.9766 22.3858 0.59082 50 0.59082C77.6142 0.59082 100 22.9766 100 50.5908ZM9.08144 50.5908C9.08144 73.1895 27.4013 91.5094 50 91.5094C72.5987 91.5094 90.9186 73.1895 90.9186 50.5908C90.9186 27.9921 72.5987 9.67226 50 9.67226C27.4013 9.67226 9.08144 27.9921 9.08144 50.5908Z" fill="currentColor"/><path d="M93.9676 39.0409C96.393 38.4038 97.8624 35.9116 97.0079 33.5539C95.2932 28.8227 92.871 24.3692 89.8167 20.348C85.8452 15.1192 80.8826 10.7238 75.2124 7.41289C69.5422 4.10194 63.2754 1.94025 56.7698 1.05124C51.7666 0.367541 46.6976 0.446843 41.7345 1.27873C39.2613 1.69328 37.813 4.19778 38.4501 6.62326C39.0873 9.04874 41.5694 10.4717 44.0505 10.1071C47.8511 9.54855 51.7191 9.52689 55.5402 10.0491C60.8642 10.7766 65.9928 12.5457 70.6331 15.2552C75.2735 17.9648 79.3347 21.5619 82.5849 25.841C84.9175 28.9121 86.7997 32.2913 88.1811 35.8758C89.083 38.2158 91.5421 39.6781 93.9676 39.0409Z" fill="currentFill"/></svg>"""
val AVATAR = """<div class="relative w-10 h-10 overflow-hidden bg-gray-100 rounded-full dark:bg-gray-600"><svg class="absolute w-12 h-12 text-gray-400 -left-1" fill="currentColor" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clip-rule="evenodd"></path></svg></div>"""

@Composable
fun LoadingSpinner() = Div({ classes("text-center", "p-5"); attr("role", "status") }) {
    RawHtml(SPINNER)
    Span({ classes("sr-only") }) { Text("Loading...") }
}

@Composable
fun AvatarPlaceholder() = RawHtml(AVATAR)

const val LETTERS = "^[A-Za-zÄÖÜäöüß ]+$"

@Composable
fun SharedInput(
    id: String,
    value: String,
    placeholder: String,
    pattern: String? = null,
    onValue: (String) -> Unit,
    onEnter: () -> Unit = {},
    onFocusOut: () -> Unit = {},
) {
    val re = remember(pattern) { pattern?.let { Regex(it) } }
    Div({ classes("relative") }) {
        Input(InputType.Text) {
            id(id)
            classes(*cls("block px-2.5 pb-1.5 pt-3 w-full text-sm text-gray-900 bg-white dark:bg-gray-800 rounded-lg border border-gray-300 appearance-none dark:text-white dark:border-gray-600 dark:focus:border-blue-500 focus:outline-none focus:ring-0 focus:border-blue-600 peer"))
            placeholder(" ")
            value(value)
            onInput {
                val v = it.value
                if (re != null && v.isNotEmpty() && !re.containsMatchIn(v)) {
                    (it.nativeEvent.target as HTMLInputElement).value = value
                } else onValue(v)
            }
            onKeyUp { if (it.key == "Enter") onEnter() }
            addEventListener("focusout") { onFocusOut() }
        }
        Label(forId = id, attrs = {
            classes(*cls("absolute text-sm text-gray-500 dark:text-gray-400 duration-300 transform -translate-y-5 scale-75 top-1 z-10 origin-[0] bg-transparent px-2 peer-focus:px-2 peer-focus:text-blue-600 peer-focus:dark:text-blue-500 peer-placeholder-shown:scale-100 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:top-1/2 peer-focus:top-1 peer-focus:scale-75 peer-focus:-translate-y-5 start-1"))
        }) { Text(placeholder) }
    }
}

@Composable
fun SharedButton(label: String, disabled: Boolean, onClick: () -> Unit) = TagElement<HTMLElement>("shared-button", {}) {
    Button({
        attr("type", "button")
        if (disabled) attr("disabled", "")
        classes(*cls("text-gray-900 bg-white border border-gray-300 font-medium rounded-lg text-sm px-5 py-2.5 mb-2 dark:bg-gray-800 dark:text-white dark:border-gray-600"))
        classes(*cls(if (disabled) "opacity-50 cursor-not-allowed" else "hover:bg-gray-100 dark:hover:bg-gray-700 dark:hover:border-gray-600 focus:outline-none focus:ring-4 focus:ring-gray-100 dark:focus:ring-gray-700"))
        onClick { if (!disabled) onClick() }
    }) { Text(label) }
}

private const val CHEVRON = """<svg class="w-2.5 h-2.5 ms-2" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 10 6"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m1 1 4 4 4-4"/></svg>"""

@Composable
fun SharedDropdown(label: String, disabled: Boolean, items: List<Pair<Int, String>>, onClick: (Int) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Div({ classes(*cls("relative block w-full")) }) {
        Button({
            attr("type", "button")
            if (disabled) attr("disabled", "")
            classes(*cls("text-gray-900 bg-white border w-full border-gray-300 font-medium rounded-lg text-sm px-5 py-2.5 dark:bg-gray-800 dark:text-white dark:border-gray-600"))
            classes(*cls(if (disabled) "opacity-50 cursor-not-allowed" else "hover:bg-gray-100 dark:hover:bg-gray-700 dark:hover:border-gray-600 focus:outline-none focus:ring-4 focus:ring-gray-100 dark:focus:ring-gray-700"))
            onClick { open = !open }
        }) {
            Div({ classes(*cls("flex items-center justify-between")) }) { Text(label); RawHtml(CHEVRON) }
        }
        Div({
            classes(*cls("absolute left-0 right-0 top-full mt-1 z-10 bg-white divide-y divide-gray-100 rounded-lg shadow-sm w-full dark:bg-gray-700"))
            if (!open) classes("hidden")
        }) {
            Ul({ classes(*cls("py-2 text-sm text-gray-700 dark:text-gray-200")) }) {
                items.forEach { (id, text) ->
                    Li {
                        Button({
                            attr("type", "button")
                            classes(*cls("w-full block text-left px-4 py-2 hover:bg-gray-100 dark:hover:bg-gray-600 dark:hover:text-white"))
                            onClick { open = false; onClick(id) }
                        }) { Text(text) }
                    }
                }
            }
        }
    }
}

@Composable
fun SharedTable(
    hasData: Boolean,
    onScroll: (() -> Unit)? = null,
    header: @Composable () -> Unit,
    body: @Composable () -> Unit,
) {
    Div({ classes(*cls("relative overflow-x-auto shadow-md sm:rounded-lg")) }) {
        Table({
            classes(*cls("w-full text-sm text-left rtl:text-right text-gray-500 dark:text-gray-400"))
            if (onScroll != null) {
                attr("style", "max-height:70vh;height:70vh;overflow-y:auto;display:block")
                ref { el ->
                    var timer = 0
                    val listener = { _: org.w3c.dom.events.Event ->
                        if (el.scrollHeight - el.scrollTop - el.clientHeight < 100) {
                            kotlinx.browser.window.clearTimeout(timer)
                            timer = kotlinx.browser.window.setTimeout({ onScroll() }, 300)
                        }
                    }
                    el.addEventListener("scroll", listener)
                    onDispose { el.removeEventListener("scroll", listener); kotlinx.browser.window.clearTimeout(timer) }
                }
            }
        }) {
            Thead({ classes(*cls("text-xs sticky top-0 text-gray-700 uppercase bg-gray-50 dark:bg-gray-700 dark:text-gray-400")) }) {
                Tr { if (hasData) header() }
            }
            Tbody { body() }
        }
    }
}

@Composable
fun HCell(text: String) = Th({ attr("scope", "col"); classes("px-6", "py-3") }) { Text(text) }

@Composable
fun Cell(text: String?) = Td({ classes("px-6", "py-4") }) { Text(text ?: "") }

@Composable
fun TableRow(content: @Composable () -> Unit) = Tr({
    classes(*cls("bg-white border-b dark:bg-gray-800 dark:border-gray-700 border-gray-200 hover:bg-gray-50 dark:hover:bg-gray-600"))
}) { content() }

@Composable
fun Dl(attrs: AttrBuilderContext<HTMLElement>? = null, content: ContentBuilder<HTMLElement>? = null) = TagElement("dl", attrs, content)

@Composable
fun Dt(attrs: AttrBuilderContext<HTMLElement>? = null, content: ContentBuilder<HTMLElement>? = null) = TagElement("dt", attrs, content)

@Composable
fun Dd(attrs: AttrBuilderContext<HTMLElement>? = null, content: ContentBuilder<HTMLElement>? = null) = TagElement("dd", attrs, content)
