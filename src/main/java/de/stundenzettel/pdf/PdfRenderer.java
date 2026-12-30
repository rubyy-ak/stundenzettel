package de.stundenzettel.pdf;

import com.openhtmltopdf.outputdevice.helper.BaseRendererBuilder.FontStyle;
import com.openhtmltopdf.pdfboxout.PdfRendererBuilder;
import de.stundenzettel.pdf.Sheet.Company;
import de.stundenzettel.pdf.Sheet.Row;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.io.IOUtils;
import org.apache.pdfbox.io.RandomAccessReadBuffer;
import org.apache.pdfbox.multipdf.PDFMergerUtility;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

/** Zeichnet einen Stundenzettel als A4-Seite. */
@Component
class PdfRenderer {

	private static final DateTimeFormatter MONTH = DateTimeFormatter.ofPattern("MMMM yyyy", Locale.GERMAN);
	private static final String PNG = "data:image/png;base64,[A-Za-z0-9+/=]+";

	/** Schriftgröße in pt und Zeilenabstand in mm. Lange Bemerkungen brauchen die kleineren Stufen. */
	private static final double[][] SIZES = {{8.8, 1.0}, {8.8, 0.7}, {8, 0.45}, {7, 0.25}, {6.2, 0.1}};

	private static final String CSS = """
			@page { size: A4; margin: 10mm 14mm 8mm }
			body { font-family: Liberation; color: #1a2430; margin: 0 }
			table { width: 100%; border-collapse: collapse }
			td, th { text-align: left; vertical-align: middle; padding: 0 }
			.head td { height: 19mm; font-size: 9pt; color: #465565 }
			.head .company { text-align: right }
			.head strong { font-size: 11.5pt; color: #16324f }
			.head img { max-width: 62mm; max-height: 18mm }
			.empty { width: 46mm; border: 0.3mm dashed #94a5b8; color: #7b8a9a; text-align: center; padding: 6mm 0 }
			h1 { font-size: 18pt; color: #16324f; margin: 5mm 0 4mm }
			h1 span { color: #6b7b8c; font-weight: normal }
			.info { margin-bottom: 5mm }
			.info td { border: 0.25mm solid #cfd7df; padding: 2mm 3mm; font-size: 9.5pt; font-weight: bold }
			.info span { display: block; font-size: 7.5pt; font-weight: normal; color: #5a6978 }
			.days { table-layout: fixed }
			.days th { font-size: 7.8pt; color: #16324f; border-bottom: 0.4mm solid #16324f; padding: 1mm 1.5mm }
			.days td { border-bottom: 0.2mm solid #dfe5eb; padding-left: 1.5mm; padding-right: 1.5mm }
			.days .number { text-align: right }
			.days .grey td { background: #eceff2; color: #5f6e7e }
			.days .grey .remark { color: #1a2430 }
			.days .sum td { font-size: 9.5pt; font-weight: bold; color: #16324f; border-top: 0.4mm solid #16324f; padding-top: 1mm; padding-bottom: 1mm }
			.sign { margin-top: 13mm; font-size: 7.8pt; color: #465565; page-break-inside: avoid }
			.sign td { border-top: 0.3mm solid #1a2430; padding-top: 1mm; width: 30% }
			.sign .date { width: 14% }
			.sign .gap { border: 0; width: 3% }
			.sign .middle { border: 0; width: 6% }
			""";

	byte[] render(YearMonth month, Company company, Sheet sheet) throws IOException {
		byte[] pdf = null;
		for (double[] size : SIZES) {
			pdf = write(html(month, company, sheet, size));
			if (pages(pdf) == 1) {
				break;
			}
		}
		return pdf;
	}

	byte[] merge(List<byte[]> pdfs) throws IOException {
		if (pdfs.size() == 1) {
			return pdfs.getFirst();
		}
		ByteArrayOutputStream output = new ByteArrayOutputStream();
		PDFMergerUtility merger = new PDFMergerUtility();
		pdfs.forEach(pdf -> merger.addSource(new RandomAccessReadBuffer(pdf)));
		merger.setDestinationStream(output);
		merger.mergeDocuments(IOUtils.createMemoryOnlyStreamCache());
		return output.toByteArray();
	}

	static int pages(byte[] pdf) throws IOException {
		try (PDDocument document = Loader.loadPDF(pdf)) {
			return document.getNumberOfPages();
		}
	}

