package nl.vdzon.hkh.aisearch.router

import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration
import java.util.concurrent.TimeUnit

data class Step(
    val name: String,
    val model: String?,
    val start: Long,
    var first: Long? = null,
    var duration: Long? = null,
    var cost: Double? = null,
    var input: Int? = null,
    var output: Int? = null,
    var finish: String? = null,
)

internal class Run(val question: String, val modelSet: ModelSet) {
    val steps = mutableListOf<Step>()
    var terms = listOf<String>()
    var sources = listOf<Source>()
    var quick = ""
    var article = ""
    var status = "running"
    var message = ""
    var elapsed = 0L
    var firstText: Long? = null
    var quickReady: Long? = null
    var articleReady: Long? = null
    var selectionReady = false
    val rounds = mutableListOf<SearchRound>()
    val warnings = mutableListOf<String>()
    var firstFact: Long? = null
    var factCount = 0
    var rejectedFacts = 0
    var workers = 0
    var workersDone = 0
    val facts = mutableListOf<Fact>()
    var findings: List<Finding>? = null
    var originalArticle: String? = null
    var resolvedQuestion: String? = null
    var suggestions = listOf<String>()
    var reviewSources = 0
    var proposalsToVerify = 0
}

internal class ModelCall(
    private val gateway: RouterGateway,
    private val run: Run,
    private val publish: (Run) -> Unit,
) {
    private val start = System.nanoTime()

    private fun now() = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start)

    private fun update() {
        run.elapsed = now()
        publish(run)
    }

    internal fun generate(
        name: String,
        model: String,
        instructions: String,
        context: String,
        limit: Int,
        onText: (StringBuilder) -> Unit = {},
    ): String {
        val budget = gateway
        val rates = priceLimit(model)
        // Overestimate text tokens using UTF-8 bytes plus message framing.
        val upper =
            ((context.toByteArray().size + instructions.toByteArray().size + 2048) * rates.prompt +
                limit * rates.completion) / 1_000_000
        val hold = if (model == FREE) null else budget.reserve(upper)
        val actual = if (hold == null) FREE else model
        val step = Step(name, actual, now())
        run.steps.add(step)
        update()
        return try {
            gateway.checkActive()
            if (actual == FREE) FreeCalls.acquire()
            gateway.checkActive()
            stream(step, actual, instructions, context, limit, onText)
        } finally {
            if (hold != null) budget.settle(hold, step.cost)
        }
    }

    private fun stream(
        step: Step,
        model: String,
        instructions: String,
        context: String,
        limit: Int,
        onText: (StringBuilder) -> Unit,
    ): String {
        val name = step.name
        val reasoning =
            when {
                model.startsWith("qwen/") -> mapOf("enabled" to false)
                model.startsWith("meta/") -> mapOf("effort" to "minimal")
                else -> mapOf("effort" to "low")
            }
        val payload =
            mutableMapOf<String, Any>(
                "model" to model,
                "stream" to true,
                "max_tokens" to limit,
                "reasoning" to reasoning,
                "messages" to
                    listOf(
                        mapOf("role" to "system", "content" to instructions),
                        mapOf("role" to "user", "content" to context),
                    ),
            )
        payload["provider"] = mapOf("max_price" to priceLimit(model))
        val request =
            HttpRequest.newBuilder(gateway.endpoint)
                .timeout(
                    Duration.ofSeconds(
                        if (
                            model.contains("opus") ||
                                model.contains("sonnet") ||
                                model.endsWith("-neon")
                        )
                            300
                        else 120
                    )
                )
                .header("Authorization", "Bearer ${gateway.token}")
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(payload)))
                .build()
        val response = gateway.client.send(request, HttpResponse.BodyHandlers.ofInputStream())
        val text = StringBuilder()
        var last = 0L
        response.body().bufferedReader().use { reader ->
            if (model == FREE && response.statusCode() in listOf(402, 429))
                error("Gratis AI is tijdelijk niet beschikbaar. Probeer het later opnieuw.")
            if (response.statusCode() != 200)
                error("OpenRouter gaf HTTP ${response.statusCode()} bij $name.")
            for (line in reader.lineSequence()) {
                gateway.checkActive()
                if (!line.startsWith("data:")) continue
                val chunk = line.substring(5).trim()
                if (chunk == "[DONE]") break
                val event = mapper.readTree(chunk)
                if (event.hasNonNull("error")) error("OpenRouter onderbrak $name.")
                val usage = event.path("usage")
                if (usage.hasNonNull("cost")) step.cost = usage["cost"].asDouble()
                if (usage.hasNonNull("prompt_tokens")) step.input = usage["prompt_tokens"].asInt()
                if (usage.hasNonNull("completion_tokens"))
                    step.output = usage["completion_tokens"].asInt()
                val choice = event.path("choices").path(0)
                if (choice.hasNonNull("finish_reason"))
                    step.finish = choice["finish_reason"].asText()
                val part = choice.path("delta").path("content").asText("")
                if (part.isEmpty()) continue
                text.append(part)
                onText(text)
                if (step.first == null && text.isNotBlank()) step.first = now() - step.start
                if (name == "Kort antwoord") {
                    run.quick = text.toString()
                    if (run.firstText == null && text.trim().length >= 20) run.firstText = now()
                }
                if (name == "Artikel") run.article = text.toString()
                if (now() - last >= 100) {
                    update()
                    last = now()
                }
            }
        }
        step.duration = now() - step.start
        if (step.finish != "stop" || text.isBlank())
            error("$name bleef onvolledig (${step.finish ?: "verbinding verbroken"}).")
        return text.toString()
    }
}

internal const val FREE = "meta/muse-ember-1.1:free"

data class Rates(val prompt: Double, val completion: Double, val request: Int = 0)

internal fun priceLimit(model: String) =
    when (model) {
        FREE -> Rates(0.0, 0.0)
        "anthropic/claude-opus-5.5",
        "google/gemini-4-neon" -> Rates(5.0, 25.0)
        "anthropic/claude-sonnet-5.5" -> Rates(3.0, 15.0)
        "meta/muse-ember" -> Rates(0.15, 0.75)
        "anthropic/claude-haiku-5.5" -> Rates(0.6, 3.0)
        "google/gemini-3.8-flash" -> Rates(1.0, 5.0)
        else -> Rates(2.0, 10.0)
    }

// Free OpenRouter requests share a rolling minute window across all steps.
internal object FreeCalls {
    private val starts = ArrayDeque<Long>()

    @Synchronized
    fun acquire() {
        val minute = TimeUnit.SECONDS.toNanos(61)
        while (true) {
            val now = System.nanoTime()
            while (starts.isNotEmpty() && now - starts.first() >= minute) starts.removeFirst()
            if (starts.size < 20) {
                starts.addLast(now)
                return
            }
            TimeUnit.NANOSECONDS.sleep(minute - (now - starts.first()))
        }
    }
}
