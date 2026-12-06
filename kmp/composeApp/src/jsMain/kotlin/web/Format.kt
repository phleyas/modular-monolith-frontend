package web

fun fmtNumber(v: Double?, maxFraction: Int): String {
    if (v == null) return ""
    val o = js("({})")
    o.maximumFractionDigits = maxFraction
    return v.asDynamic().toLocaleString("en-US", o) as String
}

// Mirrors Angular's date:'short' (M/d/yy, h:mm a) in the browser timezone
fun fmtShortDate(s: String?): String {
    if (s.isNullOrBlank()) return ""
    val d = js("new Date(s)")
    if (js("isNaN(d.getTime())") as Boolean) return ""
    val o = js("({})")
    o.year = "2-digit"; o.month = "numeric"; o.day = "numeric"; o.hour = "numeric"; o.minute = "2-digit"
    return (d.toLocaleString("en-US", o) as String).narrowAmPm()
}

// Mirrors Angular's date:'medium' (MMM d, y, h:mm:ss a)
fun fmtMedium(s: String?): String {
    if (s.isNullOrBlank()) return ""
    val o = js("({})")
    o.dateStyle = "medium"; o.timeStyle = "medium"
    return (js("new Date(s)").toLocaleString("en-US", o) as String).narrowAmPm()
}

// Angular's DatePipe emits U+202F before AM/PM; Chrome's Intl may emit a plain space
private fun String.narrowAmPm() = replace(Regex("[\\u0020\\u202F](AM|PM)$"), "\u202F$1")
