package de.stundenzettel.data;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;

/** Mitarbeiter und Zeiten des angemeldeten Kontos. */
@RestController
@RequestMapping("/api/data")
class DataController {

	private static final int MAX_LENGTH = 20_000_000;

	private final JdbcClient jdbc;
	private final JsonMapper json;
	private final FileOpener files;

	DataController(JdbcClient jdbc, JsonMapper json, FileOpener files) {
		this.jdbc = jdbc;
		this.json = json;
		this.files = files;
	}

	record Backup(String file) {
	}

	@GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
	String load(@AuthenticationPrincipal Long accountId) {
		return jdbc.sql("select data from account where id = ?").param(accountId).query(String.class).single();
	}

	@PutMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void save(@AuthenticationPrincipal Long accountId, @RequestBody String data) {
		if (data.length() > MAX_LENGTH || !isObject(data)) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Die Daten konnten nicht gespeichert werden.");
		}
		jdbc.sql("update account set data = ? where id = ?").params(data, accountId).update();
	}

	@PostMapping("/backup")
	Backup backup(@AuthenticationPrincipal Long accountId) throws IOException {
		String name = "stundenzettel-sicherung-" + LocalDate.now() + ".json";
		return new Backup(files.saveToDownloads(name, load(accountId).getBytes(StandardCharsets.UTF_8)).getFileName().toString());
	}

	private boolean isObject(String data) {
		try {
			return json.readTree(data).isObject();
		} catch (JacksonException e) {
			return false;
		}
	}
}
