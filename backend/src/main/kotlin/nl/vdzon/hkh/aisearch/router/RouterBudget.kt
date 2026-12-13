package nl.vdzon.hkh.aisearch.router

import java.net.URI
import java.net.http.HttpClient
import java.sql.Timestamp
import java.time.*
import java.util.UUID
import nl.vdzon.hkh.aisearch.AiSearchTurn
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.support.TransactionTemplate
import org.springframework.web.server.ResponseStatusException

data class RouterPolicy(
    val weeklyUsd: Double = 25.0,
    val monthlyUsd: Double = 100.0,
    val ordinary: Int = 3,
    val budget: Int = 5,
    val free: Int = 10,
    val deepening: Int = 3,
    val dailyLimit: Int = 70,
    val weekLimit: Int = 1000,
    val weeklyOrdinary: Int = 175,
    val weeklyBudget: Int = 350,
    val weeklyDeepening: Int = 10,
    val dailyFree: Int = 125,
    val models: Map<String, ModelSet> =
        mapOf(
            "gebruikers" to standard,
            "budget" to profiles.getValue("budget"),
            "verdieping" to
                standard.copy(label = "Verdieping", writer = "anthropic/claude-opus-5.5", plans = 3),
        ),
) {
    fun validate() {
        require(weeklyUsd in 0.0..10000.0 && monthlyUsd in 0.0..10000.0)
        require(
            listOf(
                    ordinary,
                    budget,
                    free,
                    deepening,
                    dailyLimit,
                    weekLimit,
                    weeklyOrdinary,
                    weeklyBudget,
                    weeklyDeepening,
                    dailyFree,
                )
                .all { it in 0..100000 }
        )
        require(models.keys == setOf("gebruikers", "budget", "verdieping"))
        models.values.forEach { m ->
            require(m.batches in 1..8 && m.plans in 1..3)
            require(
                listOf(m.quick, m.plan, m.researcher, m.writer, m.audit, m.verify).all {
                    it.matches(Regex("[a-zA-Z0-9._-]+/[a-zA-Z0-9._:-]+"))
                }
            )
        }
    }
}

internal interface RouterGateway {
    val endpoint: URI
    val token: String
    val client: HttpClient

    fun checkActive()

    fun reserve(upper: Double): UUID?

    fun settle(id: UUID, cost: Double?)
}

@Service
class RouterBudget(
    private val jdbc: JdbcTemplate,
    private val tx: TransactionTemplate,
    private val json: tools.jackson.databind.ObjectMapper,
) {
    fun policy() =
        jdbc
            .queryForList(
                "SELECT value FROM app_setting WHERE key='ai-search.router'",
                String::class.java,
            )
            .singleOrNull()
            ?.let { json.readValue(it, RouterPolicy::class.java) } ?: RouterPolicy()

    fun configure(p: RouterPolicy, admin: String) {
        try {
            p.validate()
        } catch (_: IllegalArgumentException) {
            throw ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Controleer modellen en limieten.",
            )
        }
        jdbc.update(
            """INSERT INTO app_setting(key,value,updated_at,updated_by) VALUES ('ai-search.router',?,now(),?)
            ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=now(),updated_by=excluded.updated_by""",
            json.writeValueAsString(p),
            admin,
        )
    }

    private val zone = ZoneId.of("Europe/Amsterdam")

    private fun start(date: LocalDate) = Timestamp.from(date.atStartOfDay(zone).toInstant())

    private fun lock() {
        jdbc.queryForList("SELECT pg_advisory_xact_lock(48667452)")
    }

    private fun spent(since: Timestamp) =
        jdbc.queryForObject(
            "SELECT coalesce(sum(usd),0) FROM ai_router_charge WHERE created_at>=?",
            Double::class.java,
            since,
        )!!

    private fun fits(p: RouterPolicy, day: LocalDate, extra: Double) =
        (spent(start(day.with(DayOfWeek.MONDAY))) + extra) * 1.055 <= p.weeklyUsd &&
            spent(start(day.withDayOfMonth(1))) + extra <= p.monthlyUsd

    fun accept(
        reader: String,
        previous: String?,
        depth: Boolean,
        create: () -> AiSearchTurn,
    ): AiSearchTurn =
        tx.execute {
            lock()
            val p = policy()
            val today = LocalDate.now(zone)
            val week = start(today.with(DayOfWeek.MONDAY))
            fun counts(since: Timestamp, user: String? = null) =
                jdbc
                    .query(
                        """SELECT profile,count(*) FROM ai_router_question WHERE created_at>=?
                AND (?::text IS NULL OR reader_hash=md5(?)) GROUP BY profile""",
                        { rs, _ -> rs.getString(1) to rs.getInt(2) },
                        since,
                        user,
                        user,
                    )
                    .toMap()
                    .withDefault { 0 }
            val weekly = counts(week)
            val daily = counts(start(today))
            val mine = counts(start(today), reader)
            fun limit(): Nothing =
                throw ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Vraaglimiet bereikt.")
            if (weekly.values.sum() >= p.weekLimit) limit()
            val prior =
                previous?.let {
                    jdbc
                        .queryForList(
                            """SELECT CASE WHEN q.profile='verdieping' THEN first.profile ELSE q.profile END
            FROM ai_router_question q LEFT JOIN ai_router_question first ON first.turn_id=q.previous_id
            WHERE q.turn_id=?::uuid""",
                            String::class.java,
                            it,
                        )
                        .singleOrNull()
                }
            val paid = fits(p, today, if (depth) 1.50 else 0.20)
            val profile =
                when {
                    depth ->
                        if (
                            paid &&
                                mine.getValue("verdieping") < p.deepening &&
                                weekly.getValue("verdieping") < p.weeklyDeepening
                        )
                            "verdieping"
                        else limit()
                    paid &&
                        prior !in setOf("budget", "gratis") &&
                        mine.getValue("gebruikers") < p.ordinary &&
                        daily.values.sum() - daily.getValue("verdieping") < p.dailyLimit &&
                        weekly.getValue("gebruikers") < p.weeklyOrdinary -> "gebruikers"
                    paid &&
                        prior != "gratis" &&
                        mine.getValue("budget") < p.budget &&
                        weekly.getValue("budget") < p.weeklyBudget -> "budget"
                    mine.getValue("gratis") < p.free && daily.getValue("gratis") < p.dailyFree ->
                        "gratis"
                    else -> limit()
                }
            create().also {
                jdbc.update(
                    "INSERT INTO ai_router_question(turn_id,reader_hash,profile,previous_id) VALUES (?::uuid,md5(?),?,?::uuid)",
                    it.id,
                    reader,
                    profile,
                    previous,
                )
            }
        }!!

    // Reserve per model request under the same DB lock across pods. Unknown costs stay reserved.
    fun reserve(turn: String, upper: Double): UUID? =
        tx.execute {
            lock()
            val amount = kotlin.math.ceil(upper * 1e9) / 1e9
            if (!fits(policy(), LocalDate.now(zone), amount)) return@execute null
            UUID.randomUUID().also { id ->
                jdbc.update(
                    "INSERT INTO ai_router_charge(id,turn_id,usd) VALUES (?,?::uuid,?)",
                    id,
                    turn,
                    amount,
                )
            }
        }

    fun settle(id: UUID, cost: Double?) {
        if (cost != null && cost.isFinite() && cost >= 0)
            jdbc.update(
                "UPDATE ai_router_charge SET settled=true,usd=? WHERE id=? AND NOT settled",
                cost,
                id,
            )
    }
}
