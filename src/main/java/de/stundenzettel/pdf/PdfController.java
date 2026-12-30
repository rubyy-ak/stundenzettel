package de.stundenzettel.pdf;

import de.stundenzettel.data.FileOpener;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.time.DateTimeException;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;

/** Erstellt PDFs und hebt sie pro Mitarbeiter und Monat im Konto auf. */
@RestController
@RequestMapping("/api/pdf")
class PdfController {

	private final JdbcClient jdbc;
	private final PdfRenderer renderer;
	private final FileOpener files;

	PdfController(JdbcClient jdbc, PdfRenderer renderer, FileOpener files) {
		this.jdbc = jdbc;
		this.renderer = renderer;
		this.files = files;
	}

	record Entry(long id, String employeeId, String employeeName, String month, LocalDateTime createdAt) {
	}

	record Content(String employeeName, String month, byte[] content) {
	}

	@GetMapping
	List<Entry> list(@AuthenticationPrincipal Long accountId) {
		return jdbc.sql("""
				select id, employee_id, employee_name, pdf_month as "month", created_at
				from timesheet_pdf where account_id = ? order by pdf_month desc, employee_name""")
				.param(accountId).query(Entry.class).list();
	}

	@PostMapping
	@ResponseStatus(HttpStatus.NO_CONTENT)
	@Transactional
	public void create(@AuthenticationPrincipal Long accountId, @RequestBody Sheet.Order order) throws IOException {
		if (order.sheets() == null || order.sheets().isEmpty() || order.company() == null) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Es gibt keinen Stundenzettel zum Drucken.");
		}
		YearMonth month = parse(order.month());
		List<byte[]> pdfs = new ArrayList<>();
		for (Sheet sheet : order.sheets()) {
			byte[] pdf = renderer.render(month, order.company(), sheet);
			pdfs.add(pdf);
			jdbc.sql("""
					merge into timesheet_pdf (account_id, employee_id, employee_name, pdf_month, created_at, content)
					key (account_id, employee_id, pdf_month) values (?, ?, ?, ?, ?, ?)""")
					.params(accountId, sheet.employeeId(), sheet.name(), month.toString(), LocalDateTime.now(), pdf).update();
		}
		files.show(fileName(month.toString(), pdfs.size() == 1 ? order.sheets().getFirst().name() : "alle"), renderer.merge(pdfs));
	}

	@PostMapping("/{id}/open")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void open(@AuthenticationPrincipal Long accountId, @PathVariable long id) throws IOException {
		Content pdf = jdbc.sql("select employee_name, pdf_month as \"month\", content from timesheet_pdf where id = ? and account_id = ?")
				.params(id, accountId).query(Content.class).optional()
				.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Dieses PDF gibt es nicht mehr."));
		files.show(fileName(pdf.month(), pdf.employeeName()), pdf.content());
	}

	/** Gehört zum Löschen eines Mitarbeiters. */
	@DeleteMapping("/employees/{employeeId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@AuthenticationPrincipal Long accountId, @PathVariable String employeeId) {
		jdbc.sql("delete from timesheet_pdf where account_id = ? and employee_id = ?").params(accountId, employeeId).update();
	}

	private static String fileName(String month, String name) {
		return "Stundenzettel " + month + " " + name + ".pdf";
	}

	private static YearMonth parse(String month) {
		try {
			return YearMonth.parse(month);
		} catch (DateTimeException | NullPointerException e) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Der Monat ist ungültig.");
		}
	}
}
