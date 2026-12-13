package nl.vdzon.hkh.aisearch.api

import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import jakarta.validation.Valid
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.Size
import nl.vdzon.hkh.aisearch.AiResearchDepth
import nl.vdzon.hkh.aisearch.AiSearchService
import nl.vdzon.hkh.aisearch.AiSearchSessionView
import nl.vdzon.hkh.aisearch.AiSearchSummaryView
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.CookieValue
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController

/** Bijsturing: stoppen en schrijven, en/of een aanwijzing voor de volgende ronde. */
data class SteerAiRequest(val stop: Boolean? = null, @field:Size(max = 500) val hint: String? = null)

data class AskAiRequest(
    @field:NotBlank @field:Size(min = 3, max = 1000) val question: String,
    /** FAST, EXTENDED of THOROUGH; ontbrekend of onbekend betekent FAST. */
    val depth: String? = null,
    val quickFirst: Boolean = false,
    val includeArticle: Boolean = false,
    val followUpTo: String? = null,
)

@RestController
@RequestMapping("/api/ai-search/sessions")
class AiSearchController(private val service: AiSearchService, private val identities: AiSearchIdentityResolver) {
    @PostMapping("/claim")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun claim(
        @CookieValue(name = VISITOR_COOKIE, required = false) visitorCookie: String?,
        request: HttpServletRequest,
        response: HttpServletResponse,
    ) {
        if (request.getHeader("Authorization") == null) {
            throw org.springframework.web.server.ResponseStatusException(HttpStatus.UNAUTHORIZED)
        }
        identities.resolve(visitorCookie, request, response)
    }

    @GetMapping
    fun list(
        @CookieValue(name = VISITOR_COOKIE, required = false) visitorCookie: String?,
        request: HttpServletRequest,
        response: HttpServletResponse,
    ): List<AiSearchSummaryView> = service.list(identities.resolve(visitorCookie, request, response))

    @PostMapping
    @ResponseStatus(HttpStatus.ACCEPTED)
    fun start(
        @CookieValue(name = VISITOR_COOKIE, required = false) visitorCookie: String?,
        servletRequest: HttpServletRequest,
        response: HttpServletResponse,
        @Valid @RequestBody request: AskAiRequest,
    ): AiSearchSessionView = service.start(identities.resolve(visitorCookie, servletRequest, response), request.question, AiResearchDepth.parse(request.depth), request.quickFirst, request.includeArticle)

    @GetMapping("/{sessionId}")
    fun get(
        @CookieValue(name = VISITOR_COOKIE, required = false) visitorCookie: String?,
        request: HttpServletRequest,
        response: HttpServletResponse,
        @PathVariable sessionId: String,
    ): AiSearchSessionView = service.get(identities.resolve(visitorCookie, request, response), sessionId)

    @PostMapping("/{sessionId}/questions")
    @ResponseStatus(HttpStatus.ACCEPTED)
    fun followUp(
        @CookieValue(name = VISITOR_COOKIE, required = false) visitorCookie: String?,
        servletRequest: HttpServletRequest,
        response: HttpServletResponse,
        @PathVariable sessionId: String,
        @Valid @RequestBody request: AskAiRequest,
    ): AiSearchSessionView = service.followUp(
        identities.resolve(visitorCookie, servletRequest, response),
        sessionId,
        request.question,
        AiResearchDepth.parse(request.depth),
        request.followUpTo,
    )

    @PostMapping("/{sessionId}/turns/{turnId}/steer")
    fun steer(
        @CookieValue(name = VISITOR_COOKIE, required = false) visitorCookie: String?,
        servletRequest: HttpServletRequest,
        response: HttpServletResponse,
        @PathVariable sessionId: String,
        @PathVariable turnId: String,
        @Valid @RequestBody request: SteerAiRequest,
    ): AiSearchSessionView = service.steer(
        identities.resolve(visitorCookie, servletRequest, response), sessionId, turnId, request.stop, request.hint,
    )

    @PostMapping("/{sessionId}/turns/{turnId}/article")
    @ResponseStatus(HttpStatus.ACCEPTED)
    fun requestArticle(
        @CookieValue(name = VISITOR_COOKIE, required = false) visitorCookie: String?,
        servletRequest: HttpServletRequest,
        response: HttpServletResponse,
        @PathVariable sessionId: String,
        @PathVariable turnId: String,
    ): AiSearchSessionView = service.requestArticle(identities.resolve(visitorCookie, servletRequest, response), sessionId, turnId)

    /** Volledige uitwerking van een begrensd antwoord: een nieuwe beurt met dezelfde bronnen. */
    @PostMapping("/{sessionId}/turns/{turnId}/expand")
    @ResponseStatus(HttpStatus.ACCEPTED)
    fun expand(
        @CookieValue(name = VISITOR_COOKIE, required = false) visitorCookie: String?,
        servletRequest: HttpServletRequest,
        response: HttpServletResponse,
        @PathVariable sessionId: String,
        @PathVariable turnId: String,
    ): AiSearchSessionView = service.expand(identities.resolve(visitorCookie, servletRequest, response), sessionId, turnId)

    @PostMapping("/{sessionId}/cancel")
    fun cancel(
        @CookieValue(name = VISITOR_COOKIE, required = false) visitorCookie: String?,
        request: HttpServletRequest,
        response: HttpServletResponse,
        @PathVariable sessionId: String,
    ): AiSearchSessionView = service.cancel(identities.resolve(visitorCookie, request, response), sessionId)

    @DeleteMapping("/{sessionId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun delete(
        @CookieValue(name = VISITOR_COOKIE, required = false) visitorCookie: String?,
        request: HttpServletRequest,
        response: HttpServletResponse,
        @PathVariable sessionId: String,
    ) = service.delete(identities.resolve(visitorCookie, request, response), sessionId)
}
