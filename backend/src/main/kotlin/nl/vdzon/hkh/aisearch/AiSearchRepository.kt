package nl.vdzon.hkh.aisearch

import java.security.SecureRandom
import java.sql.ResultSet
import java.util.Base64
import java.time.Instant
import java.util.UUID
import nl.vdzon.hkh.research.ResearchRef
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.RowMapper
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional
import tools.jackson.databind.ObjectMapper

@Repository
class AiSearchRepository(
    private val jdbc: JdbcTemplate,
    private val objectMapper: ObjectMapper,
) {
    fun createSession(owner: AiSearchOwner): String {
        val id = UUID.randomUUID().toString()
        jdbc.update(
            """
            INSERT INTO ai_search_session (id, visitor_id, dossier_id, user_id, created_by_email)
            VALUES (?::uuid, ?::uuid, ?::uuid, ?::uuid, ?)
            """.trimIndent(),
            id, owner.visitorId, owner.dossierId, owner.userId, owner.userEmail,
        )
        return id
    }

    /** Atomair en idempotent: een al gekoppelde vraag kan nooit naar een ander account verhuizen. */
    fun claimAnonymousSessions(visitorId: String, identity: AiSearchIdentity): Int {
        require(identity.userId != null)
        return jdbc.update(
            """
            UPDATE ai_search_session SET user_id = ?::uuid, created_by_email = ?, visitor_id = NULL
            WHERE visitor_id = ?::uuid AND user_id IS NULL AND dossier_id IS NULL
            """.trimIndent(),
            identity.userId, identity.userEmail, visitorId,
        )
    }

    fun sessionExists(id: String, identity: AiSearchIdentity): Boolean = jdbc.queryForObject(
        "SELECT EXISTS(SELECT 1 FROM ai_search_session WHERE id = ?::uuid AND ${identity.predicate()})",
        Boolean::class.java,
        id,
        identity.id,
    ) == true

    fun sessionInDossier(id: String, dossierId: String): Boolean = jdbc.queryForObject(
        "SELECT EXISTS(SELECT 1 FROM ai_search_session WHERE id = ?::uuid AND dossier_id = ?::uuid)",
        Boolean::class.java,
        id,
        dossierId,
    ) == true

    fun sessionDossierId(id: String): String? = jdbc.queryForList(
        "SELECT dossier_id::text FROM ai_search_session WHERE id = ?::uuid",
        String::class.java,
        id,
    ).singleOrNull()

    fun sessionIds(identity: AiSearchIdentity): List<String> = jdbc.queryForList(
        """
        SELECT session.id::text
        FROM ai_search_session session
        LEFT JOIN ai_search_turn turn_item ON turn_item.session_id = session.id
        WHERE ${identity.predicate("session")}
        GROUP BY session.id, session.created_at
        ORDER BY COALESCE(MAX(turn_item.updated_at), session.created_at) DESC
        """.trimIndent(),
        String::class.java,
        identity.id,
    )

    fun sessionIdsForDossier(dossierId: String): List<String> = jdbc.queryForList(
        """
        SELECT session.id::text
        FROM ai_search_session session
        LEFT JOIN ai_search_turn turn_item ON turn_item.session_id = session.id
        WHERE session.dossier_id = ?::uuid
        GROUP BY session.id, session.created_at
        ORDER BY COALESCE(MAX(turn_item.updated_at), session.created_at) DESC
        """.trimIndent(),
        String::class.java,
        dossierId,
    )

    /** Bewaart een dossierkopie; het origineel en zijn deellinks blijven behouden. */
    @Transactional
    fun adoptSession(id: String, identity: AiSearchIdentity, owner: AiSearchOwner): String? {
        val copyId = UUID.randomUUID().toString()
        val inserted = jdbc.update(
            """
            INSERT INTO ai_search_session (id, dossier_id, user_id, created_by_email, source_session_id)
            SELECT ?::uuid, ?::uuid, ?::uuid, ?, id FROM ai_search_session
            WHERE id = ?::uuid AND ${identity.predicate()}
            ON CONFLICT (dossier_id, source_session_id) DO NOTHING
            """.trimIndent(),
            copyId, owner.dossierId, owner.userId, owner.userEmail, id, identity.id,
        )
        if (inserted == 0) {
            if (!sessionExists(id, identity)) return null
            return jdbc.queryForList(
                "SELECT id::text FROM ai_search_session WHERE dossier_id = ?::uuid AND source_session_id = ?::uuid",
                String::class.java, owner.dossierId, id,
            ).singleOrNull()
        }
        jdbc.update(
            """
            INSERT INTO ai_search_turn (
                id, session_id, turn_number, question, status, progress_percent, progress_message,
                title, answer_html, sources, suggested_follow_ups, error_message,
                created_at, updated_at, completed_at, research_depth, sources_html
            )
            SELECT gen_random_uuid(), ?::uuid, turn_number, question, status, progress_percent,
                progress_message, title, answer_html, sources, suggested_follow_ups, error_message,
                created_at, updated_at, completed_at, research_depth, sources_html
            FROM ai_search_turn WHERE session_id = ?::uuid
              AND status NOT IN ('SUBMITTING', 'QUEUED', 'RUNNING')
            """.trimIndent(),
            copyId, id,
        )
        return copyId
    }

    fun deleteSession(id: String, identity: AiSearchIdentity): Boolean = jdbc.update(
        "DELETE FROM ai_search_session WHERE id = ?::uuid AND ${identity.predicate()}",
        id,
        identity.id,
    ) > 0

    fun deleteSessionInDossier(id: String, dossierId: String): Boolean = jdbc.update(
        "DELETE FROM ai_search_session WHERE id = ?::uuid AND dossier_id = ?::uuid",
        id,
        dossierId,
    ) > 0

    fun createTurn(sessionId: String, question: String, dossierContext: String? = null, depth: AiResearchDepth = AiResearchDepth.DEFAULT, method: AiResearchMethod = AiResearchMethod.AGENT, benchmarkQuestionId: Long? = null, expandsTurnId: String? = null, quickFirst: Boolean = false, articleRequested: Boolean = false, mockRequest: Boolean = false): AiSearchTurn {
        val id = UUID.randomUUID().toString()
        val number = jdbc.queryForObject(
            "SELECT COALESCE(MAX(turn_number), 0) + 1 FROM ai_search_turn WHERE session_id = ?::uuid",
            Int::class.java,
            sessionId,
        ) ?: 1
        jdbc.update(
            """
            INSERT INTO ai_search_turn (id, session_id, turn_number, question, status, progress_percent, progress_message, dossier_context, research_depth, control_token, research_method, benchmark_question_id, expands_turn_id, quick_first, article_requested, mock_request)
            VALUES (?::uuid, ?::uuid, ?, ?, 'SUBMITTING', 2, 'De vraag wordt voorbereid', ?, ?, ?, ?, ?, ?::uuid, ?, ?, ?)
            """.trimIndent(),
            id, sessionId, number, question, dossierContext, depth.name, newControlToken(), method.name, benchmarkQuestionId, expandsTurnId, quickFirst, articleRequested, mockRequest,
        )
        return requireNotNull(findTurn(id))
    }

    fun requestArticle(sessionId: String, turnId: String): Boolean = jdbc.update(
        """UPDATE ai_search_turn SET article_requested = true
           WHERE session_id = ?::uuid AND id = ?::uuid AND quick_first
             AND (status IN ('SUBMITTING','QUEUED','RUNNING') OR (status = 'SUCCEEDED' AND more_available))""",
        sessionId, turnId,
    ) == 1

    fun cancelArticleRequest(sessionId: String) {
        jdbc.update("UPDATE ai_search_turn SET article_requested = false WHERE session_id = ?::uuid AND article_requested", sessionId)
    }

    /** De bestelling blijft na het sluiten van de browser bestaan. Twee workers kunnen nooit dezelfde bestelling claimen. */
    @Transactional
    fun nextArticle(question: String, maxTurns: Int, maxActive: Int, runtimeAvailable: Boolean): Pair<AiSearchTurn, AiSearchTurn>? {
        val source = jdbc.query(
            """SELECT t.* FROM ai_search_turn t
               WHERE t.article_requested AND t.status = 'SUCCEEDED' AND t.more_available
                 AND (t.mock_request OR (? AND (SELECT count(*) FROM ai_search_turn WHERE NOT mock_request AND status IN ('SUBMITTING','QUEUED','RUNNING')) < ?))
                 AND NOT EXISTS (SELECT 1 FROM ai_search_turn c WHERE c.expands_turn_id = t.id)
                 AND NOT EXISTS (SELECT 1 FROM ai_search_turn c WHERE c.session_id = t.session_id AND
                     (c.status IN ('SUBMITTING','QUEUED','RUNNING') OR c.turn_number >= ?))
               ORDER BY t.completed_at LIMIT 1 FOR UPDATE OF t SKIP LOCKED""", rowMapper, runtimeAvailable, maxActive, maxTurns,
        ).firstOrNull() ?: return null
        return source to createTurn(source.sessionId, question, source.dossierContext, source.depth, AiResearchMethod.PIPELINE, expandsTurnId = source.id, mockRequest = source.mockRequest)
    }

    fun owner(sessionId: String): AiSearchOwner = jdbc.queryForObject(
        "SELECT visitor_id, user_id, created_by_email FROM ai_search_session WHERE id = ?::uuid",
        { rs, _ -> AiSearchOwner(visitorId = rs.getString("visitor_id"), userId = rs.getString("user_id"), userEmail = rs.getString("created_by_email")) },
        sessionId,
    )!!

    fun turns(sessionId: String): List<AiSearchTurn> = jdbc.query(
        "SELECT * FROM ai_search_turn WHERE session_id = ?::uuid ORDER BY turn_number",
        rowMapper,
        sessionId,
    )

    /** Alle geslaagde antwoorden in een dossier, nieuwste eerst. */
    fun dossierAnswers(dossierId: String, excludingTurnId: String? = null, limit: Int = Int.MAX_VALUE): List<AiSearchTurn> = jdbc.query(
        """
        SELECT turn_item.* FROM ai_search_turn turn_item
        JOIN ai_search_session session ON session.id = turn_item.session_id
        WHERE session.dossier_id = ?::uuid AND turn_item.status = 'SUCCEEDED'
          AND (?::uuid IS NULL OR turn_item.id <> ?::uuid)
        ORDER BY turn_item.completed_at DESC NULLS LAST
        LIMIT ?
        """.trimIndent(),
        rowMapper,
        dossierId, excludingTurnId, excludingTurnId, limit,
    )

    /** Recente beurten over alle sessies, nieuwste eerst, met wie de vraag stelde (e-mail of "bezoeker"). */
    fun recentTurns(limit: Int, benchmarkOnly: Boolean): List<Pair<AiSearchTurn, String?>> = jdbc.query(
        """
        SELECT t.*, s.created_by_email, s.dossier_id
        FROM ai_search_turn t JOIN ai_search_session s ON s.id = t.session_id
        ${if (benchmarkOnly) "WHERE t.benchmark_question_id IS NOT NULL" else ""}
        ORDER BY t.created_at DESC
        LIMIT ?
        """.trimIndent(),
        { rs, index ->
            val askedBy = rs.getString("created_by_email") ?: if (rs.getString("dossier_id") != null) "dossier" else "bezoeker"
            rowMapper.mapRow(rs, index)!! to askedBy
        },
        limit,
    )

    fun findTurn(id: String): AiSearchTurn? = jdbc.query(
        "SELECT * FROM ai_search_turn WHERE id = ?::uuid",
        rowMapper,
        id,
    ).singleOrNull()

    fun activeTurns(): List<AiSearchTurn> = jdbc.query(
        "SELECT * FROM ai_search_turn WHERE status IN ('SUBMITTING', 'QUEUED', 'RUNNING') ORDER BY created_at",
        rowMapper,
    )

    fun activeTurnCount(mockRequest: Boolean = false): Int = jdbc.queryForObject(
        "SELECT COUNT(*) FROM ai_search_turn t WHERE t.mock_request = ? AND status IN ('SUBMITTING', 'QUEUED', 'RUNNING') AND NOT EXISTS(SELECT 1 FROM ai_capacity_turn r WHERE r.turn_id=t.id)",
        Int::class.java, mockRequest,
    ) ?: 0

    fun activeTurnCountForUser(userId: String): Int = jdbc.queryForObject(
        """
        SELECT COUNT(*) FROM ai_search_turn turn_item
        JOIN ai_search_session session ON session.id = turn_item.session_id
        WHERE session.user_id = ?::uuid AND turn_item.status IN ('SUBMITTING', 'QUEUED', 'RUNNING')
        """.trimIndent(),
        Int::class.java,
        userId,
    ) ?: 0

    /** De beurt waarvoor de agent meldt: alleen met het juiste geheim en zolang het onderzoek loopt. */
    fun findTurnByControlToken(turnId: String, token: String): AiSearchTurn? {
        if (runCatching { UUID.fromString(turnId) }.isFailure || token.isBlank()) return null
        return jdbc.query(
            "SELECT * FROM ai_search_turn WHERE id = ?::uuid AND control_token = ?",
            rowMapper, turnId, token,
        ).singleOrNull()
    }

    /** Vervangt het verslag van dezelfde ronde, of voegt het toe; de agent kan een ronde twee keer melden. */
    fun recordRound(turnId: String, round: AiResearchRound) {
        val existing = findTurn(turnId)?.researchLog.orEmpty()
        val log = (existing.filter { it.round != round.round } + round).sortedBy { it.round }
        jdbc.update(
            "UPDATE ai_search_turn SET research_log = ?::jsonb, updated_at = CURRENT_TIMESTAMP WHERE id = ?::uuid",
            objectMapper.writeValueAsString(log.map { it.toJson() }), turnId,
        )
    }

    /** Voegt een stap toe aan wat de bezoeker van het onderzoek ziet; dezelfde tekst direct na elkaar telt één keer. */
    fun addStep(turnId: String, text: String) {
        val clean = text.trim().take(300)
        if (clean.isEmpty()) return
        jdbc.update(
            """
            UPDATE ai_search_turn
            SET steps = coalesce(steps, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('at', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'text', ?::text)),
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?::uuid AND coalesce(steps -> -1 ->> 'text', '') <> ?
            """.trimIndent(),
            clean, turnId, clean,
        )
    }

    private fun parseSteps(json: String?): List<AiStep> {
        if (json.isNullOrBlank()) return emptyList()
        val node = runCatching { objectMapper.readTree(json) }.getOrNull() ?: return emptyList()
        return buildList {
            for (item in node) {
                val at = runCatching { java.time.Instant.parse(item.path("at").asText("")) }.getOrNull() ?: continue
                add(AiStep(at, item.path("text").asText("")))
            }
        }
    }

    fun recordFoundSources(turnId: String, refs: List<ResearchRef>) {
        if (refs.isEmpty()) return
        jdbc.update(
            """INSERT INTO ai_search_found_source (turn_id, collection, ident)
               SELECT ?::uuid, r.collection, r.ident FROM jsonb_to_recordset(?::jsonb) AS r(collection text, ident text)
               ORDER BY r.collection, r.ident ON CONFLICT DO NOTHING""",
            turnId, objectMapper.writeValueAsString(refs),
        )
    }

    /** Include the original quick search when opening its expanded article, also for historical answers. */
    fun sourceList(answerId: UUID): List<ArchiveSourceRow> = jdbc.query(
        """
        WITH turns AS (
            SELECT t.id, t.sources, t.preview, t.research_stats->'selection' AS selection
            FROM ai_search_turn answer JOIN ai_search_turn t
              ON t.session_id = answer.session_id AND (t.id = answer.id OR t.id = answer.expands_turn_id)
            WHERE answer.id = ?
        ), refs AS (
            SELECT f.collection, f.ident FROM turns t JOIN ai_search_found_source f ON f.turn_id = t.id
            UNION
            SELECT split_part(s.ref, '/', 1), substr(s.ref, strpos(s.ref, '/') + 1)
              FROM turns t, jsonb_array_elements_text(t.selection) s(ref) WHERE strpos(s.ref, '/') > 1
            UNION
            SELECT r.collection, r.ident FROM turns t,
              jsonb_to_recordset(coalesce(t.sources::jsonb, '[]') || coalesce(t.preview::jsonb->'hits', '[]'))
              AS r(collection text, ident text)
        )
        SELECT r.collection, r.ident, coalesce(i.title, '') AS title FROM refs r
        LEFT JOIN collection_item i USING (collection, ident)
        WHERE r.collection IS NOT NULL AND r.ident IS NOT NULL
        ORDER BY lower(i.title), r.collection, r.ident
        """.trimIndent(),
        { rs, _ -> ArchiveSourceRow(rs.getString("collection"), rs.getString("ident"), rs.getString("title")) },
        answerId,
    )

    /** Bewaart de eerste treffers van de pijplijn, zodat de site ze direct kan tonen. */
    fun savePreview(turnId: String, preview: AiSearchPreview) {
        jdbc.update(
            "UPDATE ai_search_turn SET preview = ?::json, updated_at = CURRENT_TIMESTAMP WHERE id = ?::uuid",
            objectMapper.writeValueAsString(preview), turnId,
        )
    }

    /** Bewaart bijsturing; een nieuwe aanwijzing of stop wordt opnieuw aangeboden aan de agent. */
    fun steer(turnId: String, stop: Boolean?, hint: String?): Boolean = jdbc.update(
        """
        UPDATE ai_search_turn SET
            steer_stop = COALESCE(?, steer_stop),
            steer_hint = CASE WHEN ? THEN ? ELSE steer_hint END,
            steer_delivered_at = NULL,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?::uuid AND status IN ('SUBMITTING', 'QUEUED', 'RUNNING')
        """.trimIndent(),
        stop, hint != null, hint?.take(500), turnId,
    ) > 0

    fun markSteeringDelivered(turnId: String) {
        jdbc.update("UPDATE ai_search_turn SET steer_delivered_at = CURRENT_TIMESTAMP WHERE id = ?::uuid AND steer_delivered_at IS NULL", turnId)
    }

    private fun newControlToken(): String {
        val bytes = ByteArray(24)
        SecureRandom().nextBytes(bytes)
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
    }

    private fun AiResearchRound.toJson() = mapOf(
        "round" to round, "sources" to sources, "found" to found, "next" to next, "reportedAt" to reportedAt.toString(),
    )

    fun hasActiveReplay(id: String): Boolean = jdbc.queryForObject(
        "SELECT EXISTS(SELECT 1 FROM ai_search_turn WHERE id = ?::uuid AND mock_request AND status IN ('SUBMITTING','QUEUED','RUNNING'))",
        Boolean::class.java, id,
    ) == true

    fun hasActiveTurn(sessionId: String): Boolean = jdbc.queryForObject(
        "SELECT EXISTS(SELECT 1 FROM ai_search_turn WHERE session_id = ?::uuid AND status IN ('SUBMITTING', 'QUEUED', 'RUNNING'))",
        Boolean::class.java,
        sessionId,
    ) == true

    fun attachJob(id: String, jobId: String): Boolean = jdbc.update(
            "UPDATE ai_search_turn SET runtime_job_id = ?, status = 'QUEUED', progress_percent = 5, progress_message = 'Het onderzoek staat klaar', updated_at = CURRENT_TIMESTAMP WHERE id = ?::uuid AND status = 'SUBMITTING'",
            jobId, id,
        ) > 0

    /** Jobs, modellen en tokens van een pijplijnonderzoek, ook bij mislukken. */
    fun saveStats(id: String, statsJson: String) {
        jdbc.update("UPDATE ai_search_turn SET research_stats = ?::jsonb, updated_at = CURRENT_TIMESTAMP WHERE id = ?::uuid", statsJson, id)
    }

    fun updateLiveActivity(id: String, text: String) {
        jdbc.update(
            "UPDATE ai_search_turn SET live_activity = ? WHERE id = ?::uuid AND status IN ('SUBMITTING','QUEUED','RUNNING')",
            text, id,
        )
    }

    fun updateProgress(id: String, status: AiTurnStatus, percent: Int?, message: String?) {
        jdbc.update(
            "UPDATE ai_search_turn SET status = ?, progress_percent = ?, progress_message = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?::uuid AND status IN ('SUBMITTING','QUEUED','RUNNING')",
            status.name, percent, message?.take(500), id,
        )
    }

    fun succeed(id: String, rendered: RenderedAiAnswer) {
        jdbc.update(
            """
            UPDATE ai_search_turn SET status = 'SUCCEEDED', live_activity = NULL, progress_percent = 100,
                progress_message = 'Onderzoek afgerond', title = ?, answer_html = ?, sources_html = ?,
                sources = ?::jsonb, suggested_follow_ups = ?::jsonb, error_message = NULL,
                more_available = ?, more_summary = ?,
                updated_at = CURRENT_TIMESTAMP, completed_at = CURRENT_TIMESTAMP
            WHERE id = ?::uuid AND status IN ('SUBMITTING','QUEUED','RUNNING')
            """.trimIndent(),
            rendered.title.take(500),
            rendered.html,
            rendered.sourcesHtml,
            objectMapper.writeValueAsString(rendered.sources),
            objectMapper.writeValueAsString(rendered.suggestedFollowUps),
            rendered.moreAvailable,
            rendered.moreSummary?.take(400),
            id,
        )
    }

    fun fail(id: String, message: String, cancelled: Boolean = false) {
        jdbc.update(
            """
            UPDATE ai_search_turn SET status = ?, live_activity = NULL, progress_message = ?, error_message = ?,
                updated_at = CURRENT_TIMESTAMP, completed_at = CURRENT_TIMESTAMP
            WHERE id = ?::uuid AND status IN ('SUBMITTING','QUEUED','RUNNING')
            """.trimIndent(),
            if (cancelled) "CANCELLED" else "FAILED",
            if (cancelled) "Onderzoek gestopt" else "Onderzoek kon niet worden afgerond",
            message.take(1000),
            id,
        )
    }

    private val rowMapper = RowMapper { rs: ResultSet, _: Int ->
        AiSearchTurn(
            id = rs.getString("id"),
            sessionId = rs.getString("session_id"),
            turnNumber = rs.getInt("turn_number"),
            question = rs.getString("question"),
            runtimeJobId = rs.getString("runtime_job_id"),
            status = AiTurnStatus.valueOf(rs.getString("status")),
            progressPercent = (rs.getObject("progress_percent") as Number?)?.toInt(),
            progressMessage = rs.getString("progress_message"),
            liveActivity = rs.getString("live_activity"),
            title = rs.getString("title"),
            answerHtml = rs.getString("answer_html"),
            sources = parseSources(rs.getString("sources")),
            suggestedFollowUps = parseStrings(rs.getString("suggested_follow_ups")),
            errorMessage = rs.getString("error_message"),
            createdAt = rs.getTimestamp("created_at").toInstant(),
            updatedAt = rs.getTimestamp("updated_at").toInstant(),
            completedAt = rs.getTimestamp("completed_at")?.toInstant(),
            dossierContext = rs.getString("dossier_context"),
            depth = AiResearchDepth.parse(rs.getString("research_depth")),
            sourcesHtml = rs.getString("sources_html"),
            researchLog = parseRounds(rs.getString("research_log")),
            controlToken = rs.getString("control_token"),
            steering = AiSteering(
                stop = rs.getBoolean("steer_stop"),
                hint = rs.getString("steer_hint"),
                deliveredAt = rs.getTimestamp("steer_delivered_at")?.toInstant(),
            ),
            method = AiResearchMethod.parse(rs.getString("research_method")),
            researchStats = rs.getString("research_stats"),
            benchmarkQuestionId = (rs.getObject("benchmark_question_id") as Number?)?.toLong(),
            moreAvailable = rs.getBoolean("more_available"),
            moreSummary = rs.getString("more_summary"),
            expandsTurnId = rs.getString("expands_turn_id"),
            preview = parsePreview(rs.getString("preview")),
            mockRequest = rs.getBoolean("mock_request"),
            quickFirst = rs.getBoolean("quick_first"),
            articleRequested = rs.getBoolean("article_requested"),
            steps = parseSteps(rs.getString("steps")),
        )
    }

    private fun parsePreview(json: String?): AiSearchPreview? {
        if (json.isNullOrBlank()) return null
        val node = runCatching { objectMapper.readTree(json) }.getOrNull() ?: return null
        return AiSearchPreview(
            total = node.path("total").asInt(),
            perCollection = LinkedHashMap<String, Int>().also { map -> node.path("perCollection").properties().forEach { (key, value) -> map[key] = value.asInt() } },
            terms = buildList { for (item in node.path("terms")) add(item.asText()) },
            hits = buildList {
                for (item in node.path("hits")) {
                    add(
                        AiPreviewHit(
                            collection = item.path("collection").asText(), ident = item.path("ident").asText(), title = item.path("title").asText(""),
                            year = item.path("year").takeIf { it.isNumber }?.asInt(), hasImage = item.path("hasImage").asBoolean(false),
                            imageUrl = item.path("imageUrl").takeIf { it.isTextual }?.asText(), url = item.path("url").asText(""),
                            snippet = item.path("snippet").takeIf { it.isTextual }?.asText(),
                        ),
                    )
                }
            },
        )
    }

    private fun parseRounds(json: String?): List<AiResearchRound> {
        if (json.isNullOrBlank()) return emptyList()
        val result = mutableListOf<AiResearchRound>()
        for (node in objectMapper.readTree(json)) {
            result += AiResearchRound(
                round = node.path("round").asInt(),
                sources = node.path("sources").asInt(),
                found = node.path("found").asText(""),
                next = node.path("next").let { array -> buildList { for (item in array) add(item.asText()) } },
                reportedAt = runCatching { Instant.parse(node.path("reportedAt").asText()) }.getOrDefault(Instant.EPOCH),
            )
        }
        return result
    }

    private fun parseSources(json: String?): List<AiSourceRef> {
        if (json.isNullOrBlank()) return emptyList()
        val result = mutableListOf<AiSourceRef>()
        for (node in objectMapper.readTree(json)) {
            val collection = node.path("collection").asText("")
            val ident = node.path("ident").asText("")
            if (collection.isNotBlank() && ident.isNotBlank()) result += AiSourceRef(collection, ident)
        }
        return result
    }

    private fun parseStrings(json: String?): List<String> {
        if (json.isNullOrBlank()) return emptyList()
        val result = mutableListOf<String>()
        for (node in objectMapper.readTree(json)) result += node.asText()
        return result
    }
}
