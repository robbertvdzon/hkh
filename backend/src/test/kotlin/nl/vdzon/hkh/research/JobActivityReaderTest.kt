package nl.vdzon.hkh.research

import kotlin.test.assertEquals
import org.junit.jupiter.api.Test
import tools.jackson.databind.ObjectMapper

class JobActivityReaderTest {
    private fun block(type: String, extra: String = "") = """{"type":"stream_event","event":{"type":"content_block_start","index":1,"content_block":{"type":"$type"$extra}},"session_id":"s"}""" + "\n"

    @Test
    fun `thinking, a search and writing the result are told apart`() {
        val reader = JobActivityReader()
        assertEquals(JobActivity.THINKING, reader.read(block("thinking", ""","thinking":"","signature":""""")))
        assertEquals(null, reader.read("""{"type":"system","subtype":"thinking_tokens","estimated_tokens":300}""" + "\n"), "geen nieuw blok, geen verandering")
        assertEquals(JobActivity.USING_TOOL, reader.read(block("tool_use", ""","id":"toolu_01","name":"Bash","input":{}""")))
        assertEquals(JobActivity.THINKING, reader.read(block("thinking")))
        assertEquals(JobActivity.WRITING, reader.read(block("tool_use", ""","id":"toolu_02","name":"StructuredOutput","input":{}""")))
    }

    @Test
    fun `a block split over two pieces of log text is still recognised, and only the last change in a piece counts`() {
        val reader = JobActivityReader()
        val line = block("tool_use", ""","id":"toolu_02","name":"StructuredOutput","input":{}""")
        val cut = line.indexOf("\"content_block\"") + 20
        assertEquals(null, reader.read(line.substring(0, cut)))
        assertEquals(JobActivity.WRITING, reader.read(line.substring(cut)))

        val other = JobActivityReader()
        assertEquals(JobActivity.WRITING, other.read(block("thinking") + block("tool_use", ""","id":"t","name":"Bash"""") + block("text")))
    }
    @Test
    fun `public summary deltas join until the final snapshot and tool output stays private`() {
        val mapper = ObjectMapper()
        val reader = JobActivityReader()
        fun event(kind: String, text: String, stream: String = "summary-1", final: Boolean = true) =
            reader.readEvent(mapper.createObjectNode().put("logKind", kind).put("logText", text)
                .put("logStreamId", stream).put("logFinal", final), mapper)

        event("REASONING_SUMMARY", "Ik vergelijk ", final = false)
        event("REASONING_SUMMARY", "twee bronnen.", final = false)
        assertEquals("Ik vergelijk twee bronnen.", reader.detail)
        event("REASONING_SUMMARY", "Ik vergelijk twee bronnen.")
        assertEquals("Ik vergelijk twee bronnen.", reader.detail)
        event("REASONING_SUMMARY", "Nu controleer ik het jaartal.", "summary-2", false)
        assertEquals("Nu controleer ik het jaartal.", reader.detail)
        event("TOOL_CALL", """{"name":"Read","input":{"path":"private"}}""")
        assertEquals("Leest een bronbestand", reader.detail)
        event("TOOL_OUTPUT", "private output")
        event("REASONING_SUMMARY", """{"type":"thinking_delta","thinking":"private"}""", "provider-event:1:2")
        assertEquals("Leest een bronbestand", reader.detail)
        assertEquals(JobActivity.WRITING, event("AGENT_TEXT", block("tool_use", ""","name":"StructuredOutput" """)))
        assertEquals("Het antwoord wordt samengesteld", reader.detail)
    }

}
