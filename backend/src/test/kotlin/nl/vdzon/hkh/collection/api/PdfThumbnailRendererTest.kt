package nl.vdzon.hkh.collection.api

import java.io.ByteArrayOutputStream
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import org.apache.pdfbox.pdmodel.PDDocument
import org.apache.pdfbox.pdmodel.PDPage
import org.apache.pdfbox.pdmodel.PDPageContentStream
import org.apache.pdfbox.pdmodel.common.PDRectangle
import org.apache.pdfbox.pdmodel.graphics.color.PDDeviceGray
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject
import org.apache.pdfbox.cos.COSName
import org.junit.jupiter.api.Test

class PdfThumbnailRendererTest {
    @Test
    fun `a JPEG 2000 scan renders its printed content`() {
        val pdf = ByteArrayOutputStream()
        PDDocument().use { document ->
            val page = PDPage(PDRectangle(32f, 32f))
            document.addPage(page)
            val scan = requireNotNull(javaClass.getResourceAsStream("/scans/half-black.j2k")).use {
                PDImageXObject(document, it, COSName.JPX_DECODE, 32, 32, 8, PDDeviceGray.INSTANCE)
            }
            PDPageContentStream(document, page).use { it.drawImage(scan, 0f, 0f, 32f, 32f) }
            document.save(pdf)
        }
        val image = javax.imageio.ImageIO.read(PdfThumbnailRenderer.render(pdf.toByteArray()).inputStream())
        val y = image.height / 2
        assertTrue((image.getRGB(image.width / 4, y) and 255) < 30)
        assertTrue((image.getRGB(3 * image.width / 4, y) and 255) > 225)
    }

    @Test
    fun `large PDF pages produce bounded thumbnails`() {
        val pdf = ByteArrayOutputStream().also { output ->
            PDDocument().use { document ->
                document.addPage(PDPage(org.apache.pdfbox.pdmodel.common.PDRectangle(10000f, 20000f)))
                document.save(output)
            }
        }.toByteArray()
        val image = javax.imageio.ImageIO.read(PdfThumbnailRenderer.render(pdf).inputStream())
        assertTrue(image.width <= 800 && image.height <= 800)
        assertTrue(image.width > 0 && image.height > 0)
        image.flush()
    }

    @Test
    fun `renders the first PDF page as JPEG`() {
        val pdf = ByteArrayOutputStream().also { output ->
            PDDocument().use { document ->
                document.addPage(PDPage())
                document.save(output)
            }
        }.toByteArray()

        val thumbnail = PdfThumbnailRenderer.render(pdf)

        assertTrue(thumbnail.size > 100)
        assertEquals(0xff.toByte(), thumbnail[0])
        assertEquals(0xd8.toByte(), thumbnail[1])
    }
}
