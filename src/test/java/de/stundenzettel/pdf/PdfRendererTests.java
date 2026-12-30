package de.stundenzettel.pdf;

import de.stundenzettel.pdf.Sheet.Company;
import de.stundenzettel.pdf.Sheet.Row;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.YearMonth;
import java.util.List;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

class PdfRendererTests {

	private final PdfRenderer renderer = new PdfRenderer();

	@Test
	void fitsOnOnePageEvenWithLongRemarks() throws IOException {
		byte[] normal = renderer.render(YearMonth.of(2026, 12), new Company("", "", ""), sheet(""));
		byte[] full = renderer.render(YearMonth.of(2026, 12), new Company("Muster GmbH", "Weg 1\n10115 Berlin", ""),
				sheet("Termin beim Kunden in Potsdam mit Anfahrt und Übergabe"));
		assertThat(PdfRenderer.pages(normal)).isEqualTo(1);
		assertThat(PdfRenderer.pages(full)).isEqualTo(1);
		assertThat(PdfRenderer.pages(renderer.merge(List.of(normal, full)))).isEqualTo(2);
		// Zum Ansehen
		Files.write(Path.of("build", "muster.pdf"), renderer.merge(List.of(normal, full)));
	}

	@Test
	void printsForeignNamesAndMarkup() throws IOException {
		byte[] pdf = renderer.render(YearMonth.of(2026, 3), new Company("A & B", "", ""), sheet("<b>"));
		try (var document = Loader.loadPDF(pdf)) {
			assertThat(new PDFTextStripper().getText(document)).contains("Ayşe Łukasz", "März 2026", "A & B", "<b>",
					"Datum", "Unterschrift Arbeitnehmer", "Unterschrift Arbeitgeber");
		}
	}

	private static Sheet sheet(String remark) {
		List<Row> rows = IntStream.rangeClosed(1, 31).mapToObj(day -> day % 7 > 4
				? new Row("Sa", "%02d.12.".formatted(day), "", "", "", "", "8:00", "", "Feiertag: 1. Weihnachtstag", true)
				: new Row("Mo", "%02d.12.".formatted(day), "08:00", "16:30", "30", "8:00", "", "Büro Mitte", remark, false)).toList();
		return new Sheet("a", "Ayşe Łukasz", "1042", "Büro Mitte, Berlin", "40:00", rows, "176:00", "8:00");
	}
}