	private static byte[] write(String html) throws IOException {
		ByteArrayOutputStream output = new ByteArrayOutputStream();
		new PdfRendererBuilder()
				.useFont(() -> font("Regular"), "Liberation", 400, FontStyle.NORMAL, true)
				.useFont(() -> font("Bold"), "Liberation", 700, FontStyle.NORMAL, true)
				.withHtmlContent(html, null)
				.toStream(output)
				.run();
		return output.toByteArray();
	}

	private static InputStream font(String style) {
		return PdfRenderer.class.getResourceAsStream("/liberation/LiberationSans-" + style + ".ttf");
	}

	private static String html(YearMonth month, Company company, Sheet sheet, double[] size) {
		StringBuilder rows = new StringBuilder();
		for (Row row : sheet.rows()) {
			rows.append("<tr class='%s'><td><b>%s</b> %s</td>".formatted(row.grey() ? "grey" : "", text(row.weekday()), text(row.day())))
					.append(number(row.start())).append(number(row.end())).append(number(row.pause()))
					.append("<td class='number'><b>%s</b></td>".formatted(text(row.work()))).append(number(row.credit()))
					.append("<td>%s</td><td class='remark'>%s</td></tr>".formatted(text(row.place()), text(row.remark())));
		}
		String style = CSS + String.format(Locale.ROOT, ".days td { font-size: %.1fpt; padding-top: %.2fmm; padding-bottom: %.2fmm }", size[0], size[1], size[1]);
		return """
				<html><head><title>Stundenzettel</title><style>%s</style></head><body>
				%s
				<h1>Stundenzettel <span>%s</span></h1>
				<table class="info"><tr><td><span>Mitarbeiter</span>%s</td><td><span>Personalnummer</span>%s</td>
				<td><span>Arbeitsort</span>%s</td><td><span>Wochenarbeitszeit</span>%s Std.</td></tr></table>
				<table class="days"><colgroup><col style="width:11.5%%"/><col style="width:8%%"/><col style="width:8%%"/><col style="width:8%%"/>
				<col style="width:11.5%%"/><col style="width:11%%"/><col style="width:14%%"/><col style="width:28%%"/></colgroup>
				<tr><th>Tag</th><th class="number">Beginn</th><th class="number">Ende</th><th class="number">Pause</th><th class="number">Arbeitszeit</th>
				<th class="number">Gutschrift</th><th>Arbeitsort</th><th>Bemerkung</th></tr>
				%s
				<tr class="sum"><td colspan="4">Summe</td><td class="number">%s</td><td class="number">%s</td><td colspan="2"></td></tr></table>
				<table class="sign"><tr><td class="date">Datum</td><td class="gap"></td><td>Unterschrift Arbeitnehmer</td><td class="middle"></td>
				<td class="date">Datum</td><td class="gap"></td><td>Unterschrift Arbeitgeber</td></tr></table>
				</body></html>""".formatted(style, head(company), MONTH.format(month), text(sheet.name()),
				sheet.number() == null || sheet.number().isBlank() ? "–" : text(sheet.number()), text(sheet.place()), text(sheet.weeklyHours()),
				rows, text(sheet.work()), text(sheet.credit()));
	}

	/** Ohne Angaben erscheinen Platzhalter. */
	private static String head(Company company) {
		boolean logo = company.logo() != null && company.logo().matches(PNG);
		boolean empty = !logo && text(company.name()).isBlank() && text(company.address()).isBlank();
		String left = logo ? "<img src='" + company.logo() + "' alt=''/>" : empty ? "<div class='empty'>Logo</div>" : "";
		String right = empty ? "<strong>Name des Arbeitgebers</strong><br/>Straße und Hausnummer<br/>PLZ und Ort"
				: "<strong>%s</strong><br/>%s".formatted(text(company.name()), text(company.address()).replace("\n", "<br/>"));
		return "<table class='head'><tr><td>%s</td><td class='company'>%s</td></tr></table>".formatted(left, right);
	}

	private static String number(String value) {
		return "<td class='number'>" + text(value) + "</td>";
	}

	private static String text(String value) {
		// Steuerzeichen sind in XML verboten.
		return value == null ? "" : HtmlUtils.htmlEscapeDecimal(value.replaceAll("[\\p{Cntrl}&&[^\n]]", " "));
	}
}
