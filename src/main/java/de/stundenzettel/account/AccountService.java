package de.stundenzettel.account;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Locale;
import java.util.regex.Pattern;

@Service
public class AccountService {

	private static final Pattern EMAIL = Pattern.compile("[^@\\s]+@[^@\\s]+\\.[^@\\s]+");
	private static final String EMPTY_DATA = "{\"personen\":[],\"eintraege\":{},\"betrieb\":{},\"firma\":{}}";
	/** Ohne 0/O und 1/I, damit man den Code gut abschreiben kann. */
	private static final String CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

	private final JdbcClient jdbc;
	private final PasswordEncoder encoder;
	private final SecureRandom random = new SecureRandom();
	private final String unknownAccountHash;

	AccountService(JdbcClient jdbc, PasswordEncoder encoder) {
		this.jdbc = jdbc;
		this.encoder = encoder;
		this.unknownAccountHash = encoder.encode("unbekannt");
	}

	record Account(long id, String email, String passwordHash, String recoveryHash) {
	}

	/** Neues Konto. Der Code wird nur dieses eine Mal angezeigt, gespeichert ist nur seine Prüfsumme. */
	record NewCode(long accountId, String recoveryCode) {
	}

	NewCode register(String email, String password) {
		String address = normalize(email);
		if (address.length() > 254 || !EMAIL.matcher(address).matches()) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Bitte eine gültige E-Mail-Adresse eingeben.");
		}
		checkNewPassword(password);
		String code = newCode();
		try {
			jdbc.sql("insert into account (email, password_hash, recovery_hash, data) values (?, ?, ?, ?)")
					.params(address, encoder.encode(password), encoder.encode(plain(code)), EMPTY_DATA).update();
		} catch (DuplicateKeyException e) {
			throw new ResponseStatusException(HttpStatus.CONFLICT, "Für diese E-Mail-Adresse gibt es schon ein Konto.");
		}
		return new NewCode(find(address).id(), code);
	}

	long login(String email, String password) {
		Account account = find(normalize(email));
		// Auch bei unbekannter Adresse rechnen, damit die Antwort gleich lange dauert.
		boolean correct = matches(password, account == null ? unknownAccountHash : account.passwordHash());
		if (account == null || !correct) {
			throw new ResponseStatusException(HttpStatus.FORBIDDEN, "E-Mail-Adresse oder Passwort ist falsch.");
		}
		return account.id();
	}

	/** Neues Passwort mit dem Wiederherstellungscode. Der alte Code gilt danach nicht mehr. */
	NewCode reset(String email, String code, String newPassword) {
		Account account = find(normalize(email));
		boolean correct = matches(plain(code), account == null ? unknownAccountHash : account.recoveryHash());
		if (account == null || !correct) {
			throw new ResponseStatusException(HttpStatus.FORBIDDEN, "E-Mail-Adresse oder Wiederherstellungscode ist falsch.");
		}
		checkNewPassword(newPassword);
		String next = newCode();
		jdbc.sql("update account set password_hash = ?, recovery_hash = ? where id = ?")
				.params(encoder.encode(newPassword), encoder.encode(plain(next)), account.id()).update();
		return new NewCode(account.id(), next);
	}

	void changePassword(long accountId, String oldPassword, String newPassword) {
		String hash = jdbc.sql("select password_hash from account where id = ?").param(accountId).query(String.class).single();
		if (!matches(oldPassword, hash)) {
			throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Das bisherige Passwort ist falsch.");
		}
		checkNewPassword(newPassword);
		jdbc.sql("update account set password_hash = ? where id = ?").params(encoder.encode(newPassword), accountId).update();
	}

	String email(long accountId) {
		return jdbc.sql("select email from account where id = ?").param(accountId).query(String.class).single();
	}

	private Account find(String email) {
		return jdbc.sql("select id, email, password_hash, recovery_hash from account where email = ?").param(email)
				.query(Account.class).optional().orElse(null);
	}

	private boolean matches(String input, String hash) {
		return input != null && fits(input) && encoder.matches(input, hash);
	}

	private static void checkNewPassword(String password) {
		if (password == null || password.length() < 10) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Das Passwort braucht mindestens 10 Zeichen.");
		}
		if (!fits(password)) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Das Passwort ist zu lang.");
		}
	}

	/** BCrypt verarbeitet höchstens 72 Byte. */
	private static boolean fits(String password) {
		return password.getBytes(StandardCharsets.UTF_8).length <= 72;
	}

	private static String normalize(String email) {
		return email == null ? "" : email.strip().toLowerCase(Locale.ROOT);
	}

	private static String plain(String code) {
		return code == null ? "" : code.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
	}

	private String newCode() {
		StringBuilder code = new StringBuilder();
		for (int i = 0; i < 20; i++) {
			if (i > 0 && i % 5 == 0) {
				code.append('-');
			}
			code.append(CODE_LETTERS.charAt(random.nextInt(CODE_LETTERS.length())));
		}
		return code.toString();
	}
}
